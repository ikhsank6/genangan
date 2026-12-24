import * as THREE from "three";
import { COLORS, styleFor, VEHICLES, type VehicleType } from "../shared/config.ts";
import { clamp, headingAt, localToWorld, toWorld } from "../shared/map.ts";
import { groundAtWorld } from "../shared/walker.ts";
import type { AvatarPose, AvatarView, MakeAvatar, Stage } from "./contracts.ts";
import { makeVehicle, type VehicleModel } from "./world/vehicles.ts";

const SWITCH_SECONDS = 0.4;
/** Lebih jauh dari ini kamera dipotong langsung, karena terbang melewati rumah hanya membingungkan. */
const CUT_DISTANCE = 25;
const LENS = 30;
const LOOK_DOWN = 0.07;
const FILL = 0.94;
/** Putaran kendaraan dari arah kamera, supaya terlihat tiga perempat. */
const TURN = 0.75;
const LEAN: Partial<Record<VehicleType, number>> = { motor: -0.11 };
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();

export interface Pose { x: number; z: number; yaw: number }
/** Titik panggung di rute. `look` 1 = kamera memandang ke arah flyover, −1 = ke arah Pos Siaga. */
export interface Mark { s: number; d: number; look: 1 | -1 }
type Area = Parameters<Stage["frame"]>[0];
export type StageMode = "" | "beranda" | "lobi" | "hasil";

/** Di jalan komplek yang sudah tergenang setinggi betis. */
export const HOME: Mark = { s: 36, d: -0.4, look: 1 };
/** Di depan deretan pemain dan kendaraan yang menunggu, jadi semuanya masuk ke latar. */
export const LOBBY: Mark = { s: -23.5, d: 0, look: 1 };
/** Dinding belakang Pos Siaga ada sedikit di belakang jarak ini. */
export const FARTHEST = 11;

export const STANDING: AvatarPose = {
  anim: "diam", speed: 0, depth: 0, expression: "biasa", tool: "", carry: "", light: false, wind: 0.35, ghost: 0, wave: 0, talking: false, riding: "", driving: false
};

/** Titik panggung di dunia, menghadap kamera. Di ruang lokalnya +x berada di kanan layar. */
export function poseOf(m: Mark): Pose {
  return { ...toWorld(m.s, m.d), yaw: headingAt(m.s) + (m.look > 0 ? Math.PI : 0) };
}

/** Satu sikap kamera. `x` dan `y` menggeser gambar dalam satuan layar −1..1 tanpa memutar kameranya. */
class Shot {
  readonly at = new THREE.Vector3();
  readonly turn = new THREE.Quaternion();
  fov = 62;
  x = 0;
  y = 0;

  blend(a: Shot, b: Shot, k: number): void {
    this.at.lerpVectors(a.at, b.at, k);
    this.turn.slerpQuaternions(a.turn, b.turn, k);
    this.fov = a.fov + (b.fov - a.fov) * k;
    this.x = a.x + (b.x - a.x) * k;
    this.y = a.y + (b.y - a.y) * k;
  }
}

/** Kamera yang berpindah halus di antara menu, tokoh, dan permainan. */
export class Rig {
  readonly goal = new Shot();
  private readonly from = new Shot();
  private readonly now = new Shot();
  private t = 1;
  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  /** Berpindah dari sikap kamera sekarang ke `goal` yang berikutnya. */
  move(): void {
    this.from.blend(this.now, this.now, 1);
    this.t = 0;
  }

  /** Kamera permainan sudah ditata langsung pada kameranya. */
  take(fov: number): void {
    const { goal, camera } = this;
    goal.at.copy(camera.position);
    goal.turn.copy(camera.quaternion);
    goal.fov = fov;
    goal.x = goal.y = 0;
  }

