import Link from "next/link";
import type { Match } from "@/lib/matches";
import { GAMES, formatCoins, isGameId, potAfterRake } from "@/lib/config";
import { Avatar, GameBadge, StatusPill } from "./ui";

export function MatchCard({ m }: { m: Match }) {
  const { payout } = potAfterRake(m.entry_cents);
  return (
    <Link
      href={`/matches/${m.id}`}
      className="card flex items-center gap-4 p-4 transition hover:border-accent/60 hover:bg-panel-2"
    >
      <GameBadge game={m.game} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold">{m.mode}</span>
          <StatusPill status={m.status} />
        </div>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          <Avatar name={m.creator_name} url={m.creator_avatar} size={16} />
          <span className="truncate">{m.creator_name}</span>
          <span>·</span>
          <span>{isGameId(m.game) ? GAMES[m.game].name : m.game}</span>
          <span>·</span>
          <span>{m.region}</span>
        </div>
      </div>
      <div className="text-right">
        <div className="text-xs text-muted">Mise</div>
        <div className="font-bold tabular-nums">{formatCoins(m.entry_cents)}</div>
      </div>
      <div className="hidden text-right sm:block">
        <div className="text-xs text-muted">À gagner</div>
        <div className="font-bold tabular-nums text-win">{formatCoins(payout)}</div>
      </div>
    </Link>
  );
}
