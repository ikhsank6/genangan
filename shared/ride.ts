import { DT, HOLES, ITEM_REACH, RIDE, SHIELD, VEHICLES, WET, type VehicleSpec, type VehicleType } from "./config.ts";
import {
  BUMPS, clamp, currentAt, depthAt, distanceToBox, headingAt, lerp, OBSTACLE_BOXES, OBSTACLES, rampAt, roadEdge, S_MAX, S_MIN, toRoute, toWorld, worldToLocal, wrapAngle
} from "./map.ts";
import type { RideEvent, RideMode } from "./state.ts";

/** Satu kendaraan. Dihitung dengan fungsi yang sama di server dan di prediksi klien. */
export interface RideBody {
  x: number; z: number; yaw: number; speed: number; steer: number;
  /** Tinggi roda di atas jalan dan laju naiknya. */
  y: number; vy: number;
  mode: RideMode; wet: number; hold: number; shield: number;
}
export interface RideInput { throttle: number; steer: number; jump: boolean }
export interface Point { x: number; z: number }
export interface RideWorld {
  elapsedMs: number;
  holes: readonly Point[];
  trash: readonly Point[];
  /** Kendaraan lain. Setengah dorongan: yang lain menanggung sisanya di gilirannya. */
  others: readonly { x: number; z: number; yaw: number; y: number; pick: VehicleType }[];
}

export const newRide = (x: number, z: number, yaw: number): RideBody =>
  ({ x, z, yaw, speed: 0, steer: 0, y: 0, vy: 0, mode: "jalan", wet: 0, hold: 0, shield: 0 });

/** Laju tertinggi pada kedalaman ini, m/s. */
export function topSpeed(type: VehicleType, depth: number): number {
  const spec = VEHICLES[type];
  if (depth < 0.05) return type === "perahu" ? RIDE.boatDry : spec.fast * RIDE.dryBoost;
  return lerp(spec.fast, spec.deep, clamp((depth - RIDE.shallow) / (RIDE.deepAt - RIDE.shallow), 0, 1));
}

/** Titik tengah lingkaran tabrakan sepanjang badan. */
const spots = new Map<VehicleType, readonly number[]>(
  (Object.keys(VEHICLES) as VehicleType[]).map((t) => {
    const { halfW, halfL } = VEHICLES[t];
    const reach = halfL - halfW;
    const n = Math.max(2, Math.ceil((reach * 2) / halfW) + 1);
    return [t, Array.from({ length: n }, (_, i) => -reach + (2 * reach * i) / (n - 1))];
  })
);

/** Barisan tiap rintangan: as barisnya, dan lebar kosong di kiri dan kanannya sampai baris lain atau tepi jalan. */
const ROWS = OBSTACLES.map((o) => {
  const row = o.macet ? OBSTACLES.filter((q) => q.macet && Math.abs(q.d - o.d) < 0.5 && Math.abs(q.s - o.s) < 30) : [o];
  const room = (side: -1 | 1): number => Math.min(...row.map((r) => {
    const gaps = OBSTACLES.filter((q) => !row.includes(q) && side * (q.d - r.d) > 0 && Math.abs(q.s - r.s) < q.halfL + r.halfL).map((q) => side * (q.d - r.d) - q.halfW - r.halfW);
    return Math.min(roadEdge(r.s, side) - side * r.d - r.halfW, ...gaps);
  }));
  return { d: row.reduce((n, r) => n + r.d, 0) / row.length, left: room(-1), right: room(1) };
});
/** Jarak antarmobil di antrean yang tidak boleh dimasuki dari atas. */
const BUMPER = 1.2;

/** Permukaan tertinggi di bawah roda: jalan, papan, atau atap mobil yang sudah setinggi roda. */
function surfaceAt(b: RideBody, s: number, d: number): number {
  let top = rampAt(s, d);
  for (let i = 0; i < OBSTACLES.length; i++) {
    const box = OBSTACLE_BOXES[i];
    if (b.y < OBSTACLES[i].h - 0.3 || Math.abs(box.x - b.x) > 8 || Math.abs(box.z - b.z) > 8) continue;
    const { lx, lz } = worldToLocal(box, b.x, b.z);
    if (Math.abs(lx) < box.halfW + 0.15 && Math.abs(lz) < box.halfL + 0.3) top = Math.max(top, OBSTACLES[i].h);
  }
  return top;
}

