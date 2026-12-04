import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { listUserMatches } from "@/lib/matches";
import { formatCoins } from "@/lib/config";
import { MatchCard } from "@/components/match-card";
import { Alert, Avatar, Skeleton } from "@/components/ui";
import { epicOAuthEnabled, getEpic } from "@/lib/epic";
import { setEpicManualAction, unlinkEpicAction } from "@/app/actions";
import { SITE } from "@/lib/config";

export const metadata = { title: "Profil" };

export default function ProfilePage(props: PageProps<"/profile">) {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <Profile searchParams={props.searchParams} />
    </Suspense>
  );
}

const EPIC_ERRORS: Record<string, string> = {
  epic_not_configured: "La connexion Epic Games directe n'est pas encore activée sur le site.",
  epic_state: "Lien Epic expiré, réessaie.",
  epic_token: "Epic Games a refusé la connexion, réessaie.",
  epic_profile: "Impossible de lire ton profil Epic Games.",
};

async function Profile({ searchParams }: { searchParams: PageProps<"/profile">["searchParams"] }) {
  const user = await requireUser();
  const sp = await searchParams;
  const epic = getEpic(user.id);
  const error = typeof sp.error === "string" ? (EPIC_ERRORS[sp.error] ?? sp.error) : null;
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
            Membre depuis {new Date(user.created_at + "Z").toLocaleDateString("fr-FR")} · {wins} V / {done.length - wins} D · Solde {formatCoins(user.balance_cents)}
          </p>
        </div>
        <form action="/api/auth/logout" method="post">
          <button className="btn-ghost">Déconnexion</button>
        </form>
      </div>
      {error ? <Alert>{error}</Alert> : null}
      {sp.epic ? <Alert kind="success">Compte Epic Games lié !</Alert> : null}

      <div className="card space-y-3 p-6">
        <h2 className="text-lg font-bold">🎮 Compte Epic Games</h2>
        {epic ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-lg bg-panel-2 px-3 py-2 font-mono font-bold">{epic.epic_name}</span>
            <span className={`text-xs ${epic.source === "manual" ? "text-amber-300" : "text-win"}`}>
              {epic.source === "manual" ? "Non vérifié (saisi à la main)" : epic.source === "discord" ? "✔ Vérifié via Discord" : "✔ Vérifié via Epic Games"}
            </span>
            <form action={unlinkEpicAction}><button className="text-xs text-loss hover:underline">Délier</button></form>
          </div>
        ) : (
          <p className="text-sm text-muted">Lie ton compte Epic pour que tes adversaires puissent t&apos;ajouter en ami sur Fortnite.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {epicOAuthEnabled() ? <a href="/api/auth/epic" className="btn-primary">Lier avec Epic Games</a> : null}
          <a href="/api/auth/discord" className="btn-ghost">Synchroniser via Discord</a>
        </div>
        <p className="text-xs text-muted">
          Via Discord : dans Discord, va dans Paramètres → Connexions → Epic Games, puis clique « Synchroniser via Discord ».
          {SITE.discordInvite ? <> Besoin d&apos;aide ? <a href={SITE.discordInvite} className="text-accent-2 underline">Rejoins notre Discord</a>.</> : null}
        </p>
        {!epic || epic.source === "manual" ? (
          <form action={setEpicManualAction} className="flex gap-2">
            <input name="epic" placeholder="Ou tape ton pseudo Epic" defaultValue={epic?.epic_name ?? ""} className="input max-w-xs" />
            <button className="btn-ghost">Enregistrer</button>
          </form>
        ) : null}
      </div>

      <h2 className="text-xl font-bold">Mes matchs</h2>
      <div className="space-y-3">
        {matches.length ? matches.map((m) => <MatchCard key={m.id} m={m} />) : <p className="text-muted">Aucun match joué.</p>}
      </div>
    </div>
  );
}
