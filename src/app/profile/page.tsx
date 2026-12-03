import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { listUserMatches } from "@/lib/matches";
import { formatEuros } from "@/lib/config";
import { MatchCard } from "@/components/match-card";
import { Avatar, Skeleton } from "@/components/ui";

export const metadata = { title: "Profil" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const user = await requireUser();
  const matches = listUserMatches(user.id);
  const done = matches.filter((m) => m.status === "completed");
  const wins = done.filter((m) => m.winner_id === user.id).length;
  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center gap-5 p-6">
        <Avatar name={user.username} url={user.avatar_url} size={72} />
        <div className="flex-1">
          <h1 className="text-2xl font-black">{user.username}</h1>
          <p className="text-sm text-muted">
            Membre depuis {new Date(user.created_at + "Z").toLocaleDateString("fr-FR")} · {wins} V / {done.length - wins} D · Solde {formatEuros(user.balance_cents)}
          </p>
        </div>
        <form action="/api/auth/logout" method="post">
          <button className="btn-ghost">Déconnexion</button>
        </form>
      </div>
      <h2 className="text-xl font-bold">Mes matchs</h2>
      <div className="space-y-3">
        {matches.length ? matches.map((m) => <MatchCard key={m.id} m={m} />) : <p className="text-muted">Aucun match joué.</p>}
      </div>
    </div>
  );
}
