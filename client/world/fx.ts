import * as THREE from "three";
import type { CreateFx, Fx, Quality, Symbol3 } from "../contracts.ts";
import { INK, outline, toon } from "./toon.ts";

// ---------- Atlas gambar: 4 × 4 sel ----------

const CELL = 128;
const SYMBOLS: Symbol3[] = ["panik", "marah", "pusing", "kaget", "keringat", "hati", "uang"];
const PUFF = 7, SKULL = 8, SPIRAL = 9, SPARK = 10, DROP = 11, RING = 12, PIN = 13;

function drawAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = CELL * 4;
  const g = canvas.getContext("2d")!;
  g.lineCap = g.lineJoin = "round";
  const cell = (i: number, draw: () => void): void => {
    g.save();
    g.translate((i % 4) * CELL + CELL / 2, Math.floor(i / 4) * CELL + CELL / 2);
    draw();
    g.restore();
  };
  const shape = (fill: string, path: () => void, edge = 9, ink = INK): void => {
    g.beginPath(); path();
    if (edge) { g.lineWidth = edge; g.strokeStyle = ink; g.stroke(); }
    g.fillStyle = fill; g.fill();
  };
  /** Digambar dua kali: tepi tinta tebal dulu, lalu warnanya. */
  const stroke = (color: string, w: number, path: () => void): void => {
    for (const [c, k] of [[INK, w + 8], [color, w]] as const) { g.beginPath(); path(); g.strokeStyle = c; g.lineWidth = k; g.stroke(); }
  };
  const star = (n: number, outer: number, inner: number, turn: number): void => {
    for (let i = 0; i < n * 2; i++) {
      const a = turn + (i * Math.PI) / n;
      const r = i % 2 ? inner : outer;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
  };
  const cloud = (lobes: number[][]) => (): void => { for (const [x, y, r] of lobes) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } };

  cell(0, () => {
    // Panik: garis patah memancar.
    for (const a of [-2.35, -1.57, -0.79]) stroke("#5b8cff", 11, () => {
      const c = Math.cos(a), s = Math.sin(a);
      g.moveTo(c * 14, 34 + s * 14); g.lineTo(c * 36 - s * 8, 34 + s * 36 + c * 8); g.lineTo(c * 46 + s * 8, 34 + s * 46 - c * 8); g.lineTo(c * 74, 34 + s * 74);
    });
  });
  cell(1, () => {
    // Marah: empat siku urat.
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      stroke("#ff3148", 14, () => { g.moveTo(14, 46); g.quadraticCurveTo(14, 14, 46, 14); });
    }
  });
  cell(2, () => {
    stroke("#c9a4ff", 9, () => { for (let i = 0; i <= 60; i++) { const a = i * 0.24; const r = 4 + i * 0.68; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.62 + 10); } });
    for (const [x, y] of [[-34, -34], [30, -40]]) { g.save(); g.translate(x, y); shape("#ffd83d", () => star(5, 19, 8, -1.57), 7); g.restore(); }
  });
  cell(3, () => {
    shape("#ffd83d", () => { g.moveTo(-15, -50); g.lineTo(15, -50); g.lineTo(8, 14); g.lineTo(-8, 14); g.closePath(); }, 12);
    shape("#ffd83d", () => g.arc(0, 38, 11, 0, 7), 12);
  });
  const drop = (): void => { g.moveTo(0, -46); g.bezierCurveTo(8, -20, 26, -4, 26, 14); g.arc(0, 14, 26, 0, Math.PI); g.bezierCurveTo(-26, -4, -8, -20, 0, -46); };
  cell(4, () => {
    for (const [x, y, k] of [[-14, 4, 1.1], [30, -20, 0.7]]) {
      g.save(); g.translate(x, y); g.scale(k, k);
      shape("#7fdcff", drop);
      shape("#ffffff", () => g.ellipse(-9, 16, 5, 10, 0.4, 0, 7), 0);
      g.restore();
    }
  });
  cell(5, () => {
    shape("#ff4f7d", () => { g.moveTo(0, 46); g.bezierCurveTo(-70, 0, -48, -52, -18, -44); g.quadraticCurveTo(-4, -40, 0, -26); g.quadraticCurveTo(4, -40, 18, -44); g.bezierCurveTo(48, -52, 70, 0, 0, 46); });
    shape("#ffd0dc", () => g.ellipse(-24, -20, 7, 11, 0.6, 0, 7), 0);
  });
  cell(6, () => {
    shape("#ffc832", () => g.arc(0, 0, 47, 0, 7));
    g.lineWidth = 5; g.strokeStyle = "#c97a10"; g.beginPath(); g.arc(0, 0, 37, 0, 7); g.stroke();
    g.fillStyle = "#8a4a08"; g.font = "800 40px 'Plus Jakarta Sans Variable', system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("Rp", 0, 3);
  });
  cell(PUFF, () => shape("#f1eeff", cloud([[0, 4, 34], [-26, 10, 24], [26, 8, 26], [-12, -20, 26], [16, -18, 24], [0, 28, 22]]), 8, "#8f8ab8"));
  cell(SKULL, () => {
    // Asap mogok bermuka pusing: mata silang, mulut bergelombang.
    shape("#2a2547", cloud([[0, -8, 38], [-30, -2, 22], [30, -4, 22], [0, 24, 26], [-14, 34, 14], [16, 34, 14]]), 9, "#ff6a5c");
    g.lineWidth = 8; g.strokeStyle = "#ffffff"; g.beginPath();
    for (const x of [-18, 18]) { g.moveTo(x - 9, -20); g.lineTo(x + 9, -2); g.moveTo(x + 9, -20); g.lineTo(x - 9, -2); }
    g.moveTo(-20, 20); for (let i = 1; i <= 8; i++) g.lineTo(-20 + i * 5, 20 + (i % 2 ? -6 : 4));
    g.stroke();
  });
  cell(SPIRAL, () => {
    shape("#3b3566", cloud([[0, 0, 40], [-28, 14, 24], [28, 12, 24], [0, -26, 26]]), 8, "#ff6a5c");
    g.lineWidth = 8; g.strokeStyle = "#b9b2ec"; g.beginPath(); for (let i = 0; i <= 46; i++) { const a = i * 0.27; const r = 2 + i * 0.66; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke();
  });
  cell(SPARK, () => shape("#ff8a2c", () => star(8, 54, 26, 0.2), 10));
  cell(DROP, () => shape("#dff6ff", drop, 8, "#3f6fe0"));
  cell(RING, () => { g.lineWidth = 9; g.strokeStyle = "#ffffff"; g.beginPath(); g.arc(0, 0, 48, 0, 7); g.stroke(); });
  cell(PIN, () => {
    // Kepala ping: penunjuk kuning dengan tanda seru.
    shape("#ffd400", () => { g.moveTo(0, 54); g.lineTo(-34, -10); g.quadraticCurveTo(-34, -50, 0, -50); g.quadraticCurveTo(34, -50, 34, -10); g.closePath(); }, 12);
    shape(INK, () => { g.moveTo(-7, -36); g.lineTo(7, -36); g.lineTo(4, -6); g.lineTo(-4, -6); g.closePath(); }, 0);
    shape(INK, () => g.arc(0, 8, 7, 0, 7), 0);
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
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
    vUv = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + clamp(position.xy + 0.5, 0.01, 0.99)) * 0.25;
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
      // Simbol muncul dengan sentakan lalu diam. Asap dan air membesar terus.
      const pop = cell < PUFF ? (k < 0.12 ? (k / 0.12) * 1.25 : k < 0.2 ? 1.25 - ((k - 0.12) / 0.08) * 0.25 : 1) : 1;
      const size = (d[o + 8] + (d[o + 9] - d[o + 8]) * (1 - (1 - k) * (1 - k))) * pop;
      at[n * 4] = d[o]; at[n * 4 + 1] = d[o + 1]; at[n * 4 + 2] = d[o + 2]; at[n * 4 + 3] = size;
      look[n * 4] = cell; look[n * 4 + 1] = d[o + 11]; look[n * 4 + 2] = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1; look[n * 4 + 3] = d[o + 14];
      n++;
    }
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) this.at.needsUpdate = this.look.needsUpdate = true;
  }
}

