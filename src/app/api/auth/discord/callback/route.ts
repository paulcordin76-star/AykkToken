import { NextRequest, NextResponse } from "next/server";
import { upsertDiscordUser, getUserById } from "@/lib/auth";
import { encodeSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { appUrl } from "@/lib/url";
import { syncEpicFromDiscord } from "@/lib/epic";

export async function GET(req: NextRequest) {
  const fail = (code: string) => NextResponse.redirect(new URL(`/login?error=${code}`, appUrl(req)));

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state || state !== req.cookies.get("oauth_state")?.value) return fail("state");

  const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID ?? "",
      client_secret: process.env.DISCORD_CLIENT_SECRET ?? "",
      grant_type: "authorization_code",
      code,
      redirect_uri: `${appUrl(req)}/api/auth/discord/callback`,
    }),
  });
  if (!tokenRes.ok) return fail("token");
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const meRes = await fetch("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!meRes.ok) return fail("profile");
  const profile = (await meRes.json()) as {
    id: string;
    username: string;
    global_name?: string | null;
    avatar?: string | null;
  };

  const userId = upsertDiscordUser(profile);
  const user = getUserById(userId);
  if (!user || user.is_banned) return fail("banned");
  await syncEpicFromDiscord(userId, access_token).catch(() => {}); // optional: never block login

  const res = NextResponse.redirect(new URL(user.age_confirmed_at ? "/" : "/onboarding", appUrl(req)));
  res.cookies.set(SESSION_COOKIE, encodeSession(userId), sessionCookieOptions);
  res.cookies.delete("oauth_state");
  return res;
}