  /** Mengisi `goal` dengan kamera yang memuat semua titik di `area`, dilihat dari arah `yaw`. */
  fit(points: readonly THREE.Vector3[], yaw: number, area: Area, farthest: number): void {
    const { goal } = this;
    const mid = new THREE.Box3().setFromPoints(points as THREE.Vector3[]).getCenter(new THREE.Vector3());
    const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(LOOK_DOWN), Math.sin(LOOK_DOWN), Math.cos(yaw) * Math.cos(LOOK_DOWN));
    goal.turn.setFromRotationMatrix(new THREE.Matrix4().lookAt(back, ZERO, UP));
    const inverse = goal.turn.clone().invert();
    const local = points.map((p) => p.clone().sub(mid).applyQuaternion(inverse));
    const nearest = Math.max(...local.map((p) => p.z)) + 0.7;
    const aspect = window.innerWidth / window.innerHeight;
    let tan = Math.tan(THREE.MathUtils.degToRad(LENS / 2));
    let far = farthest;
    let [x0, x1, y0, y1] = [0, 0, 0, 0];
    // Ukuran di layar berubah bersama jaraknya, jadi jaraknya dicari berulang. Kalau tempatnya sempit, lensanya yang dilebarkan.
    for (let i = 0; i < 9; i++) {
      [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const p of local) {
        const depth = Math.max(0.1, far - p.z) * tan;
        const x = p.x / (depth * aspect);
        const y = p.y / depth;
        [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
      }
      const want = far * Math.max((x1 - x0) / (2 * area.w * FILL), (y1 - y0) / (2 * area.h * FILL));
      if (i === 8) break;
      if (want > farthest) tan *= want / farthest;
      far = clamp(want, nearest, farthest);
    }
    goal.at.copy(mid).addScaledVector(back, far);
    goal.fov = THREE.MathUtils.radToDeg(Math.atan(tan)) * 2;
    goal.x = (area.x + area.w / 2) * 2 - 1 - (x0 + x1) / 2;
    goal.y = 1 - (area.y + area.h / 2) * 2 - (y0 + y1) / 2;
  }

  apply(dt: number, calm: boolean): void {
    const { camera, now, from, goal } = this;
    this.t = calm || from.at.distanceTo(goal.at) > CUT_DISTANCE ? 1 : Math.min(1, this.t + dt / SWITCH_SECONDS);
    now.blend(from, goal, this.t * this.t * (3 - 2 * this.t));
    camera.position.copy(now.at);
    camera.quaternion.copy(now.turn);
    camera.fov = now.fov;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (now.x || now.y) camera.setViewOffset(w, h, (-now.x * w) / 2, (now.y * h) / 2, w, h);
    else camera.clearViewOffset();
    camera.updateMatrixWorld();
  }
}

/** Tokoh dan kendaraan yang ditampilkan di belakang menu. Semuanya hanya ada di layar ini. */
export class StageSet implements Stage {
  readonly root = new THREE.Group();
  area: Area = { x: 0.36, y: 0.1, w: 0.6, h: 0.8 };
  /** Diminta UI di lobi. Pemanggil yang memutuskan kapan ini berlaku. */
  wantsPose = false;
  private hex: string = COLORS[0].hex;
  private hero: AvatarView | null = null;
  private pick: { type: VehicleType | ""; style: number } = { type: "", style: 0 };
  private shown: { key: string; type: VehicleType; model: VehicleModel; size: THREE.Box3 } | null = null;

  constructor(private readonly makeAvatar: MakeAvatar, private readonly onMove: () => void) {}

  frame(area: Area): void {
    const a = this.area;
    const next = { x: clamp(area.x, 0, 0.95), y: clamp(area.y, 0, 0.95), w: clamp(area.w, 0.05, 1), h: clamp(area.h, 0.05, 1) };
    if (Math.abs(a.x - next.x) + Math.abs(a.y - next.y) + Math.abs(a.w - next.w) + Math.abs(a.h - next.h) < 0.004) return;
    this.area = next;
    this.onMove();
  }
  color(hex: string): void {
    if (hex === this.hex) return;
    this.hex = hex;
    this.dropHero();
  }
  vehicle(type: VehicleType | "", style: number): void {
    if (type === this.pick.type && style === this.pick.style) return;
    this.pick = { type, style };
    this.onMove();
  }
  posing(on: boolean): void {
    if (on === this.wantsPose) return;
    this.wantsPose = on;
    this.onMove();
  }

