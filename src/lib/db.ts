import "server-only";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

/**
 * SQLite database (built into Node, no extra dependency).
 * All money amounts are stored as integer cents (EUR).
 */

const DB_PATH = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "arena.db");

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id               TEXT PRIMARY KEY,
  discord_id       TEXT UNIQUE,
  username         TEXT NOT NULL,
  avatar_url       TEXT,
  balance_cents    INTEGER NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  is_admin         INTEGER NOT NULL DEFAULT 0,
  is_banned        INTEGER NOT NULL DEFAULT 0,
  age_confirmed_at TEXT,
  kyc_status       TEXT NOT NULL DEFAULT 'none', -- none | pending | verified | rejected
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Every balance change is recorded here. users.balance_cents is the running sum.
CREATE TABLE IF NOT EXISTS ledger (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      TEXT NOT NULL REFERENCES users(id),
  amount_cents INTEGER NOT NULL,
  kind         TEXT NOT NULL, -- deposit | withdrawal_hold | withdrawal_refund | match_entry | match_refund | match_win | rake | tournament_prize | admin_adjust
  ref          TEXT,
  note         TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user_id, id DESC);

CREATE TABLE IF NOT EXISTS matches (
  id              TEXT PRIMARY KEY,
  game            TEXT NOT NULL,
  mode            TEXT NOT NULL,
  region          TEXT NOT NULL,
  entry_cents     INTEGER NOT NULL,
  creator_id      TEXT NOT NULL REFERENCES users(id),
  opponent_id     TEXT REFERENCES users(id),
  status          TEXT NOT NULL DEFAULT 'open', -- open | in_progress | completed | disputed | cancelled
  creator_report  TEXT,  -- win | loss
  opponent_report TEXT,
  winner_id       TEXT REFERENCES users(id),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS matches_status ON matches(status, created_at DESC);

CREATE TABLE IF NOT EXISTS tournaments (
  id          TEXT PRIMARY KEY,
  game        TEXT NOT NULL,
  name        TEXT NOT NULL,
  prize_cents INTEGER NOT NULL,
  max_players INTEGER NOT NULL,
  starts_at   TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'open', -- open | live | completed
  winner_id   TEXT REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tournament_players (
  tournament_id TEXT NOT NULL REFERENCES tournaments(id),
  user_id       TEXT NOT NULL REFERENCES users(id),
  joined_at     TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tournament_id, user_id)
);

CREATE TABLE IF NOT EXISTS deposits (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id),
  amount_cents INTEGER NOT NULL,
  provider     TEXT NOT NULL, -- stripe | dev
  provider_ref TEXT,
  status       TEXT NOT NULL DEFAULT 'pending', -- pending | paid | failed
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS withdrawals (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id),
  amount_cents   INTEGER NOT NULL,
  payout_details TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending', -- pending | paid | rejected
  admin_note     TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  processed_at   TEXT
);

-- Aykk Points: free play currency for the Arcade. Never bought, never withdrawn directly.
CREATE TABLE IF NOT EXISTS points (
  user_id        TEXT PRIMARY KEY REFERENCES users(id),
  balance        INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  last_bonus_day TEXT,
  convert_day    TEXT,
  convert_count  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS arcade_plays (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id),
  game       TEXT NOT NULL,
  bet        INTEGER NOT NULL,
  payout     INTEGER NOT NULL,
  detail     TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Multi-step arcade games (mines, tower, hilo). state is server-only JSON.
CREATE TABLE IF NOT EXISTS arcade_rounds (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  game       TEXT NOT NULL,
  bet        INTEGER NOT NULL,
  state      TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'active', -- active | lost | cashed
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS arcade_rounds_user ON arcade_rounds(user_id, game, status);

CREATE INDEX IF NOT EXISTS arcade_user ON arcade_plays(user_id, id DESC);

-- VIP membership, bought with coins. Active while vip_until is in the future.
CREATE TABLE IF NOT EXISTS vip (
  user_id   TEXT PRIMARY KEY REFERENCES users(id),
  vip_until TEXT NOT NULL
);

-- Linked Epic Games account (for Fortnite friend requests).
-- source: discord (read from Discord connections) | epic (Epic OAuth) | manual (typed, unverified)
CREATE TABLE IF NOT EXISTS epic_links (
  user_id   TEXT PRIMARY KEY REFERENCES users(id),
  epic_id   TEXT,
  epic_name TEXT NOT NULL,
  source    TEXT NOT NULL,
  linked_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Platform account that receives the commission on matches.
INSERT OR IGNORE INTO users (id, username, is_admin) VALUES ('house', 'Plateforme', 0);
`;

const globalForDb = globalThis as unknown as { __arenaDb?: DatabaseSync };

function open(): DatabaseSync {
  mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  return db;
}

function instance(): DatabaseSync {
  return globalForDb.__arenaDb ?? (globalForDb.__arenaDb = open());
}

/** Opened on first use (not at import), so builds don't need the database disk. */
export const db: DatabaseSync = new Proxy({} as DatabaseSync, {
  get(_target, prop) {
    const real = instance();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

/**
 * Runs fn inside a write transaction. fn must be synchronous so that nothing
 * else can interleave between the balance check and the update.
 */
export function tx<T>(fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}
