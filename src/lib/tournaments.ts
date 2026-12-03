import "server-only";
import { db, newId, tx } from "./db";
import { applyLedger, UserError } from "./ledger";
import { isGameId } from "./config";

/** Free-to-enter tournaments. The prize is paid by the platform. */

export type Tournament = {
  id: string;
  game: string;
  name: string;
  prize_cents: number;
  max_players: number;
  starts_at: string;
  status: "open" | "live" | "completed";
  winner_id: string | null;
  winner_name: string | null;
  players: number;
};

const SELECT = `
  SELECT t.*, w.username AS winner_name,
         (SELECT COUNT(*) FROM tournament_players p WHERE p.tournament_id = t.id) AS players
  FROM tournaments t LEFT JOIN users w ON w.id = t.winner_id`;

export function listTournaments(): Tournament[] {
  return db
    .prepare(
      `${SELECT} ORDER BY CASE t.status WHEN 'live' THEN 0 WHEN 'open' THEN 1 ELSE 2 END, t.starts_at ASC LIMIT 50`,
    )
    .all() as Tournament[];
}

export function getTournament(id: string): Tournament | null {
  return (db.prepare(`${SELECT} WHERE t.id = ?`).get(id) as Tournament | undefined) ?? null;
}

export function tournamentPlayers(id: string): { id: string; username: string; avatar_url: string | null }[] {
  return db
    .prepare(
      `SELECT u.id, u.username, u.avatar_url FROM tournament_players p JOIN users u ON u.id = p.user_id
       WHERE p.tournament_id = ? ORDER BY p.joined_at ASC`,
    )
    .all(id) as { id: string; username: string; avatar_url: string | null }[];
}

export function isRegistered(tournamentId: string, userId: string): boolean {
  return Boolean(
    db.prepare("SELECT 1 FROM tournament_players WHERE tournament_id = ? AND user_id = ?").get(tournamentId, userId),
  );
}

export function createTournament(input: {
  game: string;
  name: string;
  prizeCents: number;
  maxPlayers: number;
  startsAt: string;
}): string {
  if (!isGameId(input.game)) throw new UserError("Jeu inconnu.");
  if (!input.name.trim()) throw new UserError("Nom requis.");
  if (!Number.isInteger(input.prizeCents) || input.prizeCents < 0) throw new UserError("Prix invalide.");
  if (!Number.isInteger(input.maxPlayers) || input.maxPlayers < 2 || input.maxPlayers > 1024) {
    throw new UserError("Nombre de joueurs invalide.");
  }
  const id = newId("t");
  db.prepare(
    "INSERT INTO tournaments (id, game, name, prize_cents, max_players, starts_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(id, input.game, input.name.trim(), input.prizeCents, input.maxPlayers, input.startsAt);
  return id;
}

export function registerForTournament(tournamentId: string, userId: string): void {
  tx(() => {
    const t = getTournament(tournamentId);
    if (!t) throw new UserError("Tournoi introuvable.");
    if (t.status !== "open") throw new UserError("Les inscriptions sont fermées.");
    if (t.players >= t.max_players) throw new UserError("Le tournoi est complet.");
    db.prepare("INSERT OR IGNORE INTO tournament_players (tournament_id, user_id) VALUES (?, ?)").run(
      tournamentId,
      userId,
    );
  });
}

export function leaveTournament(tournamentId: string, userId: string): void {
  const t = getTournament(tournamentId);
  if (!t || t.status !== "open") throw new UserError("Tu ne peux plus te désinscrire.");
  db.prepare("DELETE FROM tournament_players WHERE tournament_id = ? AND user_id = ?").run(tournamentId, userId);
}

export function setTournamentLive(tournamentId: string): void {
  db.prepare("UPDATE tournaments SET status = 'live' WHERE id = ? AND status = 'open'").run(tournamentId);
}

export function awardTournament(tournamentId: string, winnerId: string): void {
  tx(() => {
    const t = getTournament(tournamentId);
    if (!t) throw new UserError("Tournoi introuvable.");
    if (t.status === "completed") throw new UserError("Tournoi déjà terminé.");
    if (!isRegistered(tournamentId, winnerId)) throw new UserError("Ce joueur n'est pas inscrit.");
    db.prepare("UPDATE tournaments SET status = 'completed', winner_id = ? WHERE id = ?").run(winnerId, tournamentId);
    if (t.prize_cents > 0) applyLedger(winnerId, t.prize_cents, "tournament_prize", tournamentId, t.name);
  });
}