// ---------- Tali ----------

const ROPES = 6;
const KNOTS = 14;
const SIDES = 5;

class Ropes {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly pos: THREE.BufferAttribute;
  private readonly nor: THREE.BufferAttribute;

  constructor() {
    const count = ROPES * (KNOTS + 1) * SIDES;
    const col = new Float32Array(count * 3);
    const a = new THREE.Color("#ff9d2e");
    const b = new THREE.Color("#ffe08a");
    const idx: number[] = [];
    for (let r = 0; r < ROPES; r++) for (let k = 0; k <= KNOTS; k++) for (let s = 0; s < SIDES; s++) {
      const i = (r * (KNOTS + 1) + k) * SIDES + s;
      (k % 2 ? a : b).toArray(col, i * 3);
      if (k < KNOTS) {
        const j = (r * (KNOTS + 1) + k) * SIDES + ((s + 1) % SIDES);
        idx.push(i, j, i + SIDES, j, j + SIDES, i + SIDES);
      }
    }
    this.pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.nor = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    this.nor.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("position", this.pos);
    this.geometry.setAttribute("normal", this.nor);
    this.geometry.setAttribute("aSmooth", this.nor);
    this.geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.geometry.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geometry, toon({ side: THREE.DoubleSide }));
    const line = new THREE.Mesh(this.geometry, outline);
    this.mesh.add(line);
    this.mesh.frustumCulled = line.frustumCulled = false;
    this.mesh.visible = false;
  }

  draw(list: readonly { from: THREE.Vector3; to: THREE.Vector3 }[]): void {
    const n = Math.min(ROPES, list.length);
    this.mesh.visible = n > 0;
    if (!n) return;
    this.geometry.setDrawRange(0, n * KNOTS * SIDES * 6);
    const p = this.pos.array, m = this.nor.array;
    for (let r = 0; r < n; r++) {
      const { from, to } = list[r];
      const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
      const flat = Math.hypot(dx, dz) || 1e-4;
      const sag = Math.max(0.05, 0.4 - flat * 0.05);
      const sx = dz / flat, sz = -dx / flat;
      for (let k = 0; k <= KNOTS; k++) {
        const u = k / KNOTS;
        const x = from.x + dx * u, z = from.z + dz * u;
        const y = from.y + dy * u - sag * 4 * u * (1 - u);
        for (let s = 0; s < SIDES; s++) {
          const a = (s / SIDES) * Math.PI * 2;
          const c = Math.cos(a), w = Math.sin(a);
          const o = ((r * (KNOTS + 1) + k) * SIDES + s) * 3;
          m[o] = sx * c; m[o + 1] = w; m[o + 2] = sz * c;
          p[o] = x + sx * c * 0.02; p[o + 1] = y + w * 0.02; p[o + 2] = z + sz * c * 0.02;
        }
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

// ---------- Ping: tiang kuning, cincin, dan kepala penunjuk ----------

const PINGS = 4;
interface Ping { root: THREE.Group; pillar: THREE.Mesh; left: number; age: number; beat: number }

function pillarGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.09, 0.09, 1, 10, 6, true).translate(0, 0.5, 0);
  const p = g.getAttribute("position");
  const c = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) c.set([1, 0.66, 0, 0.85 * Math.max(0, 1 - p.getY(i)) ** 0.7], i * 4);
  g.setAttribute("color", new THREE.BufferAttribute(c, 4));
  return g;
}

