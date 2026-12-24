import * as THREE from "three";
import type { ItemKind } from "../../shared/config.ts";
import { groundY, toRoute, waterRise } from "../../shared/map.ts";
import type { DebrisView, ItemView, ReadonlyMapLike } from "../../shared/state.ts";
import type { MakeItem } from "../contracts.ts";
import { outline, outlineMaterial, smoothNormals, toon, wetLine } from "./toon.ts";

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
function build(key: string, make: (s: Shape) => void): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) {
    const s = new Shape();
    make(s);
    cache.set(key, (g = s.geometry()));
  }
  return g;
}

// ---------- Titipan. Titik nol di dasar benda ----------

/** Nasi bungkus: kertas cokelat berkaret merah, ujung daun pisang mengintip. */
function rice(s: Shape): void {
  s.tube([0, 0.085, 0], 0.17, 0.2, 0.17, 0.82, "#dd9f58", { shade: (x, _y, z) => (Math.sin(Math.atan2(z, x) * 5) > 0.55 ? "#c98843" : null) }, 10);
  s.tube([0, 0.215, 0], 0.2, 0.06, 0.1, 0.82, "#f0c184", undefined, 10);
  s.limb([-0.05, 0.25, 0], [0.09, 0.32, 0.01], 0.05, 0.02, "#f0c184", undefined, 6, 0.5);
  s.limb([0.02, 0.24, 0.02], [-0.13, 0.36, 0.02], 0.045, 0.006, "#4fb84a", undefined, 6, 0.35);
  s.torus([0, 0.15, 0], 0.187, 0.02, "#ff2f45", { rot: [Math.PI / 2, 0, 0] });
}

/** Kotak obat putih dengan kapsul di depannya. Sengaja tanpa lambang palang. */
function medicine(s: Shape): void {
  s.box([0, 0.16, 0], [0.44, 0.3, 0.26], "#ffffff");
  s.box([0, 0.24, 0], [0.45, 0.05, 0.27], "#19b8a6");
  s.torus([0, 0.32, 0], 0.075, 0.018, "#19b8a6", undefined, Math.PI);
  for (const z of [-1, 1]) {
    s.limb([-0.08, 0.13, z * 0.135], [0, 0.13, z * 0.135], 0.042, 0.042, "#ff5d73", undefined, 8, 0.6);
    s.limb([0, 0.13, z * 0.135], [0.08, 0.13, z * 0.135], 0.042, 0.042, "#ffd23f", undefined, 8, 0.6);
  }
}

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

/** Kantong bening terikat karet, berisi udara, untuk menutup knalpot. */
function airBag(s: Shape): void {
  s.ball([0, 0.2, 0], [0.21, 0.2, 0.18], "#aeeaff", { shade: (x, y) => (x > 0.05 && y > 0.24 ? "#f4fdff" : null) }, 14, 10);
  s.torus([0, 0.39, 0], 0.045, 0.018, "#ff2f45", { rot: [Math.PI / 2, 0, 0] });
  for (const x of [-1, 1]) s.limb([x * 0.02, 0.4, 0], [x * 0.1, 0.52, 0], 0.03, 0.05, "#d6f5ff", undefined, 6, 0.4);
  for (const [x, y, r] of [[-0.07, 0.16, 0.035], [0.03, 0.12, 0.025], [-0.02, 0.27, 0.028]]) s.ball([x, y, 0.15], [r, r, r], "#ffffff", undefined, 7, 5);
}

const ITEM_SHAPES: Record<ItemKind, (s: Shape) => void> = { nasi: rice, obat: medicine, kucing: cat, kresek: airBag };
export const makeItem: MakeItem = (kind) => {
  const g = build(kind, ITEM_SHAPES[kind]);
  const m = new THREE.Mesh(g, propMaterial);
  m.add(new THREE.Mesh(g, outline));
  return m;
};

/** Kresek bergaris dan kardus. Kantong gelap dengan sandal di dekatnya terbaca seperti orang tertelungkup. */
function trash(s: Shape): void {
  s.ball([-0.1, 0.07, 0], [0.24, 0.15, 0.2], "#f4f5fb", undefined, 9, 6);
  for (const x of [-0.24, -0.1, 0.04]) s.torus([x, 0.07, 0], x === -0.1 ? 0.178 : 0.146, 0.012, "#ff4d5e", { rot: [0, Math.PI / 2, 0] });
  for (const z of [-0.07, 0.07]) s.torus([-0.1, 0.21, z], 0.07, 0.014, "#f4f5fb", { rot: [z * 5, 0, 0] }, Math.PI);
  s.box([0.36, 0.09, -0.06], [0.4, 0.2, 0.3], "#c98f55", { rot: [0.08, 0.4, 0.12] });
  s.box([0.36, 0.193, -0.06], [0.4, 0.012, 0.06], "#ead2a0", { rot: [0.08, 0.4, 0.12] });
  s.limb([0.02, 0.05, 0.36], [0.24, 0.05, 0.3], 0.045, 0.045, "#7fdcff", undefined, 8);
  s.limb([0.24, 0.05, 0.3], [0.3, 0.05, 0.284], 0.02, 0.02, "#ff5d73", undefined, 6);
  s.limb([-0.4, 0.05, -0.26], [0.02, 0.06, -0.32], 0.018, 0.01, "#4fae5e", undefined, 5);
  s.ball([-0.06, 0.08, -0.31], [0.12, 0.015, 0.06], "#67c75a", undefined, 7, 4);
}

