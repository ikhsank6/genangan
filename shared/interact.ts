import {
  ENGINE, hasUpgrade, ITEM_REACH, ITEM_REACH_BY_VEHICLE, RESCUE, specFor, usesSeat, VEHICLES, WALK, WINCH, type ItemKind, type VehicleType
} from "./config.ts";
import { distanceToBox, toRoute, worldToLocal, type Box } from "./map.ts";
import { isRunning, submergence } from "./engine.ts";
import type { DebrisView, HoldAction, ItemView, MarkerView, PlayerView, TapAction, VehicleView } from "./state.ts";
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
  /** Titipan. Tanpa ini pilihan ambil, naikkan, dan taruh tidak muncul. */
  items?: Iter<ItemView>;
  /** Peningkatan yang sudah dibeli, ArmadaView.upgrades. */
  upgrades?: string;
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

/** Kursi yang terisi oleh pemain dan titipan berat, dan apakah kursi pengemudi terisi. */
function seatUse(v: VehicleView, w: InteractWorld): { used: number; driver: boolean } {
  let used = 0;
  let driver = false;
  w.players.forEach((p) => {
    if (p.vehicleId !== v.id) return;
    used++;
    if (p.seat === 0) driver = true;
  });
  w.items?.forEach((i) => { if (i.holderId === v.id && usesSeat(i.kind)) used++; });
  return { used, driver };
}

/** Titipan ini masih muat. Kursi pengemudi selalu disisakan. */
export function canStow(v: VehicleView, kind: ItemKind, w: InteractWorld): boolean {
  if (v.flipped || v.carrierId) return false;
  if (!usesSeat(kind)) return true;
  const { used, driver } = seatUse(v, w);
  return used + (v.type !== "gerobak" && !driver ? 1 : 0) < seatCount(v);
}

/** Pendorong berada di belakang (1), depan (−1), atau samping (0). */
export function sideOf(v: Pick<VehicleView, "x" | "z" | "yaw" | "type">, x: number, z: number): -1 | 0 | 1 {
  const { lx, lz } = worldToLocal(v, x, z);
  const spec = VEHICLES[v.type];
  if (Math.abs(lz) < spec.halfL * 0.72 && Math.abs(lx) > spec.halfW * 0.6) return 0;
  return lz < 0 ? 1 : -1;
}

const nameOf = (type: VehicleType): string => VEHICLES[type].label.toLowerCase();
const lowerFirst = (i: ItemView): string => (i.kind === "warga" ? i.name : i.name.toLowerCase());
const takeLabel = (i: ItemView): string => `${i.kind === "warga" || i.kind === "kucing" ? "Gendong" : "Ambil"} ${lowerFirst(i)}`;

/** Kendaraan terperosok atau teman tersangkut terdekat yang bisa diderek pengemudi mobil. */
function winchFor(me: PlayerView, w: InteractWorld): Option<HoldAction> | null {
  if (me.seat !== 0 || !hasUpgrade(w.upgrades ?? "", "winch")) return null;
  let mine: VehicleView | null = null;
  w.vehicles.forEach((v) => { if (v.id === me.vehicleId) mine = v; });
  const from = mine as VehicleView | null;
  if (!from || from.type !== "suv" || !isRunning(from.engine)) return null;
  let best: Option<HoldAction> | null = null;
  let bestD: number = WINCH.range;
  const offer = (id: string, x: number, z: number, label: string): void => {
    const d = Math.hypot(x - from.x, z - from.z);
    if (d > bestD) return;
    bestD = d;
    best = { action: "winch", targetId: id, label };
  };
  w.vehicles.forEach((v) => { if (v.stuck && !v.flipped && v.id !== from.id) offer(v.id, v.x, v.z, `Derek ${nameOf(v.type)}`); });
  w.players.forEach((p) => { if (p.anim === "tersangkut") offer(p.id, p.x, p.z, `Derek ${p.name}`); });
  return best;
}

