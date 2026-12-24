import { DT, WALK } from "./config.ts";
import {
  baseDepth, currentAt, depthAt, OBSTACLE_BOXES, S_MAX, S_MIN, toRoute, toWorld, walkEdge, worldToLocal, localToWorld,
  clamp, type Box
} from "./map.ts";

export interface WalkerBody { x: number; z: number; yaw: number }
export interface WalkerInput { moveX: number; moveY: number; yaw: number }
export interface WalkerWorld {
  elapsedMs: number;
  /** Kendaraan yang menghalangi jalan. */
  boxes: readonly Box[];
  /** Batas depan, dipakai sebagai palang di Pos Siaga. */
  maxS: number;
  /** Arus diabaikan saat berpegangan. */
  anchored: boolean;
  /** Pengali laju saat menggendong titipan, ITEMS[kind].slow. Kosong berarti 1. */
  slow?: number;
}

export function walkSpeed(depth: number): number {
  if (depth < WALK.runBelow) return WALK.run;
  if (depth < WALK.wadeBelow) return WALK.wade;
  if (depth <= WALK.swimAbove) return WALK.deep;
  return WALK.swim;
}
export const isSwimming = (depth: number): boolean => depth > WALK.swimAbove;

function pushOut(p: WalkerBody, b: Box, r: number): void {
  const { lx, lz } = worldToLocal(b, p.x, p.z);
  const w = b.halfW + r;
  const l = b.halfL + r;
  if (Math.abs(lx) >= w || Math.abs(lz) >= l) return;
  const gapX = w - Math.abs(lx);
  const gapZ = l - Math.abs(lz);
  const out = gapX < gapZ ? localToWorld(b, lx < 0 ? -w : w, lz) : localToWorld(b, lx, lz < 0 ? -l : l);
  p.x = out.x;
  p.z = out.z;
}

/** Satu langkah berjalan. Dipakai server sebagai hasil resmi dan klien untuk prediksi. */
export function stepWalker(p: WalkerBody, input: WalkerInput, world: WalkerWorld, dt = DT): void {
  const at = toRoute(p.x, p.z);
  const depth = depthAt(at.s, at.d, world.elapsedMs);
  const len = Math.hypot(input.moveX, input.moveY);
  p.yaw = input.yaw;
  if (len > 0.05) {
    const k = (walkSpeed(depth) * (world.slow ?? 1) * Math.min(1, len)) / len;
    const sin = Math.sin(input.yaw);
    const cos = Math.cos(input.yaw);
    p.x += (sin * input.moveY - cos * input.moveX) * k * dt;
    p.z += (cos * input.moveY + sin * input.moveX) * k * dt;
  }
  if (!world.anchored) {
    const flow = currentAt(at.s, at.d, world.elapsedMs);
    p.x += flow.x * dt;
    p.z += flow.z * dt;
  }
  for (const b of OBSTACLE_BOXES) if (Math.abs(b.x - p.x) < 9 && Math.abs(b.z - p.z) < 9) pushOut(p, b, WALK.radius);
  for (const b of world.boxes) pushOut(p, b, WALK.radius);
  keepOnRoad(p, world.maxS);
}

function keepOnRoad(p: WalkerBody, maxS: number): void {
  const r = toRoute(p.x, p.z);
  const s = clamp(r.s, S_MIN + 1, Math.min(maxS, S_MAX - 1));
  const d = clamp(r.d, -walkEdge(s, -1) + WALK.radius, walkEdge(s, 1) - WALK.radius);
  if (s === r.s && d === r.d) return;
  const q = toWorld(s, d);
  p.x = q.x;
  p.z = q.z;
}

export const depthAtWorld = (x: number, z: number, elapsedMs: number): number => {
  const r = toRoute(x, z);
  return depthAt(r.s, r.d, elapsedMs);
};
export const groundAtWorld = (x: number, z: number): number => {
  const r = toRoute(x, z);
  return -baseDepth(r.s, r.d);
};
