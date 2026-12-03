import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { GAMES, SITE, formatCoins, type GameId } from "@/lib/config";
import { platformStats } from "@/lib/stats";
import { listOpenMatches } from "@/lib/matches";
import { GameBadge, Skeleton } from "@/components/ui";
import { MatchCard } from "@/components/match-card";

export default function Home() {
  return (
    <div className="space-y-12">
      <section className="card relative overflow-hidden p-8 md:p-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/30 blur-3xl" />
        <p className="text-sm font-semibold uppercase tracking-widest text-accent-2">Compétition 1v1 &amp; tournois</p>
        <h1 className="mt-3 text-4xl font-black tracking-tight md:text-6xl">
          {SITE.tagline.split(". ").map((w, i) => (
            <span key={i} className={i === 1 ? "bg-gradient-to-r from-accent to-accent-2 bg-clip-text text-transparent" : ""}>
              {w.replace(/\.$/, "")}.{" "}
            </span>
          ))}
        </h1>
        <p className="mt-4 max-w-xl text-muted">
          Mise sur ton skill : défie d&apos;autres joueurs en matchs 1v1, rejoins des tournois gratuits avec cash prize
          et grimpe au classement.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/matches" className="btn-primary px-6 py-3 text-base">Jouer maintenant</Link>
          <Link href="/tournaments" className="btn-ghost px-6 py-3 text-base">Voir les tournois</Link>
        </div>
        <Suspense fallback={<div className="mt-10 h-20 animate-pulse rounded-xl bg-panel-2" />}>
          <Stats />
        </Suspense>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-bold">Choisis ton jeu</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {(Object.keys(GAMES) as GameId[]).map((id) => (
            <Link key={id} href={`/matches?game=${id}`} className="card group flex items-center gap-4 p-6 transition hover:border-accent/60">
              <GameBadge game={id} size="lg" />
              <div>
                <div className="text-lg font-bold">{GAMES[id].name}</div>
                <div className="text-sm text-muted">{GAMES[id].modes.join(" · ")}</div>
              </div>
              <span className="ml-auto text-muted transition group-hover:translate-x-1 group-hover:text-white">→</span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">Matchs ouverts</h2>
          <Link href="/matches" className="text-sm text-accent-2 hover:underline">Tout voir</Link>
        </div>
        <Suspense fallback={<Skeleton />}>
          <OpenMatches />
        </Suspense>
      </section>
    </div>
  );
}

async function Stats() {
  await connection();
  const s = platformStats();
  const items = [
    ["Joueurs", s.players.toLocaleString("fr-FR")],
    ["Matchs joués", s.matches_played.toLocaleString("fr-FR")],
    ["Gains distribués", formatCoins(s.total_won_cents)],
    ["Matchs actifs", s.active_matches.toLocaleString("fr-FR")],
  ];
  return (
    <dl className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-line bg-panel-2/60 p-4">
          <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
          <dd className="mt-1 text-2xl font-black tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

async function OpenMatches() {
  await connection();
  const matches = listOpenMatches().slice(0, 5);
  if (!matches.length) {
    return (
      <div className="card p-8 text-center text-muted">
        Aucun match ouvert pour l&apos;instant.{" "}
        <Link href="/matches/new" className="text-accent-2 hover:underline">Crée le premier</Link>.
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {matches.map((m) => (
        <MatchCard key={m.id} m={m} />
      ))}
    </div>
  );
}
