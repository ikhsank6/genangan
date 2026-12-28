import * as THREE from "three";
import type { CreateFx, Fx, Quality } from "../contracts.ts";

/** Asap, percikan, dan riak. Semuanya papan gambar lembut dalam satu draw call. */
const CELL = 64;
const PUFF = 0, DARK = 1, DROP = 2, RING = 3;

function drawAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = CELL * 2;
  const g = canvas.getContext("2d")!;
  const cell = (i: number, draw: () => void): void => {
    g.save();
    g.translate((i % 2) * CELL + CELL / 2, Math.floor(i / 2) * CELL + CELL / 2);
    draw();
    g.restore();
  };
  /** Gumpalan dari beberapa bulatan pudar, supaya tepinya tidak bundar sempurna. */
  const cloud = (rgb: string, alpha: number) => (): void => {
    for (const [x, y, r] of [[0, 0, 26], [-10, 5, 18], [11, 3, 19], [3, -11, 17], [-6, -7, 15]]) {
      const f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, `rgba(${rgb},${alpha})`);
      f.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = f;
      g.fillRect(-32, -32, 64, 64);
    }
  };
  cell(PUFF, cloud("214,216,218", 0.26));
  cell(DARK, cloud("58,56,56", 0.34));
  cell(DROP, cloud("206,200,188", 0.42));
  cell(RING, () => {
    for (const [w, a] of [[7, 0.12], [3.5, 0.3], [1.5, 0.45]]) {
      g.lineWidth = w; g.strokeStyle = `rgba(226,220,208,${a})`; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.stroke();
    }
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Papan gambar yang selalu menghadap kamera, satu draw call ----------

const LIMIT: Record<Quality, number> = { rendah: 48, sedang: 110, tinggi: 180 };
const CAP = LIMIT.tinggi;

const boardVertex = /* glsl */ `
  attribute vec4 aAt;    // posisi dan ukuran
  attribute vec4 aLook;  // sel, putaran, pekat, mendatar
  varying vec2 vUv;
  varying float vAlpha;
  #include <fog_pars_vertex>
  void main() {
    float c = cos(aLook.y), s = sin(aLook.y);
    vec2 p = mat2(c, s, -s, c) * position.xy * aAt.w;
    vec4 mvPosition;
    if (aLook.w > 0.5) mvPosition = viewMatrix * vec4(aAt.x + p.x, aAt.y, aAt.z + p.y, 1.0);
    else { mvPosition = viewMatrix * vec4(aAt.xyz, 1.0); mvPosition.xy += p; }
    float cell = floor(aLook.x + 0.5);
    vUv = (vec2(mod(cell, 2.0), 1.0 - floor(cell / 2.0)) + clamp(position.xy + 0.5, 0.01, 0.99)) * 0.5;
    vAlpha = aLook.z;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const boardFragment = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying float vAlpha;
  #include <fog_pars_fragment>
  void main() {
    vec4 t = texture2D(uMap, vUv);
    float a = t.a * vAlpha;
    if (a < 0.02) discard;
    gl_FragColor = vec4(t.rgb, a);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/** Satu partikel dalam larik datar: x y z, kecepatan x y z, umur, lama, ukuran awal, ukuran akhir, sel, putaran, laju putar, gravitasi, mendatar. */
const F = 15;

class Boards {
  readonly mesh: THREE.Mesh;
  limit = CAP;
  private readonly data = new Float32Array(CAP * F);
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly look = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private next = 0;

  constructor(map: THREE.Texture) {
    const g = this.geometry;
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at.setUsage(THREE.DynamicDrawUsage);
    this.look.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aAt", this.at);
    g.setAttribute("aLook", this.look);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: null } }]),
      vertexShader: boardVertex, fragmentShader: boardFragment, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide
    });
    m.uniforms.uMap.value = map;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, from: number, to: number, cell: number, turn = 0, spin = 0, gravity = 0, flat = 0): void {
    if (this.next >= this.limit) this.next = 0;
    const o = this.next++ * F;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
    d[o + 6] = 0; d[o + 7] = life; d[o + 8] = from; d[o + 9] = to; d[o + 10] = cell; d[o + 11] = turn; d[o + 12] = spin; d[o + 13] = gravity; d[o + 14] = flat;
  }

  update(dt: number): void {
    const d = this.data;
    const at = this.at.array;
    const look = this.look.array;
    let n = 0;
    for (let i = 0; i < CAP; i++) {
      const o = i * F;
      if (d[o + 7] <= 0) continue;
      d[o + 6] += dt;
      const k = d[o + 6] / d[o + 7];
      if (k >= 1) { d[o + 7] = 0; continue; }
      d[o + 4] -= d[o + 13] * dt;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      d[o + 11] += d[o + 12] * dt;
      const cell = d[o + 10];
      const size = (d[o + 8] + (d[o + 9] - d[o + 8]) * (1 - (1 - k) * (1 - k)));
      at[n * 4] = d[o]; at[n * 4 + 1] = d[o + 1]; at[n * 4 + 2] = d[o + 2]; at[n * 4 + 3] = size;
      look[n * 4] = cell; look[n * 4 + 1] = d[o + 11]; look[n * 4 + 2] = k > 0.35 ? 1 - (k - 0.35) / 0.65 : 1; look[n * 4 + 3] = d[o + 14];
      n++;
    }
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) this.at.needsUpdate = this.look.needsUpdate = true;
  }
}

class Effects implements Fx {
  private readonly boards = new Boards(drawAtlas());
  private quality: Quality = "sedang";
  private n = 1;

  constructor(scene: THREE.Scene, quality: Quality) {
    this.setQuality(quality);
    scene.add(this.boards.mesh);
  }

  /** Acak murah tanpa membuat objek, 0..1. */
  private rand(): number {
    this.n = (this.n * 16807) % 2147483647;
    return this.n / 2147483647;
  }

  smoke(x: number, y: number, z: number, kind: "putih" | "hitam"): void {
    const r = this.rand();
    const side = this.rand() - 0.5;
    const deep = this.rand() - 0.5;
    const dark = kind === "hitam";
    this.boards.add(x + side * 0.15, y, z + deep * 0.15, side * 0.4, 0.5 + r * 0.4, deep * 0.4, (dark ? 1.6 : 0.9) + r * 0.6, 0.25, (dark ? 1.3 : 0.8) + r * 0.4, dark ? DARK : PUFF, r * 6, side);
  }

  splash(x: number, y: number, z: number, strength: number): void {
    const s = THREE.MathUtils.clamp(strength, 0, 1);
    const drops = this.quality === "rendah" ? 2 + Math.round(s * 3) : 4 + Math.round(s * 7);
    for (let i = 0; i < drops; i++) {
      const a = (i / drops) * Math.PI * 2 + this.rand();
      const c = Math.cos(a), w = Math.sin(a);
      const out = (0.5 + this.rand() * 0.8) * (0.5 + s * 1.3);
      this.boards.add(x + c * 0.1, y + 0.03, z + w * 0.1, c * out, 1.1 + s * 2 * (0.5 + this.rand() * 0.6), w * out, 0.45 + s * 0.35, 0.16 + s * 0.2, 0.3 + s * 0.4, DROP, this.rand() * 6, 0, 7.5);
    }
    this.boards.add(x, y + 0.02, z, 0, 0, 0, 0.7 + s * 0.5, 0.3, 1.2 + s * 2, RING, 0, 0, 0, 1);
  }

  update(dt: number): void {
    this.boards.update(dt);
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.boards.limit = LIMIT[q];
  }
}

export const createFx: CreateFx = (scene, quality) => new Effects(scene, quality);
