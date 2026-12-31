import * as THREE from "three";
import { clamp, headingAt, lerp, smoothstep, toRoute, toWorld, TUNNEL } from "../../shared/map.ts";
import { mulberry } from "./builder.ts";
import { Decor, type Lamp, type Porch } from "./decor.ts";
import { facadeTextures, signTexture } from "./signs.ts";
import { haloTexture, leafTexture, shadeUniform, skyLight, surface, wetUniform } from "./bahan.ts";
import { chunkCount, chunkRange, roadGeometry, waterGeometry } from "./terrain.ts";
import { MAX_LAMPS, rainMesh, waterMaterial } from "./water.ts";

export type Quality = "rendah" | "sedang" | "tinggi";
export const QUALITY: Record<Quality, { pixelRatio: number; rain: number; detail: number; lamps: number; mirror: number; clouds: number; antialias: boolean }> = {
  rendah: { pixelRatio: 1, rain: 700, detail: 0, lamps: 2, mirror: 3, clouds: 0, antialias: false },
  sedang: { pixelRatio: 1.5, rain: 1800, detail: 1, lamps: 4, mirror: 7, clouds: 1, antialias: true },
  tinggi: { pixelRatio: 2, rain: 3200, detail: 1, lamps: 5, mirror: 8, clouds: 1, antialias: true }
};

/** Arah pusat kota di cakrawala, searah Jalan Rasuna Said. */
const SKYLINE_AT = headingAt(820);

/** Suasana menurut menit permainan: berangkat pukul 18.57 saat langit masih menyisakan jingga, gelap sebelum 19.00. `lit` dan `dim` = sisi awan yang terang dan yang gelap. */
const MOODS = [
  { at: 0, top: "#2f3560", mid: "#87577e", horizon: "#ff9a55", fog: "#8d6a78", hemi: "#c3b8d2", ground: "#7b665f", sun: "#ffb27a", light: 2.15, sunLight: 1.7, tall: 20, water: "#d2bdb8", density: 0.0078, lit: "#f79a70", dim: "#4b4263", rain: 0.35, shade: 0 },
  { at: 1.4, top: "#1f2647", mid: "#51415f", horizon: "#c8745a", fog: "#5b4d60", hemi: "#a9a6c4", ground: "#625658", sun: "#e59a7e", light: 2, sunLight: 1.05, tall: 26, water: "#a89aa2", density: 0.0092, lit: "#a5647a", dim: "#30304a", rain: 0.6, shade: 0 },
  { at: 3, top: "#121829", mid: "#262d43", horizon: "#5a4a58", fog: "#2d3144", hemi: "#8b97b8", ground: "#4f4a4e", sun: "#93a6cd", light: 1.85, sunLight: 0.6, tall: 60, water: "#777b8f", density: 0.0108, lit: "#4f5068", dim: "#1f2436", rain: 0.85, shade: 0 },
  { at: 8, top: "#10141f", mid: "#20253a", horizon: "#3c3a48", fog: "#262a38", hemi: "#8592b2", ground: "#4a4649", sun: "#8ea2c8", light: 1.75, sunLight: 0.5, tall: 60, water: "#6d7285", density: 0.0118, lit: "#45475a", dim: "#1b2030", rain: 1, shade: 0 }
] as const;
type Mood = (typeof MOODS)[number];
type Tint = { [K in keyof Mood]: Mood[K] extends string ? K : never }[keyof Mood];
type Level = Exclude<keyof Mood, Tint>;

/** Kabut di jarak ini menyisakan sekitar 6% warna benda. */
const FOGGED = 1.7;

/** Satu potong rute. `far` = menara, yang siluetnya tetap terbaca di dalam kabut. */
interface Slab { x: number; z: number; reach: number; near: THREE.Mesh[]; far: THREE.Mesh[] }

const mixColor = (out: THREE.Color, a: string, b: string, t: number): THREE.Color => out.set(a).lerp(scratch.set(b), t);
const scratch = new THREE.Color();
const view = new THREE.Frustum();
const matrix = new THREE.Matrix4();

const facade = facadeTextures(mulberry(5));

