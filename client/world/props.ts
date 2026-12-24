import * as THREE from "three";
import type { ItemKind } from "../../shared/config.ts";
import type { MakeItem } from "../contracts.ts";
import { outline, smoothNormals, toon, wetLine } from "./toon.ts";

type P3 = readonly [number, number, number];
export interface ShapeOptions {
  rot?: P3;
  bone?: number;
  /** Tulang kedua dan bobotnya menurut tinggi, untuk sambungan yang harus melentur. */
  bend?: { bone: number; weight: (x: number, y: number, z: number) => number };
  /** Warna per titik. Mengembalikan null berarti memakai warna dasar. */
  shade?: (x: number, y: number, z: number) => THREE.ColorRepresentation | null;
}

const color = new THREE.Color();
const v = new THREE.Vector3();

/** Pengumpul bentuk halus. Builder membuat sisi datar, sedangkan karakter butuh normal membulat supaya undakan cahayanya rapi. */
export class Shape {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private skin: number[] = [];
  private weight: number[] = [];
  private idx: number[] = [];

  /** Panjang indeks sejauh ini, untuk membatasi bagian yang mendapat garis tepi. */
  get drawn(): number {
    return this.idx.length;
  }

  add(g: THREE.BufferGeometry, m: THREE.Matrix4, tint: THREE.ColorRepresentation, o: ShapeOptions = {}): this {
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      const { x, y, z } = v;
      this.pos.push(x, y, z);
      color.set(o.shade?.(x, y, z) ?? tint);
      this.col.push(color.r, color.g, color.b);
      const w = o.bend ? THREE.MathUtils.clamp(o.bend.weight(x, y, z), 0, 1) : 0;
      this.skin.push(o.bone ?? 0, o.bend?.bone ?? 0, 0, 0);
      this.weight.push(1 - w, w, 0, 0);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
    }
    const index = g.getIndex();
    const count = index ? index.count : p.count;
    for (let i = 0; i < count; i++) this.idx.push(base + (index ? index.getX(i) : i));
    g.dispose();
    return this;
  }

  private place(at: P3, scale: P3, rot?: P3): THREE.Matrix4 {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))),
      new THREE.Vector3(...scale)
    );
  }

  ball(at: P3, r: P3, tint: THREE.ColorRepresentation, o?: ShapeOptions, seg = 9, rings = 6): this {
    return this.add(new THREE.SphereGeometry(1, seg, rings), this.place(at, r, o?.rot), tint, o);
  }
  box(at: P3, size: P3, tint: THREE.ColorRepresentation, o?: ShapeOptions): this {
    return this.add(new THREE.BoxGeometry(1, 1, 1), this.place(at, size, o?.rot), tint, o);
  }
  /** Silinder lonjong tegak. r0 = jari-jari bawah. */
  tube(at: P3, r0: number, r1: number, h: number, squash: number, tint: THREE.ColorRepresentation, o?: ShapeOptions, seg = 12): this {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, seg, 1), this.place(at, [1, 1, squash], o?.rot), tint, o);
  }
  torus(at: P3, r: number, t: number, tint: THREE.ColorRepresentation, o?: ShapeOptions, arc = Math.PI * 2): this {
    return this.add(new THREE.TorusGeometry(r, t, 5, 12, arc), this.place(at, [1, 1, 1], o?.rot), tint, o);
  }

  /** Kapsul meruncing dari a ke b. `flat` memipihkan pada sumbu samping. */
  limb(a: P3, b: P3, r0: number, r1: number, tint: THREE.ColorRepresentation, o?: ShapeOptions, seg = 8, flat = 1): this {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const len = from.distanceTo(to);
    const profile: THREE.Vector2[] = [];
    const caps = 2;
    for (let i = 0; i <= caps; i++) {
      const t = (i / caps) * (Math.PI / 2);
      profile.push(new THREE.Vector2(Math.max(1e-4, Math.sin(t) * r0), -Math.cos(t) * r0));
    }
    for (let i = caps; i >= 0; i--) {
      const t = (i / caps) * (Math.PI / 2);
      profile.push(new THREE.Vector2(Math.max(1e-4, Math.sin(t) * r1), len + Math.cos(t) * r1));
    }
    const m = new THREE.Matrix4().compose(
      from,
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()),
      new THREE.Vector3(1, 1, flat)
    );
    return this.add(new THREE.LatheGeometry(profile, seg), m, tint, o);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.skin, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.weight, 4));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return smoothNormals(g);
  }
}

