import "server-only";
import { redirect } from "next/navigation";
import { db, newId } from "./db";
import { readSessionUserId } from "./session";

export type User = {
  id: string;
  discord_id: string | null;
  username: string;
  avatar_url: string | null;
  balance_cents: number;
  is_admin: number;
  is_banned: number;
  age_confirmed_at: string | null;
  kyc_status: string;
  created_at: string;
};

export function getUserById(id: string): User | null {
  return (db.prepare("SELECT * FROM users WHERE id = ?").get(id) as User | undefined) ?? null;
}

/** Current user, or null. Reads cookies, so callers must sit behind <Suspense>. */
export async function getCurrentUser(): Promise<User | null> {
  const uid = await readSessionUserId();
  if (!uid || uid === "house") return null;
  const user = getUserById(uid);
  if (!user || user.is_banned) return null;
  return user;
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Logged in AND has confirmed 18+ / accepted the terms. Required for anything involving money. */
export async function requirePlayer(): Promise<User> {
  const user = await requireUser();
  if (!user.age_confirmed_at) redirect("/onboarding");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (!user.is_admin) redirect("/");
  return user;
}

function adminDiscordIds(): Set<string> {
  return new Set(
    (process.env.ADMIN_DISCORD_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/** Creates or updates a user from a Discord profile. Returns the user id. */
export function upsertDiscordUser(profile: {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
}): string {
  const avatar = profile.avatar
    ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png?size=128`
    : null;
  const name = profile.global_name || profile.username;
  const isAdmin = adminDiscordIds().has(profile.id) ? 1 : 0;
  const existing = db.prepare("SELECT id FROM users WHERE discord_id = ?").get(profile.id) as
    | { id: string }
    | undefined;
  if (existing) {
    db.prepare(
      "UPDATE users SET username = ?, avatar_url = ?, is_admin = MAX(is_admin, ?) WHERE id = ?",
    ).run(name, avatar, isAdmin, existing.id);
    return existing.id;
  }
  const id = newId("usr");
  db.prepare("INSERT INTO users (id, discord_id, username, avatar_url, is_admin) VALUES (?, ?, ?, ?, ?)").run(
    id,
    profile.id,
    name,
    avatar,
    isAdmin,
  );
  return id;
}

/** Development-only login, used when Discord isn't configured yet. */
export function upsertDevUser(username: string, admin: boolean): string {
  const id = upsertDiscordUser({ id: `dev-${username.toLowerCase()}`, username });
  if (admin) db.prepare("UPDATE users SET is_admin = 1 WHERE id = ?").run(id);
  return id;
}
