import { SITE, RAKE_BPS } from "@/lib/config";

export const metadata = { title: "Conditions d'utilisation" };

export default function Terms() {
  return (
    <article className="prose-invert mx-auto max-w-3xl space-y-4 text-sm leading-relaxed text-zinc-300">
      <h1 className="text-3xl font-black text-white">Conditions d&apos;utilisation</h1>
      <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-amber-200">
        Modèle à faire relire et compléter par un avocat avant toute mise en ligne avec de l&apos;argent réel.
      </p>
      <h2 className="text-lg font-bold text-white">1. Éligibilité</h2>
      <p>{SITE.name} est réservé aux personnes âgées de 18 ans ou plus, résidant dans une juridiction où les compétitions de jeux vidéo avec mise sont autorisées.</p>
      <h2 className="text-lg font-bold text-white">2. Fonctionnement des matchs</h2>
      <p>Chaque joueur bloque la même mise. Le vainqueur reçoit la cagnotte, après une commission de {RAKE_BPS / 100} % prélevée par la plateforme. En cas de désaccord sur le résultat, un administrateur tranche sur la base des preuves fournies (captures, replays).</p>
      <h2 className="text-lg font-bold text-white">3. Tricherie</h2>
      <p>Toute triche, collusion, multi-compte ou utilisation de logiciels tiers entraîne la suspension du compte et la confiscation des gains.</p>
      <h2 className="text-lg font-bold text-white">4. Dépôts et retraits</h2>
      <p>Les retraits nécessitent une vérification d&apos;identité. Ils sont traités sous 48 h ouvrées sur le moyen de paiement indiqué.</p>
      <h2 className="text-lg font-bold text-white">5. Marques</h2>
      <p>Fortnite est une marque d&apos;Epic Games, Clash Royale une marque de Supercell. {SITE.name} n&apos;est ni affilié, ni sponsorisé, ni approuvé par ces sociétés.</p>
    </article>
  );
}
