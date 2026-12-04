import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { appUrl } from "@/lib/url";

export async function GET(req: NextRequest) {
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(new URL("/login?error=discord_not_configured", appUrl(req)));
  }
  const state = randomBytes(16).toString("hex");
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    scope: "identify connections",
    redirect_uri: `${appUrl(req)}/api/auth/discord/callback`,
    state,
    prompt: "none",
  });
  const res = NextResponse.redirect(`https://discord.com/oauth2/authorize?${params}`);
  res.cookies.set("oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
