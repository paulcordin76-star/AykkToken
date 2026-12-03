"use client";

import { useState } from "react";

type Game = { id: string; name: string; modes: string[]; regions: string[] };

const eur = (c: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(c / 100)} coins`;

export function NewMatchFields({
  games,
  entries,
  balanceCents,
  rakeBps,
}: {
  games: Game[];
  entries: number[];
  balanceCents: number;
  rakeBps: number;
}) {
  const [gameId, setGameId] = useState(games[0].id);
  const [entry, setEntry] = useState(entries.find((e) => e <= balanceCents) ?? entries[0]);
  const game = games.find((g) => g.id === gameId)!;
  const pot = entry * 2;
  const payout = pot - Math.round((pot * rakeBps) / 10_000);

  return (
    <>
      <div>
        <span className="label">Jeu</span>
        <div className="grid grid-cols-2 gap-2">
          {games.map((g) => (
            <label key={g.id} className={`cursor-pointer rounded-lg border p-3 text-center text-sm font-semibold ${g.id === gameId ? "border-accent bg-accent/15" : "border-line"}`}>
              <input type="radio" name="game" value={g.id} checked={g.id === gameId} onChange={() => setGameId(g.id)} className="sr-only" />
              {g.name}
            </label>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="mode">Mode</label>
          <select id="mode" name="mode" className="input" key={`m-${gameId}`}>
            {game.modes.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="region">Région</label>
          <select id="region" name="region" className="input" key={`r-${gameId}`}>
            {game.regions.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
      </div>
      <div>
        <span className="label">Mise par joueur</span>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {entries.map((e) => (
            <label key={e} className={`rounded-lg border p-2 text-center text-sm font-bold tabular-nums ${e > balanceCents ? "cursor-not-allowed opacity-40" : "cursor-pointer"} ${e === entry ? "border-accent bg-accent/15" : "border-line"}`}>
              <input type="radio" name="entry" value={e} checked={e === entry} disabled={e > balanceCents} onChange={() => setEntry(e)} className="sr-only" />
              {eur(e)}
            </label>
          ))}
        </div>
      </div>
      <div className="flex justify-between rounded-lg bg-panel-2 px-4 py-3 text-sm">
        <span className="text-muted">Le gagnant reçoit</span>
        <span className="font-bold text-win tabular-nums">{eur(payout)}</span>
      </div>
    </>
  );
}
