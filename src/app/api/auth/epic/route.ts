import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { appUrl } from "@/lib/url";
import { epicOAuthEnabled } from "@/lib/epic";
import { readSessionUserId } from "@/lib/session";

/** Starts linking an Epic Games account (Epic Account Services OAuth). Requires a logged-in player. */
export async function GET(req: NextRequest) {
  if (!(await readSessionUserId())) return NextResponse.redirect(new URL("/login", appUrl(req)));
  if (!epicOAuthEnabled()) return NextResponse.redirect(new URL("/profile?error=epic_not_configured", appUrl(req)));
  const state = randomBytes(16).toString("hex");
  const params = new URLSearchParams({
    client_id: process.env.EPIC_CLIENT_ID!,
    response_type: "code",
    scope: "basic_profile",
    redirect_uri: `${appUrl(req)}/api/auth/epic/callback`,
    state,
  });
  const res = NextResponse.redirect(`https://www.epicgames.com/id/authorize?${params}`);
  res.cookies.set("epic_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return res;
}
