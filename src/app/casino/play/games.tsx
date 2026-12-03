"use client";

import { useRef, useState, useTransition } from "react";
import { arcadeAction, type Op } from "./actions";
import type { RoundView } from "@/lib/points";

const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function useArcade(initialPoints: number) {
  const [points, setPoints] = useState(initialPoints);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  async function call<T>(op: Op): Promise<T | null> {
    setError(null);
    const res = await arcadeAction(op);
    if (!res.ok) {
      setError(res.error);
      setPoints(res.points);
      return null;
    }
    setPoints(res.points);
    return res.result as T;
  }
  return { points, setPoints, error, busy, start, call };
}

function Shell({ points, error, children, aside }: { points: number; error: string | null; children: React.ReactNode; aside: React.ReactNode }) {
  return (
    <div className="grid gap-4 md:grid-cols-[280px_1fr]">
      <div className="card space-y-3 p-5">
        <div className="rounded-lg bg-panel-2 p-3">
          <div className="text-[11px] uppercase tracking-wide text-muted">Tes points</div>
          <div className="text-2xl font-black tabular-nums">{fmt(points)}</div>
        </div>
        {aside}
        {error ? <p className="rounded-lg bg-loss/15 p-2 text-sm text-loss">{error}</p> : null}
      </div>
      <div className="card relative flex min-h-[420px] items-center justify-center overflow-hidden p-6">{children}</div>
    </div>
  );
}

function BetInput({ bet, setBet, disabled }: { bet: number; setBet: (n: number) => void; disabled?: boolean }) {
  return (
    <div>
      <label className="label">Mise (points)</label>
      <div className="flex gap-1">
        <input type="number" value={bet} min={10} max={1000} disabled={disabled} onChange={(e) => setBet(Number(e.target.value))} className="input" />
        <button type="button" disabled={disabled} onClick={() => setBet(Math.max(10, Math.floor(bet / 2)))} className="btn-ghost px-2">½</button>
        <button type="button" disabled={disabled} onClick={() => setBet(Math.min(1000, bet * 2))} className="btn-ghost px-2">2×</button>
      </div>
    </div>
  );
}

