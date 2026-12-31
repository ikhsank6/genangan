import * as THREE from "three";
import { OMBAK, TRUK } from "../../shared/config.ts";
import { groundY, lerp, smoothstep, toWorld, walkEdge, waterRise } from "../../shared/map.ts";
import { crestLine, trucksAt, wavesAt } from "../../shared/ombak.ts";
import type { Fx } from "./tipe.ts";
import { haloTexture, surface } from "./bahan.ts";
import { Builder } from "./builder.ts";
import type { Lamp } from "./decor.ts";
import { KERB } from "./terrain.ts";

/** Truk dan ombak yang bisa terlihat bersamaan. */
const MAX_TRUCKS = 2;
const MAX_WAVES = 3;
const COLS = 26;
/** Potongan melintang ombak: geser searah jalan, tinggi 0..1, dan seberapa putih buihnya. Yang pertama di sisi pemain. */
const SLICE = [[-1.1, -0.1, 0.55], [-0.45, 0.72, 0.8], [0, 1, 1], [0.7, 0.62, 0.35], [2.6, -0.1, 0]] as const;
const FOAM = new THREE.Color("#efe6d6");
const MUDDY = new THREE.Color("#7d6549");
/** Percikan hanya untuk yang dekat dengan kamera. */
const SPRAY_RANGE = 55;
const SPRAY_EVERY = 0.07;

/** Truk barang tanpa merek: kabin kuning, bak kayu, muatan ditutup terpal. Menghadap +z. */
export function truckParts(): { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry; halo: THREE.BufferGeometry } {
  const b = new Builder();
  const w = TRUK.halfW * 2;
  b.box(0, 0.62, -0.3, 1.5, 0.24, 6.6, "#2b2d30");
  b.box(0, 1.0, 2.55, w - 0.1, 0.85, 1.9, "#d99a1f").box(0, 1.85, 2.4, w - 0.2, 1.0, 1.6, "#d99a1f", { taper: 0.94 });
  b.polish(0.9).box(0, 1.92, 3.16, w - 0.5, 0.62, 0.12, "#1d2a33");
  for (const x of [-1, 1]) b.box(x * (w / 2 - 0.12), 1.92, 2.5, 0.06, 0.55, 0.9, "#1d2a33");
  b.polish(0).box(0, 0.62, 3.52, w - 0.05, 0.34, 0.16, "#e8e3d6").box(0, 1.02, 3.52, 1.3, 0.34, 0.06, "#2b2d30");
  b.box(0, 0.95, -1.15, w, 0.16, 4.7, "#5a4030");
  for (let i = 0; i < 4; i++) for (const x of [-1, 1]) b.box(x * (w / 2 - 0.05), 1.22 + i * 0.3, -1.15, 0.08, 0.2, 4.7, i % 2 ? "#8a5a34" : "#2f6a52");
  for (const z of [1.1, -0.4, -1.9, -3.4]) for (const x of [-1, 1]) b.box(x * (w / 2), 1.6, z, 0.12, 1.4, 0.12, "#6d4629");
  b.box(0, 1.7, -3.48, w - 0.1, 1.3, 0.1, "#8a5a34");
  b.gable(0, 2.25, -1.15, w - 0.1, 0.75, 4.8, "#2b5f9e");
  for (const z of [2.35, -1.6, -2.7]) for (const x of [-1, 1]) b.cyl(x * (w / 2 - 0.2), 0.5, z, 0.5, 0.5, 0.34, "#191a1c", 12, "x").cyl(x * (w / 2 - 0.02), 0.5, z, 0.24, 0.24, 0.05, "#b9bcbd", 8, "x");
  const g = new Builder();
  const halo = new Builder();
  const uv = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
  for (const x of [-0.92, 0.92]) {
    g.cyl(x, 1.0, 3.56, 0.17, 0.17, 0.06, "#fff3cf", 12, "z").box(x, 0.95, -3.56, 0.3, 0.18, 0.05, "#ff3a26");
    halo.quad([[x - 1.3, -0.1, 3.72], [x + 1.3, -0.1, 3.72], [x + 1.3, 2.1, 3.72], [x - 1.3, 2.1, 3.72]], "#ffe2a4", uv);
  }
  return { solid: b.geometry(), glow: g.geometry(), halo: halo.geometry() };
}

/** Pita ombak yang titiknya dipindah tiap gambar. */
class Wave {
  readonly mesh: THREE.Mesh;
  private readonly at: THREE.BufferAttribute;
  private readonly tint: THREE.BufferAttribute;

