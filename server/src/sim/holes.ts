import { HOLES, VEHICLES } from "../../../shared/config.ts";
import {
  BUMPS, FINISH_S, OBSTACLES, RAMPS, roadEdge, safeBlend, SAFE_POSTS, shallowLane, toWorld, type RoutePoint
} from "../../../shared/map.ts";

export type Rng = () => number;
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HALF_WIDTH = VEHICLES.suv.halfW;
const CELL = 0.25;
const LATERAL = 45;
const FIRST = 0;
const LAST = FINISH_S;

/** Sel yang bisa dilewati SUV tanpa menghitung lubang. Sama untuk semua permainan. */
const OPEN: Uint8Array[] = [];
for (let s = FIRST; s <= LAST; s++) {
  const row = new Uint8Array(LATERAL * 2 + 1);
  for (let i = -LATERAL; i <= LATERAL; i++) {
    const d = i * CELL;
    if (d < -roadEdge(s, -1) + HALF_WIDTH || d > roadEdge(s, 1) - HALF_WIDTH) continue;
    const hit = OBSTACLES.some((o) => Math.abs(s - o.s) < o.halfL + 1 && Math.abs(d - o.d) < o.halfW + HALF_WIDTH + 0.15);
    if (!hit) row[i + LATERAL] = 1;
  }
  OPEN.push(row);
}

interface Search { blocked: number; rows: Uint8Array[] }

function search(holes: readonly RoutePoint[]): Search {
  const need = HALF_WIDTH + HOLES.radius;
  const byS = new Map<number, RoutePoint[]>();
  for (const h of holes) {
    for (let s = Math.floor(h.s) - 1; s <= Math.ceil(h.s) + 1; s++) byS.set(s, [...(byS.get(s) ?? []), h]);
  }
  const rows = [OPEN[0]];
  for (let s = FIRST + 1; s <= LAST; s++) {
    const reach = rows[rows.length - 1];
    const open = OPEN[s - FIRST];
    const near = byS.get(s);
    const next = new Uint8Array(reach.length);
    let any = false;
    for (let i = 0; i < next.length; i++) {
      if (!open[i] || !(reach[i] || reach[i - 1] || reach[i + 1])) continue;
      if (near?.some((h) => Math.abs((i - LATERAL) * CELL - h.d) < need)) continue;
      next[i] = 1;
      any = true;
    }
    if (!any) return { blocked: s, rows };
    rows.push(next);
  }
  return { blocked: -1, rows };
}

/** −1 jika ada jalur selebar SUV, atau posisi s tempat jalannya tertutup. */
export const blockedAt = (holes: readonly RoutePoint[]): number => search(holes).blocked;

/** Posisi d untuk tiap meter jalur aman yang paling dekat dengan `prefer`, atau null jika tertutup. */
export function safePath(holes: readonly RoutePoint[], prefer: (s: number) => number): number[] | null {
  const { blocked, rows } = search(holes);
  if (blocked >= 0) return null;
  const path: number[] = [];
  let options = [...rows[rows.length - 1].keys()];
  for (let r = rows.length - 1; r >= 0; r--) {
    const want = prefer(FIRST + r) / CELL + LATERAL;
    const i = options.filter((j) => rows[r][j]).sort((x, y) => Math.abs(x - want) - Math.abs(y - want))[0];
    path[r] = (i - LATERAL) * CELL;
    options = [i - 1, i, i + 1];
  }
  return path;
}

interface Zone { from: number; to: number; count: number }
const ZONES: readonly Zone[] = [
  { from: 14, to: 330, count: 14 },
  { from: 358, to: 522, count: 6 },
  { from: 556, to: 1012, count: 16 }
];

function candidate(rng: Rng, z: Zone): RoutePoint {
  const s = z.from + rng() * (z.to - z.from);
  const left = roadEdge(s, -1) - 0.7;
  const right = roadEdge(s, 1) - 0.7;
  if (z.from < 100 && rng() < 0.6) {
    // Di Pondok Karya kebanyakan lubang ada di dekat selokan.
    const near = 0.2 + rng() * 1.3;
    return { s, d: rng() < 0.5 ? -left + near : right - near };
  }
  if (z.from > 300 && rng() < 0.35) return { s, d: shallowLane(s) + (rng() - 0.5) * 2 };
  return { s, d: -left + rng() * (left + right) };
}

function allowed(h: RoutePoint, placed: readonly RoutePoint[]): boolean {
  if (safeBlend(h.s, h.d) > 0.05) return false;
  const p = toWorld(h.s, h.d);
  for (const post of SAFE_POSTS) {
    const q = toWorld(post.s, post.d);
    if (Math.hypot(p.x - q.x, p.z - q.z) < HOLES.clearOfStart) return false;
  }
  if (BUMPS.some((b) => Math.abs(b - h.s) < 2)) return false;
  if (OBSTACLES.some((o) => Math.abs(h.s - o.s) < o.halfL + 0.8 && Math.abs(h.d - o.d) < o.halfW + 0.8)) return false;
  // Papan dan tempat mendaratnya bebas lubang.
  if (RAMPS.some((r) => h.s > r.s - 3 && h.s < r.s + 16 && Math.abs(h.d - r.d) < r.halfW + 1)) return false;
  return placed.every((o) => Math.hypot(o.s - h.s, o.d - h.d) > 3.2);
}

/** Lubang acak dengan jaminan selalu ada satu jalur selebar SUV. */
export function generateHoles(seed: number): RoutePoint[] {
  const rng = mulberry32(seed);
  const holes: RoutePoint[] = [];
  for (const z of ZONES) {
    let placed = 0;
    for (let tries = 0; placed < z.count && tries < z.count * 40; tries++) {
      const h = candidate(rng, z);
      if (!allowed(h, holes)) continue;
      holes.push(h);
      placed++;
    }
  }
  for (let at = blockedAt(holes); at >= 0; at = blockedAt(holes)) {
    let worst = 0;
    holes.forEach((h, i) => { if (Math.abs(h.s - at) < Math.abs(holes[worst].s - at)) worst = i; });
    holes.splice(worst, 1);
  }
  return holes;
}
