import { SHIELD, styleFor, VEHICLES, type VehicleType } from "../shared/config.ts";
import { clamp, groundY, localToWorld, ruasAt, toRoute, waterRise, wrapAngle } from "../shared/map.ts";
import type { PlayerView, RideMode } from "../shared/state.ts";
import { damp } from "./camera.ts";
import type { Expression } from "./contracts.ts";
import type { Efek } from "./jalan/efek.ts";
import { lukis, PENDAR, pantul } from "./jalan/gambar.ts";
import { bayangan, type Isi, type Suasana } from "./jalan/isi.ts";
import type { Kamera } from "./jalan/kamera.ts";
import { ride, Track } from "./predict.ts";

const BOAT_DRAFT = 0.2;
/** Tinggi bak ojek gerobak. */
const BAK = 0.5;
/** Mesin mulai batuk sebelum mogok, supaya pemain sempat menepi. */
export const COUGH_AT = 65;
/** Kantong kresek yang membungkus knalpot: ke kanan dari as kendaraan, tinggi dari roda, dan besarnya. */
const KRESEK: Partial<Record<VehicleType, readonly [number, number, number]>> = { motor: [0.3, 0.12, 0.75], suv: [0.62, 0.22, 0.95] };
/** Tinggi kepala di atas roda: yang mendorong berdiri, yang lain duduk. */
const HEAD: Record<VehicleType, number> = { motor: 1.95, suv: 2.15, gerobak: 2.05, perahu: 1.7 };
/** Meter yang ditempuh dalam satu putaran langkah pendorong gerobak. */
const STRIDE = 2.1;

export interface Surroundings { fx: Efek; elapsed: number; time: number; dt: number }
/** Bagian keadaan yang untuk pemain sendiri diambil dari tebakan. */
export interface Condition { mode: RideMode; wet: number; shield: number; haul: number }

/** Satu pemain di jalan: geraknya, suasana hatinya, dan gambarnya. */
export class Rider implements Isi {
  readonly track = new Track();
  readonly at = ride();
  s = 0;
  ruas = 0;
  urut = 0;
  /** Tinggi kendaraan yang tergambar, di dunia. */
  y = NaN;
  mood: Expression = "biasa";
  say = "";
  sayFor = 0;
  happyFor = 0;
  /** Sisa detik mesin terlindung kresek. */
  sealed = 0;
  /** Sisa detik di atas ojek gerobak. */
  haul = 0;
  /** Ketukan bantuan membuat kendaraannya bergoyang sebentar. */
  jolt = 0;
  private roll = 0;
  private steer = 0;
  private smokeIn = 0;
  private splashIn = 0;
  private stalledFor = 0;
  private gone = 0;
  private type: VehicleType = "motor";
  private style = 0;
  private color = "";
  private away = false;
  private dark = false;

  dress(p: PlayerView): void {
    this.type = p.pick;
    this.style = styleFor(p.pick, p.style);
    this.color = p.color;
    this.away = p.status === "putus" || p.status === "memuat";
  }

