// Rute yang sedang dimainkan. Datanya di shared/rute/, dipasang lewat `pakaiRute`. Nama tempatnya asli, ukurannya dibuat untuk permainan (docs/gameplay.md).
// Koordinat jalan: s = jarak dari awal, d = ke kanan dari as jalan utama. Cabang memakai koordinat yang sama, jadi letaknya di d yang jauh.
// Permukaan air pada menit 0 ada di y = 0, jadi tinggi tanah = −kedalaman awal.
import { clamp, jejak, lerp, smoothstep } from "./hitung.ts";
import { misi } from "./rute/index.ts";
import type { Cabang, DefRute, MisiId, Obstacle, SafePost, Sector } from "./rute/jenis.ts";

export { clamp, lerp, smoothstep } from "./hitung.ts";
export { MISI, MISI_IDS, misi } from "./rute/index.ts";
export type { Cabang, DefRute, MisiId, Obstacle, SafePost, Sector } from "./rute/jenis.ts";

export interface RoutePoint { s: number; d: number }
export interface Vec2 { x: number; z: number }
/** `ruas` 0 = jalan utama, 1 dan seterusnya = cabang ke-(ruas − 1). */
export type Rintangan = Obstacle & { ruas: number };

export const S_MIN = -40;
/** Jalan masih tergambar sejauh ini sesudah garis tujuan. */
const LEWAT = 45;
const JAUH = 1e9;
const TANPA_TEROWONGAN = { from: JAUH, to: JAUH, height: 4.6 };
const TANPA_SALURAN = { from: JAUH, to: JAUH, width: 0, depth: 0 };

interface Siap { def: DefRute; px: Float64Array; pz: Float64Array; ph: Float64Array; obstacles: readonly Rintangan[]; boxes: readonly Box[] }
const siap = new Map<MisiId, Siap>();

// Semua yang di bawah ini berganti isi saat `pakaiRute` memasang rute lain. Jangan disalin ke konstanta modul.
export let RUTE: DefRute = misi("");
export let FINISH_S = 0;
export let S_MAX = 0;
export let SECTORS: readonly Sector[] = [];
export let TUNNEL: { from: number; to: number; height: number } = TANPA_TEROWONGAN;
export let CANAL: { from: number; to: number; width: number; depth: number } = TANPA_SALURAN;
/** Jalur truk yang melawan arah. */
export let LAWAN: DefRute["truk"] = null;
/** Polisi tidur di jalan utama. Milik cabang ada di `CABANG`. */
export let BUMPS: readonly number[] = [];
/** Tempat aman: petak yang ditinggikan. `extra` = pelebaran jalan di sisi itu. */
export let SAFE_POSTS: readonly SafePost[] = [];
export let CABANG: readonly Cabang[] = [];
export let OBSTACLES: readonly Rintangan[] = [];
export let OBSTACLE_BOXES: readonly Box[] = [];
let PX: Float64Array = new Float64Array(1);
let PZ = PX;
let PH = PX;
let COUNT = 1;

function pasang(r: Siap | { def: DefRute; px: Float64Array; pz: Float64Array; ph: Float64Array }): void {
  RUTE = r.def;
  FINISH_S = r.def.finish;
  S_MAX = r.def.finish + LEWAT;
  SECTORS = r.def.sectors;
  TUNNEL = r.def.tunnel ?? TANPA_TEROWONGAN;
  CANAL = r.def.canal ?? TANPA_SALURAN;
  LAWAN = r.def.truk;
  BUMPS = r.def.bumps;
  SAFE_POSTS = r.def.posts;
  CABANG = r.def.cabang;
  PX = r.px;
  PZ = r.pz;
  PH = r.ph;
  COUNT = r.px.length;
}

function siapkan(def: DefRute): Siap {
  const count = def.finish + LEWAT - S_MIN + 1;
  const px = new Float64Array(count), pz = new Float64Array(count), ph = new Float64Array(count);
  let x = 0, z = S_MIN, h = 0;
  for (let i = 0; i < count; i++) {
    px[i] = x;
    pz[i] = z;
    ph[i] = h;
    const s = S_MIN + i + 0.5;
    const bend = def.bends.find(([a, b]) => s >= a && s < b);
    const dh = bend ? bend[2] / (bend[1] - bend[0]) : 0;
    x += Math.sin(h + dh / 2);
    z += Math.cos(h + dh / 2);
    h += dh;
  }
  pasang({ def, px, pz, ph });
  const obstacles: Rintangan[] = [
    ...def.obstacles.map((o) => ({ ...o, ruas: 0 })),
    ...def.cabang.flatMap((c, i) => c.isi.map((o) => ({ ...o, d: o.d + asCabang(c, o.s), turn: o.turn - serong(c, o.s), ruas: i + 1 })))
  ];
  const boxes = obstacles.map((o) => {
    const p = toWorld(o.s, o.d);
    return { x: p.x, z: p.z, yaw: headingAt(o.s) + o.turn, halfW: o.halfW, halfL: o.halfL };
  });
  return { def, px, pz, ph, obstacles, boxes };
}

