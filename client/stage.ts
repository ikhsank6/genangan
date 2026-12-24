import * as THREE from "three";
import { COLORS, styleFor, VEHICLES, type VehicleType } from "../shared/config.ts";
import { clamp, groundAtWorld, headingAt, localToWorld, toRoute, toWorld, waterRise } from "../shared/map.ts";
import type { AvatarAct, AvatarPose, AvatarView, MakeAvatar, Stage } from "./contracts.ts";
import { makeVehicle, type VehicleModel } from "./world/vehicles.ts";

const SWITCH_SECONDS = 0.4;
/** Lebih jauh dari ini kamera dipotong langsung, karena terbang melewati rumah hanya membingungkan. */
const CUT_DISTANCE = 25;
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();

/** Jarak kamera panggung. Tetap di semua ukuran layar supaya perspektifnya sama, lensanya yang menyesuaikan. */
const DISTANCE = 5.4;
/** Sedikit di bawah dada, supaya tokohnya terasa gagah. */
const EYE = 1;
/** Tokoh tertinggi beserta rambutnya, dan bagian tinggi area yang dipakainya. Yang pendek memang terlihat pendek. */
const STATURE = 1.95;
const TALL = 0.92;
const FOOT = 0.035;
/** Letak tokoh di lebar area. Sisanya di kanan untuk kendaraan. */
const ACROSS = 0.31;
/** Lama tokoh bergaya setelah pilihannya berganti. */
const FLAIR_SECONDS = 1.2;
/** Putaran kendaraan dari arah kamera. Yang panjang lebih menghadap ke depan supaya tidak perlu diletakkan jauh. */
const TURN: Record<VehicleType, number> = { motor: 0.8, suv: 0.5, gerobak: 0.75, perahu: 0.7 };
const LEAN: Partial<Record<VehicleType, number>> = { motor: -0.11 };
const BOAT_DRAFT = 0.2;

export interface Pose { x: number; z: number; yaw: number }
/** Titik panggung di rute. `look` 1 = kamera memandang ke arah flyover, −1 = ke arah Pos Siaga. `pan` memutar kamera ke kanan. */
export interface Mark { s: number; d: number; look: 1 | -1; pan?: number }
type Area = Parameters<Stage["frame"]>[0];

/**
 * Panggung beranda, lobi, dan hasil. Sesudah gapura airnya baru setebal sol, jadi sepatunya terlihat dan jalan yang tergenang mengisi latar.
 * Kamera sedikit menoleh supaya ujung jalan tidak tertutup tokohnya.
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

/** Setengah lebar layar pada jarak 1 m, dan geseran gambarnya. */
export interface Lens { across: number; shift: number }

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

  /** Mengisi `goal` dengan kamera panggung: tokoh di `base` setinggi `area`. Gambarnya digeser, bukan dimiringkan, jadi garis tegak tetap tegak. */
  portrait(base: Pose, area: Area): Lens {
    const { goal } = this;
    const ground = groundAtWorld(base.x, base.z);
    const tan = STATURE / (DISTANCE * 2 * TALL * area.h);
    const back = new THREE.Vector3(Math.sin(base.yaw), 0, Math.cos(base.yaw));
    goal.turn.setFromRotationMatrix(new THREE.Matrix4().lookAt(back, ZERO, UP));
    goal.at.set(base.x + back.x * DISTANCE, ground + EYE, base.z + back.z * DISTANCE);
    goal.fov = THREE.MathUtils.radToDeg(Math.atan(tan)) * 2;
    goal.x = (area.x + area.w * ACROSS) * 2 - 1;
    goal.y = 1 - (area.y + area.h * (1 - FOOT)) * 2 + EYE / (DISTANCE * tan);
    return { across: tan * (window.innerWidth / window.innerHeight), shift: goal.x };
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
  area: Area = { x: 0.46, y: 0, w: 0.54, h: 1 };
  /** Sisa detik tokoh bergaya. */
  flair = 0;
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
    this.flair = FLAIR_SECONDS;
  }
  vehicle(type: VehicleType | "", style: number): void {
    if (type === this.pick.type && style === this.pick.style) return;
    this.pick = { type, style };
    this.flair = FLAIR_SECONDS;
  }

  /** Tokoh dan kendaraan yang sedang dilihat. Di layar hasil ia senang atau sedih, dengan air setinggi akhir perjalanan. */
  show(base: Pose, lens: Lens, act: AvatarAct, elapsedMs: number, time: number, dt: number): void {
    this.root.visible = true;
    this.flair = Math.max(0, this.flair - dt);
    if (!this.hero) {
      this.hero = this.makeAvatar(this.hex);
      this.root.add(this.hero.root);
    }
    const ground = groundAtWorld(base.x, base.z);
    this.hero.root.position.set(base.x, ground, base.z);
    // Sedikit menyerong ke arah kendaraannya.
    this.hero.root.rotation.set(0, base.yaw + 0.16, 0);
    this.hero.update({
      ...STANDING, act, riding: this.pick.type || "motor", flair: this.flair, depth: Math.max(0, waterRise(toRoute(base.x, base.z).s, elapsedMs) - ground),
      expression: act === "senang" ? "senang" : act === "sedih" ? "capek" : "biasa"
    }, dt, time);
    this.showVehicle(this.pick.type, this.pick.style);
    this.park(base, lens, elapsedMs);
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

  /** Kendaraan di kanan belakang tokoh, sedekat mungkin selama seluruhnya masuk area. Semua titiknya di belakang tokoh, jadi tidak pernah menutupinya. */
  private park(base: Pose, lens: Lens, elapsedMs: number): void {
    const v = this.shown;
    if (!v) return;
    const turn = TURN[v.type];
    const { min, max } = v.size;
    const corners = [min.x, max.x].flatMap((x) => [min.z, max.z].map((z) => [Math.cos(turn) * x + Math.sin(turn) * z, Math.cos(turn) * z - Math.sin(turn) * x] as const));
    const { area } = this;
    const left = (area.x + area.w * 0.04) * 2 - 1 - lens.shift;
    const right = (area.x + area.w * 0.975) * 2 - 1 - lens.shift;
    let behind = Math.max(...corners.map(([, z]) => z)) + 0.45;
    let x = 0;
    for (; behind < 14; behind += 0.1) {
      const wide = (z: number): number => (DISTANCE + behind - z) * lens.across;
      x = Math.min(...corners.map(([cx, z]) => right * wide(z) - cx));
      if (x >= Math.max(...corners.map(([cx, z]) => left * wide(z) - cx))) break;
    }
    const at = localToWorld(base, x, -behind);
    const yaw = base.yaw + turn;
    const { halfL } = VEHICLES[v.type];
    const rest = (z: number): number => {
      const p = localToWorld({ ...at, yaw }, 0, z);
      const ground = groundAtWorld(p.x, p.z);
      return v.type === "perahu" ? Math.max(ground, waterRise(toRoute(p.x, p.z).s, elapsedMs) - BOAT_DRAFT) : ground;
    };
    const [front, rear] = [rest(halfL), rest(-halfL)];
    const { root } = v.model;
    root.position.set(at.x, (front + rear) / 2, at.z);
    root.rotation.set(-Math.atan2(front - rear, halfL * 2), yaw, LEAN[v.type] ?? 0, "YXZ");
    root.updateMatrixWorld(true);
  }
}
