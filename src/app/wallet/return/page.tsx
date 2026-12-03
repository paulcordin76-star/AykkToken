import Link from "next/link";
import { Suspense } from "react";
import { requirePlayer } from "@/lib/auth";
import { confirmStripeSession } from "@/lib/wallet";
import { Alert, Skeleton } from "@/components/ui";

export default function DepositReturn(props: PageProps<"/wallet/return">) {
  return (
    <div className="mx-auto max-w-md py-10">
      <Suspense fallback={<Skeleton rows={1} />}>
        <Confirm searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Confirm({ searchParams }: { searchParams: PageProps<"/wallet/return">["searchParams"] }) {
  const user = await requirePlayer();
  const { session_id } = await searchParams;
  if (typeof session_id !== "string") return <Alert>Session de paiement manquante.</Alert>;
  const status = await confirmStripeSession(session_id, user.id);
  return (
    <div className="space-y-4">
      {status === "paid" ? (
        <Alert kind="success">Paiement reçu, ton solde a été crédité.</Alert>
      ) : (
        <Alert kind="info">Paiement en cours de confirmation. Ton solde sera crédité automatiquement.</Alert>
      )}
      <Link href="/wallet" className="btn-primary w-full">Retour au portefeuille</Link>
    </div>
  );
}
