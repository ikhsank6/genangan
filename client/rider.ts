import * as THREE from "three";
import { colorHex, SHIELD, styleFor, VEHICLES, type VehicleType } from "../shared/config.ts";
import { clamp, groundY, headingAt, localToWorld, rampAt, RAMPS, toRoute, waterRise } from "../shared/map.ts";
import type { PlayerView, RideMode } from "../shared/state.ts";
import { damp } from "./camera.ts";
import type { AvatarView, Expression, Fx, MakeAvatar, Symbol3 } from "./contracts.ts";
import { ride, Track } from "./predict.ts";
import { PUSH, SEAT } from "./world/avatar.ts";
import { makeBubble } from "./world/props.ts";
import { makeVehicle, type VehicleModel } from "./world/vehicles.ts";
import type { World } from "./world/world.ts";

const BOAT_DRAFT = 0.2;
/** Mesin mulai batuk sebelum mogok, supaya pemain sempat menepi. */
export const COUGH_AT = 65;
/** Gelembung kresek di sekitar mesin: tinggi, depan, jari-jari. */
const BUBBLE: Record<VehicleType, readonly [number, number, number]> = {
  motor: [0.45, -0.35, 0.62], suv: [0.75, 1.5, 1.15], gerobak: [0.5, 0, 0.9], perahu: [0.3, 0, 0.9]
};
const AXLE: Record<VehicleType, number> = { motor: 0.65, suv: 1.4, gerobak: 0.8, perahu: 1.2 };

export interface Surroundings { world: World; fx: Fx; elapsed: number; time: number; dt: number; talking: boolean }
/** Bagian keadaan yang untuk pemain sendiri diambil dari tebakan. */
export interface Condition { mode: RideMode; wet: number; shield: number }

const spot = new THREE.Vector3();

/** Satu pemain di jalan: kendaraan, tokohnya, dan semua yang menempel padanya. */
export class Rider {
  readonly track = new Track();
  readonly at = ride();
  /** Tinggi kendaraan yang tergambar, di dunia. */
  y = NaN;
  mood: Expression = "biasa";
  say = "";
  sayFor = 0;
  wave = 0;
  happyFor = 0;
  /** Sisa detik gelembung kresek. */
  sealed = 0;
  /** Ketukan bantuan membuat kendaraannya bergoyang sebentar. */
  jolt = 0;
  private pitch = 0;
  private roll = 0;
  private smokeIn = 0;
  private splashIn = 0;
  private symbolIn = 0;
  private stalledFor = 0;
  /** Tinggi kepala dari akar tokoh: lebih rendah saat duduk. */
  private head = 1.2;
  private hue = "";
  private body = "";
  private avatar: AvatarView | null = null;
  private model: VehicleModel | null = null;
  private readonly bubble = makeBubble();
  private readonly root = new THREE.Group();

  constructor(private readonly scene: THREE.Scene, private readonly makeAvatar: MakeAvatar) {
    this.bubble.visible = false;
    this.root.add(this.bubble);
    scene.add(this.root);
  }

  /** Mengganti rupa kalau warna atau kendaraannya berubah. */
  dress(p: PlayerView): void {
    if (p.color !== this.hue) {
      this.hue = p.color;
      this.undress();
      this.avatar = this.makeAvatar(colorHex(p.color));
      this.root.add(this.avatar.root);
    }
    const style = styleFor(p.pick, p.style);
    const key = `${p.pick}:${style}`;
    if (key === this.body) return;
    this.body = key;
    if (this.model) this.root.remove(this.model.root);
    this.model = makeVehicle(p.pick, style);
    this.model.root.rotation.order = "YXZ";
    if (p.pick === "suv") for (const w of this.model.wheels) w.rotation.order = "YXZ";
    this.root.add(this.model.root);
  }
  private undress(): void {
    if (!this.avatar) return;
    this.root.remove(this.avatar.root);
    this.avatar.dispose();
    this.avatar = null;
  }
  dispose(): void {
    this.undress();
    this.scene.remove(this.root);
  }
  set visible(on: boolean) {
    this.root.visible = on;
  }

