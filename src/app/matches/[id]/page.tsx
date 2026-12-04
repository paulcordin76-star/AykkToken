import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getMatch, type Match } from "@/lib/matches";
import { GAMES, formatCoins, isGameId, potAfterRake } from "@/lib/config";
import { cancelMatchAction, joinMatchAction, reportMatchAction } from "@/app/actions";
import { getEpic } from "@/lib/epic";
import { Alert, Avatar, GameBadge, Skeleton, StatusPill } from "@/components/ui";

export default function MatchPage(props: PageProps<"/matches/[id]">) {
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/matches" className="text-sm text-muted hover:text-white">← Matchs</Link>
      <Suspense fallback={<div className="mt-4"><Skeleton rows={3} /></div>}>
        <Detail params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Detail({
  params,
  searchParams,
}: {
  params: PageProps<"/matches/[id]">["params"];
  searchParams: PageProps<"/matches/[id]">["searchParams"];
}) {
  const [{ id }, { error }, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const m = getMatch(id);
  if (!m) notFound();
  const { pot, rake, payout } = potAfterRake(m.entry_cents);
  const isCreator = user?.id === m.creator_id;
  const isOpponent = user?.id === m.opponent_id;
  const myReport = isCreator ? m.creator_report : isOpponent ? m.opponent_report : null;

  return (
    <div className="mt-4 space-y-6">
      {typeof error === "string" && <Alert>{error}</Alert>}
      <div className="card p-6">
        <div className="flex flex-wrap items-center gap-4">
          <GameBadge game={m.game} size="lg" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black">{m.mode}</h1>
              <StatusPill status={m.status} />
            </div>
            <p className="text-sm text-muted">
              {isGameId(m.game) ? GAMES[m.game].name : m.game} · {m.region} · #{m.id}
            </p>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <Player epic={getEpic(m.creator_id)?.epic_name} name={m.creator_name} avatar={m.creator_avatar} report={m.creator_report} winner={m.winner_id === m.creator_id} m={m} />
          <span className="text-2xl font-black text-muted">VS</span>
          {m.opponent_name ? (
            <Player epic={m.opponent_id ? getEpic(m.opponent_id)?.epic_name : undefined} name={m.opponent_name} avatar={m.opponent_avatar} report={m.opponent_report} winner={m.winner_id === m.opponent_id} m={m} />
          ) : (
            <div className="rounded-xl border border-dashed border-line p-6 text-center text-muted">En attente d&apos;un adversaire…</div>
          )}
        </div>

        <dl className="mt-8 grid grid-cols-3 gap-3 text-center">
          <Stat label="Mise" value={formatCoins(m.entry_cents)} />
          <Stat label="Cagnotte" value={formatCoins(pot)} sub={`dont ${formatCoins(rake)} de commission`} />
          <Stat label="Au gagnant" value={formatCoins(payout)} highlight />
        </dl>
      </div>

      <div className="card space-y-4 p-6">
        {m.status === "open" && !user && (
          <Link href="/login" className="btn-primary w-full py-3">Connecte-toi pour rejoindre</Link>
        )}
        {m.status === "open" && user && !isCreator && (
          <form action={joinMatchAction}>
            <input type="hidden" name="matchId" value={m.id} />
            <button className="btn-primary w-full py-3" disabled={user.balance_cents < m.entry_cents}>
              Rejoindre pour {formatCoins(m.entry_cents)}
            </button>
            {user.balance_cents < m.entry_cents && (
              <p className="mt-2 text-center text-sm text-muted">
                Solde insuffisant. <Link href="/wallet" className="text-accent-2 underline">Dépose des fonds</Link>.
              </p>
            )}
          </form>
        )}
        {m.status === "open" && isCreator && (
          <form action={cancelMatchAction} className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted">Partage le lien du match à un adversaire, ou attends qu&apos;un joueur le rejoigne.</p>
            <input type="hidden" name="matchId" value={m.id} />
            <button className="btn-ghost">Annuler et rembourser</button>
          </form>
        )}
        {m.status === "in_progress" && (isCreator || isOpponent) && !myReport && (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              Jouez votre partie, puis déclarez le résultat. Si les deux déclarations ne concordent pas, un admin tranchera
              (garde une capture ou un replay comme preuve).
            </p>
            <form action={reportMatchAction} className="grid grid-cols-2 gap-3">
              <input type="hidden" name="matchId" value={m.id} />
              <button name="result" value="win" className="btn-win py-3">J&apos;ai gagné</button>
              <button name="result" value="loss" className="btn-danger py-3">J&apos;ai perdu</button>
            </form>
          </div>
        )}
        {m.status === "in_progress" && myReport && (
          <Alert kind="info">Résultat déclaré. En attente de la déclaration de ton adversaire.</Alert>
        )}
        {m.status === "disputed" && (
          <Alert>Les deux joueurs ont déclaré une victoire. Un admin va examiner le match ; envoie tes preuves sur Discord.</Alert>
        )}
        {m.status === "completed" && (
          <Alert kind="success">
            Match terminé. Vainqueur : <strong>{m.winner_id === m.creator_id ? m.creator_name : m.opponent_name}</strong> (+{formatCoins(payout)}).
          </Alert>
        )}
        {m.status === "cancelled" && <Alert kind="info">Match annulé, les mises ont été remboursées.</Alert>}
      </div>
    </div>
  );
}

function Player({ epic, name, avatar, report, winner, m }: { epic?: string; name: string; avatar: string | null; report: string | null; winner: boolean; m: Match }) {
  return (
    <div className={`rounded-xl border p-6 text-center ${winner ? "border-win bg-win/10" : "border-line bg-panel-2"}`}>
      <div className="flex justify-center"><Avatar name={name} url={avatar} size={56} /></div>
      <div className="mt-2 font-bold">{name}</div>
      <div className="mt-1 text-xs text-accent-2">{epic ? <>Epic : <span className="select-all font-mono">{epic}</span></> : <span className="text-muted">Epic non lié</span>}</div>
      {m.status !== "open" && (
        <div className="mt-1 text-xs text-muted">
          {winner ? "🏆 Vainqueur" : report ? `A déclaré : ${report === "win" ? "victoire" : "défaite"}` : "Pas encore déclaré"}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: boolean }) {
  return (
    <div className="rounded-xl bg-panel-2 p-4">
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className={`mt-1 text-xl font-black tabular-nums ${highlight ? "text-win" : ""}`}>{value}</dd>
      {sub && <dd className="mt-1 text-[11px] text-muted">{sub}</dd>}
    </div>
  );
}
