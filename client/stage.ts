import * as THREE from "three";
import { COLORS, styleFor, VEHICLES, type VehicleType } from "../shared/config.ts";
import { clamp, groundAtWorld, headingAt, localToWorld, toRoute, toWorld, waterRise } from "../shared/map.ts";
import type { AvatarAct, AvatarPose, AvatarView, Choice, MakeAvatar, Stage } from "./contracts.ts";
import { SEAT } from "./world/avatar.ts";
import { makeVehicle, type VehicleModel } from "./world/vehicles.ts";

const SWITCH_SECONDS = 0.4;
/** Lebih jauh dari ini kamera dipotong langsung, karena terbang melewati rumah hanya membingungkan. */
const CUT_DISTANCE = 25;
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();

/** Tinggi mata kamera. Mendatar, supaya garis tegak rumah dan tiang tetap tegak. */
const EYE = 1.15;
/** Bagian area yang diisi kendaraan dan pengendaranya. */
const FILL = { w: 0.86, h: 0.9 };
const FOOT = 0.05;
/** Lama tokoh bergaya setelah pilihannya berganti. */
const FLAIR_SECONDS = 1.2;
/** Putaran kendaraan dari arah kamera: menghadap ke kain menu di kiri, tiga perempat dari depan. */
const TURN: Record<VehicleType, number> = { motor: -0.85, suv: -0.62, gerobak: -0.8, perahu: -0.75 };
/** Jarak kamera ke tengah kendaraan. */
const FAR: Record<VehicleType, number> = { motor: 5, suv: 8, gerobak: 6, perahu: 6.4 };
/** Tempat berdiri di samping kendaraan, di ruang kamera: kanan dan mendekat. Dipakai di layar hasil, dan selalu untuk mobil. */
const BESIDE: Record<VehicleType, readonly [number, number]> = { motor: [0.95, 0.35], suv: [1.75, 1.5], gerobak: [1.3, 0.7], perahu: [1.35, 1] };
const STATURE = 1.75;
const BOAT_DRAFT = 0.2;

export interface Pose { x: number; z: number; yaw: number }
/** Titik panggung di rute. `look` 1 = kamera memandang ke arah flyover, −1 = ke arah Pos Siaga. `pan` memutar kamera ke kanan. */
export interface Mark { s: number; d: number; look: 1 | -1; pan?: number }
type Area = Parameters<Stage["frame"]>[0];

/**
 * Panggung layar depan dan hasil. Sesudah gapura airnya baru setebal sol, jadi rodanya terlihat dan jalan yang tergenang mengisi latar.
 */
export const HOME: Mark = { s: 11.6, d: -1.2, look: 1, pan: 0.12 };
const STANDING: AvatarPose = {
  act: "diam", riding: "motor", speed: 0, steer: 0, air: 0, depth: 0, expression: "biasa", talking: false, flair: 0, wave: 0, wind: 0.35, ghost: 0
};

