import "server-only";
import { db } from "./db";
import { UserError } from "./ledger";

export type EpicLink = { epic_id: string | null; epic_name: string; source: "discord" | "epic" | "manual" };

export function getEpic(userId: string): EpicLink | null {
  return (db.prepare("SELECT epic_id, epic_name, source FROM epic_links WHERE user_id = ?").get(userId) as EpicLink | undefined) ?? null;
}

/** A verified link (Discord or Epic OAuth) always wins over a typed name. */
export function setEpic(userId: string, link: EpicLink) {
  if (link.source === "manual") {
    const name = link.epic_name.trim();
    if (name.length < 3 || name.length > 32) throw new UserError("Pseudo Epic entre 3 et 32 caractères.");
    const cur = getEpic(userId);
    if (cur && cur.source !== "manual") throw new UserError("Ton compte Epic est déjà vérifié. Délie-le d'abord.");
    link = { ...link, epic_name: name };
  }
  db.prepare(
    `INSERT INTO epic_links (user_id, epic_id, epic_name, source) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET epic_id = excluded.epic_id, epic_name = excluded.epic_name, source = excluded.source, linked_at = datetime('now')`,
  ).run(userId, link.epic_id, link.epic_name, link.source);
}

export function unlinkEpic(userId: string) {
  db.prepare("DELETE FROM epic_links WHERE user_id = ?").run(userId);
}

export const epicOAuthEnabled = () => Boolean(process.env.EPIC_CLIENT_ID && process.env.EPIC_CLIENT_SECRET);

/** Reads the Epic Games account the player connected in their Discord settings. */
export async function syncEpicFromDiscord(userId: string, discordToken: string) {
  const res = await fetch("https://discord.com/api/users/@me/connections", {
    headers: { Authorization: `Bearer ${discordToken}` },
  });
  if (!res.ok) return;
  const conns = (await res.json()) as { type: string; id: string; name: string; verified?: boolean }[];
  const epic = conns.find((c) => c.type === "epicgames");
  if (epic) setEpic(userId, { epic_id: epic.id, epic_name: epic.name, source: "discord" });
}
