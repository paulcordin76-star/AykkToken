import "server-only";
import { db } from "./db";

export function platformStats() {
  const row = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM matches WHERE status = 'completed') AS matches_played,
         (SELECT COUNT(*) FROM matches WHERE status IN ('open', 'in_progress')) AS active_matches,
         (SELECT COALESCE(SUM(amount_cents), 0) FROM ledger WHERE kind IN ('match_win', 'tournament_prize')) AS total_won_cents,
         (SELECT COUNT(*) FROM users WHERE id <> 'house') AS players`,
    )
    .get() as { matches_played: number; active_matches: number; total_won_cents: number; players: number };
  return row;
}

export type LeaderRow = {
  id: string;
  username: string;
  avatar_url: string | null;
  wins: number;
  losses: number;
  earnings_cents: number;
};

/** Ranking by money won (match payouts + tournament prizes), optionally over the last N days. */
export function leaderboard(days?: number, limit = 50): LeaderRow[] {
  const since = days ? `datetime('now', '-${Math.floor(days)} days')` : "'0000-01-01'";
  return db
    .prepare(
      `SELECT u.id, u.username, u.avatar_url,
         (SELECT COUNT(*) FROM matches m WHERE m.winner_id = u.id AND m.updated_at >= ${since}) AS wins,
         (SELECT COUNT(*) FROM matches m WHERE m.status = 'completed' AND m.winner_id <> u.id
            AND (m.creator_id = u.id OR m.opponent_id = u.id) AND m.updated_at >= ${since}) AS losses,
         (SELECT COALESCE(SUM(l.amount_cents), 0) FROM ledger l WHERE l.user_id = u.id
            AND l.kind IN ('match_win', 'tournament_prize') AND l.created_at >= ${since}) AS earnings_cents
       FROM users u
       WHERE u.id <> 'house' AND u.is_banned = 0
       ORDER BY earnings_cents DESC, wins DESC
       LIMIT ?`,
    )
    .all(limit) as LeaderRow[];
}
