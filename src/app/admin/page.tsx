import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin, type User } from "@/lib/auth";
import { listDisputedMatches } from "@/lib/matches";
import { listPendingWithdrawals } from "@/lib/wallet";
import { GAMES, formatCoins, type GameId } from "@/lib/config";
import {
  adminGivePoints,
  adminGenerateOwnPoints,
  adminAdjustBalance,
  adminCreateTournament,
  adminProcessWithdrawal,
  adminResolveMatch,
  adminSetKyc,
  adminToggleBan,
} from "@/app/actions";
import { pointsAccount } from "@/lib/points";
import { Alert, Avatar, PageTitle, Skeleton, StatusPill } from "@/components/ui";

export const metadata = { title: "Administration" };

export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <>
      <PageTitle title="Administration" />
      <Suspense fallback={<Skeleton rows={6} />}>
        <Admin searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Admin({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const admin = await requireAdmin();
  const { error, q } = await searchParams;
  const disputes = listDisputedMatches();
  const withdrawals = listPendingWithdrawals();
  const house = db.prepare("SELECT balance_cents FROM users WHERE id = 'house'").get() as { balance_cents: number };
  const liabilities = db
    .prepare("SELECT COALESCE(SUM(balance_cents), 0) AS s FROM users WHERE id <> 'house'")
    .get() as { s: number };
  const escrow = db
    .prepare("SELECT COALESCE(SUM(entry_cents * CASE WHEN opponent_id IS NULL THEN 1 ELSE 2 END), 0) AS s FROM matches WHERE status IN ('open','in_progress','disputed')")
    .get() as { s: number };
  const search = typeof q === "string" ? q.trim() : "";
  const users = db
    .prepare(
      `SELECT * FROM users WHERE id <> 'house' ${search ? "AND username LIKE ?" : ""}
       ORDER BY CASE kyc_status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 30`,
    )
    .all(...(search ? [`%${search}%`] : [])) as User[];

  return (
    <div className="space-y-8">
      {typeof error === "string" && <Alert>{error}</Alert>}

      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Commissions encaissées" value={formatCoins(house.balance_cents)} />
        <Kpi label="Soldes joueurs (dus)" value={formatCoins(liabilities.s)} />
        <Kpi label="Mises bloquées en match" value={formatCoins(escrow.s)} />
      </div>

      <form action={adminGenerateOwnPoints} className="card flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="label">Générer des Aykk Points pour moi</label>
          <input name="amount" type="number" min={1} max={1000000} step={1} defaultValue={1000} required className="input w-40" />
        </div>
        <button className="btn-primary">Générer</button>
        <span className="text-xs text-muted">Mon solde : {new Intl.NumberFormat("fr-FR").format(pointsAccount(admin.id).balance)} pts</span>
      </form>

      <Section title={`Litiges (${disputes.length})`}>
        {disputes.length === 0 && <Empty>Aucun litige.</Empty>}
        {disputes.map((m) => (
          <form key={m.id} action={adminResolveMatch} className="flex flex-wrap items-center gap-3 rounded-xl bg-panel-2 p-4">
            <input type="hidden" name="matchId" value={m.id} />
            <Link href={`/matches/${m.id}`} className="flex-1 text-sm hover:underline">
              <strong>{m.creator_name}</strong> vs <strong>{m.opponent_name}</strong> · {m.mode} · {formatCoins(m.entry_cents)}
            </Link>
            <select name="winner" className="input w-auto">
              <option value={m.creator_id}>{m.creator_name} gagne</option>
              <option value={m.opponent_id!}>{m.opponent_name} gagne</option>
              <option value="refund">Rembourser les deux</option>
            </select>
            <button className="btn-primary">Trancher</button>
          </form>
        ))}
      </Section>

      <Section title={`Retraits en attente (${withdrawals.length})`}>
        {withdrawals.length === 0 && <Empty>Aucun retrait en attente.</Empty>}
        {withdrawals.map((w) => (
          <form key={w.id} action={adminProcessWithdrawal} className="flex flex-wrap items-center gap-3 rounded-xl bg-panel-2 p-4 text-sm">
            <input type="hidden" name="withdrawalId" value={w.id} />
            <span className="flex-1">
              <strong>{w.username}</strong> · <span className="font-bold">{formatCoins(w.amount_cents)}</span> → <code className="text-accent-2">{w.payout_details}</code>
              <span className="ml-2"><StatusPill status={w.kyc_status ?? "none"} /></span>
            </span>
            <input name="note" placeholder="Note (optionnel)" className="input w-48" />
            <button name="decision" value="paid" className="btn-win">Marquer payé</button>
            <button name="decision" value="rejected" className="btn-danger">Refuser (rembourse)</button>
          </form>
        ))}
        {withdrawals.length > 0 && (
          <p className="text-xs text-muted">« Marquer payé » ne déclenche pas de virement : effectue-le d&apos;abord depuis ta banque ou PayPal.</p>
        )}
      </Section>

      <Section title="Joueurs">
        <form className="mb-3 flex gap-2">
          <input name="q" defaultValue={search} placeholder="Rechercher un pseudo" className="input" />
          <button className="btn-ghost">Rechercher</button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-muted">
              <tr><th className="p-2">Joueur</th><th className="p-2">Solde</th><th className="p-2">KYC</th><th className="p-2">Ajuster le solde</th><th className="p-2"></th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={`border-t border-line ${u.is_banned ? "opacity-50" : ""}`}>
                  <td className="p-2">
                    <span className="flex items-center gap-2">
                      <Avatar name={u.username} url={u.avatar_url} size={22} />
                      {u.username}
                      {u.is_admin ? <span className="text-xs text-amber-300">admin</span> : null}
                    </span>
                  </td>
                  <td className="p-2 tabular-nums">
                    {formatCoins(u.balance_cents)}
                    <div className="flex items-center gap-1 text-xs text-amber-300">
                      {new Intl.NumberFormat("fr-FR").format(pointsAccount(u.id).balance)} pts
                      <form action={adminGivePoints}>
                        <input type="hidden" name="userId" value={u.id} />
                        <button className="rounded bg-amber-300/15 px-1.5 py-0.5 font-bold hover:bg-amber-300/30">+500</button>
                      </form>
                    </div>
                  </td>
                  <td className="p-2">
                    <form action={adminSetKyc} className="flex gap-1">
                      <input type="hidden" name="userId" value={u.id} />
                      <select name="status" defaultValue={u.kyc_status} key={u.kyc_status} className="input w-auto py-1">
                        <option value="none">aucun</option>
                        <option value="pending">en attente</option>
                        <option value="verified">vérifié</option>
                        <option value="rejected">refusé</option>
                      </select>
                      <button className="btn-ghost px-2 py-1">OK</button>
                    </form>
                  </td>
                  <td className="p-2">
                    <form action={adminAdjustBalance} className="flex gap-1">
                      <input type="hidden" name="userId" value={u.id} />
                      <input name="amount" type="number" step="0.01" placeholder="± coins" className="input w-20 py-1" />
                      <input name="note" placeholder="Motif" className="input w-28 py-1" />
                      <button className="btn-ghost px-2 py-1">OK</button>
                    </form>
                  </td>
                  <td className="p-2">
                    {u.id !== admin.id && (
                    <form action={adminToggleBan}>
                      <input type="hidden" name="userId" value={u.id} />
                      <button className="text-xs text-loss hover:underline">{u.is_banned ? "Débannir" : "Bannir"}</button>
                    </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Créer un tournoi">
        <form action={adminCreateTournament} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Nom</label>
            <input name="name" required className="input" placeholder="Weekly Box Fight Cup" />
          </div>
          <div>
            <label className="label">Jeu</label>
            <select name="game" className="input">
              {(Object.keys(GAMES) as GameId[]).map((id) => <option key={id} value={id}>{GAMES[id].name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Cash prize (coins)</label>
            <input name="prize" type="number" step="0.01" min="0" required className="input" defaultValue="50" />
          </div>
          <div>
            <label className="label">Joueurs max</label>
            <input name="maxPlayers" type="number" min="2" max="1024" required className="input" defaultValue="32" />
          </div>
          <div>
            <label className="label">Début</label>
            <input name="startsAt" type="datetime-local" required className="input" />
          </div>
          <div className="flex items-end">
            <button className="btn-primary w-full">Créer le tournoi</button>
          </div>
        </form>
      </Section>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-5">
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-2xl font-black tabular-nums">{value}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-3 p-6">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}
