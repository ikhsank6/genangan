import { POINTS, STARS } from "./config.ts";
import type { Outcome } from "./state.ts";

/** Satu bintang karena sampai, sisanya dari titipan yang terkumpul. */
export function starsFor(outcome: Outcome, score: number, total: number): number {
  if (outcome !== "menang") return 0;
  return 1 + STARS.filter((part) => total > 0 && score / total >= part).length;
}

/** Nilai regu: titipan, bantuan ke teman, dan sisa waktu kalau ada yang sampai. */
export function pointsFor(outcome: Outcome, score: number, helped: number, durationMs: number): number {
  const early = outcome === "menang" ? Math.max(0, POINTS.par - Math.ceil(durationMs / 1000)) : 0;
  return score * POINTS.item + helped * POINTS.help + early * POINTS.second;
}
