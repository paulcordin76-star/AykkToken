import { NextRequest, NextResponse } from "next/server";
import { upsertDevUser, getUserById } from "@/lib/auth";
import { encodeSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { appUrl, devLoginEnabled } from "@/lib/url";

/** Local testing only: log in as any username without Discord. Disabled in production. */
export async function POST(req: NextRequest) {
  if (!devLoginEnabled()) return new NextResponse("Not found", { status: 404 });
  const form = await req.formData();
  const username = String(form.get("username") ?? "").trim().slice(0, 24);
  if (!/^[\w-]{2,24}$/.test(username)) {
    return NextResponse.redirect(new URL("/login?error=username", appUrl(req)), 303);
  }
  const id = upsertDevUser(username, form.get("admin") === "on");
  const user = getUserById(id)!;
  const res = NextResponse.redirect(new URL(user.age_confirmed_at ? "/" : "/onboarding", appUrl(req)), 303);
  res.cookies.set(SESSION_COOKIE, encodeSession(id), sessionCookieOptions);
  return res;
}
