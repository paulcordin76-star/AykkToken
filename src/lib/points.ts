import "server-only";
import { randomInt } from "node:crypto";
import { db, tx } from "./db";
import { applyLedger, UserError } from "./ledger";

/** Arcade rules. Points are free: daily bonus only, no purchase. */
export const POINTS = {
  dailyBonus: 100,
  minBet: 10,
  maxBet: 1_000,
  perCoin: 1_000, // 1000 points = 1 coin (1 €)
  maxConversionsPerDay: 5,
  rtp: 0.96, // players get back 96% on average
};

const today = () => new Date().toISOString().slice(0, 10);

type Account = { balance: number; last_bonus_day: string | null; convert_day: string | null; convert_count: number };

export function pointsAccount(userId: string): Account {
  db.prepare("INSERT OR IGNORE INTO points (user_id) VALUES (?)").run(userId);
  return db.prepare("SELECT balance, last_bonus_day, convert_day, convert_count FROM points WHERE user_id = ?").get(userId) as Account;
}

function addPoints(userId: string, delta: number) {
  const acc = pointsAccount(userId);
  if (acc.balance + delta < 0) throw new UserError("Pas assez de points.");
  db.prepare("UPDATE points SET balance = balance + ? WHERE user_id = ?").run(delta, userId);
}

export function claimDailyBonus(userId: string) {
  tx(() => {
    const acc = pointsAccount(userId);
    if (acc.last_bonus_day === today()) throw new UserError("Bonus déjà récupéré aujourd'hui. Reviens demain !");
    db.prepare("UPDATE points SET balance = balance + ?, last_bonus_day = ? WHERE user_id = ?").run(POINTS.dailyBonus, today(), userId);
  });
}

function checkBet(bet: number) {
  if (!Number.isInteger(bet) || bet < POINTS.minBet || bet > POINTS.maxBet) {
    throw new UserError(`Mise entre ${POINTS.minBet} et ${POINTS.maxBet} points.`);
  }
}

function record(userId: string, game: string, bet: number, payout: number, detail: string) {
  db.prepare("INSERT INTO arcade_plays (user_id, game, bet, payout, detail) VALUES (?, ?, ?, ?, ?)").run(userId, game, bet, payout, detail);
}

/** Dice: win if the roll (0.00–99.99) is under `chance`. */
export function playDice(userId: string, bet: number, chance: number) {
  checkBet(bet);
  if (!Number.isInteger(chance) || chance < 2 || chance > 95) throw new UserError("Chance entre 2 et 95 %.");
  tx(() => {
    addPoints(userId, -bet);
    const roll = randomInt(10_000) / 100;
    const win = roll < chance;
    const payout = win ? Math.floor((bet * POINTS.rtp * 100) / chance) : 0;
    if (payout) addPoints(userId, payout);
    record(userId, "dice", bet, payout, `${roll.toFixed(2)} < ${chance}`);
  });
}

/** Coin flip: pick heads or tails, x1.92. */
export function playFlip(userId: string, bet: number, pick: "pile" | "face") {
  checkBet(bet);
  tx(() => {
    addPoints(userId, -bet);
    const side = randomInt(2) === 0 ? "pile" : "face";
    const payout = side === pick ? Math.floor(bet * POINTS.rtp * 2) : 0;
    if (payout) addPoints(userId, payout);
    record(userId, "flip", bet, payout, `${pick} → ${side}`);
  });
}

/** 1000 points → 1 coin (100 cents), credited to the real balance. */
export function convertPoints(userId: string) {
  tx(() => {
    const acc = pointsAccount(userId);
    const count = acc.convert_day === today() ? acc.convert_count : 0;
    if (count >= POINTS.maxConversionsPerDay) throw new UserError(`Maximum ${POINTS.maxConversionsPerDay} conversions par jour.`);
    if (acc.balance < POINTS.perCoin) throw new UserError(`Il te faut ${POINTS.perCoin} points.`);
    db.prepare("UPDATE points SET balance = balance - ?, convert_day = ?, convert_count = ? WHERE user_id = ?")
      .run(POINTS.perCoin, today(), count + 1, userId);
    applyLedger(userId, 100, "points_reward", null, `${POINTS.perCoin} Aykk Points convertis`);
  });
}

export type Play = { id: number; username: string; game: string; bet: number; payout: number; detail: string; created_at: string };

export function recentPlays(userId?: string, limit = 15): Play[] {
  const where = userId ? "WHERE p.user_id = ?" : "WHERE p.payout > 0";
  const args = userId ? [userId, limit] : [limit];
  return db.prepare(
    `SELECT p.id, u.username, p.game, p.bet, p.payout, p.detail, p.created_at FROM arcade_plays p JOIN users u ON u.id = p.user_id ${where} ORDER BY p.id DESC LIMIT ?`,
  ).all(...args) as Play[];
}

export function arcadeStats(userId: string) {
  return db.prepare("SELECT COUNT(*) AS games, COALESCE(SUM(bet),0) AS wagered, COALESCE(SUM(payout > bet),0) AS won FROM arcade_plays WHERE user_id = ?")
    .get(userId) as { games: number; wagered: number; won: number };
}
