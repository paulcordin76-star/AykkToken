"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db, tx } from "@/lib/db";
import { applyLedger, UserError } from "@/lib/ledger";
import { requireAdmin, requirePlayer, requireUser } from "@/lib/auth";
import { cancelMatch, createMatch, joinMatch, reportResult, resolveDispute } from "@/lib/matches";
import {
  awardTournament,
  createTournament,
  leaveTournament,
  registerForTournament,
  setTournamentLive,
} from "@/lib/tournaments";
import { claimDailyBonus, convertPoints, givePoints, playDice, playFlip } from "@/lib/points";
import { buyVip, sendTip } from "@/lib/social";
import { setEpic, unlinkEpic } from "@/lib/epic";
import { devDeposit, processWithdrawal, requestWithdrawal, startStripeDeposit, stripeEnabled } from "@/lib/wallet";

/** Redirects after a mutation, refreshing every page (balances live in the header). */
function go(url: string): never {
  revalidatePath("/", "layout");
  redirect(url);
}

/** Runs a mutation. Returns the user-facing error message, or null on success. */
async function tryRun(fn: () => void | Promise<void>): Promise<string | null> {
  try {
    await fn();
    return null;
  } catch (e) {
    if (e instanceof UserError) return e.message;
    throw e;
  }
}

function withError(back: string, error: string): string {
  return `${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(error)}`;
}

