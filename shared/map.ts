// Rute Mampang ke Kuningan, dipadatkan menjadi ±1.030 m. Nama tempatnya asli, ukurannya dibuat untuk permainan (docs/gameplay.md).
// Koordinat jalan: s = jarak dari awal, d = ke kanan dari as jalan.
// Permukaan air pada menit 0 ada di y = 0, jadi tinggi tanah = −kedalaman awal.

export interface RoutePoint { s: number; d: number }
export interface Vec2 { x: number; z: number }

export const S_MIN = -40;
export const S_MAX = 1075;
export const FINISH_S = 1030;

export interface Sector { id: number; name: string; short: string; from: number; to: number; riseCmPerMin: number }
export const SECTORS: readonly Sector[] = [
  { id: 1, name: "Jalan Pondok Karya", short: "Pondok Karya", from: 0, to: 350, riseCmPerMin: 1 },
  { id: 2, name: "Underpass Mampang", short: "Underpass", from: 350, to: 530, riseCmPerMin: 2 },
  { id: 3, name: "Jalan H.R. Rasuna Said", short: "Rasuna Said", from: 530, to: FINISH_S, riseCmPerMin: 1.5 }
];

/** Atap underpass. */
export const TUNNEL = { from: 372, to: 508, height: 4.6 } as const;
/** Saluran terbuka di kanan Jalan Rasuna Said. Kendaraan tertahan tiang di tepinya. */
export const CANAL = { from: 565, to: 1005, width: 2.6, depth: 1.5 } as const;
export const BUMPS: readonly number[] = [92, 208, 304];

export interface SafePost { id: number; name: string; s: number; d: number; from: number; to: number; side: -1 | 0 | 1; extra: number }
/** Tempat aman: petak yang ditinggikan. `extra` = pelebaran jalan di sisi itu. */
export const SAFE_POSTS: readonly SafePost[] = [
  { id: 0, name: "Pos Siaga", s: -10, d: 0, from: S_MIN, to: 2, side: 0, extra: 0 },
  { id: 1, name: "Teras pos ronda", s: 175, d: -6, from: 164, to: 186, side: -1, extra: 4 },
  { id: 2, name: "Bahu Jalan Mampang Prapatan", s: 335, d: 6.4, from: 324, to: 346, side: 1, extra: 4 },
  { id: 3, name: "Bahu Jalan Rasuna Said", s: 562, d: -10.8, from: 548, to: 576, side: -1, extra: 4 },
  { id: 4, name: "Halte Patra Kuningan", s: 690, d: -9.5, from: 676, to: 704, side: -1, extra: 3 },
  { id: 5, name: "Halte Karet Kuningan", s: 885, d: -9.5, from: 871, to: 899, side: -1, extra: 3 },
  { id: 6, name: "Flyover Kuningan", s: 1042, d: 0, from: FINISH_S, to: S_MAX, side: 0, extra: 0 }
];

/** `gaya` = nomor CAR_STYLES, MOTOR_STYLES, rupa truk 0 sampai 4 (4 = bus sedang), atau rupa bajaj 0 dan 1. `macet` = yang masih menyala dan mengantre, bukan yang mogok. Motor ada penunggangnya. */
export interface Obstacle { kind: "mobil" | "motor" | "truk" | "bus" | "bajaj" | "beton" | "bak"; s: number; d: number; halfW: number; halfL: number; h: number; turn: number; gaya?: number; macet?: boolean }

const CAR_TOP = 1.7;
/** Nomor gaya mulai dari sini di dalam antrean adalah truk. Badannya lebih lebar ke kanan, jadi celah di kirinya tetap. */
const TRUK = 10;
/** Dan mulai dari sini bajaj: lebih kecil dari mobil. */
const BAJAJ = 20;
/** Antrean macet, disusun ke belakang dari kendaraan terdepan di `s`. */
const antre = (s: number, d: number, gaya: readonly number[]): Obstacle[] =>
  gaya.map((g, i) => {
    const at = { s: s - i * 6.3, d: d + ((i * 7) % 3 - 1) * 0.12, turn: ((i * 5) % 3 - 1) * 0.035, macet: true };
    if (g >= BAJAJ) return { ...at, kind: "bajaj", halfW: 0.66, halfL: 1.34, h: CAR_TOP, gaya: g - BAJAJ };
    return g < TRUK ? { ...at, kind: "mobil", halfW: 0.9, halfL: 2.1, h: CAR_TOP, gaya: g } : { ...at, kind: "truk", d: at.d + 0.22, halfW: 1.12, halfL: 3.05, h: 2.9, gaya: g - TRUK };
  });

