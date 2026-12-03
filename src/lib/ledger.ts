import "server-only";
import { db } from "./db";

export class UserError extends Error {}

/**
 * Applies a balance change and records it in the ledger.
 * Must be called inside tx(). Throws UserError if the balance would go negative.
 */
export function applyLedger(
  userId: string,
  amountCents: number,
  kind: string,
  ref: string | null,
  note: string | null = null,
): void {
  if (!Number.isInteger(amountCents)) throw new Error("amount must be integer cents");
  const res = db
    .prepare(
      "UPDATE users SET balance_cents = balance_cents + ? WHERE id = ? AND balance_cents + ? >= 0",
    )
    .run(amountCents, userId, amountCents);
  if (res.changes !== 1) throw new UserError("Solde insuffisant.");
  db.prepare("INSERT INTO ledger (user_id, amount_cents, kind, ref, note) VALUES (?, ?, ?, ?, ?)").run(
    userId,
    amountCents,
    kind,
    ref,
    note,
  );
}

export type LedgerRow = {
  id: number;
  amount_cents: number;
  kind: string;
  ref: string | null;
  note: string | null;
  created_at: string;
};

export function ledgerFor(userId: string, limit = 50): LedgerRow[] {
  return db
    .prepare(
      "SELECT id, amount_cents, kind, ref, note, created_at FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT ?",
    )
    .all(userId, limit) as LedgerRow[];
}

export const LEDGER_LABELS: Record<string, string> = {
  deposit: "Dépôt",
  withdrawal_hold: "Retrait demandé",
  withdrawal_refund: "Retrait annulé (remboursé)",
  match_entry: "Mise de match",
  match_refund: "Mise remboursée",
  match_win: "Gain de match",
  rake: "Commission",
  tournament_prize: "Gain de tournoi",
  admin_adjust: "Ajustement admin",
  points_reward: "Aykk Points convertis",
  tip_sent: "Tip envoyé",
  tip_received: "Tip reçu",
  vip: "Abonnement VIP",
};
