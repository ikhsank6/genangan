import { EFFORT, hasUpgrade, VEHICLES, WALK, type VehicleType } from "./config.ts";

/** Pemain yang tinggal sendiri mendorong dengan tenaga ganda. */
export const pushPower = (people: number, solo: boolean): number => (solo ? people * 2 : people);

export function pushSpeed(type: VehicleType, people: number, solo = false): number {
  const n = Math.min(3, pushPower(people, solo));
  return n <= 0 ? 0 : VEHICLES[type].push[n - 1];
}

export interface EffortInput { pushers: number; driverGas: boolean; towed: boolean; solo: boolean }
export const effortPoints = (e: EffortInput): number =>
  pushPower(e.pushers, e.solo) * EFFORT.pusher + (e.driverGas ? EFFORT.driver : 0) + (e.towed ? EFFORT.tow : 0);
/** Mobil dengan ban off-road bisa keluar sendiri asal pengemudinya menahan gas. */
export const pointsNeeded = (type: VehicleType, upgrades: string, driverGas: boolean): number =>
  type === "suv" && driverGas && hasUpgrade(upgrades, "offroad") ? 1 : EFFORT.needed;
export const canFree = (e: EffortInput): boolean => effortPoints(e) >= EFFORT.needed;

export const canPushAt = (depth: number): boolean => depth <= WALK.pushBelow;
