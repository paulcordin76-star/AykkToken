import { Suspense } from "react";
import { requirePlayer } from "@/lib/auth";
import { formatCoins } from "@/lib/config";
import { POINTS } from "@/lib/points";
import { VIP, vipUntil } from "@/lib/social";
import { buyVipAction } from "@/app/actions";
import { Alert, PageTitle, Skeleton } from "@/components/ui";

export const metadata = { title: "VIP" };

export default function VipPage(props: PageProps<"/vip">) {
  return (
    <>
      <PageTitle title="👑 VIP" subtitle={`${formatCoins(VIP.priceCents)} pour ${VIP.days} jours.`} />
      <Suspense fallback={<Skeleton rows={3} />}>
        <Vip searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Vip({ searchParams }: { searchParams: PageProps<"/vip">["searchParams"] }) {
  const user = await requirePlayer();
  const sp = await searchParams;
  const until = vipUntil(user.id);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      {typeof sp.error === "string" ? <Alert>{sp.error}</Alert> : null}
      {sp.bought ? <Alert kind="success">Bienvenue chez les VIP !</Alert> : null}
      <div className="card space-y-4 bg-gradient-to-br from-amber-400/20 to-amber-700/10 p-8 text-center">
        <div className="text-6xl">👑</div>
        <div className="text-3xl font-black text-amber-300">{formatCoins(VIP.priceCents)}</div>
        <div className="text-sm text-muted">pour {VIP.days} jours</div>
        <ul className="space-y-1 text-left text-sm">
          <li>✅ Badge VIP doré à côté de ton pseudo</li>
          <li>✅ Bonus casino quotidien doublé : {POINTS.dailyBonus * 2} points au lieu de {POINTS.dailyBonus}</li>
        </ul>
        {until ? (
          <p className="text-sm text-win">Tu es VIP jusqu&apos;au {new Date(until.replace(" ", "T") + "Z").toLocaleDateString("fr-FR")}.</p>
        ) : null}
        <form action={buyVipAction}>
          <button className="btn-primary w-full">{until ? `Prolonger de ${VIP.days} jours` : "Devenir VIP"}</button>
        </form>
        <p className="text-[11px] text-muted">Payé avec ton solde de coins ({formatCoins(user.balance_cents)}).</p>
      </div>
    </div>
  );
}
