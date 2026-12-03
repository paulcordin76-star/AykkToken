import "server-only";
import { randomInt } from "node:crypto";
import { db, tx } from "./db";
import { applyLedger, UserError } from "./ledger";
import { isVip } from "./social";

/** Arcade rules. Points are free: daily bonus only, no purchase. */
export const POINTS = {
  dailyBonus: 100,
  welcomeBonus: 100, // given once, when the points account is created
  minBet: 10,
  maxBet: 1_000,
  perCoin: 1_000, // 1000 points = 1 coin (1 €)
  maxConversionsPerDay: 5,
  rtp: 0.96, // players get back 96% on average
};

const today = () => new Date().toISOString().slice(0, 10);

type Account = { balance: number; last_bonus_day: string | null; convert_day: string | null; convert_count: number };

export function pointsAccount(userId: string): Account {
  db.prepare("INSERT OR IGNORE INTO points (user_id, balance) VALUES (?, ?)").run(userId, POINTS.welcomeBonus);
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
    db.prepare("UPDATE points SET balance = balance + ?, last_bonus_day = ? WHERE user_id = ?").run(isVip(userId) ? POINTS.dailyBonus * 2 : POINTS.dailyBonus, today(), userId);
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
  return tx(() => {
    addPoints(userId, -bet);
    const roll = randomInt(10_000) / 100;
    const win = roll < chance;
    const payout = win ? Math.floor((bet * POINTS.rtp * 100) / chance) : 0;
    if (payout) addPoints(userId, payout);
    record(userId, "dice", bet, payout, `${roll.toFixed(2)} < ${chance}`);
    return { roll, win, payout };
  });
}

