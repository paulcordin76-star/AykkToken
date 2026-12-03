import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { SITE, formatCoins } from "@/lib/config";
import { Avatar } from "./ui";
import { pointsAccount } from "@/lib/points";

const NAV = [
  { href: "/matches", label: "Matchs" },
  { href: "/tournaments", label: "Tournois" },
  { href: "/arcade", label: "Arcade" },
  { href: "/leaderboard", label: "Classement" },
  { href: "/wallet", label: "Portefeuille" },
];

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4">
        <Link href="/" className="text-xl font-black tracking-tight">
          <span className="bg-gradient-to-r from-accent to-accent-2 bg-clip-text text-transparent">{SITE.name}</span>
        </Link>
        <nav className="hidden gap-1 md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-panel-2 hover:text-white">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto">
          <Suspense fallback={<div className="h-9 w-32 animate-pulse rounded-lg bg-panel-2" />}>
            <UserArea />
          </Suspense>
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-panel-2">
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

async function UserArea() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link href="/login" className="btn-primary">
        Connexion
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-3">
      {user.is_admin ? (
        <Link href="/admin" className="text-xs font-semibold text-amber-300 hover:underline">
          Admin
        </Link>
      ) : null}
      <Link href="/wallet" className="rounded-lg border border-line bg-panel-2 px-3 py-1.5 text-sm font-semibold tabular-nums hover:border-accent">
        {formatCoins(user.balance_cents)}
      </Link>
      <Link href="/arcade" className="rounded-lg border border-line bg-panel-2 px-3 py-1.5 text-sm font-semibold tabular-nums text-amber-300 hover:border-amber-300">
        {new Intl.NumberFormat("fr-FR").format(pointsAccount(user.id).balance)} pts
      </Link>
      <Link href="/profile" className="flex items-center gap-2">
        <Avatar name={user.username} url={user.avatar_url} />
        <span className="hidden text-sm font-medium sm:inline">{user.username}</span>
      </Link>
    </div>
  );
}
