import { Suspense } from "react";
import { requirePlayer } from "@/lib/auth";
import { POINTS, arcadeStats, pointsAccount, recentPlays } from "@/lib/points";
import { claimBonusAction, convertPointsAction, playDiceAction, playFlipAction } from "@/app/actions";
import { Alert, PageTitle, Skeleton } from "@/components/ui";

export const metadata = { title: "Arcade" };

const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
const GAME_NAMES: Record<string, string> = { dice: "Dés", flip: "Pile ou face" };

export default function ArcadePage(props: PageProps<"/arcade">) {
  return (
    <>
      <PageTitle title="Arcade" subtitle="Joue avec tes Aykk Points gratuits. 1 000 points = 1 coin." />
      <Suspense fallback={<Skeleton rows={4} />}>
        <Arcade searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Arcade({ searchParams }: { searchParams: PageProps<"/arcade">["searchParams"] }) {
  const user = await requirePlayer();
  const sp = await searchParams;
  const acc = pointsAccount(user.id);
  const stats = arcadeStats(user.id);
  const live = recentPlays(undefined, 12);
  const mine = recentPlays(user.id, 8);
  const today = new Date().toISOString().slice(0, 10);
  const bonusReady = acc.last_bonus_day !== today;
  const progress = Math.min(100, Math.round((acc.balance / POINTS.perCoin) * 100));
  const conversionsLeft = POINTS.maxConversionsPerDay - (acc.convert_day === today ? acc.convert_count : 0);

  return (
    <div className="space-y-6">
      {typeof sp.error === "string" ? <Alert>{sp.error}</Alert> : null}
      {sp.converted ? <Alert kind="success">+1 coin ajouté à ton solde !</Alert> : null}

      <div className="card bg-gradient-to-br from-accent/25 to-accent-2/10 p-6">
        <div className="text-sm text-muted">Salut</div>
        <div className="text-2xl font-black">{user.username}</div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          <Kpi label="Aykk Points" value={fmt(acc.balance)} />
          <Kpi label="Parties jouées" value={fmt(stats.games)} />
          <Kpi label="Parties gagnées" value={fmt(stats.won)} />
        </div>
        <div className="mt-5 flex items-center justify-between text-xs text-muted">
          <span>Vers ton prochain coin</span>
          <span>{fmt(Math.min(acc.balance, POINTS.perCoin))} / {fmt(POINTS.perCoin)}</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-panel-2">
          <div className="h-full rounded-full bg-win" style={{ width: `${progress}%` }} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <form action={claimBonusAction}>
            <button className="btn-primary" disabled={!bonusReady}>
              {bonusReady ? `Bonus du jour : +${POINTS.dailyBonus} points` : "Bonus récupéré, reviens demain"}
            </button>
          </form>
          <form action={convertPointsAction}>
            <button className="btn-win" disabled={acc.balance < POINTS.perCoin || conversionsLeft <= 0}>
              Convertir {fmt(POINTS.perCoin)} points → 1 coin
            </button>
          </form>
          <span className="self-center text-xs text-muted">{conversionsLeft} conversion(s) restante(s) aujourd&apos;hui</span>
        </div>
      </div>

      {live.length ? (
        <div className="card p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold">
            <span className="h-2 w-2 animate-pulse rounded-full bg-win" /> Gains en direct
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {live.map((p) => (
              <div key={p.id} className="min-w-28 rounded-lg border border-line bg-panel-2 p-3 text-center">
                <div className="text-xs text-muted">{GAME_NAMES[p.game] ?? p.game}</div>
                <div className="truncate text-sm font-semibold">{p.username}</div>
                <div className="font-bold text-win">+{fmt(p.payout)} pts</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <form action={playDiceAction} className="card space-y-3 p-6">
          <h2 className="text-lg font-black">🎲 Dés</h2>
          <p className="text-xs text-muted">Choisis ta chance de gagner. Moins de chance = plus gros gain.</p>
          <label className="label">Mise (points)</label>
          <input name="bet" type="number" min={POINTS.minBet} max={POINTS.maxBet} defaultValue={50} className="input" required />
          <label className="label">Chance de gagner (%)</label>
          <input name="chance" type="number" min={2} max={95} defaultValue={50} className="input" required />
          <button className="btn-primary w-full">Lancer</button>
        </form>

        <form action={playFlipAction} className="card space-y-3 p-6">
          <h2 className="text-lg font-black">🪙 Pile ou face</h2>
          <p className="text-xs text-muted">Gagne x1,92 ta mise.</p>
          <label className="label">Mise (points)</label>
          <input name="bet" type="number" min={POINTS.minBet} max={POINTS.maxBet} defaultValue={50} className="input" required />
          <div className="grid grid-cols-2 gap-2">
            <button name="pick" value="pile" className="btn-ghost">Pile</button>
            <button name="pick" value="face" className="btn-ghost">Face</button>
          </div>
        </form>
      </div>

      {mine.length ? (
        <div className="card p-4">
          <h2 className="mb-2 font-bold">Tes dernières parties</h2>
          <ul className="divide-y divide-line text-sm">
            {mine.map((p) => (
              <li key={p.id} className="flex justify-between py-2">
                <span>{GAME_NAMES[p.game] ?? p.game} · <span className="text-muted">{p.detail}</span></span>
                <span className={p.payout > 0 ? "font-bold text-win" : "text-loss"}>
                  {p.payout > 0 ? `+${fmt(p.payout - p.bet)}` : `-${fmt(p.bet)}`} pts
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-xs text-muted">
        Les Aykk Points sont gratuits : ils ne s&apos;achètent pas et ne se retirent pas directement. Bonus de {POINTS.dailyBonus} points par jour.
        Max {POINTS.maxConversionsPerDay} conversions par jour. Un seul compte par personne : les comptes multiples sont bannis.
      </p>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-panel/70 p-3">
      <div className="text-[11px] uppercase tracking-wide text-muted">{label}</div>
      <div className="text-lg font-black tabular-nums">{value}</div>
    </div>
  );
}
