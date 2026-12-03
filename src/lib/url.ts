import type { NextRequest } from "next/server";

/** Public base URL of the site, e.g. https://arena.gg. Falls back to the request origin. */
export function appUrl(req?: NextRequest): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (req) return req.nextUrl.origin;
  return "http://localhost:3000";
}

export function devLoginEnabled(): boolean {
  // Never available in production: anyone could log in as anyone.
  return process.env.NODE_ENV !== "production";
}