/** Pemotor yang terjebak macet, masing-masing `[s, d]`. */
const pemotor = (...at: readonly (readonly [number, number])[]): Obstacle[] =>
  at.map(([s, d], i) => ({
    kind: "motor", s, d, halfW: 0.42, halfL: 0.95, h: CAR_TOP, turn: ((i * 5) % 7 - 3) * 0.05, gaya: (i * 3 + Math.round(s)) % 5, macet: true
  }));

export const OBSTACLES: readonly Obstacle[] = [
  // Mobil warga diparkir berseling, supaya Pondok Karya langsung minta berkelok.
  { kind: "mobil", s: 88, d: -2.9, halfW: 0.9, halfL: 2.1, h: CAR_TOP, turn: 0.04, gaya: 2 },
  { kind: "mobil", s: 112, d: 2.9, halfW: 0.9, halfL: 2.1, h: CAR_TOP, turn: 0, gaya: 3 },
  { kind: "mobil", s: 197, d: 2.9, halfW: 0.9, halfL: 2.1, h: CAR_TOP, turn: -0.06, gaya: 6 },
  { kind: "mobil", s: 217, d: -2.9, halfW: 0.9, halfL: 2.1, h: CAR_TOP, turn: 0.05, gaya: 1 },
  { kind: "mobil", s: 260, d: 2.9, halfW: 0.9, halfL: 2.1, h: CAR_TOP, turn: 0.03, gaya: 2 },
  { kind: "bajaj", s: 66, d: 3.0, halfW: 0.66, halfL: 1.34, h: CAR_TOP, turn: 0.06, gaya: 0 },
  { kind: "bak", s: 128, d: -3.4, halfW: 0.5, halfL: 0.8, h: 1.0, turn: 0.2 },
  { kind: "mobil", s: 236, d: -3.0, halfW: 0.9, halfL: 2.1, h: CAR_TOP, turn: -0.1, gaya: 4 },
  { kind: "bak", s: 281, d: 3.3, halfW: 0.5, halfL: 0.8, h: 1.0, turn: 0 },
  { kind: "beton", s: 420, d: 0, halfW: 0.25, halfL: 5, h: 0.95, turn: 0 },
  { kind: "beton", s: 462, d: 0, halfW: 0.25, halfL: 5, h: 0.95, turn: 0 },
  { kind: "bus", s: 634, d: 3.6, halfW: 1.25, halfL: 5.4, h: 3.1, turn: 0.12 },
  { kind: "mobil", s: 742, d: -5.4, halfW: 0.9, halfL: 2.1, h: CAR_TOP, turn: 0.5, gaya: 2 },
  { kind: "beton", s: 800, d: -0.8, halfW: 0.25, halfL: 7, h: 0.95, turn: 0 },
  { kind: "mobil", s: 838, d: -4.6, halfW: 0.9, halfL: 2.1, h: CAR_TOP, turn: -0.3, gaya: 3 },
  { kind: "mobil", s: 948, d: 3.4, halfW: 0.9, halfL: 2.1, h: CAR_TOP, turn: 0.2, gaya: 4 },
  { kind: "beton", s: 975, d: 1.2, halfW: 0.25, halfL: 7, h: 0.95, turn: 0 },
  // Mobil yang ragu turun ke underpass.
  ...antre(331.5, -2.7, [2, 7, 5, 3]),
  // Tertahan di belakang bus mogok. Lajur kiri dan celah di antara dua baris tetap bisa dilewati.
  ...antre(624, 3.7, [1, 5, 2, 1]),
  ...antre(627, 0.1, [4, 7, 6]),
  // Tertahan di belakang mobil mogok di Rasuna Said.
  ...antre(830.5, -4.7, [3, 6, 2, 4]),
  // Warga menyelamatkan mobilnya ke atas flyover.
  ...antre(1065, -4.3, [0, 5, 1]),

  // Jam pulang kantor. Antrean menutup lajur yang dalam, dan setiap beberapa mobil ada celah untuk pindah sisi.
  ...antre(318, 2.9, [0, 20, 1]),
  ...antre(558, 3.2, [1, 21]),
  ...antre(590, 3.6, [2, 11, 3]),
  ...antre(585, -7.7, [5]),
  ...antre(664, 3.7, [7, 10, 4, 12]), ...antre(667, 0.4, [3, 5, 0, 6]),
  ...antre(700, 3.6, [14, 3, 0, 4]), ...antre(697, 0.3, [6, 4, 7]),
  ...antre(738, 4.2, [11, 20]),
  ...antre(772, -7.5, [1, 5, 7]), ...antre(767, -4.4, [2, 3]),
  ...antre(833, -7.7, [0, 21, 5, 1]),
  ...antre(875, 4.7, [2, 6]),
  ...antre(925, 3.9, [7, 14, 2, 13]), ...antre(928, 0.6, [1, 5, 3, 0]),
  ...antre(966, 4.2, [12, 20]), ...antre(958, 0.8, [6, 0]),
  ...antre(1000, 3.2, [2, 7, 1]),
  ...pemotor(
    [50, 3.2], [76, -3.2], [101, 3.2], [192, -3.2], [230, 3.2], [250, -3.2], [273, -3.2],
    [337, 1.6], [343, -3.6], [514, -3.9], [521, 4], [530, 3.6],
    [574, 1.2], [597, -1.6], [604, -7.9], [641, -1.8], [645, -8], [657, -2], [672, 1.8], [687, -1.2], [709, 2.6], [716, 0.4],
    [728, -7.6], [747, 3], [755, -4.2], [778, -6], [812, 0.2], [824, 0.1], [845, -7.4], [852, 0.4], [879, 2.6],
    [904, 1.2], [917, -1.6], [936, 2.4], [942, -8], [952, -1.4], [968, -1.8], [984, 3.4], [993, 0.6], [1008, -4.2]
  )
];

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export function smoothstep(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// ---------- As jalan ----------

const BENDS: readonly (readonly [number, number, number])[] = [
  [108, 142, 1.15],
  [212, 250, -1.25],
  [286, 318, 0.55],
  [548, 600, -0.6],
  [708, 780, 0.45],
  [900, 960, -0.35]
];

const COUNT = S_MAX - S_MIN + 1;
const PX = new Float64Array(COUNT);
const PZ = new Float64Array(COUNT);
const PH = new Float64Array(COUNT);
{
  let x = 0;
  let z = S_MIN;
  let h = 0;
  for (let i = 0; i < COUNT; i++) {
    PX[i] = x;
    PZ[i] = z;
    PH[i] = h;
    const s = S_MIN + i + 0.5;
    const bend = BENDS.find(([a, b]) => s >= a && s < b);
    const dh = bend ? bend[2] / (bend[1] - bend[0]) : 0;
    x += Math.sin(h + dh / 2);
    z += Math.cos(h + dh / 2);
    h += dh;
  }
}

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

function halfWidth(s: number): number {
  let w = lerp(4, 5, smoothstep(336, 356, s));
  w = lerp(w, 9, smoothstep(522, 552, s));
  return lerp(w, 5.5, smoothstep(1012, 1036, s)) + 2.5 * (1 - smoothstep(-6, 2, s));
}

/** Jarak dari as jalan ke tepi. side −1 = kiri, 1 = kanan. */
export function roadEdge(s: number, side: -1 | 1): number {
  let w = halfWidth(s);
  for (const p of SAFE_POSTS) {
    if (p.side === side) w += p.extra * smoothstep(p.from - 3, p.from + 1, s) * (1 - smoothstep(p.to - 1, p.to + 3, s));
  }
  return w;
}

export const inCanalStretch = (s: number): boolean => s > CANAL.from && s < CANAL.to;

export function walkEdge(s: number, side: -1 | 1): number {
  return roadEdge(s, side) + (side === 1 && inCanalStretch(s) ? CANAL.width : 0);
}

// ---------- Kedalaman ----------

const LANE_KEYS: readonly (readonly [number, number])[] = [
  [352, 0], [382, -2.7], [428, -2.7], [462, 2.7], [504, 2.7], [545, 0], [598, -5], [716, -5], [776, 4], [846, 4], [902, -5], [982, -5], [1022, 0]
];
/** Tengah jalur dangkal di underpass dan di Jalan Rasuna Said. Sebelum underpass seluruh jalan dangkal. */
export function shallowLane(s: number): number {
  if (s <= LANE_KEYS[0][0]) return LANE_KEYS[0][1];
  for (let i = 1; i < LANE_KEYS.length; i++) {
    const [b, vb] = LANE_KEYS[i];
    if (s <= b) return lerp(LANE_KEYS[i - 1][1], vb, smoothstep(LANE_KEYS[i - 1][0], b, s));
  }
  return 0;
}
export const SHALLOW_HALF_WIDTH = 1.25;

/** 0 di jalur dangkal, 1 di luarnya. */
const offLane = (s: number, d: number): number => smoothstep(SHALLOW_HALF_WIDTH, SHALLOW_HALF_WIDTH + 0.9, Math.abs(d - shallowLane(s)));
// Dalamnya air mengikuti laporan di docs/gameplay.md: cekungan Pondok Karya 50 cm saat mulai surut, underpass 40 sampai 50 cm, Rasuna Said 40 sampai 50 cm dengan satu lajur dangkal.
function kampungDepth(s: number, d: number): number {
  const v = 0.21 + 0.06 * Math.sin(s * 0.055 + 0.6) * Math.cos(d * 0.22);
  const bowl = smoothstep(222, 240, s) * (1 - smoothstep(282, 300, s));
  return bowl === 0 ? v : lerp(v, 0.5, bowl * offLane(s, d));
}
function underpassDepth(s: number, d: number): number {
  const inside = smoothstep(352, 392, s) * (1 - smoothstep(490, 528, s));
  return lerp(0.25, lerp(0.24, 0.5, offLane(s, d)), inside);
}
function rasunaDepth(s: number, d: number): number {
  const shallow = 0.22 + 0.04 * Math.sin(s * 0.045 + 1);
  const main = 0.47 + 0.06 * Math.sin(s * 0.031 + d * 0.3);
  return lerp(shallow, main, offLane(s, d));
}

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
  let v = kampungDepth(s, d);
  if (s > 340) v = lerp(v, underpassDepth(s, d), smoothstep(340, 358, s));
  if (s > 520) v = lerp(v, rasunaDepth(s, d), smoothstep(520, 546, s));
  v = lerp(-0.3, v, smoothstep(0, 22, s));
  if (s > 1008) v = lerp(v, -3.4, smoothstep(1008, 1072, s) ** 0.8);
  const edge = roadEdge(s, 1);
  if (inCanalStretch(s) && d > edge - 0.1) return lerp(v, CANAL.depth, smoothstep(edge - 0.1, edge + 0.5, d));
  return lerp(v, -0.12, safeBlend(s, d));
}