  /** Titik di atas kepala. */
  top(out: THREE.Vector3): THREE.Vector3 {
    const { x, y, z } = this.avatar?.root.position ?? this.root.position;
    return out.set(x, y + this.head, z);
  }
  symbol(fx: Fx, kind: Symbol3): void {
    this.top(spot);
    fx.symbol(spot.x, spot.y - 0.1, spot.z, kind);
  }
  /** Cipratan di kedua sisi badan. */
  splash(fx: Fx, type: VehicleType, elapsed: number, strength: number, along = 0): void {
    const water = waterRise(toRoute(this.at.x, this.at.z).s, elapsed);
    for (const side of [-1, 1]) {
      const p = localToWorld(this.at, side * VEHICLES[type].halfW, along);
      fx.splash(p.x, water, p.z, strength);
    }
  }
  /** Air di roda pada posisi yang tergambar. */
  depth(elapsed: number): number {
    const r = toRoute(this.at.x, this.at.z);
    return Math.max(0, waterRise(r.s, elapsed) - groundY(r.s, r.d) - this.at.y);
  }

  draw(p: PlayerView, now: Condition, e: Surroundings): void {
    const { at, model, avatar } = this;
    if (!avatar || !model) return;
    const { dt, time, elapsed } = e;
    const type = p.pick;
    const here = toRoute(at.x, at.z);
    const water = waterRise(here.s, elapsed);
    const ground = groundY(here.s, here.d);
    const ramp = rampAt(here.s, here.d);
    const stalled = now.mode === "mogok";
    const stuck = now.mode === "nyangkut";
    const flying = at.y > ramp + 0.12 && Math.abs(at.vy) > 0.25;
    const pace = Math.abs(at.speed);

    const slope = (lz: number): number => {
      const q = localToWorld(at, 0, lz);
      const r = toRoute(q.x, q.z);
      return groundY(r.s, r.d);
    };
    const floating = type === "perahu" && water - BOAT_DRAFT > ground;
    let y = floating ? Math.max(ground + at.y, water - BOAT_DRAFT + at.y * 0.6) : ground + at.y;
    let pitch = 0;
    if (flying) pitch = -Math.atan2(at.vy, Math.max(3, pace)) * 0.6 * Math.sign(at.speed || 1);
    else if (ramp > 0) {
      const r = RAMPS.find((q) => here.s >= q.s && here.s <= q.s + q.len && Math.abs(here.d - q.d) <= q.halfW)!;
      pitch = -Math.atan2(r.h, r.len) * Math.cos(at.yaw - headingAt(here.s));
    } else if (!floating && at.y < 0.05) pitch = -Math.atan2(slope(AXLE[type]) - slope(-AXLE[type]), AXLE[type] * 2);
    let roll = at.steer * clamp(pace / 7, 0, 1) * (type === "motor" ? 0.36 : -0.05);
    if (floating && !flying) {
      y += Math.sin(time * 1.7 + at.x) * 0.025;
      pitch += Math.sin(time * 1.3 + at.z) * 0.02;
    }
    if (stuck) {
      pitch += 0.17;
      roll += Math.sin(time * 26) * 0.03;
      y -= 0.12;
    }
    if (stalled && type === "motor") roll -= 0.07;
    const coughing = VEHICLES[type].limit !== null && !stalled && now.wet > COUGH_AT;
    if (coughing) y += Math.sin(time * 47) * 0.012;
    this.jolt = Math.max(0, this.jolt - dt);
    roll += Math.sin(time * 38) * this.jolt * 0.25;
    if (Number.isNaN(this.y) || Math.abs(y - this.y) > 3) {
      this.y = y;
      this.pitch = pitch;
      this.roll = roll;
    }
    // Di udara dan di papan tingginya hampir persis, di jalan diredam supaya tidak bergetar.
    this.y += (y - this.y) * damp(at.y > 0.02 ? 45 : 20, dt);
    this.pitch += (pitch - this.pitch) * damp(12, dt);
    this.roll += (roll - this.roll) * damp(11, dt);
    model.root.position.set(at.x, this.y, at.z);
    model.root.rotation.set(this.pitch, at.yaw, this.roll);
    model.root.updateMatrixWorld(true);

    const turn = at.steer * -0.45;
    if (model.steer) model.steer.rotation.y = turn;
    model.wheels.forEach((w, i) => {
      w.rotation.x = (w.rotation.x + (at.speed / model.wheelRadius) * dt) % (Math.PI * 2);
      if (type === "suv" && i < 2) w.rotation.y = turn;
    });

    this.wrap(type, now.shield, model, e);
    this.lights(type, stalled, coughing, model, e);
    this.smoke(type, stalled, coughing, e);
    this.stalledFor = stalled ? this.stalledFor + dt : 0;
    this.splashIn -= dt;
    if (!flying && at.y < 0.1 && water - ground > 0.04 && pace > 2.2 && this.splashIn <= 0) {
      this.splashIn = 0.14;
      this.splash(e.fx, type, elapsed, clamp(pace / 9, 0.2, 0.9), AXLE[type] * Math.sign(at.speed));
    }

    this.happyFor = Math.max(0, this.happyFor - dt);
    this.sayFor = Math.max(0, this.sayFor - dt);
    this.wave = Math.max(0, this.wave - dt);
    if (stalled) this.mood = this.stalledFor > 5 ? "capek" : "panik";
    else if (stuck || coughing) this.mood = "panik";
    else this.mood = this.happyFor > 0 || (flying && at.y > 0.5) ? "senang" : "biasa";
    this.symbolIn -= dt;
    if (stalled && pace > 0.3 && this.symbolIn <= 0) {
      this.symbolIn = 1.7;
      this.symbol(e.fx, "keringat");
    }

    const { root } = avatar;
    const place = stalled ? PUSH[type] : SEAT[type];
    // Pendorong gerobak berdiri di jalan juga saat melaju.
    const standing = place[1] === 0;
    this.head = standing ? 2.05 : 1.2;
    root.position.copy(model.root.localToWorld(spot.set(...place)));
    root.quaternion.copy(model.root.quaternion);
    avatar.update({
      act: stalled ? "dorong" : "naik", riding: type, speed: at.speed, steer: at.steer, air: flying ? at.y - ramp : 0, depth: standing ? Math.max(0, water - root.position.y) : 0, expression: this.mood, talking: e.talking,
      flair: 0, wave: this.wave, wind: clamp(0.25 + e.world.rainLevel * 0.4 + pace * 0.06, 0, 1), ghost: p.status === "putus" ? 1 : p.status === "memuat" ? 2 : 0
    }, dt, time);
  }