// ---------- Banyak benda sejenis dalam satu draw call ----------

/** Garis tepi untuk InstancedMesh. */
const inkMany = outlineMaterial();
inkMany.vertexShader = inkMany.vertexShader
  .replace("vec4(position, 1.0)", "instanceMatrix * vec4(position, 1.0)")
  .replace("normalMatrix * aSmooth", "normalMatrix * mat3(instanceMatrix) * aSmooth");
const INK_RANGE = 26;

class Swarm {
  private readonly body: THREE.InstancedMesh;
  private readonly ink: THREE.InstancedMesh;
  private near = 0;

  constructor(scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material, private readonly max: number) {
    this.body = new THREE.InstancedMesh(geometry, material, max);
    this.ink = new THREE.InstancedMesh(geometry, inkMany, max);
    for (const m of [this.body, this.ink]) {
      m.frustumCulled = false;
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
    }
    // Digambar sebelum air supaya bagian yang terendam ikut tertutup.
    this.body.renderOrder = this.ink.renderOrder = 1;
  }
  begin(): void {
    this.body.count = this.near = 0;
  }
  add(m: THREE.Matrix4, away: number): void {
    if (this.body.count >= this.max) return;
    this.body.setMatrixAt(this.body.count++, m);
    if (away < INK_RANGE) this.ink.setMatrixAt(this.near++, m);
  }
  end(): void {
    this.ink.count = this.near;
    this.body.visible = this.body.count > 0;
    this.ink.visible = this.near > 0;
    this.body.instanceMatrix.needsUpdate = this.ink.instanceMatrix.needsUpdate = true;
  }
}

const matrix = new THREE.Matrix4();
const place = new THREE.Vector3();
const turn = new THREE.Quaternion();
const lean = new THREE.Euler();
const size = new THREE.Vector3();

const RANGE = 75;
const POP_SECONDS = 0.24;
/** Server belum tentu sependapat dengan ambilan yang ditebak. Setelah ini, isi state yang berlaku. */
const TRUST_SECONDS = 1;
/** Tinggi melayang paling rendah di atas air. */
const HOVER = 0.3;
const SCALE: Record<ItemKind, number> = { nasi: 1.35, obat: 1.3, kucing: 1.5, kresek: 1.45 };

interface Shown { ground: number; s: number; phase: number; taken: boolean; /** Detik sejak diambil atau muncul. */ age: number }

/** Semua titipan di jalan. Yang diambil meletup sekali lalu hilang. */
export class ItemField {
  private readonly swarms: Record<ItemKind, Swarm>;
  private readonly known = new Map<string, Shown>();

  constructor(scene: THREE.Scene) {
    const solid = toon({ side: THREE.DoubleSide, emissive: 0x2a2018 });
    const clear = toon({ side: THREE.DoubleSide, emissive: 0x24404a, transparent: true, opacity: 0.82 });
    const swarm = (kind: ItemKind, max: number, material = solid): Swarm => new Swarm(scene, build(kind, ITEM_SHAPES[kind]), material, max);
    this.swarms = { nasi: swarm("nasi", 48), obat: swarm("obat", 4), kucing: swarm("kucing", 2), kresek: swarm("kresek", 4, clear) };
  }

  /** Meletup tanpa menunggu state berikutnya. false = sudah diambil. */
  pop(id: string): boolean {
    const k = this.known.get(id);
    if (!k || k.taken) return false;
    k.taken = true;
    k.age = 0;
    return true;
  }
  clear(): void {
    this.known.clear();
    for (const s of Object.values(this.swarms)) { s.begin(); s.end(); }
  }

