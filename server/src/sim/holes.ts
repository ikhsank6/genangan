import { HOLES, VEHICLES } from "../../../shared/config.ts";
import {
  asCabang, BUMPS, CABANG, FINISH_S, jalurCabang, lebarCabang, MISI_IDS, OBSTACLES, pakaiRute, roadEdge, RUTE, safeBlend, SAFE_POSTS, shallowLane, toWorld, type DefRute, type RoutePoint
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

/** Satu meter jalan. Sel ke-i ada di d = pusat + (i − LATERAL) × CELL. */
interface Baris { pusat: number; ruas: number; open: Uint8Array }
const siap = new Map<string, Baris[]>();

/** Sel yang bisa dilewati SUV tanpa menghitung lubang. Sama untuk semua permainan di rute ini. */
function baris(ruas: number): Baris[] {
  const kunci = `${RUTE.id}:${ruas}`;
  const ada = siap.get(kunci);
  if (ada) return ada;
  const c = ruas ? CABANG[ruas - 1] : null;
  const out: Baris[] = [];
  for (let s = 0; s <= FINISH_S; s++) {
    if (c && (s <= c.from || s >= c.to)) {
      out.push(baris(0)[s]);
      continue;
    }
    const pusat = c ? Math.round(asCabang(c, s) / CELL) * CELL : 0;
    const w = c ? lebarCabang(c, s) : 0;
    const half = c ? HALF_WIDTH * (w / c.lebar) : HALF_WIDTH;
    const lo = (c ? asCabang(c, s) - w : -roadEdge(s, -1)) + half;
    const hi = (c ? asCabang(c, s) + w : roadEdge(s, 1)) - half;
    const open = new Uint8Array(LATERAL * 2 + 1);
    const dekat = OBSTACLES.filter((o) => Math.abs(s - o.s) < o.halfL + 1);
    for (let i = 0; i < open.length; i++) {
      const d = pusat + (i - LATERAL) * CELL;
      if (d < lo || d > hi) continue;
      if (!dekat.some((o) => Math.abs(d - o.d) < o.halfW + HALF_WIDTH + 0.15)) open[i] = 1;
    }
    out.push({ pusat, ruas: c ? ruas : 0, open });
  }
  siap.set(kunci, out);
  return out;
}
/** Jalan utama dengan beberapa cabang di tengahnya. */
function susun(lewat: readonly number[]): readonly Baris[] {
  if (lewat.length < 2) return baris(lewat[0] ?? 0);
  return baris(0).map((b, s) => {
    const r = lewat.find((q) => s > CABANG[q - 1].from && s < CABANG[q - 1].to);
    return r ? baris(r)[s] : b;
  });
}

/** Dihitung sekali saat server menyala, supaya ruang pertama tiap misi tidak menahan ruang lain. */
export function siapkanRute(): void {
  for (const id of MISI_IDS) {
    pakaiRute(id);
    for (let ruas = 0; ruas <= CABANG.length; ruas++) baris(ruas);
  }
}

interface Search { blocked: number; pusat: number; rows: Uint8Array[]; jalan: readonly Baris[] }

function search(holes: readonly RoutePoint[], lewat: readonly number[]): Search {
  const need = HALF_WIDTH + HOLES.radius;
  const byS = new Map<number, RoutePoint[]>();
  for (const h of holes) {
    for (let s = Math.floor(h.s) - 1; s <= Math.ceil(h.s) + 1; s++) byS.set(s, [...(byS.get(s) ?? []), h]);
  }
  const jalan = susun(lewat);
  const rows = [jalan[0].open];
  for (let s = 1; s < jalan.length; s++) {
    const reach = rows[s - 1];
    const { open, pusat, ruas } = jalan[s];
    // Di dalam satu jalan selnya ikut bergeser dengan as jalannya. Saat pindah jalan, geserannya dihitung ulang.
    const geser = ruas === jalan[s - 1].ruas ? 0 : Math.round((pusat - jalan[s - 1].pusat) / CELL);
    const near = byS.get(s);
    const next = new Uint8Array(open.length);
    let any = false;
    for (let i = 0; i < next.length; i++) {
      const j = i + geser;
      if (!open[i] || !(reach[j] || reach[j - 1] || reach[j + 1])) continue;
      if (near?.some((h) => Math.abs(pusat + (i - LATERAL) * CELL - h.d) < need)) continue;
      next[i] = 1;
      any = true;
    }
    if (!any) return { blocked: s, pusat, rows, jalan };
    rows.push(next);
  }
  return { blocked: -1, pusat: 0, rows, jalan };
}

/** −1 jika ada jalur selebar SUV, atau posisi s tempat jalannya tertutup. `lewat` = cabang yang dilalui, dinomori dari 1. */
export const blockedAt = (holes: readonly RoutePoint[], lewat: readonly number[] = []): number => search(holes, lewat).blocked;

/** Jalur dangkal di jalan utama atau di cabang. */
export const jalurDangkal = (s: number, ruas: number): number => (ruas ? jalurCabang(CABANG[ruas - 1], s) : shallowLane(s));

/** Posisi d untuk tiap meter jalur aman yang paling dekat dengan `prefer`, atau null jika tertutup. */
export function safePath(holes: readonly RoutePoint[], prefer: (s: number, ruas: number) => number = jalurDangkal, lewat: readonly number[] = []): number[] | null {
  const { blocked, rows, jalan } = search(holes, lewat);
  if (blocked >= 0) return null;
  const path: number[] = [];
  let options = [...rows[rows.length - 1].keys()];
  for (let s = rows.length - 1; s >= 0; s--) {
    const { pusat, ruas } = jalan[s];
    const want = (prefer(s, ruas) - pusat) / CELL + LATERAL;
    const i = options.filter((j) => rows[s][j]).sort((x, y) => Math.abs(x - want) - Math.abs(y - want))[0];
    path[s] = pusat + (i - LATERAL) * CELL;
    const j = s > 0 && ruas !== jalan[s - 1].ruas ? i + Math.round((pusat - jalan[s - 1].pusat) / CELL) : i;
    options = [j - 1, j, j + 1];
  }
  return path;
}

function candidate(rng: Rng, z: DefRute["lubang"][number]): RoutePoint {
  const s = z.from + rng() * (z.to - z.from);
  const left = roadEdge(s, -1) - 0.7;
  const right = roadEdge(s, 1) - 0.7;
  if (z.selokan && rng() < 0.6) {
    const near = 0.2 + rng() * 1.3;
    return { s, d: rng() < 0.5 ? -left + near : right - near };
  }
  if (!z.selokan && rng() < 0.35) return { s, d: shallowLane(s) + (rng() - 0.5) * 2 };
  return { s, d: -left + rng() * (left + right) };
}

function allowed(h: RoutePoint, placed: readonly RoutePoint[], bumps: readonly number[]): boolean {
  if (safeBlend(h.s, h.d) > 0.05) return false;
  const p = toWorld(h.s, h.d);
  for (const post of SAFE_POSTS) {
    const q = toWorld(post.s, post.d);
    if (Math.hypot(p.x - q.x, p.z - q.z) < HOLES.clearOfStart) return false;
  }
  if (bumps.some((b) => Math.abs(b - h.s) < 2)) return false;
  if (OBSTACLES.some((o) => Math.abs(h.s - o.s) < o.halfL + 0.8 && Math.abs(h.d - o.d) < o.halfW + 0.8)) return false;
  return placed.every((o) => Math.hypot(o.s - h.s, o.d - h.d) > 3.2);
}

/** Lubang acak dengan jaminan selalu ada satu jalur selebar SUV, di jalan utama maupun lewat tiap cabangnya. */
export function generateHoles(seed: number): RoutePoint[] {
  const rng = mulberry32(seed);
  const holes: RoutePoint[] = [];
  const sebar = (count: number, bumps: readonly number[], next: () => RoutePoint): void => {
    let placed = 0;
    for (let tries = 0; placed < count && tries < count * 40; tries++) {
      const h = next();
      if (!allowed(h, holes, bumps)) continue;
      holes.push(h);
      placed++;
    }
  };
  for (const z of RUTE.lubang) sebar(z.count, BUMPS, () => candidate(rng, z));
  for (const c of CABANG) {
    sebar(c.lubang, c.bumps, () => {
      const s = c.from + c.landai + rng() * (c.to - c.from - 2 * c.landai);
      return { s, d: asCabang(c, s) + (rng() * 2 - 1) * (c.lebar - 0.7) };
    });
  }
  for (let ruas = 0; ruas <= CABANG.length; ruas++) {
    const lewat = ruas ? [ruas] : [];
    for (let r = search(holes, lewat); r.blocked >= 0; r = search(holes, lewat)) {
      const jarak = (h: RoutePoint): number => Math.abs(h.s - r.blocked) + (Math.abs(h.d - r.pusat) > 11 ? 1000 : 0);
      if (!holes.length) throw new Error(`Rintangan menutup seluruh jalan di s ${r.blocked}, ruas ${ruas}`);
      let worst = 0;
      holes.forEach((h, i) => { if (jarak(h) < jarak(holes[worst])) worst = i; });
      holes.splice(worst, 1);
    }
  }
  return holes;
}