  /** Gelembung kresek. Kebal sesudah hidup atau lepas dari lubang lebih singkat dan tidak digambar. */
  private wrap(type: VehicleType, shield: number, model: VehicleModel, e: Surroundings): void {
    this.sealed = shield > SHIELD.started + 0.1 ? shield : Math.min(shield, Math.max(0, this.sealed - e.dt));
    // Berkedip di dua detik terakhir.
    this.bubble.visible = this.sealed > 0 && (this.sealed > 2 || Math.sin(e.time * 18) > -0.2);
    if (!this.bubble.visible) return;
    const [up, ahead, size] = BUBBLE[type];
    this.bubble.position.copy(model.root.localToWorld(spot.set(0, up, ahead)));
    this.bubble.quaternion.copy(model.root.quaternion);
    this.bubble.scale.set(type === "motor" ? size * 0.75 : size, size * 0.85, size);
  }

  private lights(type: VehicleType, stalled: boolean, coughing: boolean, model: VehicleModel, e: Surroundings): void {
    const lamp = model.headlight;
    if (!lamp || stalled) return;
    const f = localToWorld(this.at, lamp.x, lamp.z + 2.2);
    e.world.moving.push({ x: f.x, y: this.y + lamp.y, z: f.z, color: 0xfff0c8, power: type === "suv" ? 2 : 1.6, flicker: coughing ? 1 : 0 });
    if (Math.abs(this.at.speed) > 0.5) return;
    const b = localToWorld(this.at, 0, -VEHICLES[type].halfL - 0.3);
    e.world.moving.push({ x: b.x, y: this.y + 0.7, z: b.z, color: 0xff3524, power: 1, flicker: 0 });
  }

  private smoke(type: VehicleType, stalled: boolean, coughing: boolean, e: Surroundings): void {
    this.smokeIn -= e.dt;
    if (this.smokeIn > 0 || (!stalled && !coughing)) return;
    this.smokeIn = coughing ? 0.28 : this.stalledFor < 6 ? 0.45 : 1.8;
    const big = type === "suv";
    const p = coughing ? localToWorld(this.at, -0.2, -VEHICLES[type].halfL) : localToWorld(this.at, 0, big ? 1.5 : -0.2);
    e.fx.smoke(p.x, this.y + (coughing ? 0.4 : big ? 1.15 : 0.8), p.z, coughing ? "putih" : "hitam");
  }
}