  constructor(material: THREE.Material) {
    const g = new THREE.BufferGeometry();
    const n = COLS * SLICE.length;
    g.setAttribute("position", (this.at = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)));
    g.setAttribute("color", (this.tint = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const idx: number[] = [];
    for (let c = 1; c < COLS; c++) for (let r = 1; r < SLICE.length; r++) {
      const a = (c - 1) * SLICE.length + r - 1;
      const b = a + SLICE.length;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  draw(line: readonly { s: number; d: number; power: number }[], elapsed: number, time: number): void {
    const color = new THREE.Color();
    line.forEach(({ s, d, power }, c) => {
      const base = waterRise(s, elapsed);
      const ripple = 1 + Math.sin(d * 2.3 + time * 9) * 0.12;
      SLICE.forEach(([along, up, foam], r) => {
        const p = toWorld(s + along * (0.5 + power * 0.5), d);
        const i = c * SLICE.length + r;
        this.at.setXYZ(i, p.x, base + up * OMBAK.height * 1.35 * power * ripple, p.z);
        color.copy(MUDDY).lerp(FOAM, foam * Math.min(1, 0.55 + power * 0.5) * (0.86 + Math.sin(d * 5 + r * 2 - time * 6) * 0.14));
        this.tint.setXYZ(i, color.r, color.g, color.b);
      });
    });
    this.at.needsUpdate = this.tint.needsUpdate = true;
  }
}

/** Truk yang melintas di Jalan Rasuna Said beserta ombaknya. Letaknya dihitung dari waktu permainan, sama dengan di server. */
export class TruckField {
  readonly root = new THREE.Group();
  private readonly trucks: THREE.Group[] = [];
  private readonly waves: Wave[] = [];
  private readonly line = Array.from({ length: COLS }, () => ({ s: 0, d: 0, power: 0 }));
  private sprayIn = 0;
  /** Truk yang klaksonnya sudah berbunyi. */
  private honked = -1;

  constructor(private readonly honk: (at: { x: number; y: number; z: number }) => void) {
    const { solid, glow, halo } = truckParts();
    const paint = surface({ grime: true });
    const lamp = new THREE.MeshBasicMaterial({ vertexColors: true });
    const shine = new THREE.MeshBasicMaterial({ vertexColors: true, map: haloTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    for (let i = 0; i < MAX_TRUCKS; i++) {
      const t = new THREE.Group();
      const glare = new THREE.Mesh(halo, shine);
      glare.renderOrder = 4;
      t.add(new THREE.Mesh(solid, paint), new THREE.Mesh(glow, lamp), glare);
      t.visible = false;
      this.trucks.push(t);
    }
    const water = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x2c2620 });
    for (let i = 0; i < MAX_WAVES; i++) this.waves.push(new Wave(water));
    this.root.add(...this.trucks, ...this.waves.map((w) => w.mesh));
  }

  clear(): void {
    for (const t of this.trucks) t.visible = false;
    for (const w of this.waves) w.mesh.visible = false;
    this.honked = -1;
  }

  update(elapsed: number, time: number, dt: number, eye: THREE.Vector3, fx: Fx, lamps: Lamp[]): void {
    const now = trucksAt(elapsed);
    this.sprayIn -= dt;
    const spray = this.sprayIn <= 0;
    if (spray) this.sprayIn = SPRAY_EVERY;
    const near = (x: number, z: number): boolean => Math.hypot(x - eye.x, z - eye.z) < SPRAY_RANGE;
    this.trucks.forEach((body, i) => {
      const t = now[i];
      body.visible = t !== undefined;
      if (!t) return;
      const edge = walkEdge(t.s, 1);
      const y = lerp(groundY(t.s, Math.min(t.d, edge)), KERB + 0.04, smoothstep(edge - 2.5, edge - 0.1, t.d));
      body.position.set(t.x, y + Math.sin(time * 11 + t.n) * 0.012, t.z);
      body.rotation.y = t.yaw;
      const [sin, cos] = [Math.sin(t.yaw), Math.cos(t.yaw)];
      lamps.push({ x: t.x + sin * 6, y: y + 1, z: t.z + cos * 6, color: 0xfff0c8, power: 2.4, flicker: 0 });
      if (!t.onRoad) return;
      const nose = { x: t.x + sin * TRUK.halfL, z: t.z + cos * TRUK.halfL };
      if (!near(nose.x, nose.z)) return;
      if (this.honked < t.n) {
        this.honked = t.n;
        this.honk({ x: t.x, y: 1.4, z: t.z });
      }
      if (!spray) return;
      for (const side of [-1, 1]) fx.splash(nose.x + cos * side * TRUK.halfW, waterRise(t.s, elapsed), nose.z - sin * side * TRUK.halfW, 1);
    });
    const active = wavesAt(elapsed);
    this.waves.forEach((w, i) => {
      const n = active[i];
      if (n === undefined) return void (w.mesh.visible = false);
      crestLine(n, elapsed, COLS, this.line);
      w.mesh.visible = this.line.some((p) => p.power > 0.02);
      if (!w.mesh.visible) return;
      w.draw(this.line, elapsed, time);
      const p = this.line[Math.floor(Math.random() * COLS)];
      if (!spray || p.power < 0.4) return;
      const at = toWorld(p.s, p.d);
      if (near(at.x, at.z)) fx.splash(at.x, waterRise(p.s, elapsed) + OMBAK.height * 0.6, at.z, 0.5);
    });
  }
}
