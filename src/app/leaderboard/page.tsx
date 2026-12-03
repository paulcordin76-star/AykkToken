import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { leaderboard } from "@/lib/stats";
import { formatCoins } from "@/lib/config";
import { Avatar, PageTitle, Skeleton } from "@/components/ui";

export const metadata = { title: "Classement" };

const PERIODS = [
  { key: "7", label: "7 jours", days: 7 },
  { key: "30", label: "30 jours", days: 30 },
  { key: "all", label: "Tout", days: undefined },
];

export default function LeaderboardPage(props: PageProps<"/leaderboard">) {
  return (
    <>
      <PageTitle title="Classement" subtitle="Les joueurs qui ont remporté le plus de gains." />
      <Suspense fallback={<Skeleton rows={8} />}>
        <Board searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Board({ searchParams }: { searchParams: PageProps<"/leaderboard">["searchParams"] }) {
  await connection();
  const { period } = await searchParams;
  const current = PERIODS.find((p) => p.key === period) ?? PERIODS[1];
  const rows = leaderboard(current.days).filter((r) => r.earnings_cents > 0 || r.wins > 0);
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {PERIODS.map((p) => (
          <Link key={p.key} href={`/leaderboard?period=${p.key}`} className={`rounded-full border px-4 py-1.5 text-sm ${p.key === current.key ? "border-accent bg-accent/20" : "border-line text-muted hover:text-white"}`}>
            {p.label}
          </Link>
        ))}
      </div>
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-panel-2 text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Joueur</th>
              <th className="px-4 py-3 text-right">V</th>
              <th className="px-4 py-3 text-right">D</th>
              <th className="px-4 py-3 text-right">Gains</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className="border-t border-line">
                <td className="px-4 py-3 font-black text-muted">{i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</td>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2"><Avatar name={r.username} url={r.avatar_url} size={24} />{r.username}</span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-win">{r.wins}</td>
                <td className="px-4 py-3 text-right tabular-nums text-loss">{r.losses}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums">{formatCoins(r.earnings_cents)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-muted">Pas encore de résultats sur cette période.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
