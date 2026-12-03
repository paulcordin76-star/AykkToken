import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { listTournaments } from "@/lib/tournaments";
import { GAMES, formatCoins, isGameId } from "@/lib/config";
import { GameBadge, PageTitle, Skeleton, StatusPill } from "@/components/ui";

export const metadata = { title: "Tournois" };

export default function TournamentsPage() {
  return (
    <>
      <PageTitle title="Tournois" subtitle="Inscription gratuite. Le cash prize est offert par la plateforme." />
      <Suspense fallback={<Skeleton rows={4} />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  await connection();
  const list = listTournaments();
  if (!list.length) return <div className="card p-10 text-center text-muted">Aucun tournoi programmé pour le moment.</div>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list.map((t) => (
        <Link key={t.id} href={`/tournaments/${t.id}`} className="card flex gap-4 p-5 transition hover:border-accent/60">
          <GameBadge game={t.game} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate font-bold">{t.name}</h2>
              <StatusPill status={t.status} />
            </div>
            <p className="text-sm text-muted">
              {isGameId(t.game) ? GAMES[t.game].name : t.game} · {new Date(t.starts_at).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}
            </p>
            <div className="mt-3 flex items-center justify-between text-sm">
              <span className="text-muted">{t.players}/{t.max_players} joueurs</span>
              <span className="font-black text-win">{formatCoins(t.prize_cents)}</span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
