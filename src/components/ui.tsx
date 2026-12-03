import { GAMES, isGameId } from "@/lib/config";

export function Avatar({ name, url, size = 32 }: { name: string; url?: string | null; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className="rounded-full" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="inline-flex items-center justify-center rounded-full bg-gradient-to-br from-accent to-accent-2 font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function GameBadge({ game, size = "sm" }: { game: string; size?: "sm" | "lg" }) {
  const g = isGameId(game) ? GAMES[game] : null;
  const dim = size === "lg" ? "h-14 w-14 text-lg" : "h-8 w-8 text-[11px]";
  return (
    <span
      title={g?.name ?? game}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-gradient-to-br font-black text-white ${g?.color ?? "from-zinc-600 to-zinc-800"} ${dim}`}
    >
      {g?.short ?? "?"}
    </span>
  );
}

const STATUS: Record<string, [string, string]> = {
  open: ["Ouvert", "bg-accent-2/15 text-accent-2"],
  in_progress: ["En cours", "bg-amber-400/15 text-amber-300"],
  completed: ["Terminé", "bg-win/15 text-win"],
  disputed: ["Litige", "bg-loss/15 text-loss"],
  cancelled: ["Annulé", "bg-zinc-500/15 text-zinc-400"],
  live: ["En direct", "bg-loss/15 text-loss"],
  pending: ["En attente", "bg-amber-400/15 text-amber-300"],
  paid: ["Payé", "bg-win/15 text-win"],
  rejected: ["Refusé", "bg-loss/15 text-loss"],
};

export function StatusPill({ status }: { status: string }) {
  const [label, cls] = STATUS[status] ?? [status, "bg-zinc-500/15 text-zinc-300"];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

export function Alert({ kind = "error", children }: { kind?: "error" | "success" | "info"; children: React.ReactNode }) {
  const cls = {
    error: "border-loss/40 bg-loss/10 text-red-200",
    success: "border-win/40 bg-win/10 text-green-200",
    info: "border-accent/40 bg-accent/10 text-violet-100",
  }[kind];
  return <div className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>{children}</div>;
}

export function PageTitle({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-black tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl bg-panel" />
      ))}
    </div>
  );
}