export function riseRate(s: number): number {
  return lerp(lerp(1, 2, smoothstep(338, 362, s)), 1.5, smoothstep(518, 542, s)) / 100;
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

/** Arus sebagai kecepatan dunia, m/s. Hanya di Jalan Rasuna Said. */
export function currentAt(s: number, d: number, elapsedMs: number): Vec2 {
  const zone = smoothstep(562, 582, s) * (1 - smoothstep(996, 1012, s));
  if (zone === 0) return { x: 0, z: 0 };
  const depth = depthAt(s, d, elapsedMs);
  const pulse = 1 + 0.5 * Math.sin(s * 0.05 + elapsedMs * 0.0003);
  const side = pulse * zone * smoothstep(0.28, 0.5, depth) * (1 - safeBlend(s, d));
  if (side === 0) return { x: 0, z: 0 };
  const h = headingAt(s);
  const canal = inCanalStretch(s) && d > roadEdge(s, 1);
  const across = canal ? 0 : side;
  const along = canal ? 0.9 : side * 0.15;
  return { x: -Math.cos(h) * across + Math.sin(h) * along, z: Math.sin(h) * across + Math.cos(h) * along };
}

// ---------- Kotak rintangan di koordinat dunia ----------

export interface Box { x: number; z: number; yaw: number; halfW: number; halfL: number }
export const OBSTACLE_BOXES: readonly Box[] = OBSTACLES.map((o) => {
  const p = toWorld(o.s, o.d);
  return { x: p.x, z: p.z, yaw: headingAt(o.s) + o.turn, halfW: o.halfW, halfL: o.halfL };
});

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

/** Tempat kering berikutnya di depan jarak `s`. Di ujung rute hasilnya flyover. */
export function nextSafePost(s: number): SafePost {
  return SAFE_POSTS.find((p) => p.from > s) ?? SAFE_POSTS[SAFE_POSTS.length - 1];
}
