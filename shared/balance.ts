import { BALANCE, DT } from "./config.ts";
import { clamp } from "./map.ts";

/** Kemiringan positif = ke kiri, sama dengan VehicleView.tilt. */
export interface BalanceInput {
  /** Letak samping tiap kursi yang terisi, meter, positif ke kiri. */
  seats: readonly number[];
  /** Condong badan tiap penumpang, −1 kiri sampai 1 kanan (moveX). Pengemudi perahu tidak ikut. */
  leans: readonly number[];
  /** Arus dari samping, m/s, positif mendorong ke kiri. */
  current: number;
  /** Laju kendaraan × laju beloknya, m/s². Positif saat berbelok ke kiri. */
  turn: number;
  /** Ayunan ombak mobil, −1..1. */
  wave: number;
}
export interface BalanceBody { tilt: number; tiltRate: number }

const SEAT_EDGE = 0.35;

/** Kemiringan yang dituju. Di atas 1 kendaraan akan terbalik kalau dibiarkan. */
export function tiltGoal(i: BalanceInput): number {
  let goal = i.current * BALANCE.current - i.turn * BALANCE.turn + i.wave * BALANCE.wave;
  for (const lx of i.seats) goal += (lx / SEAT_EDGE) * BALANCE.seat;
  const share = BALANCE.lean / Math.max(BALANCE.leanMin, i.leans.length);
  for (const x of i.leans) goal -= x * share;
  return goal;
}

/** Satu langkah oleng dengan redaman kritis. Mengembalikan true saat terbalik. */
export function stepTilt(b: BalanceBody, goal: number, dt = DT): boolean {
  const w = BALANCE.response;
  b.tiltRate += (w * w * (goal - b.tilt) - 2 * w * b.tiltRate) * dt;
  b.tilt = clamp(b.tilt + b.tiltRate * dt, -1, 1);
  return Math.abs(b.tilt) >= 1;
}
