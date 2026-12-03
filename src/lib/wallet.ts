import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db, newId, tx } from "./db";
import { applyLedger, UserError } from "./ledger";
import { LIMITS, SITE } from "./config";

/* ---------------------------------------------------------------- deposits */

export function stripeEnabled(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

function checkDepositAmount(amountCents: number) {
  if (
    !Number.isInteger(amountCents) ||
    amountCents < LIMITS.minDepositCents ||
    amountCents > LIMITS.maxDepositCents
  ) {
    throw new UserError("Montant de dépôt invalide.");
  }
}

async function stripe(path: string, init?: { method?: string; body?: URLSearchParams }) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: init?.body,
  });
  const json = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    const msg = (json.error as { message?: string } | undefined)?.message ?? res.statusText;
    throw new Error(`Stripe: ${msg}`);
  }
  return json;
}

/** Creates a Stripe Checkout session and returns its URL. */
export async function startStripeDeposit(userId: string, amountCents: number, baseUrl: string): Promise<string> {
  checkDepositAmount(amountCents);
  const depositId = newId("dep");
  db.prepare("INSERT INTO deposits (id, user_id, amount_cents, provider) VALUES (?, ?, ?, 'stripe')").run(
    depositId,
    userId,
    amountCents,
  );
  const body = new URLSearchParams({
    mode: "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "eur",
    "line_items[0][price_data][unit_amount]": String(amountCents),
    "line_items[0][price_data][product_data][name]": `Crédit ${SITE.name}`,
    client_reference_id: depositId,
    "metadata[deposit_id]": depositId,
    "metadata[user_id]": userId,
    success_url: `${baseUrl}/wallet/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/wallet?cancelled=1`,
  });
  const session = await stripe("checkout/sessions", { method: "POST", body });
  db.prepare("UPDATE deposits SET provider_ref = ? WHERE id = ?").run(session.id as string, depositId);
  return session.url as string;
}

/** Credits a deposit exactly once. Safe to call from both the webhook and the return page. */
export function markDepositPaid(depositId: string, paidAmountCents: number): boolean {
  return tx(() => {
    const dep = db.prepare("SELECT * FROM deposits WHERE id = ?").get(depositId) as
      | { id: string; user_id: string; amount_cents: number; status: string }
      | undefined;
    if (!dep || dep.status !== "pending") return false;
    if (paidAmountCents !== dep.amount_cents) throw new Error("Deposit amount mismatch");
    db.prepare("UPDATE deposits SET status = 'paid' WHERE id = ?").run(depositId);
    applyLedger(dep.user_id, dep.amount_cents, "deposit", depositId);
    return true;
  });
}

/** Called from the Stripe success page: checks the session with Stripe and credits it if paid. */
export async function confirmStripeSession(sessionId: string, userId: string): Promise<"paid" | "pending"> {
  const session = await stripe(`checkout/sessions/${encodeURIComponent(sessionId)}`);
  const depositId = session.client_reference_id as string;
  const dep = db.prepare("SELECT user_id FROM deposits WHERE id = ?").get(depositId) as
    | { user_id: string }
    | undefined;
  if (!dep || dep.user_id !== userId) throw new UserError("Dépôt introuvable.");
  if (session.payment_status !== "paid") return "pending";
  markDepositPaid(depositId, session.amount_total as number);
  return "paid";
}

/** Verifies the Stripe-Signature header (v1 scheme, 5 minute tolerance). */
export function verifyStripeSignature(payload: string, header: string | null): boolean {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => p.split("=") as [string, string]),
  );
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return header
    .split(",")
    .filter((p) => p.startsWith("v1="))
    .some((p) => {
      const sig = Buffer.from(p.slice(3));
      const exp = Buffer.from(expected);
      return sig.length === exp.length && timingSafeEqual(sig, exp);
    });
}

/** Local testing only, when Stripe isn't configured. */
export function devDeposit(userId: string, amountCents: number): void {
  if (process.env.NODE_ENV === "production") throw new UserError("Indisponible.");
  checkDepositAmount(amountCents);
  const id = newId("dep");
  db.prepare("INSERT INTO deposits (id, user_id, amount_cents, provider) VALUES (?, ?, ?, 'dev')").run(
    id,
    userId,
    amountCents,
  );
  markDepositPaid(id, amountCents);
}

/* ------------------------------------------------------------- withdrawals */

export type Withdrawal = {
  id: string;
  user_id: string;
  amount_cents: number;
  payout_details: string;
  status: "pending" | "paid" | "rejected";
  admin_note: string | null;
  created_at: string;
  processed_at: string | null;
  username?: string;
  kyc_status?: string;
};

/** The amount is debited immediately and held until an admin pays or rejects it. */
export function requestWithdrawal(
  user: { id: string; kyc_status: string },
  amountCents: number,
  payoutDetails: string,
): void {
  if (user.kyc_status !== "verified") {
    throw new UserError("Ton identité doit être vérifiée avant ton premier retrait.");
  }
  if (!Number.isInteger(amountCents) || amountCents < LIMITS.minWithdrawalCents) {
    throw new UserError("Montant de retrait invalide.");
  }
  const details = payoutDetails.trim();
  if (details.length < 5 || details.length > 200) throw new UserError("Coordonnées de paiement invalides.");
  const id = newId("wd");
  tx(() => {
    db.prepare("INSERT INTO withdrawals (id, user_id, amount_cents, payout_details) VALUES (?, ?, ?, ?)").run(
      id,
      user.id,
      amountCents,
      details,
    );
    applyLedger(user.id, -amountCents, "withdrawal_hold", id);
  });
}

export function processWithdrawal(id: string, decision: "paid" | "rejected", note: string | null): void {
  tx(() => {
    const w = db.prepare("SELECT * FROM withdrawals WHERE id = ?").get(id) as Withdrawal | undefined;
    if (!w || w.status !== "pending") throw new UserError("Retrait déjà traité.");
    db.prepare(
      "UPDATE withdrawals SET status = ?, admin_note = ?, processed_at = datetime('now') WHERE id = ?",
    ).run(decision, note, id);
    if (decision === "rejected") applyLedger(w.user_id, w.amount_cents, "withdrawal_refund", id, note);
  });
}

export function listWithdrawals(userId: string): Withdrawal[] {
  return db
    .prepare("SELECT * FROM withdrawals WHERE user_id = ? ORDER BY created_at DESC LIMIT 20")
    .all(userId) as Withdrawal[];
}

export function listPendingWithdrawals(): Withdrawal[] {
  return db
    .prepare(
      `SELECT w.*, u.username, u.kyc_status FROM withdrawals w JOIN users u ON u.id = w.user_id
       WHERE w.status = 'pending' ORDER BY w.created_at ASC`,
    )
    .all() as Withdrawal[];
}