  /** Titik di atas kepala. */
  top(): { x: number; y: number; z: number } {
    return { x: this.at.x, y: this.y + HEAD[this.type], z: this.at.z };
  }
  /** Cipratan di kedua sisi badan. */
  splash(fx: Efek, type: VehicleType, elapsed: number, strength: number, along = 0): void {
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

  /** Menghitung tinggi, miring, dan percikannya. */
  update(now: Condition, e: Surroundings): void {
    const { at, type } = this;
    const { dt, time, elapsed } = e;
    const here = toRoute(at.x, at.z);
    const water = waterRise(here.s, elapsed);
    const ground = groundY(here.s, here.d);
    const stalled = now.mode === "mogok";
    const stuck = now.mode === "nyangkut";
    const pace = Math.abs(at.speed);
    this.haul = now.haul;
    this.dark = stalled;
    this.s = here.s;
    this.ruas = ruasAt(here.s, here.d);
    this.gone += at.speed * dt;

    const floating = type === "perahu" && water - BOAT_DRAFT > ground;
    let y = floating ? Math.max(ground + at.y, water - BOAT_DRAFT + at.y * 0.6) + Math.sin(time * 1.7 + at.x) * 0.025 : ground + at.y;
    if (now.haul > 0) y = ground + BAK + Math.sin(time * 5) * 0.012;
    let roll = at.steer * clamp(pace / 7, 0, 1) * (type === "motor" && now.haul <= 0 ? 0.16 : -0.03);
    if (stuck) {
      roll += 0.09 + Math.sin(time * 26) * 0.03;
      y -= 0.16;
    }
    if (stalled && type === "motor") roll -= 0.07;
    const coughing = VEHICLES[type].limit !== null && !stalled && now.wet > COUGH_AT;
    if (coughing) y += Math.sin(time * 47) * 0.012;
    this.jolt = Math.max(0, this.jolt - dt);
    roll += Math.sin(time * 38) * this.jolt * 0.25;
    if (Number.isNaN(this.y) || Math.abs(y - this.y) > 3) {
      this.y = y;
      this.roll = roll;
    }
    // Sentakan polisi tidur diikuti hampir persis, selain itu diredam supaya tidak bergetar.
    this.y += (y - this.y) * damp(at.y > 0.02 ? 45 : 18, dt);
    this.roll += (roll - this.roll) * damp(11, dt);
    this.steer += (at.steer * clamp(pace / 3, 0, 1) - this.steer) * damp(14, dt);

    this.sealed = now.haul > 0 ? 0 : now.shield > SHIELD.started + 0.1 ? now.shield : Math.min(now.shield, Math.max(0, this.sealed - dt));
    this.smoke(stalled, coughing, e);
    this.stalledFor = stalled ? this.stalledFor + dt : 0;
    this.splashIn -= dt;
    if (at.y < 0.1 && water - ground > 0.04 && pace > 2.2 && this.splashIn <= 0) {
      this.splashIn = 0.1;
      this.splash(e.fx, type, elapsed, clamp(pace / 9, 0.2, 0.9), -VEHICLES[type].halfL * 0.6);
    }

    this.happyFor = Math.max(0, this.happyFor - dt);
    this.sayFor = Math.max(0, this.sayFor - dt);
    if (stalled) this.mood = this.stalledFor > 5 ? "capek" : "panik";
    else if (stuck || coughing) this.mood = "panik";
    else this.mood = this.happyFor > 0 || now.haul > 0 ? "senang" : "biasa";
  }

  private smoke(stalled: boolean, coughing: boolean, e: Surroundings): void {
    this.smokeIn -= e.dt;
    if (this.smokeIn > 0 || (!stalled && !coughing)) return;
    this.smokeIn = coughing ? 0.28 : this.stalledFor < 6 ? 0.45 : 1.8;
    const big = this.type === "suv";
    const p = coughing ? localToWorld(this.at, -0.2, -VEHICLES[this.type].halfL) : localToWorld(this.at, 0, big ? 1.5 : -0.2);
    e.fx.smoke(p.x, this.y + (coughing ? 0.4 : big ? 1.15 : 0.8), p.z, coughing ? "putih" : "hitam");
  }

  private cell(time: number): { nama: string; balik: boolean } {
    const { type, style, color, steer } = this;
    const lean = Math.abs(steer) > 0.4 && this.haul <= 0 ? 1 : 0;
    if (type === "motor") return { nama: `motor:${style}:${color}:${lean}`, balik: lean === 1 && steer < 0 };
    if (type === "suv") return { nama: `suv:${style}:${lean}`, balik: lean === 1 && steer < 0 };
    if (type === "gerobak") return { nama: `gerobak:0:${color}:${((Math.floor((this.gone / STRIDE) * 4) % 4) + 4) % 4}`, balik: false };
    return { nama: `perahu:0:${color}:${Math.abs(this.at.speed) > 0.5 ? Math.floor(time * 2.4) % 3 : 0}`, balik: false };
  }

  lukis(g: CanvasRenderingContext2D, k: Kamera, _jarak: number, e: Suasana): void {
    const { at, type } = this;
    if (Number.isNaN(this.y)) return;
    const { halfW, halfL } = VEHICLES[type];
    const r = toRoute(at.x, at.z);
    const ground = groundY(r.s, r.d);
    const air = waterRise(r.s, e.elapsed);
    const alas = Math.max(ground, air);
    const pekat = this.away ? 0.45 : 1;
    const turun = clamp(1 - at.y * 0.5, 0.35, 1);
    bayangan(g, k, at.x, alas + (at.y > 1 ? at.y : 0), at.z, halfW * 2, halfL * 2, 0.85 * turun * pekat);
    if (!this.dark && type !== "gerobak" && type !== "perahu") this.beam(g, k, alas);
    const { nama, balik } = this.cell(e.waktu);
    const terapung = type === "perahu";
    if (air > ground && at.y < 0.5) pantul(g, k, nama, at.x, this.y, at.z, air, balik, 0.24 * pekat);
    const nyala = !this.dark && pekat === 1 && Math.abs(wrapAngle(at.yaw - k.yaw)) < 1.2;
    const rem = nyala ? (at.speed < 1 ? 1 : 0.6) : 0;
    const maju = lukis(g, k, nama, at.x, this.y, at.z, { balik, air: terapung ? undefined : air, pekat, miring: this.roll, rem });
    if (!maju) return;
    if (this.haul > 0) lukis(g, k, `angkut:${Math.floor(e.waktu * 2.6) % 2}`, at.x, ground, at.z, { air, pekat });
    else if (air > ground + 0.03 && at.y < 0.15) this.foam(g, k, air, maju);
    if (this.sealed > 0 && (this.sealed > 2 || Math.sin(e.waktu * 18) > -0.2)) this.bungkus(g, k, air, pekat);
  }

  /** Cahaya lampu depan di jalan. */
  private beam(g: CanvasRenderingContext2D, k: Kamera, y: number): void {
    const p = localToWorld(this.at, 0, VEHICLES[this.type].halfL + 4.2);
    const maju = k.maju(p.x, p.z);
    if (maju < 2) return;
    const m = k.f / maju;
    const h = (m * (k.y - y) * 7) / maju;
    const w = m * (this.type === "suv" ? 4.6 : 3.4);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 0.42;
    g.drawImage(PENDAR.kuning, k.px(k.kanan(p.x, p.z), maju) - w / 2, k.py(y, maju) - h / 2, w, h);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }
  /** Buih di garis air dan jejak di belakangnya. */
  private foam(g: CanvasRenderingContext2D, k: Kamera, air: number, maju: number): void {
    const m = k.f / maju;
    const kuat = clamp(Math.abs(this.at.speed) / 7, 0.15, 1);
    const { halfW } = VEHICLES[this.type];
    const sx = k.px(k.kanan(this.at.x, this.at.z), k.maju(this.at.x, this.at.z));
    const sy = k.py(air, maju);
    g.globalAlpha = 0.75 * kuat;
    for (const side of [-1, 1]) {
      const w = m * (0.5 + kuat * 0.7);
      g.drawImage(PENDAR.buih, sx + side * m * halfW * 0.95 - w / 2, sy - m * 0.09, w, m * 0.24);
    }
    g.globalAlpha = 1;
  }
  private bungkus(g: CanvasRenderingContext2D, k: Kamera, air: number, pekat: number): void {
    const letak = KRESEK[this.type];
    if (!letak) return;
    const [kanan, naik, besar] = letak;
    const p = localToWorld(this.at, -kanan, -VEHICLES[this.type].halfL * 0.85);
    lukis(g, k, "kresek", p.x, Math.max(this.y + naik, air - 0.05), p.z, { besar, pekat });
  }
}
