import type { VehicleType } from "../shared/config.ts";
import { arahJalan, clamp, groundY, lerp, ruasAt, tahanDiJalan, toRoute, toWorld, TUNNEL, waterRise, wrapAngle } from "../shared/map.ts";
import type { Kamera } from "./jalan/kamera.ts";

const VIEW: Record<VehicleType, { distance: number; height: number }> = {
  motor: { distance: 4.6, height: 2.45 },
  suv: { distance: 6.6, height: 2.9 },
  gerobak: { distance: 5.8, height: 2.6 },
  perahu: { distance: 5.6, height: 2.5 }
};
/** Pendorong ojek gerobak berdiri di belakang motornya. */
const HAUL_EXTRA = 1.7;
/** Kamera paling jauh menoleh sekian radian dari arah jalan, supaya jalan di depan tetap terlihat walau kendaraannya melintang. */
const LOOK = 0.42;

/** Di dalam underpass, bukan di jalan yang lewat di atasnya. */
export const roofedAt = (s: number, d: number): boolean => s > TUNNEL.from && s < TUNNEL.to && ruasAt(s, d) === 0;
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export interface Subject { x: number; y: number; z: number; yaw: number; speed: number; type: VehicleType; hauled: boolean }

/** Kamera di belakang kendaraan. */
export class ChaseCam {
  /** Arah pandang di bidang datar. */
  yaw = 0;
  /** Guncangan layar sekarang, meter. */
  shake = 0;
  private eye = 2.5;
  private boom = 4.6;
  private fresh = true;
  private last = { x: 0, z: 0 };

  constructor(private readonly camera: Kamera) {}

  /** Langsung ke belakang kendaraan pada gambar berikutnya. */
  reset(): void {
    this.fresh = true;
  }
  bump(amount: number): void {
    this.shake = Math.max(this.shake, amount);
  }

  update(o: Subject, elapsed: number, time: number, dt: number, calm: boolean): void {
    const { camera } = this;
    camera.cakrawala();
    const view = VIEW[o.type];
    const fresh = this.fresh || Math.hypot(o.x - this.last.x, o.z - this.last.z) > 6;
    this.fresh = false;
    this.last = { x: o.x, z: o.z };
    const at = toRoute(o.x, o.z);
    const road = arahJalan(at.s, at.d);
    const look = wrapAngle(road + clamp(wrapAngle(o.yaw - road), -LOOK, LOOK));
    this.yaw = fresh ? look : wrapAngle(this.yaw + wrapAngle(look - this.yaw) * damp(5.5, dt));
    const want = view.distance + Math.abs(o.speed) * 0.07 + (o.hauled ? HAUL_EXTRA : 0);
    this.boom = fresh ? want : lerp(this.boom, want, damp(3.5, dt));
    let x = o.x - Math.sin(this.yaw) * this.boom;
    let z = o.z - Math.cos(this.yaw) * this.boom;
    // Tidak menembus dinding dan bangunan di tepi jalan.
    const r = toRoute(x, z);
    const ruas = ruasAt(at.s, at.d);
    const d = tahanDiJalan(r.s, r.d, roofedAt(r.s, r.d) ? 0.2 : -0.8, ruas);
    if (d !== r.d) ({ x, z } = toWorld(r.s, d));
    // Datar mengikuti persis, tinggi diredam supaya polisi tidur tidak menggoyang kamera.
    let y = Math.max(o.y * 0.8, groundY(r.s, d), waterRise(r.s, elapsed)) + view.height;
    if (ruas === 0 && r.s > TUNNEL.from - 6 && r.s < TUNNEL.to) y = Math.min(y, TUNNEL.height - 0.9);
    this.eye = fresh ? y : lerp(this.eye, y, damp(7, dt));
    this.shake = calm ? 0 : this.shake * Math.exp(-dt * 6);
    camera.x = x;
    camera.z = z;
    camera.y = this.eye + (this.shake > 0.002 ? Math.sin(time * 61) * this.shake : 0);
    camera.arah(this.yaw);
  }
}
