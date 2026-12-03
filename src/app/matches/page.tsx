import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { GAMES, isGameId, type GameId } from "@/lib/config";
import { listOpenMatches } from "@/lib/matches";
import { MatchCard } from "@/components/match-card";
import { PageTitle, Skeleton } from "@/components/ui";

export const metadata = { title: "Matchs" };

export default function MatchesPage(props: PageProps<"/matches">) {
  return (
    <>
      <PageTitle title="Matchs" subtitle="Rejoins un match ouvert ou crée le tien.">
        <Link href="/matches/new" className="btn-primary">+ Créer un match</Link>
      </PageTitle>
      <Suspense fallback={<Skeleton rows={5} />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/matches">["searchParams"] }) {
  await connection();
  const { game } = await searchParams;
  const current = typeof game === "string" && isGameId(game) ? game : undefined;
  const matches = listOpenMatches(current);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Filter href="/matches" active={!current}>Tous</Filter>
        {(Object.keys(GAMES) as GameId[]).map((id) => (
          <Filter key={id} href={`/matches?game=${id}`} active={current === id}>
            {GAMES[id].name}
          </Filter>
        ))}
      </div>
      {matches.length ? (
        matches.map((m) => <MatchCard key={m.id} m={m} />)
      ) : (
        <div className="card p-10 text-center text-muted">Aucun match ouvert. Crée-en un !</div>
      )}
    </div>
  );
}

function Filter({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-4 py-1.5 text-sm ${active ? "border-accent bg-accent/20 text-white" : "border-line text-muted hover:text-white"}`}
    >
      {children}
    </Link>
  );
}
