import { Suspense } from "react";
import { requirePlayer } from "@/lib/auth";
import { formatCoins } from "@/lib/config";
import { tipsFor } from "@/lib/social";
import { sendTipAction } from "@/app/actions";
import { Alert, PageTitle, Skeleton } from "@/components/ui";

export const metadata = { title: "Tips" };

export default function TipsPage(props: PageProps<"/tips">) {
  return (
    <>
      <PageTitle title="Tips" subtitle="Envoie des coins à un autre joueur." />
      <Suspense fallback={<Skeleton rows={3} />}>
        <Tips searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Tips({ searchParams }: { searchParams: PageProps<"/tips">["searchParams"] }) {
  const user = await requirePlayer();
  const sp = await searchParams;
  const rows = tipsFor(user.id);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <form action={sendTipAction} className="card space-y-3 p-6">
        {typeof sp.error === "string" ? <Alert>{sp.error}</Alert> : null}
        {sp.sent ? <Alert kind="success">Tip envoyé !</Alert> : null}
        <div className="text-sm text-muted">Ton solde : <strong className="text-white">{formatCoins(user.balance_cents)}</strong></div>
        <div>
          <label className="label">Pseudo du joueur</label>
          <input name="to" required className="input" placeholder="Pseudo exact" />
        </div>
        <div>
          <label className="label">Montant (coins)</label>
          <input name="amount" type="number" min={1} step="0.01" defaultValue={1} required className="input" />
        </div>
        <div>
          <label className="label">Message (facultatif)</label>
          <input name="note" maxLength={80} className="input" placeholder="GG !" />
        </div>
        <button className="btn-primary w-full">Envoyer le tip</button>
        <p className="text-[11px] text-muted">Minimum 1 coin, maximum 100 coins envoyés par jour. Un tip envoyé ne peut pas être annulé.</p>
      </form>

      <div className="card p-6">
        <h2 className="mb-3 font-bold">Historique</h2>
        {rows.length ? (
          <ul className="divide-y divide-line text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex justify-between gap-3 py-2">
                <span className="truncate">{r.note}</span>
                <span className={`shrink-0 font-bold tabular-nums ${r.amount_cents > 0 ? "text-win" : "text-loss"}`}>
                  {r.amount_cents > 0 ? "+" : ""}{formatCoins(r.amount_cents)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Aucun tip pour l&apos;instant.</p>
        )}
      </div>
    </div>
  );
}
