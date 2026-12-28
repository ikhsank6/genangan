import * as THREE from "three";
import { baseDepth, headingAt, inCanalStretch, lerp, riseRate, roadEdge, S_MAX, S_MIN, safeBlend, shallowLane, toRoute, toWorld, TUNNEL, walkEdge } from "../../shared/map.ts";

const ROW = 2;
const COLS = 20;
export const CHUNK = 60;
export const KERB = 0.62;

export const chunkCount = Math.ceil((S_MAX - S_MIN) / CHUNK);
export const chunkRange = (i: number): [number, number] => [S_MIN + i * CHUNK, Math.min(S_MAX, S_MIN + (i + 1) * CHUNK)];

const ASPHALT = new THREE.Color("#5a5a5c");
const CONCRETE = new THREE.Color("#8f8a82");
const PAVING = new THREE.Color("#8a8177");
const MUD = new THREE.Color("#5b4a3a");
const YARD = new THREE.Color("#55603a");
const KERB_A = new THREE.Color("#c3bfb4");
const KERB_B = new THREE.Color("#34343a");
/** Jenis lapisan yang dibaca shader jalan di bahan.ts. */
const LAPIS = { aspal: 0, beton: 1, paving: 2, rumput: 3, kanstin: 4, lumpur: 5 } as const;

const reach = new Map<number, number>();
/** Seberapa jauh halaman boleh melebar sebelum masuk wilayah bagian rute yang lain. */
export function yardWidth(s: number, side: -1 | 1): number {
  const key = Math.round(s) * side + (side === 1 ? 0.5 : 0);
  const known = reach.get(key);
  if (known !== undefined) return known;
  let out = 2.6;
  while (out < 130) {
    const next = out + (out < 40 ? 3 : 10);
    const p = toWorld(s, side * (walkEdge(s, side) + next));
    if (Math.abs(toRoute(p.x, p.z).s - s) > 3) break;
    out = next;
  }
  reach.set(key, out);
  return out;
}
export const kerbTop = (s: number): number => Math.max(KERB, -baseDepth(s, 0) + 0.45);

/** Permukaan jalan, kanstin, dan halaman di kiri kanan untuk satu potong rute. */
export function roadGeometry(from: number, to: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const road: number[] = [];
  const idx: number[] = [];
  const rows = Math.ceil((to - from) / ROW) + 1;
  const c = new THREE.Color();
  const put = (s: number, d: number, y: number, color: THREE.Color, n: readonly [number, number, number], kind: number, rim = 9): number => {
    const p = toWorld(s, d);
    pos.push(p.x, y, p.z);
    nor.push(...n);
    col.push(color.r, color.g, color.b);
    road.push(kind, d, rim, s);
    return pos.length / 3 - 1;
  };
  const up = [0, 1, 0] as const;
  for (let r = 0; r < rows; r++) {
    const s = Math.min(to, from + r * ROW);
    const l = -walkEdge(s, -1);
    const e = walkEdge(s, 1);
    for (let i = 0; i <= COLS; i++) {
      const d = l + ((e - l) * i) / COLS;
      const muddy = inCanalStretch(s) && d > roadEdge(s, 1);
      c.copy(muddy ? MUD : ASPHALT).lerp(CONCRETE, muddy ? 0 : safeBlend(s, d));
      put(s, d, -baseDepth(s, d), c, up, muddy ? LAPIS.lumpur : LAPIS.aspal, Math.min(d - l, roadEdge(s, 1) - d));
    }
    if (r === 0) continue;
    for (let i = 0; i < COLS; i++) {
      const a = (r - 1) * (COLS + 1) + i;
      const b = a + COLS + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  // Kanstin, trotoar, dan halaman memakai titik sendiri supaya batas warnanya tegas.
  for (let r = 1; r < rows; r++) {
    const s0 = from + (r - 1) * ROW;
    const s1 = Math.min(to, from + r * ROW);
    if (s1 <= s0) continue;
    const kerb = Math.floor(s0 / 2) % 2 === 0 ? KERB_A : KERB_B;
    const roofed = s0 > TUNNEL.from - 24 && s0 < TUNNEL.to + 24;
    for (const side of [-1, 1] as const) {
      const h = headingAt(s0);
      const face = [Math.cos(h) * side, 0, -Math.sin(h) * side] as const;
      const edge = (s: number, out: number): number => side * (walkEdge(s, side) + out);
      const strip = (o0: number, y0: (s: number) => number, o1: (s: number) => number, y1: (s: number) => number, color: THREE.Color, n: readonly [number, number, number], kind: number): void => {
        const a = put(s0, edge(s0, o0), y0(s0), color, n, kind);
        const b = put(s0, edge(s0, o1(s0)), y1(s0), color, n, kind);
        const c1 = put(s1, edge(s1, o0), y0(s1), color, n, kind);
        const d1 = put(s1, edge(s1, o1(s1)), y1(s1), color, n, kind);
        if (side === 1) idx.push(a, b, c1, b, d1, c1);
        else idx.push(a, c1, b, b, c1, d1);
      };
      strip(0, (s) => -baseDepth(s, edge(s, 0)) - 0.05, () => 0.02, kerbTop, kerb, face, LAPIS.kanstin);
      strip(0.02, kerbTop, () => 0.3, kerbTop, kerb, up, LAPIS.kanstin);
      strip(0.3, kerbTop, () => 2.4, (s) => lerp(kerbTop(s), KERB, 0.3), PAVING, up, LAPIS.paving);
      strip(2.4, (s) => lerp(kerbTop(s), KERB, 0.3), (s) => Math.max(2.5, yardWidth(s, side)), () => KERB, roofed ? CONCRETE : YARD, up, roofed ? LAPIS.beton : LAPIS.rumput);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aRoad", new THREE.Float32BufferAttribute(road, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Lembar air mengikuti rute. Kedalaman dan laju naik dititipkan sebagai atribut. */
export function waterGeometry(from: number, to: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const data: number[] = [];
  const flow: number[] = [];
  const idx: number[] = [];
  const cols = 28;
  const rows = Math.ceil((to - from) / ROW) + 1;
  for (let r = 0; r < rows; r++) {
    const s = Math.min(to, from + r * ROW);
    const l = -walkEdge(s, -1);
    const e = walkEdge(s, 1);
    const h = headingAt(s);
    for (let i = 0; i <= cols; i++) {
      const d = l + ((e - l) * i) / cols;
      const p = toWorld(s, d);
      pos.push(p.x, 0, p.z);
      const inLane = s > 560 && s < 1010 ? Math.max(0, 1 - Math.abs(d - shallowLane(s)) / 2.2) : 0;
      data.push(baseDepth(s, d), riseRate(s), inLane, s > TUNNEL.from && s < TUNNEL.to ? 1 : 0);
      const run = s > 570 && s < 1005 ? 1 - safeBlend(s, d) : 0;
      flow.push(-Math.cos(h) * run, Math.sin(h) * run);
    }
    if (r === 0) continue;
    for (let i = 0; i < cols; i++) {
      const a = (r - 1) * (cols + 1) + i;
      const b = a + cols + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aData", new THREE.Float32BufferAttribute(data, 4));
  g.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
