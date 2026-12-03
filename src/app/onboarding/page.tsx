import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { completeOnboarding } from "@/app/actions";
import { Alert, Skeleton } from "@/components/ui";

export const metadata = { title: "Bienvenue" };

export default function Onboarding(props: PageProps<"/onboarding">) {
  return (
    <div className="mx-auto max-w-lg py-10">
      <Suspense fallback={<Skeleton rows={2} />}>
        <Form searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/onboarding">["searchParams"] }) {
  const user = await requireUser();
  const { error } = await searchParams;
  return (
    <form action={completeOnboarding} className="card space-y-5 p-8">
      <h1 className="text-2xl font-black">Bienvenue, {user.username} !</h1>
      <p className="text-sm text-muted">
        Les matchs se jouent avec de l&apos;argent réel. Avant de continuer, nous devons vérifier quelques points.
      </p>
      {typeof error === "string" && <Alert>{error}</Alert>}
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="adult" className="mt-1" />
        <span>Je certifie avoir <strong>18 ans ou plus</strong> et que les jeux d&apos;adresse avec mise sont légaux là où je réside.</span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="terms" className="mt-1" />
        <span>
          J&apos;accepte les <Link href="/terms" className="text-accent-2 underline">conditions d&apos;utilisation</Link> et la
          politique de <Link href="/responsible" className="text-accent-2 underline">jeu responsable</Link>.
        </span>
      </label>
      <button className="btn-primary w-full py-3">Continuer</button>
    </form>
  );
}
