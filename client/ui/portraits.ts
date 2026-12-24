import * as THREE from "three";
import { styleFor, type VehicleType } from "../../shared/config.ts";
import type { AvatarPose, Expression } from "../contracts.ts";
import { makeAvatar } from "../world/avatar.ts";
import { makeVehicle } from "../world/vehicles.ts";

/** Semua gambar di UI adalah potret model 3D di dalam game. Satu perender untuk satu antrean, dibuang setelah antreannya habis. */
interface Shot { url: string; /** Ukuran gambar dalam meter, hanya untuk tampak samping. */ w: number; h: number }
interface Set3 { model: THREE.Object3D; camera: THREE.Camera; px: readonly [number, number]; w: number; h: number; dispose?: () => void; rim?: boolean }

const shots = new Map<string, Shot>();
const waiting = new Map<string, ((s: Shot) => void)[]>();
const queue: (readonly [string, () => Set3])[] = [];
let renderer: THREE.WebGLRenderer | null = null;
let running = false;
let broken = false;

/** Model diangkat dari nol supaya garis basah di dasar jalan tidak ikut tergambar. */
const LIFT = 6;

function want(key: string, build: () => Set3, done: (s: Shot) => void): void {
  const ready = shots.get(key);
  if (ready) return done(ready);
  const list = waiting.get(key);
  if (list) {
    list.push(done);
    return;
  }
  waiting.set(key, [done]);
  queue.push([key, build]);
  if (running || broken) return;
  running = true;
  setTimeout(next, 30);
}

// Satu potret per giliran supaya formulir tetap bisa diketik dan permainan tidak tersendat.
function next(): void {
  const job = queue.shift();
  if (!job) {
    running = false;
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer = null;
    return;
  }
  try {
    renderer ??= new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    broken = true;
    running = false;
    return;
  }
  const [key, build] = job;
  const { model, camera, px, w, h, dispose, rim } = build();
  renderer.setSize(px[0], px[1], false);
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 2.8);
  sun.position.copy(camera.position).add(new THREE.Vector3(2, 8, 4));
  sun.target.position.set(0, LIFT, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b4d8, 2.2), sun, sun.target, model);
  renderer.render(scene, camera);
  const shot = { url: (rim ? rimmed(renderer.domElement) : renderer.domElement).toDataURL("image/png"), w, h };
  scene.remove(model);
  dispose?.();
  shots.set(key, shot);
  for (const done of waiting.get(key) ?? []) done(shot);
  waiting.delete(key);
  setTimeout(next, 0);
}

/** Tepi terang di sekeliling siluet, supaya kendaraan gelap tetap terbaca di atas bidang gelap. */
function rimmed(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = source.width;
  out.height = source.height;
  const c = out.getContext("2d");
  if (!c) return source;
  for (let i = 0; i < 16; i++) c.drawImage(source, Math.cos((i / 8) * Math.PI) * RIM, Math.sin((i / 8) * Math.PI) * RIM);
  c.globalCompositeOperation = "source-in";
  c.fillStyle = "#f1f4ee";
  c.fillRect(0, 0, out.width, out.height);
  c.globalCompositeOperation = "source-over";
  c.drawImage(source, 0, 0);
  return out;
}
const RIM = 6;

const POSE: AvatarPose = { anim: "diam", speed: 0, depth: 0, expression: "biasa", tool: "", carry: "", light: false, wind: 0.2, ghost: 0, wave: 0, talking: false, riding: "", driving: false };

function threeQuarter(type: VehicleType, style: number): Set3 {
  const model = makeVehicle(type, style).root;
  model.position.y = LIFT;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());
  const px = [420, 280] as const;
  const ratio = px[0] / px[1];
  const span = Math.max(size.z * 0.86 + size.x * 0.5, size.y * ratio * 1.04);
  const far = span / 2 / (Math.tan(THREE.MathUtils.degToRad(12)) * ratio) + size.x / 2;
  const camera = new THREE.PerspectiveCamera(24, ratio, 0.1, 80);
  camera.position.set(mid.x - far * 0.83, mid.y + far * 0.2, mid.z + far * 0.52);
  camera.lookAt(mid);
  return { model, camera, px, w: 0, h: 0 };
}

/** Kamera ortografis dari sisi kanan benda, jadi 1 meter selalu sama banyak pikselnya dan tepi bawah gambar = tanah. */
function side(model: THREE.Object3D, from: number, to: number, h: number, dispose?: () => void): Set3 {
  const w = to - from;
  const camera = new THREE.OrthographicCamera(from, to, h, 0, 0.1, 40);
  camera.position.set(-14, LIFT, 0);
  camera.lookAt(0, LIFT, 0);
  const scale = Math.min(200, 900 / w);
  return { model, camera, px: [Math.round(w * scale), Math.round(h * scale)], w, h, dispose, rim: true };
}

/** Potret tiga perempat untuk daftar pilihan. Tempatnya sudah dipesan sebelum gambarnya jadi. */
export function portrait(type: VehicleType, style: number): HTMLImageElement {
  const img = picture("potret", 420, 280);
  want(`${type}:${style}`, () => threeQuarter(type, style), (s) => { img.src = s.url; });
  return img;
}

/** Tampak samping kendaraan. `w` dan `h` pada hasilnya dalam meter. */
export function sideView(type: VehicleType, style: number, done: (s: Shot) => void): void {
  const st = styleFor(type, style);
  want(`samping:${type}:${st}`, () => {
    const model = makeVehicle(type, st).root;
    model.position.y = LIFT;
    const box = new THREE.Box3().setFromObject(model);
    return side(model, box.min.z - 0.05, box.max.z + 0.05, box.max.y - LIFT + 0.04);
  }, done);
}

/** Tampak samping pemain yang sedang melangkah. */
export function bodyView(color: string, helmet: boolean, done: (s: Shot) => void): void {
  want(`badan:${color}:${helmet}`, () => {
    const a = makeAvatar(color, helmet);
    a.update({ ...POSE, anim: "jalan", speed: 1 }, 0, 0);
    a.root.position.y = LIFT;
    return side(a.root, -0.6, 0.6, 1.8, () => a.dispose());
  }, done);
}

const MOODS: readonly Expression[] = ["biasa", "panik", "senang", "capek"];

/** Mengisi gambar wajah pemain. Empat ekspresinya dibuat sekaligus supaya pergantiannya langsung. */
export function setFace(img: HTMLImageElement, color: string, helmet: boolean, mood: Expression): void {
  const id = `${color}:${helmet}:${mood}`;
  if (img.dataset.wajah === id) return;
  img.dataset.wajah = id;
  for (const m of MOODS) {
    want(`wajah:${color}:${helmet}:${m}`, () => {
      const a = makeAvatar(color, helmet);
      a.update({ ...POSE, expression: m }, 0, 0);
      a.root.position.y = LIFT;
      const camera = new THREE.PerspectiveCamera(16, 1, 0.1, 40);
      camera.position.set(-0.75, LIFT + 1.5, 2.5);
      camera.lookAt(0, LIFT + 1.38, 0);
      return { model: a.root, camera, px: [176, 176], w: 0, h: 0, dispose: () => a.dispose() };
    }, (s) => { if (m === mood && img.dataset.wajah === id) img.src = s.url; });
  }
}
export const faceImage = (): HTMLImageElement => picture("wajah-gambar", 176, 176);

function picture(className: string, w: number, h: number): HTMLImageElement {
  const img = document.createElement("img");
  img.className = className;
  img.width = w;
  img.height = h;
  img.alt = "";
  img.decoding = "async";
  img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
  return img;
}
