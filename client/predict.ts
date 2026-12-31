import type { VehicleType } from "../shared/config.ts";
import { clamp, lerp, wrapAngle } from "../shared/map.ts";
import { newRide, stepRide, type RideBody, type RideWorld } from "../shared/ride.ts";
import type { InputMessage, RideEvent } from "../shared/state.ts";

/** Selisih di atas ini berarti dipindahkan server, bukan salah tebak. */
export const TELEPORT = 3;
const EXTRAPOLATE_MS = 150;
const MAX_PENDING = 45;

/** Bagian keadaan kendaraan yang dipakai untuk menggambar. */
export type Ride = Pick<RideBody, "x" | "z" | "yaw" | "y" | "vy" | "speed" | "steer">;
export const ride = (): Ride => ({ x: 0, z: 0, yaw: 0, y: 0, vy: 0, speed: 0, steer: 0 });

function mix(a: Ride, b: Ride, k: number, out: Ride): Ride {
  // Laju dan setir tidak ikut diteruskan melewati data terakhir.
  const q = Math.min(1, k);
  out.x = lerp(a.x, b.x, k);
  out.z = lerp(a.z, b.z, k);
  out.yaw = a.yaw + wrapAngle(b.yaw - a.yaw) * k;
  out.y = Math.max(0, lerp(a.y, b.y, k));
  out.vy = lerp(a.vy, b.vy, q);
  out.speed = lerp(a.speed, b.speed, q);
  out.steer = lerp(a.steer, b.steer, q);
  return out;
}

/** Riwayat dari server. Pemain lain digambar sedikit di masa lalu supaya geraknya mulus. */
export class Track {
  private list: (Ride & { t: number })[] = [];

  push(t: number, p: Ride): void {
    const last = this.list[this.list.length - 1];
    if (last && t <= last.t) return;
    if (last && Math.hypot(p.x - last.x, p.z - last.z) > TELEPORT + ((t - last.t) / 1000) * 20) this.list.length = 0;
    this.list.push({ t, x: p.x, z: p.z, yaw: p.yaw, y: p.y, vy: p.vy, speed: p.speed, steer: p.steer });
    if (this.list.length > 16) this.list.shift();
  }

  at(t: number, out: Ride): Ride {
    const n = this.list.length;
    if (n === 0) return out;
    let i = n - 1;
    while (i > 0 && this.list[i - 1].t > t) i--;
    const b = this.list[i];
    const a = this.list[i - 1] ?? b;
    const span = b.t - a.t;
    return mix(a, b, span > 0 ? clamp((t - a.t) / span, 0, 1 + EXTRAPOLATE_MS / span) : 1, out);
  }
}

const copy = (b: RideBody): RideBody =>
  ({ x: b.x, z: b.z, yaw: b.yaw, speed: b.speed, steer: b.steer, y: b.y, vy: b.vy, mode: b.mode, wet: b.wet, hold: b.hold, shield: b.shield, haul: b.haul });

/** Kendaraan sendiri dihitung di sini dengan aturan server, supaya tombolnya terasa seketika. */
export class Predictor {
  body = newRide(0, 0, 0);
  private before = newRide(0, 0, 0);
  private pending: InputMessage[] = [];
  /** Selisih gambar sesudah server mengoreksi, diluruhkan pelan. */
  private readonly miss = { x: 0, z: 0, yaw: 0, y: 0 };

  /** Di luar permainan posisinya langsung dari server. */
  hold(p: RideBody): void {
    this.body = copy(p);
    this.before = copy(p);
    this.pending = [];
    this.miss.x = this.miss.z = this.miss.yaw = this.miss.y = 0;
  }

  step(m: InputMessage, type: VehicleType, w: RideWorld, emit: (e: RideEvent) => void): void {
    this.pending.push(m);
    if (this.pending.length > MAX_PENDING) this.pending.shift();
    this.before = copy(this.body);
    stepRide(this.body, type, m, w, emit);
  }

  /** Mulai lagi dari keadaan server, lalu ulangi input yang belum dijawab. `k` = sisa langkah yang sudah tergambar, 0..1. */
  reconcile(p: RideBody & { seq: number }, type: VehicleType, w: RideWorld, stepMs: number, k: number): void {
    const shown = this.shown(k, ride());
    this.pending = this.pending.filter((m) => m.seq > p.seq);
    this.body = copy(p);
    this.before = copy(p);
    const world = { ...w };
    for (const m of this.pending) {
      world.elapsedMs += stepMs;
      this.before = copy(this.body);
      stepRide(this.body, type, m, world);
    }
    const raw = mix(this.before, this.body, k, ride());
    const near = Math.hypot(shown.x - raw.x, shown.z - raw.z) < TELEPORT;
    this.miss.x = near ? shown.x - raw.x : 0;
    this.miss.z = near ? shown.z - raw.z : 0;
    this.miss.yaw = near ? wrapAngle(shown.yaw - raw.yaw) : 0;
    this.miss.y = near ? shown.y - raw.y : 0;
  }

  fade(dt: number): void {
    const keep = Math.exp(-dt * 7);
    this.miss.x *= keep;
    this.miss.z *= keep;
    this.miss.yaw *= keep;
    this.miss.y *= Math.exp(-dt * 14);
  }

  shown(k: number, out: Ride): Ride {
    mix(this.before, this.body, clamp(k, 0, 1), out);
    out.x += this.miss.x;
    out.z += this.miss.z;
    out.yaw += this.miss.yaw;
    out.y = Math.max(0, out.y + this.miss.y);
    return out;
  }
}
