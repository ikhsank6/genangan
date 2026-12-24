import * as THREE from "three";
import { styleFor, type VehicleType } from "../../shared/config.ts";
import type { AvatarPose, Expression } from "../contracts.ts";
import { makeAvatar } from "../world/avatar.ts";
import { loadModels } from "../world/models.ts";
import { makeVehicle } from "../world/vehicles.ts";

/** Semua gambar di UI adalah potret model 3D di dalam game. Satu perender untuk satu antrean, dibuang setelah antreannya habis. */
interface Set3 { model: THREE.Object3D; camera: THREE.Camera; px: readonly [number, number]; dispose?: () => void }

const shots = new Map<string, string>();
const waiting = new Map<string, ((url: string) => void)[]>();
const queue: (readonly [string, () => Set3])[] = [];
let renderer: THREE.WebGLRenderer | null = null;
let running = false;
let broken = false;

/** Model diangkat dari nol supaya garis basah di dasar jalan tidak ikut tergambar. */
const LIFT = 6;

function want(key: string, build: () => Set3, done: (url: string) => void): void {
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
  void loadModels().then(() => setTimeout(next, 30), () => { running = false; });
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
  const { model, camera, px, dispose } = build();
  renderer.setSize(px[0], px[1], false);
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 2.8);
  sun.position.copy(camera.position).add(new THREE.Vector3(2, 8, 4));
  sun.target.position.set(0, LIFT, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b4d8, 2.2), sun, sun.target, model);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL("image/png");
  scene.remove(model);
  dispose?.();
  shots.set(key, url);
  for (const done of waiting.get(key) ?? []) done(url);
  waiting.delete(key);
  setTimeout(next, 0);
}

const POSE: AvatarPose = { act: "diam", riding: "motor", speed: 0, steer: 0, air: 0, depth: 0, expression: "biasa", talking: false, flair: 0, wave: 0, wind: 0.2, ghost: 0 };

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
  return { model, camera, px };
}

/** Potret tiga perempat untuk daftar pilihan. Tempatnya sudah dipesan sebelum gambarnya jadi. */
export function portrait(type: VehicleType, style: number): HTMLImageElement {
  const img = picture("potret", 420, 280);
  want(`${type}:${style}`, () => threeQuarter(type, style), (url) => { img.src = url; });
  return img;
}

const MOODS: readonly Expression[] = ["biasa", "panik", "senang", "capek"];

/** Mengisi gambar wajah pemain. Empat ekspresinya dibuat sekaligus supaya pergantiannya langsung. */
export function setFace(img: HTMLImageElement, color: string, mood: Expression): void {
  const id = `${color}:${mood}`;
  if (img.dataset.wajah === id) return;
  img.dataset.wajah = id;
  for (const m of MOODS) want(`wajah:${color}:${m}`, () => bust(color, m), (url) => { if (m === mood && img.dataset.wajah === id) img.src = url; });
}

/** Ujung kepala dalam meter. Bagian yang sedang disembunyikan tidak ikut dihitung. */
function heightOf(root: THREE.Object3D): number {
  const box = new THREE.Box3();
  root.updateWorldMatrix(true, true);
  root.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const { geometry } = o as THREE.Mesh;
    geometry.computeBoundingBox();
    if (geometry.boundingBox) box.union(geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
  });
  return box.max.y;
}

/** Kepala sampai dada. Tinggi tiap tokoh berbeda, jadi kameranya diukur dari ujung kepalanya. */
function bust(color: string, expression: Expression): Set3 {
  const a = makeAvatar(color);
  a.update({ ...POSE, expression }, 0, 0);
  const top = heightOf(a.root);
  const span = top * 0.4;
  const mid = LIFT + top - span * 0.49;
  a.root.position.y = LIFT;
  const camera = new THREE.PerspectiveCamera(16, 1, 0.1, 40);
  const far = span / 2 / Math.tan(THREE.MathUtils.degToRad(8));
  camera.position.set(-far * 0.29, mid + far * 0.05, far * 0.96);
  camera.lookAt(0, mid, 0);
  return { model: a.root, camera, px: [176, 176], dispose: () => a.dispose() };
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
