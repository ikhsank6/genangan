import * as THREE from "three";
import { baseDepth, headingAt, inCanalStretch, lerp, riseRate, roadEdge, S_MAX, S_MIN, safeBlend, shallowLane, toRoute, toWorld, TUNNEL, walkEdge } from "../../shared/map.ts";
import { mulberry } from "./builder.ts";

const ROW = 2;
const COLS = 20;
export const CHUNK = 60;
export const KERB = 0.62;

export const chunkCount = Math.ceil((S_MAX - S_MIN) / CHUNK);
export const chunkRange = (i: number): [number, number] => [S_MIN + i * CHUNK, Math.min(S_MAX, S_MIN + (i + 1) * CHUNK)];

export function asphaltTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const rng = mulberry(11);
  g.fillStyle = "#c9c9c9";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 5200; i++) {
    const v = 150 + Math.floor(rng() * 105);
    g.fillStyle = `rgba(${v},${v},${v},0.55)`;
    const r = 0.5 + rng() * 1.4;
    g.fillRect(rng() * size, rng() * size, r, r);
  }
  // Tambalan aspal dan retak halus yang arahnya konsisten.
  for (let i = 0; i < 3; i++) {
    g.fillStyle = "rgba(70,70,74,0.07)";
    g.beginPath();
    g.ellipse(60 + rng() * 136, 60 + rng() * 136, 20 + rng() * 34, 12 + rng() * 24, rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "rgba(70,70,70,0.4)";
  g.lineWidth = 0.8;
  for (let i = 0; i < 3; i++) {
    let x = 30 + rng() * 196;
    let y = 30 + rng() * 120;
    let a = rng() * Math.PI * 2;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 14; k++) { a += (rng() - 0.5) * 0.9; x += Math.cos(a) * 6; y += Math.sin(a) * 6; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const ASPHALT = new THREE.Color("#6a6890");
const CONCRETE = new THREE.Color("#c9b3b0");
const MUD = new THREE.Color("#6b4a3a");
const YARD = new THREE.Color("#5f8a5a");
const KERB_A = new THREE.Color("#fff6e6");
const KERB_B = new THREE.Color("#2b2850");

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
  const uv: number[] = [];
  const idx: number[] = [];
  const rows = Math.ceil((to - from) / ROW) + 1;
  const c = new THREE.Color();
  const put = (s: number, d: number, y: number, color: THREE.Color, n: readonly [number, number, number], u = d / 5): number => {
    const p = toWorld(s, d);
    pos.push(p.x, y, p.z);
    nor.push(...n);
    col.push(color.r, color.g, color.b);
    uv.push(u, s / 5);
    return pos.length / 3 - 1;
  };
  const up = [0, 1, 0] as const;
  for (let r = 0; r < rows; r++) {
    const s = Math.min(to, from + r * ROW);
    const l = -walkEdge(s, -1);
    const e = walkEdge(s, 1);
    for (let i = 0; i <= COLS; i++) {
      const d = l + ((e - l) * i) / COLS;
      c.copy(ASPHALT).lerp(CONCRETE, safeBlend(s, d));
      if (inCanalStretch(s) && d > roadEdge(s, 1)) c.copy(MUD);
      c.multiplyScalar(0.92 + 0.08 * Math.sin(s * 1.7 + d * 2.3));
      put(s, d, -baseDepth(s, d), c, up);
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
      const strip = (o0: number, y0: (s: number) => number, o1: (s: number) => number, y1: (s: number) => number, color: THREE.Color, n: readonly [number, number, number]): void => {
        const a = put(s0, edge(s0, o0), y0(s0), color, n);
        const b = put(s0, edge(s0, o1(s0)), y1(s0), color, n, edge(s0, o1(s0)) / 5 + 0.1);
        const c1 = put(s1, edge(s1, o0), y0(s1), color, n);
        const d1 = put(s1, edge(s1, o1(s1)), y1(s1), color, n, edge(s1, o1(s1)) / 5 + 0.1);
        if (side === 1) idx.push(a, b, c1, b, d1, c1);
        else idx.push(a, c1, b, b, c1, d1);
      };
      strip(0, (s) => -baseDepth(s, edge(s, 0)) - 0.05, () => 0.02, kerbTop, kerb, face);
      strip(0.02, kerbTop, () => 0.3, kerbTop, kerb, up);
      strip(0.3, kerbTop, () => 2.4, (s) => lerp(kerbTop(s), KERB, 0.3), CONCRETE, up);
      strip(2.4, (s) => lerp(kerbTop(s), KERB, 0.3), (s) => Math.max(2.5, yardWidth(s, side)), () => KERB, roofed ? CONCRETE : YARD, up);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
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
