import { OMBAK, TRUK } from "./config.ts";
import { CANAL, clamp, headingAt, LAWAN, lerp, roadEdge, safeBlend, smoothstep, toWorld, type RoutePoint } from "./map.ts";

// Letak truk dan ombaknya hanya bergantung pada waktu permainan, jadi server dan klien selalu sepakat tanpa mengirim apa pun.

type Lawan = NonNullable<typeof LAWAN>;
const lurus = (j: Lawan): number => j.from - j.to;
const jauh = (j: Lawan): number => lurus(j) + TRUK.side * 2;
/** Ombak masih merambat ke tepi kiri sesudah truknya lewat. */
const TAIL = 45;
/** Setengah panjang tikungan di mulut jalan samping. */
const BEND = 7;

export interface Truk extends RoutePoint { n: number; x: number; z: number; yaw: number; /** Sedang di jalan besar, bukan di jalan samping. */ onRoad: boolean }

/** Jarak yang sudah ditempuh truk ke-n. */
const gone = (n: number, elapsedMs: number): number => ((elapsedMs - TRUK.first - n * TRUK.every) / 1000) * TRUK.speed;
function active(elapsedMs: number): number[] {
  if (!LAWAN) return [];
  const TRIP = jauh(LAWAN);
  const newest = Math.floor((elapsedMs - TRUK.first) / TRUK.every);
  const out: number[] = [];
  for (let n = Math.max(0, newest); n >= 0 && gone(n, elapsedMs) < TRIP + TAIL; n--) if (newest >= 0) out.push(n);
  return out;
}

/** Semua truk yang sedang terlihat. */
export function trucksAt(elapsedMs: number): Truk[] {
  const out: Truk[] = [];
  const j = LAWAN;
  if (!j) return out;
  for (const n of active(elapsedMs)) {
    const far = gone(n, elapsedMs);
    if (far >= jauh(j)) continue;
    const enter = TRUK.side - far;
    const leave = far - TRUK.side - lurus(j);
    const s = clamp(j.from + enter, j.to, j.from);
    const d = j.lane + Math.max(0, enter, leave);
    const p = toWorld(s, d);
    // Masuk menghadap ke kiri jalan, lurus melawan arah, lalu keluar menghadap ke kanan.
    const turn = lerp(lerp(-Math.PI / 2, 0, smoothstep(BEND, -BEND, enter)), Math.PI / 2, smoothstep(-BEND, BEND, leave));
    out.push({ n, s, d, ...p, yaw: headingAt(s) + Math.PI + turn, onRoad: enter <= 0 && leave <= 0 });
  }
  return out;
}

/** Tepi kiri truk, tempat ombaknya mulai. */
const tepi = (): number => (LAWAN?.lane ?? 0) - TRUK.halfW;
/** Ombaknya hanya di sepanjang saluran. */
const awal = (): number => CANAL.from + 5;
const akhir = (): number => CANAL.to - 3;

/** Letak punggung ombak truk ke-n pada geseran `d`. */
export const crestAt = (n: number, d: number, elapsedMs: number): number =>
  (LAWAN?.from ?? 0) + TRUK.side - gone(n, elapsedMs) - TRUK.halfL + (tepi() - d) / OMBAK.spread;
const reached = (s: number, d: number): boolean => s > awal() && s < akhir() && d < tepi() && d > -roadEdge(s, -1) && safeBlend(s, d) < 0.5;

/** true kalau dalam langkah ini punggung ombak melewati titik yang bergerak dari `was` ke `now`. */
export function waveCrossed(was: RoutePoint, now: RoutePoint, elapsedMs: number, dtMs: number): boolean {
  if (!reached(now.s, now.d)) return false;
  return active(elapsedMs).some((n) => was.s < crestAt(n, was.d, elapsedMs - dtMs) && now.s >= crestAt(n, now.d, elapsedMs));
}

/** Detik sampai ombak berikutnya mengenai kendaraan di titik ini, atau Infinity. */
export function waveIn(s: number, d: number, speed: number, elapsedMs: number): number {
  let soon = Infinity;
  for (const n of active(elapsedMs)) {
    const gap = crestAt(n, d, elapsedMs) - s;
    if (gap <= 0) continue;
    const t = gap / (TRUK.speed + Math.max(0, speed));
    if (t < soon && reached(s + speed * t, d)) soon = t;
  }
  return soon;
}

/** Titik-titik punggung ombak truk ke-n dari badan truk ke tepi kiri, untuk digambar. `power` 0..1 = tingginya. */
export function crestLine(n: number, elapsedMs: number, count: number, out: { s: number; d: number; power: number }[]): void {
  for (let i = 0; i < count; i++) {
    const d = lerp(tepi(), -9, i / (count - 1));
    const s = crestAt(n, d, elapsedMs);
    const edge = smoothstep(awal() - 4, awal() + 4, s) * (1 - smoothstep(akhir() - 4, akhir() + 4, s));
    out[i] = { s, d, power: edge * smoothstep(-9, -6.5, d) * lerp(1, 0.75, i / count) };
  }
}
export const wavesAt = active;