// ---------- Garis kecepatan ----------

const speedFragment = /* glsl */ `
  uniform float uAmount, uTime, uAspect;
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n * 91.7) * 43758.5453); }
  void main() {
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    float r = length(p) / (0.5 * length(vec2(uAspect, 1.0)));
    float slot = (atan(p.y, p.x) / 6.28318 + 0.5) * 90.0;
    float tick = floor(uTime * 14.0);
    float id = floor(slot);
    // Tiap garis berupa baji yang melebar ke tepi layar.
    float start = mix(0.62, 0.98, hash(id * 3.7 + tick));
    float inside = (r - mix(1.05, start, uAmount)) / 0.5;
    float wedge = step(abs(fract(slot) - 0.5), clamp(inside, 0.0, 0.46));
    if (inside <= 0.0 || wedge * step(1.0 - 0.55 * uAmount, hash(id + tick * 7.13)) < 0.5) discard;
    gl_FragColor = vec4(mix(vec3(1.0), vec3(0.6, 0.85, 1.0), hash(id)), 0.82);
    #include <colorspace_fragment>
  }`;

class Effects implements Fx {
  private readonly boards = new Boards(drawAtlas());
  private readonly rope = new Ropes();
  private readonly pings: Ping[] = [];
  private readonly lines: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  private quality: Quality = "sedang";
  private amount = 0;
  private wanted = 0;
  private n = 1;

