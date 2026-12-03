/** Central settings. Change the brand name and rules here. */

export const SITE = {
  name: "AykkToken",
  tagline: "Joue. Gagne. Encaisse.",
  discordInvite: process.env.NEXT_PUBLIC_DISCORD_INVITE ?? "",
};

/** Commission taken by the platform on each match pot, in basis points (1000 = 10%). */
export const RAKE_BPS = 1000;

export const LIMITS = {
  minEntryCents: 100, // 1 €
  maxEntryCents: 10_000, // 100 €
  minDepositCents: 500, // 5 €
  maxDepositCents: 50_000, // 500 €
  minWithdrawalCents: 1_000, // 10 €
};

export const ENTRY_PRESETS_CENTS = [100, 200, 500, 1000, 2000, 5000];
export const DEPOSIT_PRESETS_CENTS = [500, 1000, 2500, 5000, 10000];

export type GameId = "fortnite" | "clash-royale";

export const GAMES: Record<
  GameId,
  { name: string; short: string; color: string; modes: string[]; regions: string[] }
> = {
  fortnite: {
    name: "Fortnite",
    short: "FN",
    color: "from-violet-500 to-fuchsia-500",
    modes: ["Box Fight 1v1", "Zone Wars 1v1", "Realistic 1v1", "Build Fight 2v2"],
    regions: ["EU", "NA-East", "NA-West"],
  },
  "clash-royale": {
    name: "Clash Royale",
    short: "CR",
    color: "from-sky-500 to-amber-400",
    modes: ["Classic 1v1", "Triple Elixir 1v1", "Draft 1v1"],
    regions: ["Global"],
  },
};

export function isGameId(v: string): v is GameId {
  return v in GAMES;
}

/** 1 coin = 1 €. Balances stay stored in cents (100 = 1 coin). */
export function formatCoins(cents: number): string {
  const n = cents / 100;
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n)} ${Math.abs(n) <= 1 ? "coin" : "coins"}`;
}

/** Real-money value, shown only where money enters or leaves (wallet). */
export function formatEuros(cents: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
}

export function potAfterRake(entryCents: number): { pot: number; rake: number; payout: number } {
  const pot = entryCents * 2;
  const rake = Math.round((pot * RAKE_BPS) / 10_000);
  return { pot, rake, payout: pot - rake };
}