/** Menahan badan di luar rintangan. Mengembalikan seberapa keras benturannya, 0..1. */
function hitBoxes(b: RideBody, type: VehicleType, spec: VehicleSpec): number {
  let hit = 0;
  for (let i = 0; i < OBSTACLES.length; i++) {
    const box = OBSTACLE_BOXES[i];
    if (b.y >= OBSTACLES[i].h - 0.3 || Math.abs(box.x - b.x) > 12 || Math.abs(box.z - b.z) > 12) continue;
    if (b.y > 0.3) {
      // Yang jatuh dari atap digeser ke sisi yang muat, supaya tidak terjepit di antara dua mobil.
      const { lx, lz } = worldToLocal(box, b.x, b.z);
      if (Math.abs(lx) > box.halfW + spec.halfW || Math.abs(lz) > box.halfL + (OBSTACLES[i].macet ? BUMPER : spec.halfL)) continue;
      const row = ROWS[i];
      const need = spec.halfW * 2 + 0.1;
      const near = toRoute(b.x, b.z).d < row.d;
      const left = near ? row.left > need || row.left > row.right : row.right <= need && row.left > row.right;
      const out = (left ? 1 : -1) * (box.halfW + spec.halfW + 0.05) - lx;
      const step = clamp(out, -0.25, 0.25);
      b.x += Math.cos(box.yaw) * step;
      b.z -= Math.sin(box.yaw) * step;
      continue;
    }
    for (const along of spots.get(type)!) {
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
      const { lx, lz } = worldToLocal(box, b.x + fx * along, b.z + fz * along);
      const r = spec.halfW;
      const px = box.halfW + r - Math.abs(lx);
      const pz = box.halfL + r - Math.abs(lz);
      if (px <= 0 || pz <= 0) continue;
      let ox = 0, oz = 0;
      if (Math.abs(lx) > box.halfW && Math.abs(lz) > box.halfL) {
        // Sudut kotak: dorong lurus menjauhi sudutnya.
        const cx = Math.abs(lx) - box.halfW, cz = Math.abs(lz) - box.halfL;
        const gap = Math.hypot(cx, cz);
        if (gap >= r) continue;
        ox = Math.sign(lx) * (cx / (gap || 1)) * (r - gap);
        oz = Math.sign(lz) * (cz / (gap || 1)) * (r - gap);
      } else if (px < pz) ox = Math.sign(lx || 1) * px;
      else oz = Math.sign(lz || 1) * pz;
      const sin = Math.sin(box.yaw), cos = Math.cos(box.yaw);
      const wx = cos * ox + sin * oz, wz = -sin * ox + cos * oz;
      b.x += wx;
      b.z += wz;
      const len = Math.hypot(wx, wz) || 1;
      hit = Math.max(hit, -((fx * wx + fz * wz) / len) * Math.sign(b.speed || 1));
      // Menyerempet membelokkan badan menjauhi benda.
      if (along > 0 && hit < 0.75) b.yaw += clamp(wrapAngle(Math.atan2(wx, wz) - b.yaw), -1, 1) * 0.03;
    }
  }
  return hit;
}

function keepOnRoad(b: RideBody, spec: VehicleSpec): boolean {
  const r = toRoute(b.x, b.z);
  const rel = wrapAngle(b.yaw - headingAt(r.s));
  const ext = Math.abs(Math.cos(rel)) * spec.halfW + Math.abs(Math.sin(rel)) * spec.halfL;
  const s = clamp(r.s, S_MIN + spec.halfL, S_MAX - spec.halfL);
  const d = clamp(r.d, -roadEdge(s, -1) + ext, roadEdge(s, 1) - ext);
  if (s === r.s && d === r.d) return false;
  Object.assign(b, toWorld(s, d));
  b.yaw -= rel * 0.08;
  return true;
}

