import { DT, ENGINE, SLIP, TOWED_POWER, WET_SPEED_DEPTH, type VehicleSpec } from "./config.ts";
import { clamp, headingAt, lerp, roadEdge, S_MAX, S_MIN, toRoute, toWorld } from "./map.ts";

export interface DriveBody { x: number; z: number; yaw: number; speed: number }
export interface DriveInput { throttle: number; steer: number; brake: number }
export interface DriveContext {
  spec: VehicleSpec;
  depth: number;
  /** Tenaga mesin 0..1. Nol saat mogok atau tanpa pengemudi. */
  power: number;
  /** Laju tambahan dari dorongan orang, bertanda. */
  push: number;
  pushSteer: number;
  towing: boolean;
  /** Motor sedang tergelincir: gas dan setir tidak mempan. */
  slipping?: boolean;
}

/** Tenaga yang tersedia untuk kendaraan dengan pengemudi. */
export function enginePower(spec: VehicleSpec, engine: string, depth: number): number {
  if (!spec.engine) return spec.drySpeed > 0 && depth >= spec.minDepth ? 1 : 0;
  if (engine === "hidup") return 1;
  return engine === "batuk" ? ENGINE.coughPower : 0;
}

export function topSpeed(spec: VehicleSpec, depth: number): number {
  return lerp(spec.drySpeed, spec.wetSpeed, clamp(depth / WET_SPEED_DEPTH, 0, 1));
}

/** Setir dibanting terlalu kencang di jalan basah. Kalau berlanjut SLIP.graceSeconds, motor tergelincir. */
export const isSkidding = (speed: number, steer: number, depth: number): boolean =>
  depth > SLIP.minDepth && Math.abs(speed) > SLIP.from && Math.abs(steer) >= SLIP.steer;

/** Laju dan laju belok yang diminta pengemudi dan pendorong. */
export function stepDrive(b: DriveBody, input: DriveInput, ctx: DriveContext, dt = DT): number {
  if (ctx.slipping) {
    b.speed -= clamp(b.speed, -SLIP.drag * dt, SLIP.drag * dt);
    return 0;
  }
  const top = topSpeed(ctx.spec, ctx.depth) * ctx.power * (ctx.towing ? TOWED_POWER : 1);
  const reverse = input.brake > 0.1 && b.speed < 0.4 ? -Math.min(1.6, top) * input.brake : 0;
  const target = (reverse !== 0 ? reverse : top * clamp(input.throttle, 0, 1)) + ctx.push;
  const braking = input.brake > 0.1 && b.speed > 0.4;
  const rate = braking ? 6 : target > b.speed ? ctx.spec.accel : 1.6 + ctx.depth * 2;
  const goal = braking ? 0 : target;
  b.speed += clamp(goal - b.speed, -rate * dt, rate * dt);
  const grip = ctx.spec.wheels.length === 0 ? 0.35 + Math.min(1, Math.abs(b.speed)) * 0.65 : clamp(Math.abs(b.speed) / 1.6, 0, 1);
  const calm = 1 / (1 + Math.abs(b.speed) * 0.09);
  const steer = clamp(input.steer + ctx.pushSteer, -1, 1);
  return -steer * ctx.spec.turn * grip * calm * (b.speed < -0.05 ? -1 : 1);
}

/** Menjepit kendaraan di dalam jalan. Mengembalikan true jika menyentuh tepi. */
export function keepVehicleOnRoad(b: DriveBody, spec: VehicleSpec, maxS = S_MAX): boolean {
  const r = toRoute(b.x, b.z);
  const rel = b.yaw - headingAt(r.s);
  const ext = Math.abs(Math.cos(rel)) * spec.halfW + Math.abs(Math.sin(rel)) * spec.halfL;
  const s = clamp(r.s, S_MIN + spec.halfL, Math.min(maxS, S_MAX - spec.halfL));
  const left = -roadEdge(s, -1) + ext;
  const right = roadEdge(s, 1) - ext;
  const d = left > right ? 0 : clamp(r.d, left, right);
  if (s === r.s && d === r.d) return false;
  const q = toWorld(s, d);
  b.x = q.x;
  b.z = q.z;
  return true;
}
