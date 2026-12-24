import { ENGINE, RESCUE, VEHICLES, WALK } from "./config.ts";
import { distanceToBox, toRoute, worldToLocal, type Box } from "./map.ts";
import { isRunning, submergence } from "./engine.ts";
import type { DebrisView, HoldAction, MarkerView, PlayerView, TapAction, VehicleView } from "./state.ts";
import { depthAtWorld } from "./walker.ts";

export const REACH = 1.15;

type Iter<T> = { forEach(cb: (v: T, k: string) => void): void };
export interface InteractWorld {
  elapsedMs: number;
  /** Hanya satu pemain yang tersambung. */
  solo: boolean;
  players: Iter<PlayerView>;
  vehicles: Iter<VehicleView>;
  markers: Iter<MarkerView>;
  debris: Iter<DebrisView>;
}
export interface Option<A> { action: A; targetId: string; label: string }
export interface Options { tap: Option<TapAction> | null; hold: Option<HoldAction> | null }

export const boxOf = (v: Pick<VehicleView, "x" | "z" | "yaw" | "type">): Box => ({
  x: v.x, z: v.z, yaw: v.yaw, halfW: VEHICLES[v.type].halfW, halfL: VEHICLES[v.type].halfL
});

/** Kursi yang tersisa setelah muatan dihitung. */
export function seatCount(v: Pick<VehicleView, "type" | "cargoId">): number {
  if (!v.cargoId) return VEHICLES[v.type].seats;
  return v.type === "perahu" ? 2 : 0;
}

/** Pendorong berada di belakang (1), depan (−1), atau samping (0). */
export function sideOf(v: Pick<VehicleView, "x" | "z" | "yaw" | "type">, x: number, z: number): -1 | 0 | 1 {
  const { lx, lz } = worldToLocal(v, x, z);
  const spec = VEHICLES[v.type];
  if (Math.abs(lz) < spec.halfL * 0.72 && Math.abs(lx) > spec.halfW * 0.6) return 0;
  return lz < 0 ? 1 : -1;
}

/** Pilihan aksi pemain saat ini. Klien memakainya untuk petunjuk, server untuk memeriksa permintaan. */
export function optionsFor(me: PlayerView, w: InteractWorld): Options {
  if (me.anim === "hanyut") return { tap: null, hold: null };
  if (me.vehicleId) return { tap: { action: "exit", targetId: me.vehicleId, label: "Turun" }, hold: null };
  if (me.anim === "tersangkut") {
    return { tap: null, hold: w.solo ? { action: "climb", targetId: me.id, label: "Panjat keluar" } : null };
  }

  let hold: Option<HoldAction> | null = null;
  let tap: Option<TapAction> | null = null;

  w.players.forEach((p) => {
    if (hold || p.id === me.id || p.anim !== "tersangkut") return;
    if (Math.hypot(p.x - me.x, p.z - me.z) <= RESCUE.handRange) {
      hold = { action: "rescue", targetId: p.id, label: `Tarik ${p.name}` };
    }
  });

  let near: VehicleView | null = null;
  let nearD = REACH;
  const all: VehicleView[] = [];
  w.vehicles.forEach((v) => {
    all.push(v);
    if (v.carrierId) return;
    const d = distanceToBox(boxOf(v), me.x, me.z);
    if (d < nearD) { nearD = d; near = v; }
  });
  const v = near as VehicleView | null;
  if (v) {
    const spec = VEHICLES[v.type];
    let used = 0;
    let driver = false;
    w.players.forEach((p) => {
      if (p.vehicleId !== v.id) return;
      used++;
      if (p.seat === 0) driver = true;
    });
    if (used < seatCount(v)) {
      const canDrive = !driver && v.type !== "gerobak";
      tap = { action: "enter", targetId: v.id, label: canDrive ? (v.type === "perahu" ? "Naik dan mendayung" : "Naik dan menyetir") : "Naik" };
    }
    if (!hold) hold = holdFor(me, v, all, spec.engine, w.elapsedMs);
  }

  if (!tap) {
    w.markers.forEach((m) => {
      if (!tap && Math.hypot(m.x - me.x, m.z - me.z) < 1.3) tap = { action: "pickup", targetId: m.id, label: "Cabut penanda" };
    });
  }
  if (!tap) {
    w.debris.forEach((d) => {
      if (!tap && Math.hypot(d.x - me.x, d.z - me.z) < 1.6) tap = { action: "clear", targetId: d.id, label: "Singkirkan sampah" };
    });
  }
  return { tap, hold };
}

function holdFor(me: PlayerView, v: VehicleView, all: readonly VehicleView[], hasEngine: boolean, elapsedMs: number): Option<HoldAction> | null {
  const depthMe = depthAtWorld(me.x, me.z, elapsedMs);
  const push: Option<HoldAction> | null =
    depthMe <= WALK.pushBelow ? { action: "push", targetId: v.id, label: v.stuck ? "Angkat roda" : "Dorong" } : null;
  if (v.stuck || sideOf(v, me.x, me.z) !== 0) return push;
  if (hasEngine && !isRunning(v.engine) && v.engine !== "mati" && v.wet > 0) {
    const dry = submergence(depthAtWorld(v.x, v.z, elapsedMs), VEHICLES[v.type].exhaust) === 0;
    if (dry) return { action: "dry", targetId: v.id, label: "Keringkan mesin" };
  }
  if (v.type === "gerobak" || v.type === "perahu") {
    if (v.cargoId) return { action: "unload", targetId: v.id, label: "Turunkan motor" };
    if (loadableMotor(v, all)) return { action: "load", targetId: v.id, label: "Naikkan motor" };
    if (v.type === "perahu" && v.damage > 0) return { action: "dry", targetId: v.id, label: "Tambal perahu" };
  }
  return push;
}

/** Motor kosong terdekat yang bisa dinaikkan ke gerobak atau perahu ini. */
export function loadableMotor(carrier: VehicleView, all: readonly VehicleView[]): VehicleView | null {
  if (carrier.cargoId) return null;
  return all.find((m) => m.type === "motor" && !m.carrierId && !m.driverId && !m.stuck && Math.hypot(m.x - carrier.x, m.z - carrier.z) < 3.6) ?? null;
}

/** Alasan starter belum aman, atau kosong kalau aman. */
export function starterRisk(v: VehicleView, elapsedMs: number): string {
  if (depthAtWorld(v.x, v.z, elapsedMs) > VEHICLES[v.type].exhaust) return "Knalpot masih terendam";
  if (v.wet >= ENGINE.startBelow) return `Mesin masih basah, keringkan sampai di bawah ${ENGINE.startBelow}`;
  return "";
}

export const routeS = (p: { x: number; z: number }): number => toRoute(p.x, p.z).s;