/** Kedalaman di roda, sudah dikurangi tinggi lompatan. */
export function depthUnder(b: RideBody, elapsedMs: number): number {
  const { s, d } = toRoute(b.x, b.z);
  return Math.max(0, depthAt(s, d, elapsedMs) - b.y);
}

export function stepRide(b: RideBody, type: VehicleType, input: RideInput, w: RideWorld, emit: (e: RideEvent) => void = () => undefined, dt = DT): void {
  const spec = VEHICLES[type];
  const at = toRoute(b.x, b.z);
  const ground = surfaceAt(b, at.s, at.d);
  const grounded = b.y <= ground + 0.02;
  const depth = Math.max(0, depthAt(at.s, at.d, w.elapsedMs) - b.y);
  b.shield = Math.max(0, b.shield - dt);

  if (b.mode === "nyangkut") {
    b.speed = 0;
    b.hold = Math.max(0, b.hold - dt);
    if (b.hold > 0) return;
    b.mode = b.wet >= 100 ? "mogok" : "jalan";
    b.vy = HOLES.pop;
    b.y = Math.max(b.y, 0.03);
    b.speed = b.mode === "jalan" ? 2 : 0;
    b.shield = Math.max(b.shield, SHIELD.hole);
    emit("lepas");
  }

  // Laju.
  const gas = clamp(input.throttle, -1, 1);
  const stalled = b.mode === "mogok";
  const inTrash = (): boolean => w.trash.some((t) => Math.hypot(t.x - b.x, t.z - b.z) < RIDE.trashRadius + spec.halfW);
  const trash = grounded && inTrash();
  const top = (stalled ? spec.push : topSpeed(type, depth)) * (trash ? RIDE.trash : 1);
  const goal = gas >= 0 ? gas * top : b.speed > 0.4 ? 0 : gas * Math.min(RIDE.reverse, top);
  const rate = !grounded ? 0.6 : gas < 0 && b.speed > 0.4 ? RIDE.brake : Math.abs(goal) > Math.abs(b.speed) ? spec.accel : RIDE.coast + depth * 3 + (b.speed > top ? 4 : 0);
  b.speed += clamp(goal - b.speed, -rate * dt, rate * dt);

  // Setir. Kalau dilepas, badan meluruskan diri mengikuti jalan.
  b.steer += clamp(clamp(input.steer, -1, 1) - b.steer, -7 * dt, 7 * dt);
  const grip = clamp(Math.abs(b.speed) / 1.8, 0, 1) * (grounded ? 1 : 0.45);
  const back = b.speed < -0.05 ? -1 : 1;
  b.yaw -= b.steer * spec.turn * grip * back * (1 / (1 + Math.abs(b.speed) * 0.05)) * dt;
  const off = wrapAngle(headingAt(at.s) - b.yaw);
  if (Math.abs(input.steer) < 0.1 && Math.abs(off) < 1.3 && b.speed > 0.5) b.yaw += off * Math.min(1, RIDE.align * grip * dt);
  b.yaw = wrapAngle(b.yaw);
  b.x += Math.sin(b.yaw) * b.speed * dt;
  b.z += Math.cos(b.yaw) * b.speed * dt;
  if (grounded && b.shield < SHIELD.kresek) {
    const flow = currentAt(at.s, at.d, w.elapsedMs);
    b.x += flow.x * spec.drift * dt;
    b.z += flow.z * spec.drift * dt;
  }

  // Benturan.
  for (const o of w.others) {
    if (Math.abs(o.y - b.y) > 1) continue;
    const gap = VEHICLES[o.pick];
    const { lx, lz } = worldToLocal(o, b.x, b.z);
    const px = gap.halfW + spec.halfW + 0.1 - Math.abs(lx);
    const pz = gap.halfL + spec.halfL * 0.8 - Math.abs(lz);
    if (px <= 0 || pz <= 0) continue;
    const side = Math.sign(lx || 1) * Math.min(px, 0.08) * 0.5;
    const ahead = px < pz ? 0 : Math.sign(lz || 1) * Math.min(pz, 0.08) * 0.5;
    const sin = Math.sin(o.yaw), cos = Math.cos(o.yaw);
    b.x += cos * side + sin * ahead;
    b.z += -sin * side + cos * ahead;
  }
  const hit = hitBoxes(b, type, spec);
  if (hit > 0.75) {
    if (Math.abs(b.speed) > 1.5) emit("tabrak");
    b.speed *= -0.3;
  } else if (hit > 0) b.speed *= 1 - 0.6 * hit * dt * 10;
  if (keepOnRoad(b, spec) && b.speed > 3) b.speed -= 4 * dt;

  if (grounded && !trash && Math.abs(b.speed) > 1 && inTrash()) emit("sampah");

  // Naik turun: papan, atap, polisi tidur, dan lompatan.
  const now = toRoute(b.x, b.z);
  const floor = surfaceAt(b, now.s, now.d);
  if (grounded) {
    b.vy = clamp((floor - b.y) / dt, 0, 4);
    b.y = Math.max(b.y, floor);
    if (floor < 0.05 && BUMPS.some((s) => (at.s - s) * (now.s - s) <= 0 && at.s !== now.s) && Math.abs(b.speed) > 2) {
      b.vy = Math.max(b.vy, RIDE.bump * (Math.abs(b.speed) / 7));
      b.y = Math.max(b.y, 0.03);
      emit("polisiTidur");
    }
    if (input.jump && !stalled) {
      b.vy = b.vy * 0.6 + spec.jump;
      b.y += 0.03;
      emit("lompat");
    }
  }
  // Di papan, `vy` menyimpan laju menanjak yang baru lepas di ujungnya.
  if (b.y > floor + 0.02) {
    b.vy -= RIDE.gravity * dt;
    b.y += b.vy * dt;
    if (b.y <= floor) {
      if (b.vy < -1.5) emit("mendarat");
      b.y = floor;
      b.vy = 0;
    }
  }

  // Lubang.
  if (b.y < 0.12 && b.shield <= 0) {
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    for (const h of w.holes) {
      const dx = h.x - b.x, dz = h.z - b.z;
      const along = clamp(dx * fx + dz * fz, -spec.halfL, spec.halfL);
      if (Math.hypot(dx - fx * along, dz - fz * along) > HOLES.radius + spec.halfW * 0.6) continue;
      b.hold = HOLES.seconds;
      b.speed = 0;
      if (spec.limit !== null) b.wet = Math.min(100, b.wet + WET.hole);
      b.mode = "nyangkut";
      emit("lubang");
      return;
    }
  }

  // Basah.
  if (spec.limit === null) return;
  const over = Math.max(0, depthAt(now.s, now.d, w.elapsedMs) - b.y) - spec.limit;
  if (stalled) {
    b.wet = Math.max(0, b.wet - WET.stalledDry * dt);
    if (b.wet <= WET.startBelow) startEngine(b);
  } else if (over > 0 && b.shield <= 0) {
    b.wet = Math.min(100, b.wet + (WET.rise + WET.riseMore * Math.min(1, over / WET.deepOver)) * dt);
    if (b.wet >= 100) { b.mode = "mogok"; emit("mogok"); }
  } else if (over <= 0) b.wet = Math.max(0, b.wet - WET.dry * dt);
}

/** Benda terambil saat badan kendaraan menyentuhnya, di ketinggian yang sama. */
export function canTake(b: RideBody, type: VehicleType, item: { x: number; z: number; y: number }): boolean {
  const { halfW, halfL, height } = VEHICLES[type];
  if (item.y < b.y - 0.4 || item.y > b.y + Math.max(1.3, height + 0.5)) return false;
  return distanceToBox({ x: b.x, z: b.z, yaw: b.yaw, halfW: halfW * 0.7, halfL: halfL * 0.8 }, item.x, item.z) < ITEM_REACH;
}

export function startEngine(b: RideBody): void {
  b.mode = "jalan";
  b.shield = Math.max(b.shield, SHIELD.started);
}

/** Satu ketukan pada kendaraan mogok. true = mesinnya hidup. */
export function crank(b: RideBody): boolean {
  if (b.mode !== "mogok") return false;
  b.wet = Math.max(0, b.wet - WET.tap);
  if (b.wet > WET.startBelow) return false;
  startEngine(b);
  return true;
}
