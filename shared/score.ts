import { EVACUATION_MS } from "./config.ts";
import type { Outcome } from "./state.ts";

export interface ScoreInput {
  outcome: Outcome;
  elapsedMs: number;
  /** Kendaraan bermesin yang tiba dengan mesin menyala. */
  arrivedRunning: number;
  engineVehicles: number;
  stalls: number;
  swept: number;
}

export function starsFor(i: ScoreInput): number {
  if (i.outcome !== "menang") return 0;
  if (i.arrivedRunning < i.engineVehicles) return 1;
  return i.stalls <= 2 ? 3 : 2;
}

export function scoreFor(i: ScoreInput): number {
  const win = i.outcome === "menang";
  const left = win ? Math.max(0, Math.floor((EVACUATION_MS - i.elapsedMs) / 1000)) : 0;
  return Math.max(0, (win ? 1000 : 0) + i.arrivedRunning * 500 + left - i.stalls * 100 - i.swept * 50);
}