export const propMaterial = wetLine(toon({ side: THREE.DoubleSide }));

const cache = new Map<string, THREE.BufferGeometry>();
function build(key: string, make: (s: Shape) => void): THREE.Mesh {
  let g = cache.get(key);
  if (!g) {
    const s = new Shape();
    make(s);
    cache.set(key, (g = s.geometry()));
  }
  const m = new THREE.Mesh(g, propMaterial);
  m.add(new THREE.Mesh(g, outline));
  return m;
}

// ---------- Titipan ----------

function cat(s: Shape): void {
  const fur = "#f58a2c";
  const pale = "#ffe3bd";
  const stripe = "#c95a14";
  const striped = (x: number, y: number, z: number): string | null => (z < 0.05 && Math.sin(y * 52 + Math.abs(x) * 14) > 0.55 ? stripe : null);
  s.ball([0, 0.13, -0.03], [0.115, 0.14, 0.13], fur, { shade: striped }, 14, 12);
  s.limb([0, 0.16, 0.02], [0, 0.29, 0.06], 0.095, 0.07, fur, { shade: striped }, 12);
  s.ball([0, 0.2, 0.095], [0.058, 0.085, 0.045], pale);
  for (const x of [-0.05, 0.05]) {
    s.limb([x, 0.2, 0.1], [x * 0.9, 0.035, 0.135], 0.036, 0.03, fur);
    s.ball([x * 0.9, 0.025, 0.155], [0.034, 0.025, 0.045], pale);
    s.ball([x * 1.9, 0.045, 0.055], [0.045, 0.045, 0.085], fur);
  }
  s.ball([0, 0.38, 0.09], [0.118, 0.1, 0.098], fur, { shade: (x, y) => (y > 0.43 && Math.abs(Math.sin(x * 70)) > 0.8 ? stripe : null) }, 16, 12);
  s.ball([0, 0.35, 0.165], [0.052, 0.036, 0.036], pale);
  s.ball([0, 0.368, 0.2], [0.012, 0.009, 0.008], "#e0566b", undefined, 6, 4);
  for (const x of [-1, 1]) {
    s.limb([x * 0.068, 0.44, 0.075], [x * 0.092, 0.52, 0.065], 0.042, 0.006, fur, undefined, 6, 0.55);
    s.limb([x * 0.069, 0.45, 0.09], [x * 0.088, 0.5, 0.08], 0.024, 0.004, "#f7a9a0", undefined, 5, 0.5);
    s.ball([x * 0.047, 0.395, 0.172], [0.021, 0.026, 0.014], "#fff8d8", undefined, 8, 6);
    s.ball([x * 0.045, 0.395, 0.184], [0.01, 0.02, 0.008], "#1a1838", undefined, 6, 5);
  }
  const tail: P3[] = [[0.06, 0.06, -0.13], [0.16, 0.05, -0.15], [0.22, 0.12, -0.12], [0.22, 0.22, -0.1], [0.18, 0.28, -0.1]];
  for (let i = 0; i < 4; i++) s.limb(tail[i], tail[i + 1], 0.032 - i * 0.002, 0.03 - i * 0.002, i === 3 ? pale : i % 2 ? stripe : fur, undefined, 7);
}

function dispenser(s: Shape): void {
  s.box([0, 0.42, 0], [0.32, 0.8, 0.32], "#f4f6ff");
  s.box([0, 0.03, 0], [0.34, 0.06, 0.34], "#4a4f7c");
  s.box([0, 0.58, 0.162], [0.27, 0.3, 0.012], "#cdd6f5");
  s.box([0, 0.46, 0.2], [0.24, 0.03, 0.09], "#4a4f7c");
  s.box([0, 0.2, 0.163], [0.25, 0.36, 0.01], "#dfe5fa");
  s.box([0.09, 0.22, 0.172], [0.015, 0.12, 0.015], "#8a90bd");
  for (const [x, c] of [[-0.065, "#3f8dff"], [0.065, "#ff4a4a"]] as const) {
    s.box([x, 0.65, 0.185], [0.045, 0.035, 0.05], c);
    s.box([x, 0.625, 0.205], [0.02, 0.03, 0.02], "#f4f6ff");
  }
  s.tube([0, 0.84, 0], 0.13, 0.1, 0.05, 1, "#4a4f7c");
  s.tube([0, 0.9, 0], 0.06, 0.15, 0.08, 1, "#7cc6ff");
  s.tube([0, 1.06, 0], 0.15, 0.15, 0.24, 1, "#7cc6ff", { shade: (_x, y) => (y > 1.1 ? "#c6ecff" : null) }, 16);
  for (const y of [1.0, 1.12]) s.torus([0, y, 0], 0.15, 0.01, "#4aa2ee", { rot: [Math.PI / 2, 0, 0] });
  s.ball([0, 1.18, 0], [0.15, 0.05, 0.15], "#a9dfff", undefined, 16, 6);
  s.limb([0.1, 0.96, 0.1], [0.1, 1.12, 0.1], 0.012, 0.012, "#ffffff", undefined, 5);
}