/** Memasang rute sebuah misi. Murah kalau rutenya sama, jadi server memanggilnya di awal tiap langkah ruang. */
export function pakaiRute(id: string): void {
  const def = misi(id);
  if (RUTE === def && OBSTACLES.length > 0) return;
  let r = siap.get(def.id);
  if (!r) siap.set(def.id, (r = siapkan(def)));
  pasang(r);
  OBSTACLES = r.obstacles;
  OBSTACLE_BOXES = r.boxes;
}

// ---------- As jalan ----------

export function headingAt(s: number): number {
  const f = clamp(s - S_MIN, 0, COUNT - 1.001);
  const i = Math.floor(f);
  return lerp(PH[i], PH[i + 1], f - i);
}

export function toWorld(s: number, d: number): Vec2 {
  const f = clamp(s - S_MIN, 0, COUNT - 1.001);
  const i = Math.floor(f);
  const t = f - i;
  const h = lerp(PH[i], PH[i + 1], t);
  return { x: lerp(PX[i], PX[i + 1], t) - Math.cos(h) * d, z: lerp(PZ[i], PZ[i + 1], t) + Math.sin(h) * d };
}

export function toRoute(x: number, z: number): RoutePoint {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < COUNT; i += 12) {
    const d = (PX[i] - x) ** 2 + (PZ[i] - z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  for (let i = Math.max(0, best - 12), end = Math.min(COUNT - 1, best + 12); i <= end; i++) {
    const d = (PX[i] - x) ** 2 + (PZ[i] - z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const h = PH[best];
  const dx = x - PX[best];
  const dz = z - PZ[best];
  const along = clamp(dx * Math.sin(h) + dz * Math.cos(h), -1, 1);
  const s = S_MIN + best + along;
  const h2 = headingAt(s);
  const c = toWorld(s, 0);
  return { s, d: -(x - c.x) * Math.cos(h2) + (z - c.z) * Math.sin(h2) };
}

// ---------- Lebar jalan ----------

const halfWidth = (s: number): number => jejak(RUTE.lebar, s) + 2.5 * (1 - smoothstep(-6, 2, s));

/** Jarak dari as jalan ke tepi jalan utama. side −1 = kiri, 1 = kanan. */
export function roadEdge(s: number, side: -1 | 1): number {
  let w = halfWidth(s);
  for (const p of SAFE_POSTS) {
    if (p.side === side) w += p.extra * smoothstep(p.from - 3, p.from + 1, s) * (1 - smoothstep(p.to - 1, p.to + 3, s));
  }
  return w;
}

// ---------- Cabang ----------

/** As cabang pada jarak `s`. Di mulutnya masih di dalam jalan utama. */
export const asCabang = (c: Cabang, s: number): number =>
  c.sisi * lerp(Math.max(0, halfWidth(s) - c.lebar - 0.3), c.jauh, smoothstep(c.from, c.from + c.landai, s) * (1 - smoothstep(c.to - c.landai, c.to, s)));
const miring = (c: Cabang, s: number): number => asCabang(c, s + 0.5) - asCabang(c, s - 0.5);
/** Sudut cabang terhadap jalan utama. Positif = ke kanan. */
export const serong = (c: Cabang, s: number): number => Math.atan(miring(c, s));
/** Setengah lebar cabang diukur ke samping. */
export const lebarCabang = (c: Cabang, s: number): number => c.lebar * Math.hypot(1, miring(c, s));
const adaCabang = (c: Cabang, s: number): boolean => s > c.from && s < c.to;
/** Jalur dangkal di dalam cabang, sedikit berkelok. */
export const jalurCabang = (c: Cabang, s: number): number => asCabang(c, s) + 0.9 * Math.sin(s * 0.06);

export interface Bidang { lo: number; hi: number; ruas: number }
/** Bagian yang bisa dilalui pada jarak `s`, dari kiri ke kanan. Cabang yang masih menempel di mulutnya menyatu dengan jalan utama. */
export function jalanAt(s: number): Bidang[] {
  const utama: Bidang = { lo: -roadEdge(s, -1), hi: roadEdge(s, 1), ruas: 0 };
  const out: Bidang[] = [utama];
  CABANG.forEach((c, i) => {
    if (!adaCabang(c, s)) return;
    const as = asCabang(c, s), w = lebarCabang(c, s);
    if (as - w > utama.hi || as + w < utama.lo) out.push({ lo: as - w, hi: as + w, ruas: i + 1 });
    else {
      utama.lo = Math.min(utama.lo, as - w);
      utama.hi = Math.max(utama.hi, as + w);
    }
  });
  return out.length === 1 ? out : out.sort((a, b) => a.lo - b.lo);
}

/** Cabang tempat titik ini berada, dan seberapa penuh ia sudah keluar dari jalan utama, 0..1. */
function diCabang(s: number, d: number): { c: Cabang; i: number; k: number } | null {
  let hasil: { c: Cabang; i: number; k: number } | null = null;
  let dekat = Infinity;
  for (let i = 0; i < CABANG.length; i++) {
    const c = CABANG[i];
    if (!adaCabang(c, s) || d * c.sisi <= 0) continue;
    const jarak = Math.abs(d - asCabang(c, s)) - lebarCabang(c, s);
    if (jarak >= dekat || jarak > 3) continue;
    const edge = roadEdge(s, c.sisi);
    const k = smoothstep(edge - 1, edge + 1, d * c.sisi);
    if (k === 0) continue;
    dekat = jarak;
    hasil = { c, i, k };
  }
  return hasil;
}

/** 0 = jalan utama, 1 dan seterusnya = cabang ke-(ruas − 1). */
export function ruasAt(s: number, d: number): number {
  const di = diCabang(s, d);
  return di && di.k > 0.5 ? di.i + 1 : 0;
}
/** Arah jalan di titik ini. Di belokan cabang ikut menyerong. */
export function arahJalan(s: number, d: number): number {
  const di = diCabang(s, d);
  return headingAt(s) - (di ? serong(di.c, s) * di.k : 0);
}
/** Geseran terdekat yang masih di jalan untuk badan selebar `ext` ke tiap sisi. `ruas` memaksa tetap di satu jalan. */
export function tahanDiJalan(s: number, d: number, ext: number, ruas?: number): number {
  const semua = jalanAt(s);
  let best = d;
  let jarak = Infinity;
  semua.forEach((b, i) => {
    if (ruas !== undefined && b.ruas !== ruas && semua.some((q) => q.ruas === ruas)) return;
    // Di ujung pulau pemisah tepinya masih rapat, jadi badan digeser pelan dan tidak meloncat.
    const kiri = i > 0 ? Math.min(ext, b.lo - semua[i - 1].hi) : ext;
    const kanan = i < semua.length - 1 ? Math.min(ext, semua[i + 1].lo - b.hi) : ext;
    const lo = b.lo + kiri, hi = b.hi - kanan;
    const at = lo > hi ? (lo + hi) / 2 : clamp(d, lo, hi);
    if (Math.abs(at - d) < jarak) { jarak = Math.abs(at - d); best = at; }
  });
  return best;
}

const TROTOAR = 2.9;
/** true di mulut cabang: di sisi ini tidak ada trotoar maupun saluran. */
export function mulut(s: number, side: -1 | 1): boolean {
  if (CABANG.length === 0) return false;
  const edge = roadEdge(s, side);
  const luar = edge + TROTOAR + (side === 1 && s > CANAL.from && s < CANAL.to ? CANAL.width : 0);
  return CABANG.some((c) => {
    if (c.sisi !== side || !adaCabang(c, s)) return false;
    const as = Math.abs(asCabang(c, s)), w = lebarCabang(c, s);
    return as + w > edge + 0.05 && as - w < luar;
  });
}

export const inCanalStretch = (s: number): boolean => s > CANAL.from && s < CANAL.to && !mulut(s, 1);

export function walkEdge(s: number, side: -1 | 1): number {
  return roadEdge(s, side) + (side === 1 && inCanalStretch(s) ? CANAL.width : 0);
}

// ---------- Kedalaman ----------

/** Tengah jalur dangkal jalan utama. */
export const shallowLane = (s: number): number => jejak(RUTE.jalur, s);
export const SHALLOW_HALF_WIDTH = 1.25;

/** 0 di jalur dangkal, 1 di luarnya. */
const offLane = (s: number, d: number): number => smoothstep(SHALLOW_HALF_WIDTH, SHALLOW_HALF_WIDTH + 0.9, Math.abs(d - shallowLane(s)));

/** Seberapa penuh titik ini berada di petak aman, 0..1. */
export function safeBlend(s: number, d: number): number {
  let k = 0;
  for (const p of SAFE_POSTS) {
    if (p.side === 0) continue;
    const along = smoothstep(p.from, p.from + 3, s) * (1 - smoothstep(p.to - 3, p.to, s));
    if (along === 0) continue;
    const w = halfWidth(s);
    k = Math.max(k, along * smoothstep(w - 1.6, w + 0.2, d * p.side));
  }
  return k;
}

/** Kedalaman pada menit 0. Negatif berarti kering. */
export function baseDepth(s: number, d: number): number {
  const di = diCabang(s, d);
  let v = di && di.k === 1 ? 0 : RUTE.dalam(s, d, offLane(s, d));
  if (di) v = lerp(v, lerp(di.c.dangkal, di.c.dalam, smoothstep(0.8, 1.6, Math.abs(d - jalurCabang(di.c, s)))), di.k);
  v = lerp(-0.3, v, smoothstep(0, 22, s));
  const { from, to, tinggi } = RUTE.tanjak;
  if (s > from) v = lerp(v, -tinggi, smoothstep(from, to, s) ** 0.8);
  if (di) return v;
  if (d > 0 && inCanalStretch(s)) {
    const edge = roadEdge(s, 1);
    if (d > edge - 0.1 && d < edge + CANAL.width) return lerp(v, CANAL.depth, smoothstep(edge - 0.1, edge + 0.5, d));
  }
  return lerp(v, -0.12, safeBlend(s, d));
}

export function riseRate(s: number): number {
  let v = SECTORS[0].riseCmPerMin;
  for (let i = 1; i < SECTORS.length; i++) v = lerp(v, SECTORS[i].riseCmPerMin, smoothstep(SECTORS[i].from - 12, SECTORS[i].from + 12, s));
  return v / 100;
}
/** Kenaikan muka air sejak mulai, meter. */
export const waterRise = (s: number, elapsedMs: number): number => (riseRate(s) * elapsedMs) / 60_000;
export const depthAt = (s: number, d: number, elapsedMs: number): number => baseDepth(s, d) + waterRise(s, elapsedMs);
export const groundY = (s: number, d: number): number => -baseDepth(s, d);
export const groundAtWorld = (x: number, z: number): number => {
  const { s, d } = toRoute(x, z);
  return groundY(s, d);
};

export function sectorAt(s: number): Sector {
  return SECTORS.find((q) => s < q.to) ?? SECTORS[SECTORS.length - 1];
}

/** Arus sebagai kecepatan dunia, m/s. Hanya di jalan utama, di bagian yang disebut rutenya. */
export function currentAt(s: number, d: number, elapsedMs: number): Vec2 {
  const arus = RUTE.arus;
  const zone = arus ? smoothstep(arus.from - 10, arus.from + 10, s) * (1 - smoothstep(arus.to - 8, arus.to + 8, s)) : 0;
  if (zone === 0) return { x: 0, z: 0 };
  const di = diCabang(s, d);
  const depth = depthAt(s, d, elapsedMs);
  const pulse = 1 + 0.5 * Math.sin(s * 0.05 + elapsedMs * 0.0003);
  const side = pulse * zone * smoothstep(0.28, 0.5, depth) * (1 - safeBlend(s, d)) * (1 - (di?.k ?? 0));
  if (side === 0) return { x: 0, z: 0 };
  const h = headingAt(s);
  const canal = !di && inCanalStretch(s) && d > roadEdge(s, 1);
  const across = canal ? 0 : side;
  const along = canal ? 0.9 : side * 0.15;
  return { x: -Math.cos(h) * across + Math.sin(h) * along, z: Math.sin(h) * across + Math.cos(h) * along };
}

/** true kalau kendaraan baru saja melewati polisi tidur di jalannya. */
export function lewatGundukan(was: RoutePoint, now: RoutePoint): boolean {
  if (was.s === now.s) return false;
  const ruas = ruasAt(now.s, now.d);
  return (ruas ? CABANG[ruas - 1].bumps : BUMPS).some((s) => (was.s - s) * (now.s - s) <= 0);
}

// ---------- Kotak rintangan di koordinat dunia ----------

export interface Box { x: number; z: number; yaw: number; halfW: number; halfL: number }

/** Titik lokal (kanan-kiri, depan-belakang) ke dunia. */
export function localToWorld(b: { x: number; z: number; yaw: number }, lx: number, lz: number): Vec2 {
  const sin = Math.sin(b.yaw);
  const cos = Math.cos(b.yaw);
  return { x: b.x + cos * lx + sin * lz, z: b.z - sin * lx + cos * lz };
}
export function worldToLocal(b: { x: number; z: number; yaw: number }, x: number, z: number): { lx: number; lz: number } {
  const dx = x - b.x;
  const dz = z - b.z;
  const sin = Math.sin(b.yaw);
  const cos = Math.cos(b.yaw);
  return { lx: cos * dx - sin * dz, lz: sin * dx + cos * dz };
}
export function distanceToBox(b: Box, x: number, z: number): number {
  const { lx, lz } = worldToLocal(b, x, z);
  return Math.hypot(Math.max(0, Math.abs(lx) - b.halfW), Math.max(0, Math.abs(lz) - b.halfL));
}

export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

pakaiRute("mampang");