/** Titik panggung di dunia, menghadap kamera. Di ruang lokalnya +x berada di kanan layar. */
export function poseOf(m: Mark): Pose {
  return { ...toWorld(m.s, m.d), yaw: headingAt(m.s) + (m.look > 0 ? Math.PI : 0) - (m.pan ?? 0) };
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

/** Bentangan isi panggung dilihat dari kamera, sebagai garis singgung sudutnya. `far` = jarak kamera. */
export interface Frame { left: number; right: number; low: number; high: number; far: number }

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

  /** Mengisi `goal` dengan kamera panggung. Gambarnya digeser, bukan dimiringkan, sampai isi panggung berdiri di tengah `area`. */
  portrait(base: Pose, area: Area, frame: Frame): void {
    const { goal } = this;
    const aspect = window.innerWidth / window.innerHeight;
    const tan = Math.max((frame.right - frame.left) / (2 * area.w * FILL.w * aspect), (frame.high - frame.low) / (2 * area.h * FILL.h));
    const back = new THREE.Vector3(Math.sin(base.yaw), 0, Math.cos(base.yaw));
    goal.turn.setFromRotationMatrix(new THREE.Matrix4().lookAt(back, ZERO, UP));
    goal.at.set(base.x + back.x * frame.far, groundAtWorld(base.x, base.z) + EYE, base.z + back.z * frame.far);
    goal.fov = THREE.MathUtils.radToDeg(Math.atan(tan)) * 2;
    goal.x = (area.x + area.w / 2) * 2 - 1 - (frame.left + frame.right) / 2 / (tan * aspect);
    goal.y = 1 - (area.y + area.h * (1 - FOOT)) * 2 - frame.low / tan;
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

/** Kendaraan dan pengendaranya di sebelah menu. Semuanya hanya ada di layar ini. */
export class StageSet implements Stage {
  readonly root = new THREE.Group();
  readonly frameOf: Frame = { left: -1, right: 1, low: -0.5, high: 0.5, far: 5 };
  area: Area = { x: 0.36, y: 0, w: 0.62, h: 0.8 };
  /** Sisa detik tokoh bergaya. */
  flair = 0;
  private hex: string = COLORS[0].hex;
  private hero: AvatarView | null = null;
  private pick: Choice = { type: "motor", style: 0 };
  private shown: { key: string; model: VehicleModel; size: THREE.Box3 } | null = null;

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
    this.flair = FLAIR_SECONDS;
  }
  vehicle(pick: Choice): void {
    if (pick.type === this.pick.type && pick.style === this.pick.style) return;
    if (pick.type !== this.pick.type) this.onMove();
    this.pick = { type: pick.type, style: pick.style };
    this.flair = FLAIR_SECONDS;
  }

  /** `act` "naik" = siap berangkat. Selain itu tokohnya berdiri di samping kendaraannya, senang atau sedih. */
  show(base: Pose, act: AvatarAct, elapsedMs: number, time: number, dt: number): void {
    const { type } = this.pick;
    this.root.visible = true;
    this.flair = Math.max(0, this.flair - dt);
    const model = this.model();
    this.rest(model.root, base, elapsedMs);
    if (!this.hero) {
      this.hero = this.makeAvatar(this.hex);
      this.root.add(this.hero.root);
    }
    const { root } = this.hero;
    // Sopir mobil tidak terlihat dari luar, jadi ia berdiri di sebelah pintunya.
    const riding = act === "naik" && type !== "suv";
    let depth = 0;
    if (riding) {
      root.position.copy(model.root.localToWorld(new THREE.Vector3(...SEAT[type])));
      root.quaternion.copy(model.root.quaternion);
    } else {
      const at = localToWorld(base, ...BESIDE[type]);
      const ground = groundAtWorld(at.x, at.z);
      depth = Math.max(0, waterRise(toRoute(at.x, at.z).s, elapsedMs) - ground);
      root.position.set(at.x, ground, at.z);
      root.rotation.set(0, base.yaw - 0.3, 0);
    }
    this.hero.update({
      ...STANDING, act: riding ? "naik" : act === "naik" ? "diam" : act, riding: type, flair: this.flair, depth,
      expression: act === "senang" ? "senang" : act === "sedih" ? "capek" : "biasa"
    }, dt, time);
    this.fit(base, riding);
  }
  /** Disembunyikan, bukan dibuang: bahannya masih dipakai kompilasi shader yang berjalan di latar. */
  hide(): void {
    this.root.visible = false;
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

  private model(): VehicleModel {
    const { type, style } = this.pick;
    const key = `${type}:${styleFor(type, style)}`;
    if (key !== this.shown?.key) {
      if (this.shown) this.root.remove(this.shown.model.root);
      const model = makeVehicle(type, styleFor(type, style));
      this.shown = { key, model, size: new THREE.Box3().setFromObject(model.root) };
      this.root.add(model.root);
    }
    return this.shown!.model;
  }

  /** Meletakkan kendaraan di jalan, atau di permukaan airnya untuk perahu. */
  private rest(root: THREE.Group, base: Pose, elapsedMs: number): void {
    const { type } = this.pick;
    const yaw = base.yaw + TURN[type];
    const { halfL } = VEHICLES[type];
    const level = (z: number): number => {
      const p = localToWorld({ x: base.x, z: base.z, yaw }, 0, z);
      const ground = groundAtWorld(p.x, p.z);
      return type === "perahu" ? Math.max(ground, waterRise(toRoute(p.x, p.z).s, elapsedMs) - BOAT_DRAFT) : ground;
    };
    const [front, rear] = [level(halfL), level(-halfL)];
    root.position.set(base.x, (front + rear) / 2, base.z);
    root.rotation.set(-Math.atan2(front - rear, halfL * 2), yaw, 0, "YXZ");
    root.updateMatrixWorld(true);
  }

  /** Menghitung bentangan kendaraan dan tokohnya dari kamera. */
  private fit(base: Pose, riding: boolean): void {
    const { type } = this.pick;
    const f = this.frameOf;
    const { min, max } = this.shown!.size;
    const turn = TURN[type];
    f.far = FAR[type];
    f.left = f.low = Infinity;
    f.right = f.high = -Infinity;
    const add = (x: number, y: number, z: number): void => {
      const depth = f.far - z;
      f.left = Math.min(f.left, x / depth);
      f.right = Math.max(f.right, x / depth);
      f.low = Math.min(f.low, (y - EYE) / depth);
      f.high = Math.max(f.high, (y - EYE) / depth);
    };
    const spin = (x: number, y: number, z: number): void => add(Math.cos(turn) * x + Math.sin(turn) * z, y, Math.cos(turn) * z - Math.sin(turn) * x);
    for (const x of [min.x, max.x]) for (const z of [min.z, max.z]) for (const y of [0, max.y]) spin(x, y, z);
    if (riding) {
      const [x, y, z] = SEAT[type];
      // Yang duduk lebih rendah daripada yang berdiri mendorong.
      for (const side of [-0.35, 0.35]) spin(x + side, y + (y > 0 ? 1.12 : STATURE), z);
    } else {
      const [x, z] = BESIDE[type];
      for (const side of [-0.4, 0.4]) for (const y of [0, STATURE]) add(x + side, y, z);
    }
  }
}