/** Runs a mutation, then redirects to `success` (or `back` with ?error= on a user error). */
async function attempt(back: string, fn: () => void | Promise<void>, success?: string): Promise<never> {
  const error = await tryRun(fn);
  go(error ? withError(back, error) : (success ?? back));
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const cents = (f: FormData, k: string) => Math.round(Number(str(f, k).replace(",", ".")) * 100);

/* ---------------------------------------------------------------- account */

export async function completeOnboarding(form: FormData) {
  const user = await requireUser();
  if (form.get("adult") !== "on" || form.get("terms") !== "on") {
    go("/onboarding?error=" + encodeURIComponent("Tu dois cocher les deux cases pour continuer."));
  }
  db.prepare("UPDATE users SET age_confirmed_at = datetime('now') WHERE id = ?").run(user.id);
  go("/");
}

/* ---------------------------------------------------------------- matches */

export async function createMatchAction(form: FormData) {
  const user = await requirePlayer();
  let id = "";
  const error = await tryRun(() => {
    id = createMatch(user.id, {
      game: str(form, "game"),
      mode: str(form, "mode"),
      region: str(form, "region"),
      entryCents: Number(str(form, "entry")),
    });
  });
  go(error ? withError("/matches/new", error) : `/matches/${id}`);
}

export async function joinMatchAction(form: FormData) {
  const user = await requirePlayer();
  const id = str(form, "matchId");
  await attempt(`/matches/${id}`, () => joinMatch(user.id, id));
}

export async function cancelMatchAction(form: FormData) {
  const user = await requirePlayer();
  const id = str(form, "matchId");
  await attempt(`/matches/${id}`, () => cancelMatch(user.id, id));
}

export async function reportMatchAction(form: FormData) {
  const user = await requirePlayer();
  const id = str(form, "matchId");
  const result = str(form, "result");
  if (result !== "win" && result !== "loss") go(`/matches/${id}`);
  await attempt(`/matches/${id}`, () => reportResult(user.id, id, result));
}

/* ------------------------------------------------------------ tournaments */

export async function joinTournamentAction(form: FormData) {
  const user = await requirePlayer();
  const id = str(form, "tournamentId");
  await attempt(`/tournaments/${id}`, () => registerForTournament(id, user.id));
}

export async function leaveTournamentAction(form: FormData) {
  const user = await requirePlayer();
  const id = str(form, "tournamentId");
  await attempt(`/tournaments/${id}`, () => leaveTournament(id, user.id));
}

/* ----------------------------------------------------------------- wallet */

export async function depositAction(form: FormData) {
  const user = await requirePlayer();
  const amount = cents(form, "amount");
  if (stripeEnabled()) {
    const h = await headers();
    const base = process.env.APP_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
    let url = "";
    const error = await tryRun(async () => {
      url = await startStripeDeposit(user.id, amount, base.replace(/\/$/, ""));
    });
    go(error ? withError("/wallet", error) : url);
  }
  await attempt("/wallet", () => devDeposit(user.id, amount), "/wallet?deposited=1");
}

export async function withdrawAction(form: FormData) {
  const user = await requirePlayer();
  await attempt(
    "/wallet",
    () => requestWithdrawal(user, cents(form, "amount"), str(form, "details")),
    "/wallet?withdrawn=1",
  );
}

export async function requestKycAction() {
  const user = await requirePlayer();
  if (user.kyc_status === "none" || user.kyc_status === "rejected") {
    db.prepare("UPDATE users SET kyc_status = 'pending' WHERE id = ?").run(user.id);
  }
  go("/wallet");
}

/* ------------------------------------------------------------------ admin */

export async function adminResolveMatch(form: FormData) {
  await requireAdmin();
  const id = str(form, "matchId");
  const winner = str(form, "winner");
  await attempt("/admin", () => resolveDispute(id, winner === "refund" ? "refund" : { winnerId: winner }));
}

export async function adminProcessWithdrawal(form: FormData) {
  await requireAdmin();
  const decision = str(form, "decision");
  if (decision !== "paid" && decision !== "rejected") go("/admin");
  await attempt("/admin", () => processWithdrawal(str(form, "withdrawalId"), decision, str(form, "note") || null));
}

export async function adminSetKyc(form: FormData) {
  await requireAdmin();
  const status = str(form, "status");
  if (!["none", "pending", "verified", "rejected"].includes(status)) go("/admin");
  db.prepare("UPDATE users SET kyc_status = ? WHERE id = ? AND id <> 'house'").run(status, str(form, "userId"));
  go("/admin");
}

export async function adminToggleBan(form: FormData) {
  const admin = await requireAdmin();
  const userId = str(form, "userId");
  if (userId === admin.id) go("/admin");
  db.prepare("UPDATE users SET is_banned = 1 - is_banned WHERE id = ? AND id <> 'house'").run(userId);
  go("/admin");
}

export async function adminAdjustBalance(form: FormData) {
  const admin = await requireAdmin();
  const userId = str(form, "userId");
  const amount = cents(form, "amount");
  const note = str(form, "note").trim();
  await attempt("/admin", () => {
    if (!amount || !note) throw new UserError("Montant et motif requis.");
    tx(() => applyLedger(userId, amount, "admin_adjust", admin.id, note));
  });
}

export async function adminCreateTournament(form: FormData) {
  await requireAdmin();
  await attempt("/admin", () => {
    createTournament({
      game: str(form, "game"),
      name: str(form, "name"),
      prizeCents: cents(form, "prize"),
      maxPlayers: Number(str(form, "maxPlayers")),
      startsAt: str(form, "startsAt"),
    });
  });
}

export async function adminStartTournament(form: FormData) {
  await requireAdmin();
  const id = str(form, "tournamentId");
  setTournamentLive(id);
  go(`/tournaments/${id}`);
}

export async function adminAwardTournament(form: FormData) {
  await requireAdmin();
  const id = str(form, "tournamentId");
  await attempt(`/tournaments/${id}`, () => awardTournament(id, str(form, "winnerId")));
}

/* ----------------------------------------------------------------- arcade */

export async function claimBonusAction() {
  const user = await requirePlayer();
  await attempt("/casino", () => claimDailyBonus(user.id));
}

export async function playDiceAction(form: FormData) {
  const user = await requirePlayer();
  await attempt("/casino", () => { playDice(user.id, Number(str(form, "bet")), Number(str(form, "chance"))); });
}

export async function playFlipAction(form: FormData) {
  const user = await requirePlayer();
  await attempt("/casino", () => { playFlip(user.id, Number(str(form, "bet")), str(form, "pick") === "face" ? "face" : "pile"); });
}

export async function convertPointsAction() {
  const user = await requirePlayer();
  await attempt("/casino", () => convertPoints(user.id), "/casino?converted=1");
}

export async function adminGivePoints(form: FormData) {
  await requireAdmin();
  await attempt("/admin", () => givePoints(str(form, "userId"), 500));
}

/* ------------------------------------------------------------- tips & vip */

export async function sendTipAction(form: FormData) {
  const user = await requirePlayer();
  await attempt("/tips", () => sendTip(user.id, str(form, "to"), cents(form, "amount"), str(form, "note")), "/tips?sent=1");
}

export async function buyVipAction() {
  const user = await requirePlayer();
  await attempt("/vip", () => buyVip(user.id), "/vip?bought=1");
}

export async function adminGenerateOwnPoints(form: FormData) {
  const admin = await requireAdmin();
  const amount = Math.floor(Number(str(form, "amount")));
  await attempt("/admin", () => {
    if (!Number.isInteger(amount) || amount < 1 || amount > 1_000_000) throw new UserError("Entre 1 et 1 000 000 points.");
    givePoints(admin.id, amount);
  });
}

/* ------------------------------------------------------------------- epic */

export async function setEpicManualAction(form: FormData) {
  const user = await requireUser();
  await attempt("/profile", () => setEpic(user.id, { epic_id: null, epic_name: str(form, "epic"), source: "manual" }), "/profile?epic=linked");
}

export async function unlinkEpicAction() {
  const user = await requireUser();
  unlinkEpic(user.id);
  go("/profile");
}
