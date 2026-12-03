import "server-only";
import { db, newId, tx } from "./db";
import { applyLedger, UserError } from "./ledger";
import { GAMES, LIMITS, isGameId, potAfterRake } from "./config";

export type Match = {
  id: string;
  game: string;
  mode: string;
  region: string;
  entry_cents: number;
  creator_id: string;
  opponent_id: string | null;
  status: "open" | "in_progress" | "completed" | "disputed" | "cancelled";
  creator_report: "win" | "loss" | null;
  opponent_report: "win" | "loss" | null;
  winner_id: string | null;
  created_at: string;
  updated_at: string;
  creator_name: string;
  creator_avatar: string | null;
  opponent_name: string | null;
  opponent_avatar: string | null;
};

const SELECT = `
  SELECT m.*, c.username AS creator_name, c.avatar_url AS creator_avatar,
         o.username AS opponent_name, o.avatar_url AS opponent_avatar
  FROM matches m
  JOIN users c ON c.id = m.creator_id
  LEFT JOIN users o ON o.id = m.opponent_id`;

export function getMatch(id: string): Match | null {
  return (db.prepare(`${SELECT} WHERE m.id = ?`).get(id) as Match | undefined) ?? null;
}

export function listOpenMatches(game?: string): Match[] {
  if (game) {
    return db
      .prepare(`${SELECT} WHERE m.status = 'open' AND m.game = ? ORDER BY m.created_at DESC LIMIT 100`)
      .all(game) as Match[];
  }
  return db.prepare(`${SELECT} WHERE m.status = 'open' ORDER BY m.created_at DESC LIMIT 100`).all() as Match[];
}

export function listUserMatches(userId: string, limit = 20): Match[] {
  return db
    .prepare(
      `${SELECT} WHERE m.creator_id = ? OR m.opponent_id = ? ORDER BY m.updated_at DESC LIMIT ?`,
    )
    .all(userId, userId, limit) as Match[];
}

export function listDisputedMatches(): Match[] {
  return db.prepare(`${SELECT} WHERE m.status = 'disputed' ORDER BY m.updated_at ASC`).all() as Match[];
}

export function createMatch(
  userId: string,
  input: { game: string; mode: string; region: string; entryCents: number },
): string {
  if (!isGameId(input.game)) throw new UserError("Jeu inconnu.");
  const game = GAMES[input.game];
  if (!game.modes.includes(input.mode)) throw new UserError("Mode inconnu.");
  if (!game.regions.includes(input.region)) throw new UserError("Région inconnue.");
  if (
    !Number.isInteger(input.entryCents) ||
    input.entryCents < LIMITS.minEntryCents ||
    input.entryCents > LIMITS.maxEntryCents
  ) {
    throw new UserError("Mise invalide.");
  }
  const id = newId("m");
  tx(() => {
    db.prepare(
      "INSERT INTO matches (id, game, mode, region, entry_cents, creator_id) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(id, input.game, input.mode, input.region, input.entryCents, userId);
    applyLedger(userId, -input.entryCents, "match_entry", id);
  });
  return id;
}

export function joinMatch(userId: string, matchId: string): void {
  tx(() => {
    const m = db.prepare("SELECT * FROM matches WHERE id = ?").get(matchId) as Match | undefined;
    if (!m) throw new UserError("Match introuvable.");
    if (m.status !== "open") throw new UserError("Ce match n'est plus ouvert.");
    if (m.creator_id === userId) throw new UserError("Tu ne peux pas rejoindre ton propre match.");
    const res = db
      .prepare(
        "UPDATE matches SET opponent_id = ?, status = 'in_progress', updated_at = datetime('now') WHERE id = ? AND status = 'open'",
      )
      .run(userId, matchId);
    if (res.changes !== 1) throw new UserError("Ce match n'est plus ouvert.");
    applyLedger(userId, -m.entry_cents, "match_entry", matchId);
  });
}

export function cancelMatch(userId: string, matchId: string): void {
  tx(() => {
    const m = db.prepare("SELECT * FROM matches WHERE id = ?").get(matchId) as Match | undefined;
    if (!m) throw new UserError("Match introuvable.");
    if (m.creator_id !== userId) throw new UserError("Seul le créateur peut annuler.");
    if (m.status !== "open") throw new UserError("Le match a déjà commencé.");
    db.prepare("UPDATE matches SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?").run(matchId);
    applyLedger(userId, m.entry_cents, "match_refund", matchId);
  });
}

/** Pays the winner (pot minus commission). Must be called inside tx(). */
function settle(m: Match, winnerId: string): void {
  const { rake, payout } = potAfterRake(m.entry_cents);
  db.prepare(
    "UPDATE matches SET status = 'completed', winner_id = ?, updated_at = datetime('now') WHERE id = ?",
  ).run(winnerId, m.id);
  applyLedger(winnerId, payout, "match_win", m.id);
  if (rake > 0) applyLedger("house", rake, "rake", m.id);
}

/**
 * A player reports the result.
 * - Reporting a loss ends the match immediately in the opponent's favour.
 * - Two matching reports (one win, one loss) settle the match.
 * - Two "win" reports put the match in dispute for an admin to decide.
 */
export function reportResult(userId: string, matchId: string, result: "win" | "loss"): void {
  tx(() => {
    const m = db.prepare("SELECT * FROM matches WHERE id = ?").get(matchId) as Match | undefined;
    if (!m) throw new UserError("Match introuvable.");
    if (m.status !== "in_progress") throw new UserError("Ce match n'attend pas de résultat.");
    const isCreator = m.creator_id === userId;
    const isOpponent = m.opponent_id === userId;
    if (!isCreator && !isOpponent) throw new UserError("Tu ne joues pas ce match.");
    const mine = isCreator ? m.creator_report : m.opponent_report;
    if (mine) throw new UserError("Tu as déjà déclaré ton résultat.");

    db.prepare(
      `UPDATE matches SET ${isCreator ? "creator_report" : "opponent_report"} = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(result, matchId);

    const other = isCreator ? m.opponent_report : m.creator_report;
    const otherId = (isCreator ? m.opponent_id : m.creator_id)!;

    if (result === "loss") {
      settle(m, otherId);
    } else if (other === "loss") {
      settle(m, userId);
    } else if (other === "win") {
      db.prepare("UPDATE matches SET status = 'disputed', updated_at = datetime('now') WHERE id = ?").run(matchId);
    }
    // else: waiting for the other player
  });
}

/** Admin decision on a disputed match: pick a winner, or refund both players. */
export function resolveDispute(matchId: string, decision: { winnerId: string } | "refund"): void {
  tx(() => {
    const m = db.prepare("SELECT * FROM matches WHERE id = ?").get(matchId) as Match | undefined;
    if (!m) throw new UserError("Match introuvable.");
    if (m.status !== "disputed" && m.status !== "in_progress") throw new UserError("Match déjà réglé.");
    if (decision === "refund") {
      db.prepare("UPDATE matches SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?").run(matchId);
      applyLedger(m.creator_id, m.entry_cents, "match_refund", matchId, "Litige : remboursement");
      applyLedger(m.opponent_id!, m.entry_cents, "match_refund", matchId, "Litige : remboursement");
      return;
    }
    if (decision.winnerId !== m.creator_id && decision.winnerId !== m.opponent_id) {
      throw new UserError("Le gagnant doit être un des deux joueurs.");
    }
    settle(m, decision.winnerId);
  });
}
