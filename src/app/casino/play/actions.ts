"use server";

import { revalidatePath } from "next/cache";
import { requirePlayer } from "@/lib/auth";
import { UserError } from "@/lib/ledger";
import {
  blackjackMove, cashOut, hiloGuess, minesReveal, playDice, playFlip, playPlinko, pointsAccount, startRound, towerPick,
  type RoundGame,
} from "@/lib/points";

export type Op =
  | { op: "dice"; bet: number; chance: number }
  | { op: "flip"; bet: number; pick: "pile" | "face" }
  | { op: "plinko"; bet: number }
  | { op: "start"; game: RoundGame; bet: number; opt?: number }
  | { op: "mines"; id: string; cell: number }
  | { op: "tower"; id: string; col: number }
  | { op: "hilo"; id: string; guess: "hi" | "lo" }
  | { op: "bj"; id: string; move: "hit" | "stand" | "double" }
  | { op: "cashout"; id: string };

/** Single entry point for the animated arcade games. Returns data instead of redirecting. */
export async function arcadeAction(input: Op): Promise<{ ok: true; result: unknown; points: number } | { ok: false; error: string; points: number }> {
  const user = await requirePlayer();
  try {
    let result: unknown;
    switch (input.op) {
      case "dice": result = playDice(user.id, Math.floor(input.bet), Math.floor(input.chance)); break;
      case "flip": result = playFlip(user.id, Math.floor(input.bet), input.pick === "face" ? "face" : "pile"); break;
      case "plinko": result = playPlinko(user.id, Math.floor(input.bet)); break;
      case "start":
        if (!["mines", "tower", "hilo", "blackjack"].includes(input.game)) throw new UserError("Jeu inconnu.");
        result = startRound(user.id, input.game, Math.floor(input.bet), Math.floor(input.opt ?? 3));
        break;
      case "mines": result = minesReveal(user.id, String(input.id), Math.floor(input.cell)); break;
      case "tower": result = towerPick(user.id, String(input.id), Math.floor(input.col)); break;
      case "hilo": result = hiloGuess(user.id, String(input.id), input.guess === "hi" ? "hi" : "lo"); break;
      case "bj": result = blackjackMove(user.id, String(input.id), input.move === "hit" || input.move === "double" ? input.move : "stand"); break;
      case "cashout": result = cashOut(user.id, String(input.id)); break;
      default: throw new UserError("Action inconnue.");
    }
    revalidatePath("/", "layout");
    return { ok: true, result, points: pointsAccount(user.id).balance };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message, points: pointsAccount(user.id).balance };
    throw e;
  }
}