/** Coin flip: pick heads or tails, x1.92. */
export function playFlip(userId: string, bet: number, pick: "pile" | "face") {
  checkBet(bet);
  return tx(() => {
    addPoints(userId, -bet);
    const side = randomInt(2) === 0 ? "pile" : "face";
    const payout = side === pick ? Math.floor(bet * POINTS.rtp * 2) : 0;
    if (payout) addPoints(userId, payout);
    record(userId, "flip", bet, payout, `${pick} → ${side}`);
    return { side, win: side === pick, payout };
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

/* ------------------------------------------------------------ plinko */

/** 12 rows, 13 slots. Return to player ≈ 95.8 %. */
export const PLINKO_MULTS = [30, 10, 4, 2, 1, 0.6, 0.3, 0.6, 1, 2, 4, 10, 30];

export function playPlinko(userId: string, bet: number) {
  checkBet(bet);
  return tx(() => {
    addPoints(userId, -bet);
    const path = Array.from({ length: 12 }, () => randomInt(2)); // 0 = left, 1 = right
    const slot = path.reduce((a, b) => a + b, 0);
    const mult = PLINKO_MULTS[slot];
    const payout = Math.floor(bet * mult);
    if (payout) addPoints(userId, payout);
    record(userId, "plinko", bet, payout, `x${mult}`);
    return { path, slot, mult, payout };
  });
}

/* -------------------------------------------------- multi-step rounds */

export type RoundGame = "mines" | "tower" | "hilo" | "blackjack";

type MinesState = { mines: number[]; count: number; revealed: number[] };
type TowerState = { bombs: number[]; level: number; picks: number[] };
type HiloState = { card: number; history: number[]; mult: number };
type BjResult = "blackjack" | "win" | "push" | "lose";
type BjState = { player: number[]; dealer: number[]; result?: BjResult };
const BJ_MULT: Record<BjResult, number> = { blackjack: 2.5, win: 2, push: 1, lose: 0 };

/** Card ranks 1–13 (A..K), drawn from an endless shoe. */
const drawCard = () => randomInt(13) + 1;
export function bjTotal(cards: number[]): number {
  let total = 0, aces = 0;
  for (const c of cards) { if (c === 1) { aces++; total += 11; } else total += Math.min(c, 10); }
  while (total > 21 && aces--) total -= 10;
  return total;
}
type Round = { id: string; game: RoundGame; bet: number; state: string; status: string };

const TOWER_LEVELS = 8;

/** What the browser may see: never where the mines/bombs are while the round is live. */
export type RoundView = {
  id: string;
  game: RoundGame;
  bet: number;
  status: "active" | "lost" | "cashed";
  mult: number;
  payout: number;
  mines?: { count: number; revealed: number[]; mines?: number[] };
  tower?: { level: number; picks: number[]; bombs?: number[] };
  hilo?: { card: number; history: number[] };
  blackjack?: { player: number[]; dealer: number[]; playerTotal: number; dealerTotal: number | null; result?: BjResult };
};

function minesMult(count: number, safe: number) {
  let m = POINTS.rtp;
  for (let i = 0; i < safe; i++) m *= (25 - i) / (25 - count - i);
  return safe === 0 ? 1 : Math.floor(m * 100) / 100;
}
const towerMult = (level: number) => (level === 0 ? 1 : Math.floor(POINTS.rtp * 1.5 ** level * 100) / 100);

function view(r: Round): RoundView {
  const st = JSON.parse(r.state);
  const done = r.status !== "active";
  const base = { id: r.id, game: r.game, bet: r.bet, status: r.status as RoundView["status"] };
  if (r.game === "mines") {
    const s = st as MinesState;
    const mult = minesMult(s.count, s.revealed.length);
    return { ...base, mult, payout: r.status === "cashed" ? Math.floor(r.bet * mult) : 0, mines: { count: s.count, revealed: s.revealed, mines: done ? s.mines : undefined } };
  }
  if (r.game === "tower") {
    const s = st as TowerState;
    const mult = towerMult(s.level);
    return { ...base, mult, payout: r.status === "cashed" ? Math.floor(r.bet * mult) : 0, tower: { level: s.level, picks: s.picks, bombs: done ? s.bombs : undefined } };
  }
  if (r.game === "blackjack") {
    const s = st as BjState;
    const mult = s.result ? BJ_MULT[s.result] : 1;
    const dealer = done ? s.dealer : s.dealer.slice(0, 1);
    return {
      ...base, mult, payout: r.status === "cashed" ? Math.floor(r.bet * mult) : 0,
      blackjack: { player: s.player, dealer, playerTotal: bjTotal(s.player), dealerTotal: done ? bjTotal(s.dealer) : null, result: s.result },
    };
  }
  const s = st as HiloState;
  const mult = Math.floor(s.mult * 100) / 100;
  return { ...base, mult, payout: r.status === "cashed" ? Math.floor(r.bet * mult) : 0, hilo: { card: s.card, history: s.history } };
}

function activeRound(userId: string, game: RoundGame): Round | undefined {
  return db.prepare("SELECT id, game, bet, state, status FROM arcade_rounds WHERE user_id = ? AND game = ? AND status = 'active'").get(userId, game) as Round | undefined;
}

function ownRound(userId: string, id: string): Round {
  const r = db.prepare("SELECT id, game, bet, state, status FROM arcade_rounds WHERE id = ? AND user_id = ?").get(id, userId) as Round | undefined;
  if (!r) throw new UserError("Partie introuvable.");
  if (r.status !== "active") throw new UserError("Partie terminée.");
  return r;
}

function save(r: Round, state: unknown, status = "active") {
  db.prepare("UPDATE arcade_rounds SET state = ?, status = ? WHERE id = ?").run(JSON.stringify(state), status, r.id);
  r.state = JSON.stringify(state);
  r.status = status;
}

export function currentRound(userId: string, game: RoundGame): RoundView | null {
  const r = activeRound(userId, game);
  return r ? view(r) : null;
}

export function startRound(userId: string, game: RoundGame, bet: number, opt = 3): RoundView {
  checkBet(bet);
  return tx(() => {
    if (activeRound(userId, game)) throw new UserError("Termine d'abord ta partie en cours.");
    addPoints(userId, -bet);
    let state: MinesState | TowerState | HiloState | BjState;
    if (game === "mines") {
      if (!Number.isInteger(opt) || opt < 1 || opt > 24) throw new UserError("Entre 1 et 24 mines.");
      const cells = Array.from({ length: 25 }, (_, i) => i);
      for (let i = cells.length - 1; i > 0; i--) { const j = randomInt(i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
      state = { mines: cells.slice(0, opt), count: opt, revealed: [] };
    } else if (game === "tower") {
      state = { bombs: Array.from({ length: TOWER_LEVELS }, () => randomInt(3)), level: 0, picks: [] };
    } else if (game === "blackjack") {
      state = { player: [drawCard(), drawCard()], dealer: [drawCard(), drawCard()] };
    } else {
      const card = randomInt(13) + 1;
      state = { card, history: [card], mult: 1 };
    }
    const id = newRoundId();
    db.prepare("INSERT INTO arcade_rounds (id, user_id, game, bet, state) VALUES (?, ?, ?, ?, ?)").run(id, userId, game, bet, JSON.stringify(state));
    const round: Round = { id, game, bet, state: JSON.stringify(state), status: "active" };
    if (game === "blackjack") {
      const s = state as BjState;
      if (bjTotal(s.player) === 21 || bjTotal(s.dealer) === 21) settleBlackjack(userId, round, s);
    }
    return view(round);
  });
}

const newRoundId = () => `rnd_${randomInt(2 ** 47).toString(36)}${randomInt(2 ** 47).toString(36)}`;

function lose(userId: string, r: Round, state: unknown) {
  save(r, state, "lost");
  record(userId, r.game, r.bet, 0, "perdu");
}

function cash(userId: string, r: Round, state: unknown, mult: number) {
  save(r, state, "cashed");
  const payout = Math.floor(r.bet * mult);
  addPoints(userId, payout);
  record(userId, r.game, r.bet, payout, `x${mult}`);
}

export function minesReveal(userId: string, id: string, cell: number): RoundView {
  return tx(() => {
    const r = ownRound(userId, id);
    const s = JSON.parse(r.state) as MinesState;
    if (!Number.isInteger(cell) || cell < 0 || cell > 24 || s.revealed.includes(cell)) throw new UserError("Case invalide.");
    s.revealed.push(cell);
    if (s.mines.includes(cell)) lose(userId, r, s);
    else if (s.revealed.length === 25 - s.count) cash(userId, r, s, minesMult(s.count, s.revealed.length));
    else save(r, s);
    return view(r);
  });
}

export function towerPick(userId: string, id: string, col: number): RoundView {
  return tx(() => {
    const r = ownRound(userId, id);
    const s = JSON.parse(r.state) as TowerState;
    if (![0, 1, 2].includes(col)) throw new UserError("Case invalide.");
    s.picks.push(col);
    if (s.bombs[s.level] === col) lose(userId, r, s);
    else {
      s.level++;
      if (s.level === TOWER_LEVELS) cash(userId, r, s, towerMult(s.level));
      else save(r, s);
    }
    return view(r);
  });
}

/** Hi-Lo: guess if the next card (1–13) is higher-or-equal or lower-or-equal. */
export function hiloGuess(userId: string, id: string, guess: "hi" | "lo"): RoundView {
  return tx(() => {
    const r = ownRound(userId, id);
    const s = JSON.parse(r.state) as HiloState;
    const p = guess === "hi" ? (14 - s.card) / 13 : s.card / 13;
    if (p >= 1) throw new UserError("Choix impossible : gain nul.");
    const next = randomInt(13) + 1;
    const ok = guess === "hi" ? next >= s.card : next <= s.card;
    s.history.push(next);
    s.card = next;
    if (!ok) lose(userId, r, s);
    else {
      s.mult = (s.mult === 1 ? POINTS.rtp : s.mult) / p;
      save(r, s);
    }
    return view(r);
  });
}

function settleBlackjack(userId: string, r: Round, s: BjState) {
  const p = bjTotal(s.player);
  const playerBj = p === 21 && s.player.length === 2;
  const dealerBj = bjTotal(s.dealer) === 21 && s.dealer.length === 2;
  if (p <= 21 && !playerBj && !dealerBj) while (bjTotal(s.dealer) < 17) s.dealer.push(drawCard());
  const d = bjTotal(s.dealer);
  s.result = playerBj && dealerBj ? "push" : playerBj ? "blackjack" : dealerBj ? "lose"
    : p > 21 ? "lose" : d > 21 || p > d ? "win" : p === d ? "push" : "lose";
  if (s.result === "lose") lose(userId, r, s);
  else cash(userId, r, s, BJ_MULT[s.result]);
}

export function blackjackMove(userId: string, id: string, move: "hit" | "stand" | "double"): RoundView {
  return tx(() => {
    const r = ownRound(userId, id);
    if (r.game !== "blackjack") throw new UserError("Partie invalide.");
    const s = JSON.parse(r.state) as BjState;
    if (move === "double") {
      if (s.player.length !== 2) throw new UserError("On ne double qu'avec 2 cartes.");
      addPoints(userId, -r.bet);
      r.bet *= 2;
      db.prepare("UPDATE arcade_rounds SET bet = ? WHERE id = ?").run(r.bet, r.id);
      s.player.push(drawCard());
      settleBlackjack(userId, r, s);
    } else if (move === "hit") {
      s.player.push(drawCard());
      if (bjTotal(s.player) >= 21) settleBlackjack(userId, r, s);
      else save(r, s);
    } else settleBlackjack(userId, r, s);
    return view(r);
  });
}

export function cashOut(userId: string, id: string): RoundView {
  return tx(() => {
    const r = ownRound(userId, id);
    if (r.game === "blackjack") throw new UserError("Pas d'encaissement au blackjack.");
    const v = view(r);
    if (v.mult <= 1 && r.game !== "hilo") throw new UserError("Joue au moins un coup avant d'encaisser.");
    if (r.game === "hilo" && (JSON.parse(r.state) as HiloState).history.length < 2) throw new UserError("Joue au moins un coup avant d'encaisser.");
    cash(userId, r, JSON.parse(r.state), v.mult);
    return view(r);
  });
}

/** Admin gift of Arcade points. */
export function givePoints(userId: string, amount: number) {
  if (userId === "house") throw new UserError("Compte invalide.");
  tx(() => {
    if (!db.prepare("SELECT 1 FROM users WHERE id = ?").get(userId)) throw new UserError("Joueur introuvable.");
    addPoints(userId, amount);
  });
}
