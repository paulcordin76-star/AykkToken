import "server-only";
import { db, tx } from "./db";
import { applyLedger, UserError } from "./ledger";

/* ------------------------------------------------------------------- tips */

export const TIPS = {
  minCents: 100, // 1 coin
  maxPerDayCents: 10_000, // 100 coins sent per day, per player
};

/** Sends coins from one player to another. Both sides are written to the ledger. */
export function sendTip(fromId: string, toUsername: string, amountCents: number, note: string) {
  if (!Number.isInteger(amountCents) || amountCents < TIPS.minCents) throw new UserError("Minimum 1 coin.");
  tx(() => {
    const to = db
      .prepare("SELECT id, username, is_banned FROM users WHERE username = ? COLLATE NOCASE AND id <> 'house'")
      .get(toUsername.trim()) as { id: string; username: string; is_banned: number } | undefined;
    if (!to) throw new UserError("Joueur introuvable. Vérifie le pseudo.");
    if (to.id === fromId) throw new UserError("Tu ne peux pas t'envoyer un tip à toi-même.");
    if (to.is_banned) throw new UserError("Ce joueur est banni.");
    const sent = db
      .prepare("SELECT COALESCE(-SUM(amount_cents), 0) AS s FROM ledger WHERE user_id = ? AND kind = 'tip_sent' AND created_at >= date('now')")
      .get(fromId) as { s: number };
    if (sent.s + amountCents > TIPS.maxPerDayCents) throw new UserError("Limite de 100 coins de tips par jour atteinte.");
    const msg = note.trim().slice(0, 80) || null;
    applyLedger(fromId, -amountCents, "tip_sent", to.id, msg ? `À ${to.username} : ${msg}` : `À ${to.username}`);
    const from = db.prepare("SELECT username FROM users WHERE id = ?").get(fromId) as { username: string };
    applyLedger(to.id, amountCents, "tip_received", fromId, msg ? `De ${from.username} : ${msg}` : `De ${from.username}`);
  });
}

export type TipRow = { id: number; amount_cents: number; kind: string; note: string | null; created_at: string };

export function tipsFor(userId: string): TipRow[] {
  return db
    .prepare("SELECT id, amount_cents, kind, note, created_at FROM ledger WHERE user_id = ? AND kind IN ('tip_sent','tip_received') ORDER BY id DESC LIMIT 30")
    .all(userId) as TipRow[];
}

/* -------------------------------------------------------------------- vip */

export const VIP = { priceCents: 100, days: 30 }; // 1 coin for 30 days

export function vipUntil(userId: string): string | null {
  const row = db.prepare("SELECT vip_until FROM vip WHERE user_id = ? AND vip_until > datetime('now')").get(userId) as { vip_until: string } | undefined;
  return row?.vip_until ?? null;
}

export const isVip = (userId: string) => vipUntil(userId) !== null;

/** Buys (or extends) VIP. The coin goes to the platform account. */
export function buyVip(userId: string) {
  tx(() => {
    applyLedger(userId, -VIP.priceCents, "vip", null, `${VIP.days} jours`);
    applyLedger("house", VIP.priceCents, "vip", userId, "Abonnement VIP");
    db.prepare(
      `INSERT INTO vip (user_id, vip_until) VALUES (?, datetime('now', '+${VIP.days} days'))
       ON CONFLICT(user_id) DO UPDATE SET vip_until = datetime(MAX(vip_until, datetime('now')), '+${VIP.days} days')`,
    ).run(userId);
  });
}