  constructor(scene: THREE.Scene, quality: Quality) {
    this.setQuality(quality);
    const pillar = pillarGeometry();
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
    for (let i = 0; i < PINGS; i++) {
      const root = new THREE.Group();
      const beam = new THREE.Mesh(pillar, glow);
      beam.renderOrder = 5;
      root.add(beam);
      root.visible = false;
      this.pings.push({ root, pillar: beam, left: 0, age: 0, beat: 0 });
      scene.add(root);
    }
    this.lines = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { uAmount: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1.78 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: speedFragment, transparent: true, depthTest: false, depthWrite: false
    }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 999;
    this.lines.visible = false;
    scene.add(this.boards.mesh, this.rope.mesh, this.lines);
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
    if (kind === "putih") {
      this.boards.add(x + side * 0.1, y, z + deep * 0.1, side * 0.5, 0.5 + r * 0.4, deep * 0.5, 0.9 + r * 0.4, 0.16, 0.5 + r * 0.25, PUFF, r * 6, side * 2);
      return;
    }
    const cell = r < 0.45 ? SKULL : r < 0.8 ? SPIRAL : SPARK;
    const face = cell === SKULL;
    this.boards.add(x + side * 0.24, y, z + deep * 0.24, side * 0.6, 0.65 + r * 0.45, deep * 0.4, 1.3 + r * 0.6, 0.16, cell === SPARK ? 0.3 : 0.62 + r * 0.2, cell, face ? side * 0.5 : r * 6, face ? 0 : side * 3);
  }

  symbol(x: number, y: number, z: number, kind: Symbol3): void {
    this.boards.add(x, y, z, 0, kind === "keringat" ? 0.05 : 0.22, 0, 1.5, 0.42, 0.46, SYMBOLS.indexOf(kind), (this.rand() - 0.5) * 0.3, kind === "pusing" ? 0.8 : 0);
  }

  splash(x: number, y: number, z: number, strength: number): void {
    const s = THREE.MathUtils.clamp(strength, 0, 1);
    const drops = this.quality === "rendah" ? 3 + Math.round(s * 3) : 5 + Math.round(s * 7);
    for (let i = 0; i < drops; i++) {
      const a = (i / drops) * Math.PI * 2 + this.rand();
      const c = Math.cos(a), w = Math.sin(a);
      const out = (0.5 + this.rand() * 0.8) * (0.5 + s * 1.3);
      this.boards.add(x + c * 0.1, y + 0.03, z + w * 0.1, c * out, 1.3 + s * 2.1 * (0.5 + this.rand() * 0.6), w * out, 0.45 + s * 0.35, 0.1 + s * 0.12, 0.05, DROP, 0, 0, 7.5);
    }
    this.boards.add(x, y + 0.02, z, 0, 0, 0, 0.6 + s * 0.4, 0.2, 0.9 + s * 1.8, RING, 0, 0, 0, 1);
    if (s > 0.45) for (let i = 0; i < 3; i++) this.boards.add(x + (this.rand() - 0.5) * 0.5, y + 0.12, z + (this.rand() - 0.5) * 0.5, 0, 0.7 * s, 0, 0.5, 0.2, 0.7 * s, PUFF, this.rand() * 6);
  }

  speed(amount: number): void {
    this.wanted = this.calm.matches ? 0 : THREE.MathUtils.clamp(amount, 0, 1);
  }

  ropes(list: readonly { from: THREE.Vector3; to: THREE.Vector3 }[]): void {
    this.rope.draw(list);
  }

  ping(x: number, y: number, z: number, seconds: number): void {
    let p = this.pings[0];
    for (const other of this.pings) if (other.left < p.left) p = other;
    p.left = seconds;
    p.age = p.beat = 0;
    p.root.position.set(x, y, z);
  }

  update(dt: number, camera: THREE.PerspectiveCamera): void {
    for (const p of this.pings) {
      if (p.left <= 0) continue;
      p.left -= dt;
      p.age += dt;
      p.beat -= dt;
      p.root.visible = p.left > 0;
      if (p.left <= 0) continue;
      const { x, y, z } = p.root.position;
      // Menebal menurut jarak supaya tetap terlihat dari jauh.
      const far = THREE.MathUtils.clamp(Math.hypot(x - camera.position.x, z - camera.position.z) / 14, 1, 4);
      const out = Math.min(1, p.left / 0.3, p.age / 0.15);
      p.pillar.scale.set(far * out, 5 * out, far * out);
      if (p.beat <= 0) {
        p.beat += 0.8;
        this.boards.add(x, y + 0.04, z, 0, 0, 0, 1.1, 0.3, 2.4, RING, 0, 0, 0, 1);
        this.boards.add(x, y + 1.2 + far * 0.5, z, 0, 0, 0, 1, 0.62 * far, 0.62 * far, PIN);
      }
    }
    this.boards.update(dt);
    this.amount += (this.wanted - this.amount) * (1 - Math.exp(-dt * 8));
    const u = this.lines.material.uniforms;
    this.lines.visible = this.amount > 0.03;
    u.uAmount.value = this.amount;
    u.uTime.value = (u.uTime.value + dt) % 100;
    u.uAspect.value = camera.aspect;
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.boards.limit = LIMIT[q];
  }
}

export const createFx: CreateFx = (scene, quality) => new Effects(scene, quality);
