import { ENGINE, KMH, WAVES, type VehicleSpec } from "./config.ts";
import type { EngineStatus } from "./state.ts";

export interface EngineBody { engine: EngineStatus; wet: number; damage: number; filterFor: number }
export interface EngineInput {
  /** Kedalaman efektif di kendaraan, termasuk ombak. */
  depth: number;
  throttle: number;
  dryers: number;
}
export type EngineEvent = "" | "stalled";

export const isRunning = (e: EngineStatus): boolean => e === "hidup" || e === "batuk";

/** Seberapa dalam knalpot terendam, 0..1. */
export const submergence = (depth: number, exhaust: number): number =>
  Math.min(1, Math.max(0, (depth - exhaust) / ENGINE.submergeFull));

/** Muka air yang dihadapi kendaraan setelah ombak haluan dan ombak SUV. */
export function effectiveDepth(depth: number, speed: number, suvWave: boolean): number {
  if (depth <= 0) return depth;
  const over = Math.max(0, Math.abs(speed) - WAVES.bowFrom) / KMH;
  return depth + over * WAVES.bowPerKmh + (suvWave ? WAVES.suvRise : 0);
}

export function wetRate(running: boolean, input: EngineInput, exhaust: number): number {
  const r = submergence(input.depth, exhaust);
  if (r > 0) return (running && input.throttle >= ENGINE.gasHeld ? ENGINE.wetGasHeld : ENGINE.wetGasReleased) * r;
  return -((running ? ENGINE.dryRunning : ENGINE.dryOff) + ENGINE.dryPerPerson * input.dryers);
}

export function stepEngine(v: EngineBody, spec: VehicleSpec, input: EngineInput, dt: number): EngineEvent {
  if (!spec.engine) return "";
  const running = isRunning(v.engine);
  v.wet = Math.min(100, Math.max(0, v.wet + wetRate(running, input, spec.exhaust) * dt));
  v.filterFor = input.depth > spec.filter ? v.filterFor + dt : 0;
  if (!running) return "";
  if (v.wet >= ENGINE.stallAt || v.filterFor > ENGINE.filterGraceSeconds) {
    v.engine = "mogok";
    return "stalled";
  }
  v.engine = v.wet >= ENGINE.coughAt ? "batuk" : "hidup";
  return "";
}

export const canStart = (v: Pick<EngineBody, "engine" | "wet">, depth: number, spec: VehicleSpec): boolean =>
  v.engine === "mogok" && depth <= spec.exhaust && v.wet < ENGINE.startBelow;

/** Memutar starter. Memaksa saat belum memenuhi syarat merusak mesin. */
export function tryStart(v: EngineBody, depth: number, spec: VehicleSpec): "started" | "forced" | "dead" | "ignored" {
  if (v.engine !== "mogok") return "ignored";
  if (canStart(v, depth, spec)) {
    v.engine = "hidup";
    v.filterFor = 0;
    return "started";
  }
  v.damage = Math.min(100, v.damage + ENGINE.forcedStartDamage);
  if (v.damage >= 100) {
    v.engine = "mati";
    return "dead";
  }
  return "forced";
}
