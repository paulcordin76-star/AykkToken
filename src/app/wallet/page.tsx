import { Suspense } from "react";
import { requirePlayer } from "@/lib/auth";
import { LEDGER_LABELS, ledgerFor } from "@/lib/ledger";
import { listWithdrawals, stripeEnabled } from "@/lib/wallet";
import { DEPOSIT_PRESETS_CENTS, LIMITS, formatCoins, formatEuros } from "@/lib/config";
import { depositAction, requestKycAction, withdrawAction } from "@/app/actions";
import { Alert, PageTitle, Skeleton, StatusPill } from "@/components/ui";

export const metadata = { title: "Portefeuille" };

export default function WalletPage(props: PageProps<"/wallet">) {
  return (
    <>
      <PageTitle title="Portefeuille" />
      <Suspense fallback={<Skeleton rows={4} />}>
        <Wallet searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Wallet({ searchParams }: { searchParams: PageProps<"/wallet">["searchParams"] }) {
  const user = await requirePlayer();
  const sp = await searchParams;
  const ledger = ledgerFor(user.id);
  const withdrawals = listWithdrawals(user.id);
  const stripe = stripeEnabled();

  return (
    <div className="space-y-6">
      {typeof sp.error === "string" && <Alert>{sp.error}</Alert>}
      {sp.deposited && <Alert kind="success">Dépôt crédité sur ton solde.</Alert>}
      {sp.withdrawn && <Alert kind="success">Demande de retrait envoyée. Elle sera traitée sous 48 h ouvrées.</Alert>}
      {sp.cancelled && <Alert kind="info">Paiement annulé.</Alert>}

      <div className="grid gap-6 md:grid-cols-3">
        <div className="card p-6">
          <div className="text-xs uppercase tracking-wide text-muted">Solde disponible</div>
          <div className="mt-2 text-4xl font-black tabular-nums">{formatCoins(user.balance_cents)}</div>
          <div className="mt-1 text-sm text-muted">≈ {formatEuros(user.balance_cents)} · 1 coin = 1 €</div>
        </div>

        <form action={depositAction} className="card space-y-3 p-6">
          <h2 className="font-bold">Déposer</h2>
          <div className="grid grid-cols-5 gap-1.5">
            {DEPOSIT_PRESETS_CENTS.map((c) => (
              <label key={c} className="cursor-pointer rounded-lg border border-line py-1.5 text-center text-xs font-bold has-[:checked]:border-accent has-[:checked]:bg-accent/20">
                <input type="radio" name="amount" value={c / 100} defaultChecked={c === 1000} className="sr-only" />
                {formatCoins(c)}
                <span className="block text-[10px] font-normal text-muted">{c / 100} €</span>
              </label>
            ))}
          </div>
          <button className="btn-primary w-full">{stripe ? "Payer par carte" : "Dépôt de test (dev)"}</button>
          <p className="text-[11px] text-muted">
            {stripe ? "Paiement sécurisé par Stripe." : "Stripe n'est pas configuré : les dépôts sont simulés en local."}
          </p>
        </form>

        <div className="card space-y-3 p-6">
          <h2 className="font-bold">Retirer</h2>
          {user.kyc_status === "verified" ? (
            <form action={withdrawAction} className="space-y-2">
              <input name="amount" type="number" min={LIMITS.minWithdrawalCents / 100} step="0.01" max={user.balance_cents / 100} placeholder={`Montant en coins (min ${LIMITS.minWithdrawalCents / 100} coins)`} className="input" required />
              <input name="details" placeholder="IBAN ou e-mail PayPal" className="input" required />
              <button className="btn-ghost w-full">Demander le retrait</button>
            </form>
          ) : user.kyc_status === "pending" ? (
            <p className="text-sm text-muted">Vérification d&apos;identité en cours. Tu pourras retirer dès qu&apos;elle sera validée.</p>
          ) : (
            <form action={requestKycAction} className="space-y-2">
              <p className="text-sm text-muted">
                Pour retirer, nous devons vérifier ton identité (obligation anti-blanchiment).
                {user.kyc_status === "rejected" && " Ta précédente demande a été refusée."}
              </p>
              <button className="btn-ghost w-full">Demander la vérification</button>
            </form>
          )}
        </div>
      </div>

      {withdrawals.length > 0 && (
        <div className="card p-6">
          <h2 className="mb-3 font-bold">Mes retraits</h2>
          <ul className="divide-y divide-line text-sm">
            {withdrawals.map((w) => (
              <li key={w.id} className="flex items-center justify-between py-2">
                <span className="text-muted">{new Date(w.created_at + "Z").toLocaleString("fr-FR")}</span>
                <span className="flex items-center gap-3">
                  <StatusPill status={w.status} />
                  <span className="font-bold tabular-nums">{formatCoins(w.amount_cents)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card p-6">
        <h2 className="mb-3 font-bold">Historique</h2>
        {ledger.length ? (
          <ul className="divide-y divide-line text-sm">
            {ledger.map((l) => (
              <li key={l.id} className="flex items-center justify-between py-2">
                <span>
                  {LEDGER_LABELS[l.kind] ?? l.kind}
                  {l.note && <span className="text-muted"> · {l.note}</span>}
                  <span className="ml-2 text-xs text-muted">{new Date(l.created_at + "Z").toLocaleString("fr-FR")}</span>
                </span>
                <span className={`font-bold tabular-nums ${l.amount_cents >= 0 ? "text-win" : "text-loss"}`}>
                  {l.amount_cents >= 0 ? "+" : ""}{formatCoins(l.amount_cents)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Aucune opération.</p>
        )}
      </div>
    </div>
  );
}
