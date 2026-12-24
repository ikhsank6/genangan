import * as THREE from "three";
import type { VehicleType } from "../shared/config.ts";
import { clamp, distanceToBox, groundY, lerp, OBSTACLE_BOXES, OBSTACLES, rampAt, smoothstep, toRoute, TUNNEL, walkEdge, waterRise, wrapAngle } from "../shared/map.ts";

const VIEW: Record<VehicleType, { distance: number; height: number }> = {
  motor: { distance: 4.7, height: 1.5 },
  suv: { distance: 7.2, height: 2.0 },
  gerobak: { distance: 5.4, height: 1.7 },
  perahu: { distance: 5.8, height: 1.5 }
};
/** Sudut menunduk supaya warna air di depan terbaca. */
const TILT = 0.25;
/** Kamera menatap ke titik sejauh ini di depan kendaraan. */
const AHEAD = 5;

export const roofedAt = (s: number): boolean => s > TUNNEL.from && s < TUNNEL.to;
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export interface Subject { x: number; y: number; z: number; yaw: number; speed: number; type: VehicleType }

/** Kamera di belakang kendaraan. */
export class ChaseCam {
  /** Arah pandang di bidang datar. */
  yaw = 0;
  fov = 62;
  private readonly aim = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private boom = 4;
  private shake = 0;
  private fresh = true;

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  /** Langsung ke belakang kendaraan pada gambar berikutnya. */
  reset(): void {
    this.fresh = true;
  }
  bump(amount: number): void {
    this.shake = Math.max(this.shake, amount);
  }

  update(o: Subject, look: { x: number; y: number }, elapsed: number, time: number, dt: number, calm: boolean): void {
    const view = VIEW[o.type];
    const { aim, dir, camera } = this;
    const fresh = this.fresh || Math.hypot(o.x - aim.x, o.z - aim.z) > 6;
    this.fresh = false;
    this.yaw = fresh ? o.yaw : this.yaw + wrapAngle(o.yaw - this.yaw) * damp(5.5, dt);
    // Datar mengikuti persis, tinggi diredam supaya polisi tidur tidak menggoyang kamera.
    const y = o.y + view.height;
    aim.set(o.x, fresh ? y : lerp(aim.y, y, damp(8, dt)), o.z);

    const yaw = this.yaw + look.x;
    const pitch = TILT + look.y;
    const flat = Math.cos(pitch);
    dir.set(-Math.sin(yaw) * flat, Math.sin(pitch), -Math.cos(yaw) * flat);
    const pace = Math.abs(o.speed);
    const free = this.free(view.distance + pace * 0.09, elapsed);
    this.boom = fresh ? free : lerp(this.boom, free, damp(free < this.boom ? 22 : 3.5, dt));
    camera.position.copy(aim).addScaledVector(dir, this.boom);
    const r = toRoute(camera.position.x, camera.position.z);
    camera.position.y = Math.max(camera.position.y, Math.max(groundY(r.s, r.d) + rampAt(r.s, r.d), waterRise(r.s, elapsed)) + 0.35);
    if (roofedAt(r.s)) camera.position.y = Math.min(camera.position.y, TUNNEL.height - 0.45);
    camera.lookAt(aim.x - dir.x * AHEAD, aim.y - dir.y * AHEAD + 0.25, aim.z - dir.z * AHEAD);

    this.shake = calm ? 0 : this.shake * Math.exp(-dt * 6);
    if (this.shake > 0.002) {
      camera.position.y += Math.sin(time * 61) * this.shake;
      camera.rotateZ(Math.sin(time * 47) * this.shake * 0.25);
    }
    // Di layar tegak sudut mendatarnya sempit, jadi lensanya dilebarkan supaya kedua tepi jalan terlihat.
    const base = 62 + clamp((1 - camera.aspect) * 26, 0, 14);
    this.fov = lerp(this.fov, base + (calm ? 0 : smoothstep(3, 8.5, pace) * 9), fresh ? 1 : damp(4, dt));
  }

  /** Titik di jalan yang sedang dipandang, untuk memilih lampu terdekat. */
  focus(out: THREE.Vector3): void {
    out.set(this.aim.x - this.dir.x * 6, 0, this.aim.z - this.dir.z * 6);
  }

  /** Jarak terjauh dari bidikan tanpa menembus dinding, rintangan, atap underpass, dan air. */
  private free(want: number, elapsed: number): number {
    const { aim, dir } = this;
    const step = want / 12;
    for (let d = step; d <= want + 0.001; d += step) {
      if (solid(aim.x + dir.x * d, aim.y + dir.y * d, aim.z + dir.z * d, elapsed)) return Math.max(1.2, d - step - 0.1);
    }
    return want;
  }
}

function solid(x: number, y: number, z: number, elapsed: number): boolean {
  const r = toRoute(x, z);
  if (y < Math.max(groundY(r.s, r.d) + rampAt(r.s, r.d), waterRise(r.s, elapsed)) + 0.2) return true;
  const out = Math.abs(r.d) - walkEdge(r.s, r.d < 0 ? -1 : 1);
  if (roofedAt(r.s) && (y > TUNNEL.height - 0.35 || out > 0.05)) return true;
  if (out > 1.5 && y < 4) return true;
  return OBSTACLE_BOXES.some((b, i) => y < groundY(OBSTACLES[i].s, OBSTACLES[i].d) + OBSTACLES[i].h + 0.2 && distanceToBox(b, x, z) < 0.2);
}