  /** Menyiapkan isi panggung. Mengembalikan titik-titik yang harus masuk bingkai. */
  set(mode: StageMode, base: Pose, time: number, dt: number, depth: number): THREE.Vector3[] {
    const type = mode === "beranda" ? "motor" : mode === "lobi" ? this.pick.type : "";
    this.showVehicle(type, mode === "lobi" ? this.pick.style : 0);
    if (mode !== "beranda") this.dropHero();
    else {
      if (!this.hero) {
        this.hero = this.makeAvatar(this.hex, false);
        this.root.add(this.hero.root);
      }
      this.stand(this.hero.root, base);
      this.hero.update({ ...STANDING, depth }, dt, time);
    }
    const points = body(base, 0, 0);
    if (this.shown) this.place(this.shown, base, points);
    return points;
  }

  clear(): void {
    this.dropHero();
    this.showVehicle("", 0);
  }

  /** Tokoh berdiri di titik panggung, sedikit menyerong ke arah kendaraannya. */
  stand(root: THREE.Object3D, base: Pose): void {
    root.position.set(base.x, groundAtWorld(base.x, base.z), base.z);
    root.rotation.set(0, base.yaw + 0.3, 0);
  }

  get headlight(): THREE.Vector3 | null {
    const lamp = this.shown?.model.headlight;
    return lamp ? this.shown!.model.root.localToWorld(lamp.clone()) : null;
  }

  private dropHero(): void {
    if (!this.hero) return;
    this.root.remove(this.hero.root);
    this.hero.dispose();
    this.hero = null;
  }

  private showVehicle(type: VehicleType | "", style: number): void {
    const key = type && `${type}:${styleFor(type, style)}`;
    if (key === (this.shown?.key ?? "")) return;
    if (this.shown) this.root.remove(this.shown.model.root);
    this.shown = null;
    if (!type) return;
    const model = makeVehicle(type, styleFor(type, style));
    this.shown = { key, type, model, size: new THREE.Box3().setFromObject(model.root) };
    this.root.add(model.root);
  }

  /** Tokoh berdiri di samping kanan kendaraan dekat buritannya, jadi muka kendaraan tidak tertutup. */
  private place(v: NonNullable<StageSet["shown"]>, base: Pose, points: THREE.Vector3[]): void {
    const spec = VEHICLES[v.type];
    const side = spec.halfW + 0.42;
    const along = spec.halfL * 0.3;
    const at = localToWorld(base, Math.cos(TURN) * side + Math.sin(TURN) * along, -Math.sin(TURN) * side + Math.cos(TURN) * along);
    const { root } = v.model;
    root.position.set(at.x, groundAtWorld(at.x, at.z), at.z);
    root.rotation.set(0, base.yaw + TURN, LEAN[v.type] ?? 0, "YXZ");
    root.updateMatrixWorld(true);
    const { min, max } = v.size;
    for (const x of [min.x, max.x]) for (const y of [0, max.y]) for (const z of [min.z, max.z]) points.push(root.localToWorld(new THREE.Vector3(x, y, z)));
  }
}

/** Kotak seukuran badan pada titik lokal panggung. */
export function body(base: Pose, lx: number, lz: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const x of [-0.36, 0.36]) for (const z of [-0.25, 0.25]) {
    const p = localToWorld(base, lx + x, lz + z);
    const y = groundAtWorld(p.x, p.z);
    out.push(new THREE.Vector3(p.x, y, p.z), new THREE.Vector3(p.x, y + 1.8, p.z));
  }
  return out;
}
