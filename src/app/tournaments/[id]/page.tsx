import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getTournament, isRegistered, tournamentPlayers } from "@/lib/tournaments";
import { GAMES, formatEuros, isGameId } from "@/lib/config";
import { adminAwardTournament, adminStartTournament, joinTournamentAction, leaveTournamentAction } from "@/app/actions";
import { Alert, Avatar, GameBadge, Skeleton, StatusPill } from "@/components/ui";

export default function TournamentPage(props: PageProps<"/tournaments/[id]">) {
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/tournaments" className="text-sm text-muted hover:text-white">← Tournois</Link>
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
  params: PageProps<"/tournaments/[id]">["params"];
  searchParams: PageProps<"/tournaments/[id]">["searchParams"];
}) {
  const [{ id }, { error }, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const t = getTournament(id);
  if (!t) notFound();
  const players = tournamentPlayers(id);
  const registered = user ? isRegistered(id, user.id) : false;

  return (
    <div className="mt-4 space-y-6">
      {typeof error === "string" && <Alert>{error}</Alert>}
      <div className="card p-6">
        <div className="flex flex-wrap items-center gap-4">
          <GameBadge game={t.game} size="lg" />
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black">{t.name}</h1>
              <StatusPill status={t.status} />
            </div>
            <p className="text-sm text-muted">
              {isGameId(t.game) ? GAMES[t.game].name : t.game} · début {new Date(t.starts_at).toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" })}
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase text-muted">Cash prize</div>
            <div className="text-3xl font-black text-win">{formatEuros(t.prize_cents)}</div>
          </div>
        </div>
        {t.status === "completed" && t.winner_name && (
          <div className="mt-6"><Alert kind="success">🏆 Vainqueur : <strong>{t.winner_name}</strong></Alert></div>
        )}
        {t.status === "open" && (
          <div className="mt-6">
            {!user ? (
              <Link href="/login" className="btn-primary w-full py-3">Connecte-toi pour t&apos;inscrire</Link>
            ) : registered ? (
              <form action={leaveTournamentAction} className="flex items-center justify-between gap-4">
                <span className="text-sm text-win">✓ Tu es inscrit. Les instructions arrivent sur Discord avant le début.</span>
                <input type="hidden" name="tournamentId" value={t.id} />
                <button className="btn-ghost">Se désinscrire</button>
              </form>
            ) : (
              <form action={joinTournamentAction}>
                <input type="hidden" name="tournamentId" value={t.id} />
                <button className="btn-primary w-full py-3" disabled={t.players >= t.max_players}>
                  {t.players >= t.max_players ? "Complet" : "S'inscrire gratuitement"}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      <div className="card p-6">
        <h2 className="mb-4 font-bold">Inscrits ({t.players}/{t.max_players})</h2>
        {players.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {players.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-lg bg-panel-2 px-3 py-2 text-sm">
                <Avatar name={p.username} url={p.avatar_url} size={24} />
                {p.username}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Personne pour l&apos;instant.</p>
        )}
      </div>

      {user?.is_admin && t.status !== "completed" ? (
        <div className="card space-y-4 border-amber-400/40 p-6">
          <h2 className="font-bold text-amber-300">Admin</h2>
          {t.status === "open" && (
            <form action={adminStartTournament}>
              <input type="hidden" name="tournamentId" value={t.id} />
              <button className="btn-ghost">Fermer les inscriptions et lancer</button>
            </form>
          )}
          {players.length > 0 && (
            <form action={adminAwardTournament} className="flex gap-2">
              <input type="hidden" name="tournamentId" value={t.id} />
              <select name="winnerId" className="input">
                {players.map((p) => <option key={p.id} value={p.id}>{p.username}</option>)}
              </select>
              <button className="btn-win whitespace-nowrap">Désigner le vainqueur et payer</button>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}