export class World {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
  readonly renderer: THREE.WebGLRenderer;
  readonly water = waterMaterial();
  readonly fog = new THREE.FogExp2(0x74828f, 0.0125);
  time = 0;
  night = 0;
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1.5);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 1.2);
  private readonly slabs: Slab[] = [];
  /** Lampu bergerak, misalnya lampu depan dan lampu rem kendaraan pemain. */
  readonly moving: Lamp[] = [];
  private readonly lampLights: THREE.PointLight[] = [];
  private readonly lamps: Lamp[];
  readonly porches: readonly Porch[];
  private readonly halo = new THREE.MeshBasicMaterial({ vertexColors: true, map: haloTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  private readonly glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly tower = surface({ emissive: 0xffffff, map: facade.wall, emissiveMap: facade.light, gloss: 0.35 });
  private readonly sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private rain: ReturnType<typeof rainMesh>;
  private quality: Quality;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: QUALITY[quality].antialias, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.scene.fog = this.fog;

    this.sun.position.set(-40, 60, 30);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(380, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uTime: { value: 0 }, uClouds: { value: 1 }, uLit: { value: new THREE.Color() }, uDim: { value: new THREE.Color() }, uNight: { value: 0 }, uMonas: { value: SKYLINE_AT } },
        vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: /* glsl */ `
          uniform vec3 uTop, uMid, uHorizon, uFog, uLit, uDim;
          uniform float uNight, uMonas, uTime, uClouds;
          varying vec3 vDir;
          float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
          float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          /* Berulang tiap wrap sel mendatar, supaya awan menyambung di arah belakang. */
          float noise(vec2 p, float wrap) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float l = mod(i.x, wrap), r = mod(i.x + 1.0, wrap);
            return mix(mix(hash2(vec2(l, i.y)), hash2(vec2(r, i.y)), f.x), mix(hash2(vec2(l, i.y + 1.0)), hash2(vec2(r, i.y + 1.0)), f.x), f.y);
          }
          float puffs(vec2 p) { return noise(p, 16.0) * 0.5 + noise(p * 2.0 + 3.0, 32.0) * 0.28 + noise(p * 4.0 + 7.0, 64.0) * 0.15 + noise(p * 8.0, 128.0) * 0.07; }
          /* Siluet gedung: satu lapis blok dengan tinggi acak per sudut. */
          float blocks(float a, float n, float low, float high, float seed) {
            float i = floor(a * n);
            float r = hash(i + seed);
            float edge = smoothstep(0.0, 0.04, fract(a * n)) * smoothstep(1.0, 0.94, fract(a * n));
            return (low + high * r * r) * mix(0.55, 1.0, edge);
          }
          void main() {
            vec3 dir = normalize(vDir);
            float h = dir.y;
            vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
            c = mix(c, uTop, smoothstep(0.16, 0.62, h));
            if (uClouds > 0.5 && h > 0.0) {
              /* Awan melebar mendatar. Puncaknya terkena matahari, perutnya teduh. */
              vec2 q = vec2(atan(dir.x, dir.z) * 2.546479 + uTime * 0.004, h * 7.5);
              float body = puffs(q);
              float top = clamp((body - puffs(q + vec2(0.05, 0.30))) * 3.2 + 0.42, 0.0, 1.0);
              float mask = smoothstep(0.47, 0.60, body + uNight * 0.06) * smoothstep(0.02, 0.14, h) * smoothstep(1.0, 0.5, h);
              c = mix(c, mix(uDim, uLit, top), mask * 0.92);
            }
            c = mix(uFog, c, smoothstep(-0.02, 0.12, h));
            float a = atan(dir.x, dir.z);
            float dense = 0.35 + 0.65 * smoothstep(1.5, 0.3, abs(a - uMonas));
            float back = blocks(a, 34.0, 0.03, 0.17, 3.0) * dense;
            float front = blocks(a, 21.0, 0.02, 0.10, 11.0) * dense;
            c = mix(c, mix(uFog, uTop, 0.30), step(h, back) * 0.55);
            c = mix(c, mix(uFog, uTop, 0.52), step(h, front) * 0.75);
            vec2 cell = vec2(a * 340.0, h * 230.0);
            float lit = step(0.80, hash(floor(cell.x) * 1.7 + floor(cell.y) * 57.3)) * step(0.3, fract(cell.x)) * step(0.4, fract(cell.y));
            c += lit * step(h, max(back, front) - 0.006) * step(0.012, h) * vec3(1.0, 0.78, 0.46) * mix(0.10, 0.34, uNight);
            /* Monas: tugu ramping, cawan di bawah, lidah api di puncak. */
            float x = abs(a - uMonas);
            float shaft = step(x, mix(0.0062, 0.0030, clamp(h / 0.235, 0.0, 1.0))) * step(h, 0.235);
            float cup = step(x, 0.030 * smoothstep(0.018, 0.046, h)) * step(h, 0.046) * step(0.018, h);
            float deck = step(x, 0.0085) * step(abs(h - 0.226), 0.004);
            float flame = step(length(vec2(x * 1.2, (h - 0.248) * 0.62)), 0.0068);
            c = mix(c, mix(uFog, vec3(0.86, 0.87, 0.88), 0.5), max(max(shaft, cup), deck) * 0.85);
            c = mix(c, vec3(1.0, 0.72, 0.26), flame * mix(0.75, 1.0, uNight));
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      })
    );
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    const road = surface({ road: true });
    const solid = surface({ grime: true });
    const leaf = surface({ map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
    const atlas = signTexture();
    const sign = surface({ map: atlas, emissive: 0xffffff, emissiveIntensity: 0.3, emissiveMap: atlas });
    const neon = new THREE.MeshBasicMaterial({ vertexColors: true, map: atlas });
    const decor = new Decor(chunkCount);
    this.lamps = decor.lamps;
    this.porches = decor.porches;
    for (let i = 0; i < chunkCount; i++) {
      const [from, to] = chunkRange(i);
      const a = toWorld(from, 0);
      const b = toWorld(to, 0);
      const slab: Slab = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, reach: Math.hypot(a.x - b.x, a.z - b.z) / 2, near: [], far: [] };
      this.slabs.push(slab);
      const water = new THREE.Mesh(waterGeometry(from, to), this.water);
      water.renderOrder = 2;
      slab.near.push(new THREE.Mesh(roadGeometry(from, to), road), water);
      const c = decor.chunks[i];
      for (const [part, material] of [[c.solid, solid], [c.leaf, leaf], [c.glow, this.glow], [c.tower, this.tower], [c.sign, sign], [c.neon, neon], [c.halo, this.halo]] as const) {
        if (part.empty) continue;
        const mesh = new THREE.Mesh(part.geometry(), material);
        mesh.matrixAutoUpdate = false;
        if (part === c.halo) mesh.renderOrder = 4;
        (part === c.tower ? slab.far : slab.near).push(mesh);
      }
      for (const o of [...slab.near, ...slab.far]) {
        o.geometry.computeBoundingBox();
        // Muka air naik di shader, bukan di geometrinya.
        o.geometry.boundingBox!.expandByScalar(1);
      }
      this.scene.add(...slab.near, ...slab.far);
    }
    for (let i = 0; i < 5; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 26, 1.6);
      this.lampLights.push(light);
      this.scene.add(light);
    }
    this.rain = rainMesh(QUALITY[quality].rain);
    this.scene.add(this.rain);
    this.applyQuality();
    this.setElapsed(0);
  }

  setQuality(quality: Quality): void {
    if (quality === this.quality) return;
    this.quality = quality;
    this.scene.remove(this.rain);
    this.rain.geometry.dispose();
    this.rain.material.dispose();
    this.rain = rainMesh(QUALITY[quality].rain);
    this.scene.add(this.rain);
    this.applyQuality();
  }

  private applyQuality(): void {
    const q = QUALITY[this.quality];
    this.water.uniforms.uFine.value = q.detail;
    this.sky.material.uniforms.uClouds.value = q.clouds;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelRatio));
    this.resize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Muka air, cahaya, dan hujan mengikuti waktu permainan dari server. */
  setElapsed(ms: number): void {
    const minutes = ms / 60_000;
    this.water.uniforms.uMinutes.value = minutes;
    const next = Math.max(1, MOODS.findIndex((m) => m.at > minutes));
    const i = MOODS[MOODS.length - 1].at <= minutes ? MOODS.length - 1 : next;
    const [a, b] = [MOODS[i - 1], MOODS[i]];
    const k = smoothstep(a.at, b.at, minutes);
    const tint = (out: THREE.Color, key: Tint): THREE.Color => mixColor(out, a[key], b[key], k);
    const level = (key: Level): number => lerp(a[key], b[key], k);
    const t = (this.night = smoothstep(-1.5, 3, minutes));
    tint(this.fog.color, "fog");
    this.fog.density = level("density");
    tint(this.hemi.color, "hemi");
    tint(this.hemi.groundColor, "ground");
    this.hemi.intensity = level("light");
    tint(this.sun.color, "sun");
    this.sun.intensity = level("sunLight");
    this.sunHeight = level("tall");
    const sky = this.sky.material.uniforms;
    tint(sky.uTop.value, "top");
    tint(sky.uMid.value, "mid");
    tint(sky.uHorizon.value, "horizon");
    tint(sky.uLit.value, "lit");
    tint(sky.uDim.value, "dim");
    sky.uFog.value.copy(this.fog.color);
    sky.uNight.value = t;
    const w = this.water.uniforms;
    w.uFog.value.copy(this.fog.color);
    w.uFogDensity.value = this.fog.density;
    skyLight.uTop.value.copy(sky.uMid.value).lerp(sky.uTop.value, 0.6);
    skyLight.uHorizon.value.copy(sky.uHorizon.value).lerp(this.fog.color, 0.35);
    mixColor(skyLight.uGround.value, "#5d5446", "#17171b", t);
    tint(w.uAmbient.value, "water");
    this.lit = lerp(0.72, 1, smoothstep(0, 1.5, minutes));
    this.glow.color.setScalar(lerp(0.62, 1.25, this.lit));
    this.halo.color.setScalar(lerp(0.12, 1, this.lit));
    this.tower.emissiveIntensity = lerp(0.04, 0.95, this.lit);
    shadeUniform.value = level("shade");
    wetUniform.value = 0.12 + minutes * 0.015;
    this.rainLevel = level("rain");
    w.uRain.value = Math.max(0.08, this.rainLevel);
  }
  /** 0 = lampu mati, 1 = semua menyala. */
  private lit = 0;
  private sunHeight = 60;
  rainLevel = 0.5;

  /** Lampu terdekat memantul di air, dan sebagian memberi cahaya. Yang di ujung daftar memudar supaya tidak berkedip saat berganti. */
  private updateLamps(focus: THREE.Vector3): void {
    const q = QUALITY[this.quality];
    const near = [...this.lamps, ...this.moving]
      .map((l) => ({ l, d: Math.hypot(l.x - focus.x, l.z - focus.z) }))
      .filter((k) => k.d < 60)
      .sort((a, b) => a.d - b.d);
    const w = this.water.uniforms;
    const strength = lerp(0.1, 1, this.lit);
    const fade = (i: number, n: number): number => (i < n && near[i] ? clamp(((near[n]?.d ?? 60) - near[i].d) / 6, 0, 1) : 0);
    for (let i = 0; i < MAX_LAMPS; i++) {
      const light = this.lampLights[i];
      const at = near[i]?.l;
      const blink = at?.flicker ? (Math.sin(this.time * 23 + at.x) + Math.sin(this.time * 7.3 + at.z) > 0.2 ? 1 : 0.12) : 1;
      const k = at ? at.power * strength * blink : 0;
      if (light) light.intensity = k * fade(i, q.lamps) * 15;
      const mirror = k * fade(i, q.mirror);
      if (!at || mirror <= 0) {
        w.uLampColor.value[i].setScalar(0);
        continue;
      }
      w.uLamps.value[i].set(at.x, at.y, at.z);
      w.uLampColor.value[i].setHex(at.color).multiplyScalar(Math.min(1.5, mirror) * 0.62);
      if (!light) continue;
      light.position.set(at.x, at.y, at.z);
      light.color.setHex(at.color);
    }
  }
  readonly focus = new THREE.Vector3();

  /**
   * Potongan rute yang sudah larut dalam kabut tidak digambar.
   * Kotak dipakai karena bola pembungkus satu potong rute hampir selalu menyentuh layar, juga yang di belakang kamera.
   */
  private cull(eye: THREE.Vector3): void {
    view.setFromProjectionMatrix(matrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const seen = (o: THREE.Mesh): boolean => view.intersectsBox(o.geometry.boundingBox!);
    const sight = FOGGED / this.fog.density;
    for (const q of this.slabs) {
      const away = Math.max(0, Math.hypot(q.x - eye.x, q.z - eye.z) - q.reach);
      for (const o of q.near) o.visible = away < sight && seen(o);
      for (const o of q.far) o.visible = seen(o);
    }
  }

  render(dt: number): void {
    this.time += dt;
    this.updateLamps(this.focus);
    const eye = this.camera.position;
    this.cull(eye);
    this.sky.position.copy(eye);
    this.sun.target.position.copy(eye);
    this.sun.position.set(eye.x - 40, this.sunHeight, eye.z + 30);
    this.water.uniforms.uTime.value = this.time;
    this.sky.material.uniforms.uTime.value = this.time;
    const s = toRoute(eye.x, eye.z).s;
    const roofed = s > TUNNEL.from && s < TUNNEL.to;
    const rain = this.rain.material.uniforms;
    rain.uTime.value = this.time;
    rain.uCenter.value.copy(eye);
    rain.uAmount.value = this.rainLevel;
    this.rain.visible = !roofed && this.rainLevel > 0.02;
    this.renderer.render(this.scene, this.camera);
  }
}
