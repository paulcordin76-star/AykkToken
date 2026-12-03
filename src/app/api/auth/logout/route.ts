import { NextRequest, NextResponse } from "next/server";
import { appUrl } from "@/lib/url";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(req: NextRequest) {
  const res = NextResponse.redirect(new URL("/", appUrl(req)), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
