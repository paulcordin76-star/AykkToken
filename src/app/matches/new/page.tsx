import { Suspense } from "react";
import { requirePlayer } from "@/lib/auth";
import { createMatchAction } from "@/app/actions";
import { ENTRY_PRESETS_CENTS, GAMES, RAKE_BPS, formatEuros, type GameId } from "@/lib/config";
import { Alert, PageTitle, Skeleton } from "@/components/ui";
import { NewMatchFields } from "./fields";

export const metadata = { title: "Créer un match" };

export default function NewMatch(props: PageProps<"/matches/new">) {
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Créer un match" subtitle={`Le gagnant remporte la cagnotte moins ${RAKE_BPS / 100} % de commission.`} />
      <Suspense fallback={<Skeleton rows={4} />}>
        <Form searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/matches/new">["searchParams"] }) {
  const user = await requirePlayer();
  const { error } = await searchParams;
  const games = (Object.keys(GAMES) as GameId[]).map((id) => ({ id, ...GAMES[id] }));
  return (
    <form action={createMatchAction} className="card space-y-5 p-6">
      {typeof error === "string" && <Alert>{error}</Alert>}
      <NewMatchFields games={games} entries={ENTRY_PRESETS_CENTS} balanceCents={user.balance_cents} rakeBps={RAKE_BPS} />
      <p className="text-xs text-muted">Solde disponible : {formatEuros(user.balance_cents)}. La mise est bloquée jusqu&apos;à la fin du match.</p>
      <button className="btn-primary w-full py-3">Créer et bloquer la mise</button>
    </form>
  );
}