/** Pilihan aksi pemain saat ini. Klien memakainya untuk petunjuk, server untuk memeriksa permintaan. */
export function optionsFor(me: PlayerView, w: InteractWorld): Options {
  if (me.anim === "hanyut") return { tap: null, hold: null };
  if (me.vehicleId) return { tap: { action: "exit", targetId: me.vehicleId, label: "Turun" }, hold: winchFor(me, w) };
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
  if (me.carryId) return { tap: carryTap(me, v, w), hold };

  let inside: ItemView | null = null;
  let itemD = v ? ITEM_REACH_BY_VEHICLE : ITEM_REACH;
  w.items?.forEach((i) => {
    if (i.delivered || me.anim === "berenang") return;
    if (v && i.holderId === v.id) inside = i;
    if (i.holderId) return;
    const d = Math.hypot(i.x - me.x, i.z - me.z);
    if (d < itemD) {
      itemD = d;
      tap = { action: "take", targetId: i.id, label: takeLabel(i) };
    }
  });
  if (v) {
    const { used, driver } = seatUse(v, w);
    const load = inside as ItemView | null;
    // Titipan diambil dari belakang kendaraan. Dari samping tetap untuk naik.
    const unloadItem: Option<TapAction> | null = load && { action: "take", targetId: load.id, label: `Turunkan ${lowerFirst(load)}` };
    if (!tap && sideOf(v, me.x, me.z) === 1) tap = unloadItem;
    if (!tap && !v.flipped && used < seatCount(v)) {
      const canDrive = !driver && v.type !== "gerobak";
      tap = { action: "enter", targetId: v.id, label: canDrive ? (v.type === "perahu" ? "Naik dan mendayung" : "Naik dan menyetir") : "Naik" };
    }
    if (!tap) tap = unloadItem;
    if (!hold) hold = holdFor(me, v, all, used, w);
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

/** Tangan penuh: hanya bisa menaikkan titipan ke kendaraan terdekat atau menaruhnya. */
function carryTap(me: PlayerView, v: VehicleView | null, w: InteractWorld): Option<TapAction> | null {
  let mine: ItemView | null = null;
  w.items?.forEach((i) => { if (i.id === me.carryId) mine = i; });
  const item = mine as ItemView | null;
  if (!item) return null;
  if (v && canStow(v, item.kind, w)) return { action: "stow", targetId: v.id, label: `Naikkan ke ${nameOf(v.type)}` };
  return { action: "drop", targetId: item.id, label: item.kind === "warga" ? `Turunkan ${item.name}` : "Taruh" };
}

function holdFor(me: PlayerView, v: VehicleView, all: readonly VehicleView[], used: number, w: InteractWorld): Option<HoldAction> | null {
  const { elapsedMs } = w;
  if (v.flipped) return { action: "flip", targetId: v.id, label: `Balikkan ${v.type === "perahu" ? "perahu" : nameOf(v.type)}` };
  const spec = specFor(v.type, w.upgrades ?? "");
  const depthMe = depthAtWorld(me.x, me.z, elapsedMs);
  const push: Option<HoldAction> | null =
    depthMe <= WALK.pushBelow ? { action: "push", targetId: v.id, label: v.stuck ? "Angkat roda" : "Dorong" } : null;
  if (v.stuck || sideOf(v, me.x, me.z) !== 0) return push;
  if (spec.engine && !isRunning(v.engine) && v.engine !== "mati" && v.wet > 0) {
    const dry = submergence(depthAtWorld(v.x, v.z, elapsedMs), spec.exhaust) === 0;
    if (dry) return { action: "dry", targetId: v.id, label: "Keringkan mesin" };
  }
  if (v.type === "gerobak" || v.type === "perahu") {
    if (v.cargoId) return { action: "unload", targetId: v.id, label: "Turunkan motor" };
    if (used <= (v.type === "perahu" ? 2 : 0) && loadableMotor(v, all)) return { action: "load", targetId: v.id, label: "Naikkan motor" };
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
export function starterRisk(v: VehicleView, elapsedMs: number, upgrades = ""): string {
  if (depthAtWorld(v.x, v.z, elapsedMs) > specFor(v.type, upgrades).exhaust) return "Knalpot masih terendam";
  if (v.wet >= ENGINE.startBelow) return `Mesin masih basah, keringkan sampai di bawah ${ENGINE.startBelow}`;
  return "";
}

export const routeS = (p: { x: number; z: number }): number => toRoute(p.x, p.z).s;