function ResultBanner({ text, win }: { text: string; win: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-4 z-10 flex justify-center">
      <div className={`pop rounded-full px-5 py-2 text-lg font-black ${win ? "bg-win text-black" : "bg-loss text-white"}`}>{text}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ dice */

export function DiceGame({ points: p0 }: { points: number }) {
  const a = useArcade(p0);
  const [bet, setBet] = useState(50);
  const [chance, setChance] = useState(50);
  const [roll, setRoll] = useState<number | null>(null);
  const [res, setRes] = useState<{ win: boolean; payout: number } | null>(null);
  const mult = Math.floor((96 / chance) * 100) / 100;

  const play = () =>
    a.start(async () => {
      setRes(null);
      const spin = setInterval(() => setRoll(Math.random() * 100), 50);
      const r = await a.call<{ roll: number; win: boolean; payout: number }>({ op: "dice", bet, chance });
      await sleep(500);
      clearInterval(spin);
      if (r) { setRoll(r.roll); setRes(r); } else setRoll(null);
    });

  return (
    <Shell
      points={a.points}
      error={a.error}
      aside={
        <>
          <BetInput bet={bet} setBet={setBet} disabled={a.busy} />
          <div>
            <label className="label">Chance de gagner : {chance} % (x{mult})</label>
            <input type="range" min={2} max={95} value={chance} disabled={a.busy} onChange={(e) => setChance(Number(e.target.value))} className="w-full accent-[var(--color-accent)]" />
          </div>
          <button onClick={play} disabled={a.busy} className="btn-primary w-full">Lancer</button>
        </>
      }
    >
      {res ? <ResultBanner win={res.win} text={res.win ? `+${fmt(res.payout)} pts` : "Perdu"} /> : null}
      <div className="w-full max-w-lg text-center">
        <div className={`text-7xl font-black tabular-nums ${res ? (res.win ? "text-win" : "text-loss") : ""}`}>{roll === null ? "—" : roll.toFixed(2)}</div>
        <div className="relative mt-8 h-4 rounded-full bg-loss/40">
          <div className="absolute inset-y-0 left-0 rounded-full bg-win/70" style={{ width: `${chance}%` }} />
          {roll !== null ? <div className="absolute -top-2 h-8 w-1.5 rounded bg-white transition-all duration-100" style={{ left: `calc(${roll}% - 3px)` }} /> : null}
        </div>
        <p className="mt-3 text-sm text-muted">Gagné si le tirage est sous {chance}</p>
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------ flip */

export function FlipGame({ points: p0 }: { points: number }) {
  const a = useArcade(p0);
  const [bet, setBet] = useState(50);
  const [side, setSide] = useState<"pile" | "face">("pile");
  const [spinning, setSpinning] = useState(false);
  const [res, setRes] = useState<{ win: boolean; payout: number } | null>(null);

  const play = (pick: "pile" | "face") =>
    a.start(async () => {
      setRes(null);
      setSpinning(true);
      const r = await a.call<{ side: "pile" | "face"; win: boolean; payout: number }>({ op: "flip", bet, pick });
      await sleep(900);
      setSpinning(false);
      if (r) { setSide(r.side); setRes(r); }
    });

  return (
    <Shell
      points={a.points}
      error={a.error}
      aside={
        <>
          <BetInput bet={bet} setBet={setBet} disabled={a.busy} />
          <p className="text-xs text-muted">Gain : x1,92</p>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => play("pile")} disabled={a.busy} className="btn-primary">Pile</button>
            <button onClick={() => play("face")} disabled={a.busy} className="btn-primary">Face</button>
          </div>
        </>
      }
    >
      {res ? <ResultBanner win={res.win} text={res.win ? `+${fmt(res.payout)} pts` : "Perdu"} /> : null}
      <div className={`flex h-44 w-44 items-center justify-center rounded-full border-8 border-amber-300 bg-gradient-to-br from-amber-300 to-amber-600 text-3xl font-black text-black shadow-2xl ${spinning ? "coin-spin" : ""}`}>
        {spinning ? "?" : side === "pile" ? "PILE" : "FACE"}
      </div>
    </Shell>
  );
}

/* ---------------------------------------------------------------- plinko */

export function PlinkoGame({ points: p0, mults }: { points: number; mults: number[] }) {
  const a = useArcade(p0);
  const [bet, setBet] = useState(50);
  const [balls, setBalls] = useState<{ key: number; x: number; y: number }[]>([]);
  const [last, setLast] = useState<{ slot: number; mult: number; payout: number } | null>(null);
  const keyRef = useRef(0);
  const ROWS = 12;
  const W = 520, H = 520, gap = 36;
  const pegX = (row: number, i: number) => W / 2 + (i - row / 2) * gap;
  const pegY = (row: number) => 40 + row * gap;

  const drop = () =>
    a.start(async () => {
      const r = await a.call<{ path: number[]; slot: number; mult: number; payout: number }>({ op: "plinko", bet });
      if (!r) return;
      const key = ++keyRef.current;
      let pos = 0;
      for (let row = 0; row <= ROWS; row++) {
        const x = pegX(row, pos), y = pegY(row) - 14;
        setBalls((b) => [...b.filter((k) => k.key !== key), { key, x, y }]);
        if (row < ROWS) pos += r.path[row];
        await sleep(110);
      }
      setLast(r);
      setTimeout(() => setBalls((b) => b.filter((k) => k.key !== key)), 600);
    });

  return (
    <Shell
      points={a.points}
      error={a.error}
      aside={
        <>
          <BetInput bet={bet} setBet={setBet} />
          <button onClick={drop} className="btn-primary w-full">Lâcher la bille</button>
          {last ? <p className={`text-center text-lg font-black ${last.mult >= 1 ? "text-win" : "text-loss"}`}>x{last.mult} → {fmt(last.payout)} pts</p> : null}
        </>
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-xl">
        {Array.from({ length: ROWS }, (_, row) =>
          Array.from({ length: row + 3 }, (_, i) => <circle key={`${row}-${i}`} cx={pegX(row, i - 1)} cy={pegY(row)} r={4} fill="#94a3b8" opacity={0.6} />),
        )}
        {mults.map((m, i) => (
          <g key={i}>
            <rect x={pegX(ROWS, i) - gap / 2 + 2} y={pegY(ROWS) - 6} width={gap - 4} height={26} rx={5}
              fill={last?.slot === i ? "#ffffff" : m >= 4 ? "#ef4444" : m >= 1 ? "#f59e0b" : "#22c55e"} opacity={last?.slot === i ? 1 : 0.85} />
            <text x={pegX(ROWS, i)} y={pegY(ROWS) + 11} textAnchor="middle" fontSize="10" fontWeight="800" fill="#0b0f1a">{m}x</text>
          </g>
        ))}
        {balls.map((b) => <circle key={b.key} cx={b.x} cy={b.y} r={8} fill="#a78bfa" stroke="#fff" strokeWidth={2} style={{ transition: "cx 110ms linear, cy 110ms ease-in" }} />)}
      </svg>
    </Shell>
  );
}

/* --------------------------------------------------- round-based games */

function useRound(p0: number, initial: RoundView | null) {
  const a = useArcade(p0);
  const [round, setRound] = useState<RoundView | null>(initial);
  const act = (op: Op) =>
    a.start(async () => {
      const r = await a.call<RoundView>(op);
      if (r) setRound(r);
    });
  return { ...a, round, setRound, act };
}

function RoundControls({ r, bet, setBet, onStart, extra }: { r: ReturnType<typeof useRound>; bet: number; setBet: (n: number) => void; onStart: () => void; extra?: React.ReactNode }) {
  const live = r.round?.status === "active";
  return (
    <>
      <BetInput bet={bet} setBet={setBet} disabled={live || r.busy} />
      {extra}
      {live ? (
        <button onClick={() => r.act({ op: "cashout", id: r.round!.id })} disabled={r.busy} className="btn-win w-full">
          Encaisser {fmt(Math.floor(r.round!.bet * r.round!.mult))} pts (x{r.round!.mult})
        </button>
      ) : (
        <button onClick={onStart} disabled={r.busy} className="btn-primary w-full">Jouer</button>
      )}
    </>
  );
}

function RoundBanner({ round }: { round: RoundView | null }) {
  if (!round || round.status === "active") return null;
  return <ResultBanner win={round.status === "cashed"} text={round.status === "cashed" ? `+${fmt(round.payout)} pts` : "Perdu"} />;
}

/* ----------------------------------------------------------------- mines */

export function MinesGame({ points, round }: { points: number; round: RoundView | null }) {
  const r = useRound(points, round);
  const [bet, setBet] = useState(round?.bet ?? 50);
  const [count, setCount] = useState(round?.mines?.count ?? 3);
  const m = r.round?.mines;
  const live = r.round?.status === "active";

  return (
    <Shell
      points={r.points}
      error={r.error}
      aside={
        <RoundControls r={r} bet={bet} setBet={setBet} onStart={() => r.act({ op: "start", game: "mines", bet, opt: count })}
          extra={
            <div>
              <label className="label">Nombre de mines : {count}</label>
              <input type="range" min={1} max={24} value={count} disabled={live} onChange={(e) => setCount(Number(e.target.value))} className="w-full" />
            </div>
          }
        />
      }
    >
      <RoundBanner round={r.round} />
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 25 }, (_, i) => {
          const shown = m?.revealed.includes(i);
          const isMine = m?.mines?.includes(i);
          const content = isMine ? "💣" : shown ? "💎" : "";
          return (
            <button key={i} disabled={!live || shown || r.busy} onClick={() => r.act({ op: "mines", id: r.round!.id, cell: i })}
              className={`flex h-16 w-16 items-center justify-center rounded-lg text-2xl transition sm:h-20 sm:w-20 ${
                shown ? (isMine ? "pop bg-loss" : "pop bg-win/30") : isMine ? "bg-loss/30" : "bg-panel-2 hover:-translate-y-0.5 hover:bg-line"
              } ${!live && !shown && !isMine && m ? "opacity-50" : ""}`}>
              {content}
            </button>
          );
        })}
      </div>
    </Shell>
  );
}

/* ----------------------------------------------------------------- tower */

export function TowerGame({ points, round }: { points: number; round: RoundView | null }) {
  const r = useRound(points, round);
  const [bet, setBet] = useState(round?.bet ?? 50);
  const t = r.round?.tower;
  const live = r.round?.status === "active";
  const levels = 8;

  return (
    <Shell points={r.points} error={r.error} aside={<RoundControls r={r} bet={bet} setBet={setBet} onStart={() => r.act({ op: "start", game: "tower", bet })} extra={<p className="text-xs text-muted">Une bombe par étage sur 3 cases. Chaque étage : x1,5.</p>} />}>
      <RoundBanner round={r.round} />
      <div className="flex w-full max-w-sm flex-col-reverse gap-2">
        {Array.from({ length: levels }, (_, lvl) => {
          const current = live && t?.level === lvl;
          return (
            <div key={lvl} className={`grid grid-cols-[50px_1fr_1fr_1fr] items-center gap-2 rounded-lg p-1 ${current ? "bg-accent/20 ring-1 ring-accent" : ""}`}>
              <span className="text-right text-xs font-bold text-muted">x{(Math.floor(0.96 * 1.5 ** (lvl + 1) * 100) / 100).toString()}</span>
              {[0, 1, 2].map((col) => {
                const picked = t?.picks[lvl] === col;
                const bomb = t?.bombs?.[lvl] === col;
                const passed = t && lvl < t.level;
                return (
                  <button key={col} disabled={!current || r.busy} onClick={() => r.act({ op: "tower", id: r.round!.id, col })}
                    className={`h-10 rounded-md text-lg transition ${
                      picked && passed ? "pop bg-win/40" : picked && bomb ? "pop bg-loss" : bomb ? "bg-loss/30" : current ? "bg-panel-2 hover:bg-line" : "bg-panel-2/50"
                    }`}>
                    {picked && passed ? "💎" : bomb ? "💣" : ""}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------ hilo */

const CARD = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

export function HiloGame({ points, round }: { points: number; round: RoundView | null }) {
  const r = useRound(points, round);
  const [bet, setBet] = useState(round?.bet ?? 50);
  const h = r.round?.hilo;
  const live = r.round?.status === "active";
  const card = h?.card ?? 7;
  const pHi = Math.round(((14 - card) / 13) * 100);
  const pLo = Math.round((card / 13) * 100);

  return (
    <Shell points={r.points} error={r.error} aside={<RoundControls r={r} bet={bet} setBet={setBet} onStart={() => r.act({ op: "start", game: "hilo", bet })} extra={<p className="text-xs text-muted">Devine si la carte suivante est plus haute ou plus basse (égalité = gagné).</p>} />}>
      <RoundBanner round={r.round} />
      <div className="flex flex-col items-center gap-6">
        <div key={h?.history.length} className="pop flex h-52 w-36 flex-col justify-between rounded-2xl bg-white p-3 text-black shadow-2xl">
          <span className="text-2xl font-black text-red-600">{h ? CARD[card] : "?"}</span>
          <span className="self-center text-5xl">{h ? "♥" : "🂠"}</span>
          <span className="rotate-180 text-2xl font-black text-red-600">{h ? CARD[card] : "?"}</span>
        </div>
        <div className="flex gap-3">
          <button disabled={!live || r.busy || card === 1} onClick={() => r.act({ op: "hilo", id: r.round!.id, guess: "hi" })} className="btn-primary">⬆ Plus haut ({pHi} %)</button>
          <button disabled={!live || r.busy || card === 13} onClick={() => r.act({ op: "hilo", id: r.round!.id, guess: "lo" })} className="btn-primary">⬇ Plus bas ({pLo} %)</button>
        </div>
        {h ? (
          <div className="flex gap-1">
            {h.history.map((c, i) => <span key={i} className="rounded bg-panel-2 px-2 py-1 text-xs font-bold">{CARD[c]}</span>)}
          </div>
        ) : null}
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------- blackjack */

const SUITS = ["♠", "♥", "♦", "♣"];
function PlayingCard({ rank, i, hidden }: { rank?: number; i: number; hidden?: boolean }) {
  const suit = SUITS[(i * 7 + (rank ?? 0)) % 4];
  const red = suit === "♥" || suit === "♦";
  if (hidden || !rank) return <div className="pop h-28 w-20 rounded-xl border-2 border-white/20 bg-gradient-to-br from-accent to-indigo-900 shadow-xl" />;
  return (
    <div className={`pop flex h-28 w-20 flex-col justify-between rounded-xl bg-white p-2 shadow-xl ${red ? "text-red-600" : "text-black"}`}>
      <span className="text-lg font-black leading-none">{CARD[rank]}</span>
      <span className="self-center text-3xl">{suit}</span>
    </div>
  );
}

const BJ_TEXT = { blackjack: "Blackjack !", win: "Gagné", push: "Égalité", lose: "Perdu" } as const;

export function BlackjackGame({ points, round }: { points: number; round: RoundView | null }) {
  const r = useRound(points, round);
  const [bet, setBet] = useState(round?.bet ?? 50);
  const b = r.round?.blackjack;
  const live = r.round?.status === "active";
  const move = (m: "hit" | "stand" | "double") => r.act({ op: "bj", id: r.round!.id, move: m });

  return (
    <Shell
      points={r.points}
      error={r.error}
      aside={
        <>
          <BetInput bet={bet} setBet={setBet} disabled={live || r.busy} />
          <p className="text-xs text-muted">Blackjack payé 3:2. Le croupier tire jusqu&apos;à 17.</p>
          {live ? (
            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => move("hit")} disabled={r.busy} className="btn-primary">Carte</button>
              <button onClick={() => move("stand")} disabled={r.busy} className="btn-ghost">Rester</button>
              <button onClick={() => move("double")} disabled={r.busy || b?.player.length !== 2} className="btn-ghost">Doubler</button>
            </div>
          ) : (
            <button onClick={() => r.act({ op: "start", game: "blackjack", bet })} disabled={r.busy} className="btn-primary w-full">Distribuer</button>
          )}
        </>
      }
    >
      {r.round && !live && b?.result ? (
        <ResultBanner win={b.result !== "lose"} text={b.result === "lose" ? "Perdu" : `${BJ_TEXT[b.result]} +${fmt(r.round.payout)} pts`} />
      ) : null}
      <div className="flex w-full flex-col items-center gap-8 rounded-[50%_50%_12px_12px] bg-emerald-900/40 px-6 py-10">
        <div className="text-center">
          <div className="mb-2 text-xs uppercase tracking-widest text-muted">Croupier {b?.dealerTotal != null ? `· ${b.dealerTotal}` : ""}</div>
          <div className="flex justify-center gap-2">
            {b ? b.dealer.map((c, i) => <PlayingCard key={i} rank={c} i={i} />) : <><PlayingCard i={0} hidden /><PlayingCard i={1} hidden /></>}
            {b && live ? <PlayingCard i={9} hidden /> : null}
          </div>
        </div>
        <div className="text-center">
          <div className="flex justify-center gap-2">
            {b ? b.player.map((c, i) => <PlayingCard key={i} rank={c} i={i + 3} />) : <><PlayingCard i={0} hidden /><PlayingCard i={1} hidden /></>}
          </div>
          <div className="mt-2 text-xs uppercase tracking-widest text-muted">Toi {b ? `· ${b.playerTotal}` : ""}</div>
        </div>
      </div>
    </Shell>
  );
}