function parcel(s: Shape, seed: number): void {
  const box = ["#d79a5b", "#c98a52", "#e0a869"][seed % 3];
  const w = 0.36 + (seed % 3) * 0.03;
  s.box([0, 0.15, 0], [w, 0.28, 0.28], box);
  s.box([0, 0.15, 0], [0.06, 0.287, 0.287], "#ff4f5e");
  s.box([0, 0.15, 0], [w + 0.007, 0.05, 0.287], "#ff4f5e");
  // Bungkus plastik: simpul di atas dan kilap di sudut.
  for (const x of [-1, 1]) {
    s.limb([0, 0.29, 0], [x * 0.09, 0.38, 0.02], 0.02, 0.035, "#dff4ff", undefined, 6, 0.5);
    s.limb([x * w * 0.36, 0.06, 0.143], [x * w * 0.46, 0.24, 0.143], 0.008, 0.006, "#ffffff", undefined, 5);
  }
  s.ball([0, 0.3, 0], [0.035, 0.022, 0.03], "#dff4ff", undefined, 8, 5);
  s.box([w * 0.27, 0.2, 0.146], [0.1, 0.07, 0.004], "#ffffff");
  s.box([w * 0.27, 0.21, 0.149], [0.07, 0.012, 0.003], "#1a1838");
}

