import { NextRequest, NextResponse } from "next/server";
import { appUrl } from "@/lib/url";
import { setEpic } from "@/lib/epic";
import { readSessionUserId } from "@/lib/session";

export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(new URL(`/profile?${q}`, appUrl(req)));
  const userId = await readSessionUserId();
  if (!userId) return NextResponse.redirect(new URL("/login", appUrl(req)));

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state || state !== req.cookies.get("epic_state")?.value) return back("error=epic_state");

  const basic = Buffer.from(`${process.env.EPIC_CLIENT_ID}:${process.env.EPIC_CLIENT_SECRET}`).toString("base64");
  const tokenRes = await fetch("https://api.epicgames.dev/epic/oauth/v2/token", {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: `${appUrl(req)}/api/auth/epic/callback` }),
  });
  if (!tokenRes.ok) return back("error=epic_token");
  const token = (await tokenRes.json()) as { access_token: string; account_id?: string };

  const infoRes = await fetch("https://api.epicgames.dev/epic/oauth/v2/userInfo", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  if (!infoRes.ok) return back("error=epic_profile");
  const info = (await infoRes.json()) as { sub?: string; preferred_username?: string };
  const name = info.preferred_username;
  if (!name) return back("error=epic_profile");

  setEpic(userId, { epic_id: token.account_id ?? info.sub ?? null, epic_name: name, source: "epic" });
  const res = back("epic=linked");
  res.cookies.delete("epic_state");
  return res;
}
