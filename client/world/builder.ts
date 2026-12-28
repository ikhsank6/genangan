import * as THREE from "three";
import { headingAt, toWorld } from "../../shared/map.ts";

const tmp = new THREE.Color();

/** Mengumpulkan bentuk sederhana ke satu geometri supaya jumlah draw call tetap kecil. */
export class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private uv: number[] = [];
  private shine: number[] = [];
  private gloss = 0;
  private idx: number[] = [];
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private sin = 0;
  private cos = 1;

  /** Arah kerangka sekarang. */
  get yaw(): number {
    return Math.atan2(this.sin, this.cos);
  }
  get empty(): boolean {
    return this.idx.length === 0;
  }

  /** Memindahkan titik nol ke koordinat jalan. Sumbu z lokal searah jalan, x lokal ke kiri. */
  at(s: number, d: number, turn = 0, y = 0): this {
    const p = toWorld(s, d);
    return this.frame(p.x, p.z, headingAt(s) + turn, y);
  }
  frame(x: number, z: number, yaw: number, y = 0): this {
    this.oy = y;
    this.ox = x;
    this.oz = z;
    this.sin = Math.sin(yaw);
    this.cos = Math.cos(yaw);
    return this;
  }

  /** Kilap untuk bentuk berikutnya: 0 = kusam, 1 = kaca. */
  polish(gloss: number): this {
    this.gloss = gloss;
    return this;
  }

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, u = 0, v = 0): number {
    this.pos.push(this.ox + this.cos * x + this.sin * z, y + this.oy, this.oz - this.sin * x + this.cos * z);
    this.nor.push(this.cos * nx + this.sin * nz, ny, -this.sin * nx + this.cos * nz);
    this.col.push(c.r, c.g, c.b);
    this.uv.push(u, v);
    this.shine.push(this.gloss);
    return this.pos.length / 3 - 1;
  }

  /** Empat titik berlawanan arah jarum jam dilihat dari luar. */
  quad(p: readonly (readonly [number, number, number])[], color: THREE.ColorRepresentation, uvs?: readonly (readonly [number, number])[]): this {
    const c = tmp.set(color);
    // Diagonal dipakai supaya segi empat yang salah satu sisinya menyatu tetap punya normal.
    const e1 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const e2 = [p[3][0] - p[1][0], p[3][1] - p[1][1], p[3][2] - p[1][2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1];
    let ny = e1[2] * e2[0] - e1[0] * e2[2];
    let nz = e1[0] * e2[1] - e1[1] * e2[0];
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const i = p.map((q, k) => this.vertex(q[0], q[1], q[2], nx, ny, nz, c, uvs?.[k][0] ?? 0, uvs?.[k][1] ?? 0));
    this.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]);
    return this;
  }

  box(x: number, y: number, z: number, w: number, h: number, l: number, color: THREE.ColorRepresentation, o: { yaw?: number; pitch?: number; roll?: number; uv?: number; taper?: number } = {}): this {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, "YXZ"));
    const t = o.taper ?? 1;
    const P = (sx: number, sy: number, sz: number): [number, number, number] => {
      const k = sy > 0 ? t : 1;
      const v = new THREE.Vector3((sx * w * k) / 2, (sy * h) / 2, (sz * l * k) / 2).applyMatrix4(m);
      return [x + v.x, y + v.y, z + v.z];
    };
    const u = o.uv ?? 0;
    const wall = (a: number): [number, number][] => [[0, 0], [a * u, 0], [a * u, h * u], [0, h * u]];
    this.quad([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], color, wall(w));
    this.quad([P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)], color, wall(w));
    this.quad([P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1)], color, wall(l));
    this.quad([P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)], color, wall(l));
    this.quad([P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)], color);
    this.quad([P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)], color);
    return this;
  }

  /** Silinder atau kerucut terpotong. `axis` menentukan arah sumbunya. */
  cyl(x: number, y: number, z: number, r0: number, r1: number, len: number, color: THREE.ColorRepresentation, seg = 8, axis: "x" | "y" | "z" = "y"): this {
    const P = (a: number, r: number, t: number): [number, number, number] => {
      const p = Math.cos(a) * r;
      const q = Math.sin(a) * r;
      if (axis === "y") return [x + q, y + t, z + p];
      if (axis === "x") return [x + t, y + p, z + q];
      return [x + p, y + q, z + t];
    };
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const b = ((i + 1) / seg) * Math.PI * 2;
      const lo = -len / 2;
      const hi = len / 2;
      this.quad([P(a, r0, lo), P(b, r0, lo), P(b, r1, hi), P(a, r1, hi)], color);
      if (r1 > 0) this.quad([P(a, r1, hi), P(b, r1, hi), P(b, 0, hi), P(a, 0, hi)], color);
      if (r0 > 0) this.quad([P(b, r0, lo), P(a, r0, lo), P(a, 0, lo), P(b, 0, lo)], color);
    }
    return this;
  }

  /** Bola gepeng low-poly. */
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: THREE.ColorRepresentation, seg = 8, rings = 5): this {
    const P = (i: number, j: number): [number, number, number] => {
      const a = (i / seg) * Math.PI * 2;
      const b = (j / rings) * Math.PI - Math.PI / 2;
      return [x + Math.sin(a) * Math.cos(b) * rx, y + Math.sin(b) * ry, z + Math.cos(a) * Math.cos(b) * rz];
    };
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const top = j === rings - 1;
      if (top) this.quad([P(i, j), P(i + 1, j), P(i, rings), P(i, rings)], color);
      else this.quad([P(i, j), j === 0 ? P(i, 0) : P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], color);
    }
    return this;
  }

  /** Tiga lembar daun saling silang. Normalnya keluar dari `mid` supaya mahkota pohon terlihat bulat. */
  frond(c: readonly [number, number, number], r: number, yaw: number, mid: readonly [number, number, number], color: THREE.Color): this {
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
    for (let k = 0; k < 3; k++) {
      const a = yaw + k * 1.05;
      const tilt = k === 2 ? 1.2 : 0.25;
      const x: [number, number, number] = [Math.cos(a), 0, Math.sin(a)];
      const y: [number, number, number] = [-Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt)];
      const i = uv.map(([u, v]) => {
        const p = [0, 1, 2].map((q) => c[q] + x[q] * (u * 2 - 1) * r + y[q] * (v * 2 - 1) * r * 0.8);
        const n = p.map((q, j) => q - mid[j] + (j === 1 ? 0.5 : 0));
        const len = Math.hypot(...n) || 1;
        return this.vertex(p[0], p[1], p[2], n[0] / len, n[1] / len, n[2] / len, color, u * 0.5, v);
      });
      this.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]);
    }
    return this;
  }

  /** Satu pelepah palem yang melengkung turun dari pucuk batang. */
  palm(c: readonly [number, number, number], long: number, yaw: number, lift: number, color: THREE.Color): this {
    const [sx, sz] = [Math.cos(yaw), Math.sin(yaw)];
    const steps = 4;
    let row: number[] = [];
    let [out, y, pitch] = [0, 0, lift];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const half = long * 0.26;
      const next = [-1, 1].map((e) => this.vertex(c[0] + sx * out - sz * half * e, c[1] + y - half * 0.35, c[2] + sz * out + sx * half * e, sx * 0.4 - sz * e * 0.3, 0.8, sz * 0.4 + sx * e * 0.3, color, 0.75 + e * 0.25, t));
      if (k) this.idx.push(row[0], row[1], next[1], row[0], next[1], next[0]);
      row = next;
      out += (Math.cos(pitch) * long) / steps;
      y += (Math.sin(pitch) * long) / steps;
      pitch -= 0.5;
    }
    return this;
  }

  /** Atap pelana dengan nok searah z. */
  gable(x: number, y: number, z: number, w: number, h: number, l: number, color: THREE.ColorRepresentation): this {
    const a = w / 2;
    const b = l / 2;
    this.quad([[x + a, y, z + b], [x + a, y, z - b], [x, y + h, z - b], [x, y + h, z + b]], color);
    this.quad([[x - a, y, z - b], [x - a, y, z + b], [x, y + h, z + b], [x, y + h, z - b]], color);
    this.quad([[x - a, y, z + b], [x + a, y, z + b], [x, y + h, z + b], [x, y + h, z + b]], color);
    this.quad([[x + a, y, z - b], [x - a, y, z - b], [x, y + h, z - b], [x, y + h, z - b]], color);
    return this;
  }

  /**
   * Panel bodi dari siluet samping. Titik ditulis [depan, atas]. Tepinya dipotong miring supaya menangkap cahaya.
   */
  profile(points: readonly (readonly [number, number])[], cx: number, width: number, color: THREE.ColorRepresentation, inset = 0.03, flat = 0.5): this {
    let pts = points.map(([z, y]) => new THREE.Vector2(z, y));
    if (THREE.ShapeUtils.isClockWise(pts)) pts = pts.reverse();
    const n = pts.length;
    const inner = pts.map((p, i) => {
      const a = pts[(i + n - 1) % n];
      const b = pts[(i + 1) % n];
      const e1 = p.clone().sub(a).normalize();
      const e2 = b.clone().sub(p).normalize();
      const dir = new THREE.Vector2(-e1.y - e2.y, e1.x + e2.x);
      return dir.lengthSq() < 1e-6 ? p.clone() : p.clone().add(dir.normalize().multiplyScalar(inset));
    });
    const half = width / 2;
    const mid = half * flat;
    const faces = THREE.ShapeUtils.triangulateShape(inner, []);
    // Dilihat dari +x, sumbu z mengarah ke kiri, jadi urutan titik dibalik.
    for (const [a, b, c] of faces) {
      const P = (i: number, x: number): [number, number, number] => [cx + x, inner[i].y, inner[i].x];
      this.quad([P(a, half), P(c, half), P(b, half), P(b, half)], color);
      this.quad([P(a, -half), P(b, -half), P(c, -half), P(c, -half)], color);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const O = (k: number, x: number): [number, number, number] => [cx + x, pts[k].y, pts[k].x];
      const I = (k: number, x: number): [number, number, number] => [cx + x, inner[k].y, inner[k].x];
      this.quad([O(j, mid), O(j, -mid), O(i, -mid), O(i, mid)], color);
      this.quad([I(j, half), O(j, mid), O(i, mid), I(i, half)], color);
      this.quad([O(j, -mid), I(j, -half), I(i, -half), O(i, -mid)], color);
    }
    return this;
  }

  /** Batang bulat antara dua titik lokal. */
  rod(a: readonly [number, number, number], b: readonly [number, number, number], r0: number, r1: number, color: THREE.ColorRepresentation, seg = 6): this {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const axis = to.clone().sub(from).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(axis);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    const up = axis.clone().cross(side);
    const P = (c: THREE.Vector3, r: number, i: number): [number, number, number] => {
      const t = (i / seg) * Math.PI * 2;
      const v = c.clone().addScaledVector(side, Math.cos(t) * r).addScaledVector(up, Math.sin(t) * r);
      return [v.x, v.y, v.z];
    };
    const O = (c: THREE.Vector3): [number, number, number] => [c.x, c.y, c.z];
    for (let i = 0; i < seg; i++) {
      this.quad([P(from, r0, i), P(from, r0, i + 1), P(to, r1, i + 1), P(to, r1, i)], color);
      this.quad([P(from, r0, i + 1), P(from, r0, i), O(from), O(from)], color);
      this.quad([P(to, r1, i), P(to, r1, i + 1), O(to), O(to)], color);
    }
    return this;
  }

  /** Pelat melengkung di bidang samping, misalnya spatbor. Sudut 0 = depan, 90 derajat = atas. */
  arc(cz: number, cy: number, r: number, from: number, to: number, width: number, thick: number, color: THREE.ColorRepresentation, steps = 6): this {
    const pts: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const a = from + ((to - from) * i) / steps;
      pts.push([cz + Math.cos(a) * (r + thick), cy + Math.sin(a) * (r + thick)]);
    }
    for (let i = steps; i >= 0; i--) {
      const a = from + ((to - from) * i) / steps;
      pts.push([cz + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return this.profile(pts, 0, width, color, 0.004, 0.7);
  }

  /** Balok antara dua titik dunia. */
  beam(a: readonly [number, number, number], b: readonly [number, number, number], w: number, h: number, color: THREE.ColorRepresentation): this {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const flat = Math.hypot(dx, dz);
    this.frame(0, 0, 0);
    return this.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, w, h, Math.hypot(flat, dy), color, { yaw: Math.atan2(dx, dz), pitch: -Math.atan2(dy, flat) });
  }

  /** Dinding menerus mengikuti rute. `side` 1 = di kanan jalan, menghadap ke jalan. */
  wall(from: number, to: number, d: (s: number) => number, side: -1 | 1, y0: (s: number) => number, y1: (s: number) => number, thick: number, color: THREE.ColorRepresentation, step = 4): this {
    this.frame(0, 0, 0);
    const n = Math.max(1, Math.ceil((to - from) / step));
    const P = (s: number, out: number, y: number): [number, number, number] => {
      const p = toWorld(s, d(s) + side * out);
      return [p.x, y, p.z];
    };
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * i) / n;
      const b = from + ((to - from) * (i + 1)) / n;
      const [l, r] = side === 1 ? [b, a] : [a, b];
      this.quad([P(l, 0, y0(l)), P(r, 0, y0(r)), P(r, 0, y1(r)), P(l, 0, y1(l))], color, [[0, 0], [step, 0], [step, 1], [0, 1]]);
      this.quad([P(l, 0, y1(l)), P(r, 0, y1(r)), P(r, thick, y1(r)), P(l, thick, y1(l))], color);
      this.quad([P(r, thick, y0(r)), P(l, thick, y0(l)), P(l, thick, y1(l)), P(r, thick, y1(r))], color);
    }
    return this;
  }

  /** Menyalin geometri jadi, misalnya kendaraan dari Blender, ke kerangka saat ini. */
  add(g: THREE.BufferGeometry): this {
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const col = g.getAttribute("color");
    const gloss = g.getAttribute("aGloss");
    const base = this.pos.length / 3;
    for (let i = 0; i < pos.count; i++) {
      this.gloss = gloss.getX(i);
      this.vertex(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i), tmp.fromBufferAttribute(col as THREE.BufferAttribute, i));
    }
    this.gloss = 0;
    for (const i of g.getIndex()!.array) this.idx.push(base + i);
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("aGloss", new THREE.Float32BufferAttribute(this.shine, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

export const mulberry = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