const NAVY = "#1a1838";
/** Warga dewasa. `ride` = pose digendong: kaki menekuk ke depan, tangan memeluk bahu penggendong. */
function resident(s: Shape, seed: number, ride: boolean): void {
  const woman = seed % 2 === 0;
  const skin = woman ? "#d79b6c" : "#a86a42";
  const top = woman ? "#e86fa0" : "#4c8fd6";
  const low = woman ? "#7a4fb0" : "#5a5f86";
  const y = ride ? -0.8 : 0;
  const L = (p: P3): P3 => [p[0], p[1] + y, p[2]];
  if (ride) for (const x of [-1, 1]) {
    s.limb(L([x * 0.09, 0.82, 0]), L([x * 0.23, 0.78, 0.3]), 0.085, 0.07, low);
    s.limb(L([x * 0.23, 0.78, 0.3]), L([x * 0.23, 0.45, 0.22]), 0.068, 0.045, low);
    s.ball(L([x * 0.23, 0.37, 0.26]), [0.045, 0.035, 0.09], skin);
  } else if (woman) {
    s.tube([0, 0.47, 0], 0.17, 0.15, 0.78, 0.8, low, { shade: (x, py, z) => (Math.sin(py * 44) * Math.cos(Math.atan2(x, z) * 6) > 0.62 ? "#ffd36b" : null) }, 16);
    for (const x of [-0.07, 0.07]) s.ball([x, 0.04, 0.05], [0.05, 0.035, 0.1], skin);
  } else for (const x of [-0.08, 0.08]) {
    s.limb([x, 0.82, 0], [x * 1.1, 0.42, 0], 0.085, 0.068, low);
    s.limb([x * 1.1, 0.42, 0], [x * 1.1, 0.22, -0.01], 0.07, 0.066, low);
    s.limb([x * 1.1, 0.25, -0.01], [x * 1.1, 0.08, 0], 0.042, 0.036, skin);
    s.ball([x * 1.1, 0.04, 0.05], [0.05, 0.035, 0.1], skin);
    s.box([x * 1.1, 0.012, 0.045], [0.1, 0.024, 0.24], "#7a4a2c");
  }
  // Badan.
  s.limb(L([0, 0.86, 0]), L([0, 1.2, ride ? 0.05 : 0]), 0.15, 0.135, top, undefined, 12, 0.78);
  if (woman) s.tube(L([0, 0.82, 0]), 0.19, 0.15, 0.2, 0.8, top, undefined, 14);
  else s.box(L([0, 1.08, 0.118]), [0.02, 0.36, 0.01], "#ffffff");
  if (ride) for (const x of [-1, 1]) {
    s.limb(L([x * 0.16, 1.22, 0.04]), L([x * 0.19, 1.16, 0.26]), 0.05, 0.042, top);
    s.limb(L([x * 0.19, 1.16, 0.26]), L([x * 0.05, 1.08, 0.38]), 0.036, 0.032, skin);
    s.ball(L([x * 0.03, 1.07, 0.39]), [0.045, 0.04, 0.035], skin);
  } else {
    s.limb([0.17, 1.22, 0], [0.22, 1.0, 0.02], 0.052, 0.045, top);
    s.limb([0.22, 1.0, 0.02], [0.2, 0.8, 0.1], 0.036, 0.032, skin);
    s.ball([0.2, 0.76, 0.11], [0.04, 0.05, 0.035], skin);
    s.limb([-0.17, 1.22, 0], [-0.2, 1.02, 0.06], 0.052, 0.045, top);
    s.limb([-0.2, 1.02, 0.06], [-0.05, 1.0, 0.18], 0.036, 0.032, skin);
    s.ball([-0.02, 1.0, 0.19], [0.05, 0.04, 0.035], skin);
    // Tas jinjing.
    s.box([0.2, 0.52, 0.11], [0.1, 0.26, 0.24], woman ? "#ffb52e" : "#2fa39a", { rot: [0, 0, 0.05] });
    s.torus([0.2, 0.66, 0.11], 0.075, 0.012, NAVY, { rot: [0, Math.PI / 2, 0] }, Math.PI);
  }
  // Kepala.
  const hz = ride ? 0.09 : 0.01;
  const head = 1.45;
  s.limb(L([0, 1.24, hz * 0.6]), L([0, 1.34, hz]), 0.045, 0.045, skin);
  s.ball(L([0, head, hz + 0.01]), [0.125, 0.15, 0.13], skin, undefined, 16, 12);
  s.ball(L([0, head - 0.02, hz + 0.142]), [0.014, 0.016, 0.014], woman ? "#c98a5d" : "#955a36", undefined, 6, 5);
  for (const x of [-1, 1]) {
    s.ball(L([x * 0.05, head + 0.01, hz + 0.125]), [0.013, 0.02, 0.009], NAVY, undefined, 8, 6);
    s.limb(L([x * 0.03, head + 0.048, hz + 0.128]), L([x * 0.074, head + 0.044, hz + 0.112]), 0.006, 0.005, woman ? "#8a8794" : NAVY, undefined, 5);
  }
  s.limb(L([-0.025, head - 0.066, hz + 0.122]), L([0.025, head - 0.066, hz + 0.122]), 0.005, 0.005, "#7a3040", undefined, 5);
  if (woman) {
    // Rambut beruban disanggul.
    s.ball(L([0, head + 0.035, hz - 0.025]), [0.138, 0.14, 0.132], "#c9c6d6", undefined, 16, 10);
    s.ball(L([0, head + 0.08, hz - 0.15]), [0.07, 0.065, 0.06], "#b3afc6", undefined, 10, 8);
    s.limb(L([-0.06, head + 0.09, hz - 0.17]), L([0.07, head + 0.07, hz - 0.17]), 0.007, 0.007, "#ffb52e", undefined, 5);
  } else {
    s.ball(L([0, head + 0.045, hz - 0.03]), [0.134, 0.125, 0.128], "#24203c", undefined, 16, 10);
    s.limb(L([-0.03, head - 0.045, hz + 0.128]), L([0.03, head - 0.045, hz + 0.128]), 0.01, 0.01, "#24203c", undefined, 5);
    s.tube(L([0, head + 0.12, hz - 0.01]), 0.12, 0.112, 0.09, 1.08, "#1f1b33", undefined, 16);
  }
}

/** Warga yang digendong di punggung. Titik nol di pinggul warga. */
export const makePassenger = (seed: number): THREE.Mesh => build(`warga-gendong:${seed % 2}`, (s) => resident(s, seed, true));

export const makeItem: MakeItem = (kind: ItemKind, seed: number) => {
  const n = Math.abs(Math.floor(seed));
  if (kind === "kucing") return build("kucing", cat);
  if (kind === "dispenser") return build("dispenser", dispenser);
  if (kind === "paket") return build(`paket:${n % 3}`, (s) => parcel(s, n));
  return build(`warga:${n % 2}`, (s) => resident(s, n, false));
};

