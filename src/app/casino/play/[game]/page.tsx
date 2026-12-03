import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requirePlayer } from "@/lib/auth";
import { PLINKO_MULTS, currentRound, pointsAccount } from "@/lib/points";
import { PageTitle, Skeleton } from "@/components/ui";
import { ARCADE_GAMES } from "../../games";
import { BlackjackGame, DiceGame, FlipGame, HiloGame, MinesGame, PlinkoGame, TowerGame } from "../games";

export default function PlayPage(props: PageProps<"/casino/play/[game]">) {
  return (
    <Suspense fallback={<Skeleton rows={5} />}>
      <Play params={props.params} />
    </Suspense>
  );
}

async function Play({ params }: { params: PageProps<"/casino/play/[game]">["params"] }) {
  const { game } = await params;
  const meta = ARCADE_GAMES.find((g) => g.id === game);
  if (!meta) notFound();
  const user = await requirePlayer();
  const points = pointsAccount(user.id).balance;

  return (
    <>
      <PageTitle title={`${meta.icon} ${meta.name}`} subtitle={meta.tagline}>
        <Link href="/casino" className="btn-ghost">← Casino</Link>
      </PageTitle>
      {game === "dice" ? <DiceGame points={points} /> : null}
      {game === "flip" ? <FlipGame points={points} /> : null}
      {game === "plinko" ? <PlinkoGame points={points} mults={PLINKO_MULTS} /> : null}
      {game === "mines" ? <MinesGame points={points} round={currentRound(user.id, "mines")} /> : null}
      {game === "tower" ? <TowerGame points={points} round={currentRound(user.id, "tower")} /> : null}
      {game === "blackjack" ? <BlackjackGame points={points} round={currentRound(user.id, "blackjack")} /> : null}
      {game === "hilo" ? <HiloGame points={points} round={currentRound(user.id, "hilo")} /> : null}
    </>
  );
}
