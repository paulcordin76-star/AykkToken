import { Suspense } from "react";
import { Alert } from "@/components/ui";
import { SITE } from "@/lib/config";
import { devLoginEnabled } from "@/lib/url";

export const metadata = { title: "Connexion" };

const ERRORS: Record<string, string> = {
  discord_not_configured: "La connexion Discord n'est pas encore configurée (DISCORD_CLIENT_ID manquant).",
  state: "La connexion a expiré, réessaie.",
  token: "Discord a refusé la connexion.",
  profile: "Impossible de lire ton profil Discord.",
  banned: "Ce compte est suspendu.",
  username: "Pseudo invalide (2 à 24 caractères, lettres, chiffres, - et _).",
};

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="mx-auto max-w-md space-y-6 py-10">
      <div className="text-center">
        <h1 className="text-3xl font-black">Connexion à {SITE.name}</h1>
        <p className="mt-2 text-muted">Connecte-toi avec ton compte Discord pour jouer.</p>
      </div>
      <Suspense>
        <LoginError searchParams={props.searchParams} />
      </Suspense>
      <a href="/api/auth/discord" className="btn w-full bg-[#5865F2] py-3 text-base text-white hover:brightness-110">
        Continuer avec Discord
      </a>
      {devLoginEnabled() && (
        <form action="/api/auth/dev" method="post" className="card space-y-3 p-5">
          <p className="text-sm font-semibold text-amber-300">Connexion de test (développement uniquement)</p>
          <input name="username" placeholder="Pseudo" className="input" required />
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" name="admin" /> Compte administrateur
          </label>
          <button className="btn-ghost w-full">Se connecter</button>
        </form>
      )}
    </div>
  );
}

async function LoginError({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error } = await searchParams;
  if (typeof error !== "string") return null;
  return <Alert>{ERRORS[error] ?? "Erreur de connexion."}</Alert>;
}