  update(items: ReadonlyMapLike<ItemView>, eye: THREE.Vector3, elapsedMs: number, time: number, dt: number): void {
    for (const s of Object.values(this.swarms)) s.begin();
    items.forEach((i) => {
      let k = this.known.get(i.id);
      if (!k) {
        const r = toRoute(i.x, i.z);
        this.known.set(i.id, (k = { ground: groundY(r.s, r.d), s: r.s, phase: r.s * 0.9, taken: i.taken, age: 9 }));
      }
      if (k.taken !== i.taken && (i.taken || k.age > TRUST_SECONDS)) {
        k.taken = i.taken;
        k.age = 0;
      }
      k.age += dt;
      if (k.taken && k.age > POP_SECONDS) return;
      const away = Math.hypot(i.x - eye.x, i.z - eye.z);
      if (away > RANGE) return;
      const t = Math.min(1, k.age / POP_SECONDS);
      const grow = k.taken ? (t < 0.45 ? 1 + t * 1.3 : 1.6 * (1 - (t - 0.45) / 0.55)) : t < 1 ? t * (1.6 - 0.6 * t) : 1;
      const cat = i.kind === "kucing";
      const bob = cat ? 0 : Math.sin(time * 2.2 + k.phase) * 0.06;
      const y = Math.max(k.ground + i.y - (cat ? 0.1 : 0.15), waterRise(k.s, elapsedMs) + HOVER) + bob + (k.taken ? t * 0.7 : 0);
      place.set(i.x, y, i.z);
      lean.set(0, cat ? Math.PI + Math.sin(time * 0.9) * 0.5 : time * 1.4 + k.phase, cat ? 0 : 0.14);
      matrix.compose(place, turn.setFromEuler(lean), size.setScalar(SCALE[i.kind] * Math.max(0.01, grow)));
      this.swarms[i.kind].add(matrix, away);
    });
    for (const s of Object.values(this.swarms)) s.end();
  }
}

/** Sampah hanyut. Posisi dari server jarang, jadi geraknya dihaluskan. */
export class TrashField {
  private readonly swarm: Swarm;
  private readonly at = new Map<string, { x: number; z: number }>();

  constructor(scene: THREE.Scene) {
    this.swarm = new Swarm(scene, build("sampah", trash), propMaterial, 16);
  }
  clear(): void {
    this.at.clear();
    this.swarm.begin();
    this.swarm.end();
  }
  update(debris: ReadonlyMapLike<DebrisView>, eye: THREE.Vector3, elapsedMs: number, time: number, dt: number): void {
    const k = 1 - Math.exp(-dt * 8);
    this.swarm.begin();
    debris.forEach((d) => {
      let p = this.at.get(d.id);
      if (!p || Math.hypot(p.x - d.x, p.z - d.z) > 4) this.at.set(d.id, (p = { x: d.x, z: d.z }));
      p.x += (d.x - p.x) * k;
      p.z += (d.z - p.z) * k;
      const away = Math.hypot(p.x - eye.x, p.z - eye.z);
      if (away > RANGE) return;
      const r = toRoute(p.x, p.z);
      place.set(p.x, Math.max(waterRise(r.s, elapsedMs), groundY(r.s, r.d)) + Math.sin(time * 1.4 + d.x) * 0.02, p.z);
      lean.set(Math.sin(time + d.z) * 0.06, d.yaw, Math.cos(time * 0.8 + d.x) * 0.06);
      this.swarm.add(matrix.compose(place, turn.setFromEuler(lean), size.setScalar(1.25)), away);
    });
    this.swarm.end();
  }
}

// ---------- Gelembung pelindung mesin ----------

const bubbleShape = new THREE.SphereGeometry(1, 18, 12);
const bubbleSkin = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: { value: 0 } },
  vertexShader: /* glsl */ `
    uniform float uTime;
    varying float vRim;
    varying vec3 vN;
    void main() {
      vec3 p = position * (1.0 + 0.03 * sin(uTime * 5.0 + position.y * 4.0 + position.x * 3.0));
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vN = normalize(normalMatrix * normal);
      vRim = 1.0 - abs(dot(vN, normalize(mv.xyz)));
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying float vRim;
    varying vec3 vN;
    void main() {
      float edge = smoothstep(0.62, 0.68, vRim);
      float shine = step(0.93, dot(vN, normalize(vec3(-0.45, 0.7, 0.55))));
      vec3 color = mix(vec3(0.55, 0.9, 1.0), vec3(1.0), max(shine, step(0.88, vRim)));
      gl_FragColor = vec4(color, max(0.12 + edge * 0.45, shine * 0.9));
      #include <colorspace_fragment>
    }`
});
export function makeBubble(): THREE.Mesh {
  const m = new THREE.Mesh(bubbleShape, bubbleSkin);
  m.renderOrder = 4;
  return m;
}
export const setBubbleTime = (time: number): void => { bubbleSkin.uniforms.uTime.value = time; };