// ---------- Benda hanyut dan penanda ----------

/** Titik nol di permukaan air. */
export function makeDebris(kind: "sampah" | "tajam"): THREE.Object3D {
  if (kind === "tajam") return build("tajam", (s) => {
    s.box([0, 0.03, 0], [0.9, 0.05, 0.2], "#b9824f", { rot: [0, 0.3, 0.06] });
    s.box([0.1, 0.07, 0.05], [0.72, 0.05, 0.16], "#a06b3e", { rot: [0, -0.7, -0.05] });
    for (const [x, z, a] of [[-0.3, 0.1, 0.2], [0.05, -0.04, -0.3], [0.34, -0.06, 0.4], [0.2, 0.2, -0.2]]) {
      s.limb([x, 0.06, z], [x + a * 0.12, 0.24, z + a * 0.1], 0.012, 0.004, "#dfe4f7", undefined, 5);
    }
    s.limb([-0.2, 0.05, -0.14], [-0.34, 0.26, -0.18], 0.075, 0.008, "#9ff0d0", undefined, 4, 0.3);
    s.limb([0.36, 0.05, 0.12], [0.44, 0.2, 0.1], 0.06, 0.006, "#9ff0d0", undefined, 4, 0.3);
  });
  // Kresek bergaris dan kardus. Kantong gelap dengan sandal di dekatnya terbaca seperti orang tertelungkup.
  return build("sampah", (s) => {
    s.ball([-0.1, 0.07, 0], [0.24, 0.15, 0.2], "#f4f5fb", undefined, 9, 6);
    for (const x of [-0.24, -0.1, 0.04]) s.torus([x, 0.07, 0], x === -0.1 ? 0.178 : 0.146, 0.012, "#ff4d5e", { rot: [0, Math.PI / 2, 0] });
    for (const z of [-0.07, 0.07]) s.torus([-0.1, 0.21, z], 0.07, 0.014, "#f4f5fb", { rot: [z * 5, 0, 0] }, Math.PI);
    s.box([0.36, 0.09, -0.06], [0.4, 0.2, 0.3], "#c98f55", { rot: [0.08, 0.4, 0.12] });
    s.box([0.36, 0.193, -0.06], [0.4, 0.012, 0.06], "#ead2a0", { rot: [0.08, 0.4, 0.12] });
    s.limb([0.02, 0.05, 0.36], [0.24, 0.05, 0.3], 0.045, 0.045, "#7fdcff", undefined, 8);
    s.limb([0.24, 0.05, 0.3], [0.3, 0.05, 0.284], 0.02, 0.02, "#ff5d73", undefined, 6);
    s.limb([-0.4, 0.05, -0.26], [0.02, 0.06, -0.32], 0.018, 0.01, "#4fae5e", undefined, 5);
    s.ball([-0.06, 0.08, -0.31], [0.12, 0.015, 0.06], "#67c75a", undefined, 7, 4);
  });
}

/** Ranting bambu berkain merah. Titik nol di dasar jalan. */
export function makeMarker(): THREE.Object3D {
  return build("penanda", (s) => {
    s.limb([0, 0, 0], [0.03, 1.02, 0], 0.02, 0.018, "#c9b04a", undefined, 7);
    s.limb([0.03, 1.02, 0], [-0.02, 1.72, 0.02], 0.018, 0.01, "#d9c25a", undefined, 7);
    for (const y of [0.45, 0.9, 1.3]) s.ball([0.02, y, 0.005], [0.026, 0.014, 0.026], "#a98f35", undefined, 7, 4);
    s.limb([0.0, 1.3, 0.01], [0.17, 1.55, 0.02], 0.009, 0.004, "#a98f35", undefined, 5);
    s.torus([0, 1.52, 0.012], 0.03, 0.022, "#e8203a", { rot: [Math.PI / 2, 0, 0] });
    // Kain tertiup angin.
    const cloth = new THREE.PlaneGeometry(0.44, 0.3, 8, 4);
    const p = cloth.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.44 + 0.5;
      p.setZ(i, Math.sin(u * 7) * 0.05 * u);
      p.setY(i, p.getY(i) * (1 - u * 0.25) - u * u * 0.09);
    }
    cloth.computeVertexNormals();
    s.add(cloth, new THREE.Matrix4().makeTranslation(-0.23, 1.42, 0.015), "#ff2f45");
  });
}
