import { EARLY_POINTS, JAM } from "./config.ts";
import type { Outcome } from "./state.ts";

/** Satu bintang karena sampai, satu karena sampai sebelum 19.00, satu karena kucingnya selamat. */
export function starsFor(outcome: Outcome, durationMs: number, cat: boolean): number {
  if (outcome !== "menang") return 0;
  return 1 + (durationMs < JAM.parMs ? 1 : 0) + (cat ? 1 : 0);
}

/** Poin tambahan untuk detik yang tersisa sebelum 19.00. */
export function earlyPoints(outcome: Outcome, durationMs: number): number {
  return outcome === "menang" ? Math.max(0, Math.floor((JAM.parMs - durationMs) / 1000)) * EARLY_POINTS : 0;
}

/** Jam cerita pada waktu ini, misalnya "18.59.07". */
export function clockAt(elapsedMs: number): string {
  const total = JAM.mulai * 60 + Math.floor(elapsedMs / 1000);
  return [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60].map((n) => String(n).padStart(2, "0")).join(".");
}
