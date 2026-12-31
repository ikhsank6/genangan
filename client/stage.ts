import { COLORS, styleFor, type VehicleType } from "../shared/config.ts";
import { clamp, groundY, headingAt, toWorld } from "../shared/map.ts";
import type { Choice, Stage } from "./contracts.ts";
import { PENDAR } from "./jalan/gambar.ts";
import type { Kamera } from "./jalan/kamera.ts";

type Area = Parameters<Stage["frame"]>[0];
/** "naik" = siap berangkat. Selain itu tokohnya berdiri di layar hasil. */
export type StageAct = "naik" | "senang" | "sedih";

/** Bagian area yang diisi gambar tokohnya. */
const FILL = { w: 0.94, h: 0.92 };
/** Jarak dari bawah area ke rodanya. */
const FOOT = 0.05;
const SWITCH_SECONDS = 0.22;
/** Tempat kamera layar depan: antrean pulang kantor di Jalan Rasuna Said. */
const HOME = { s: 884, d: 0, up: 2.3, pan: -0.02 } as const;

const berkas = import.meta.glob<string>("./gambar/tokoh/*.webp", { eager: true, query: "?url", import: "default" });
const gambar = new Map<string, HTMLImageElement>();
/** Gambar dimuat saat pertama diminta. null = belum siap. */
function ambil(nama: string): HTMLImageElement | null {
  let img = gambar.get(nama);
  if (!img) {
    gambar.set(nama, (img = new Image()));
    img.src = berkas[`./gambar/tokoh/${nama}.webp`];
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Kendaraan dan pengendaranya di sebelah menu. */
export class StageSet implements Stage {
  private area: Area = { x: 0.36, y: 0, w: 0.62, h: 0.8 };
  private color_: string = COLORS[0].id;
  private pick: Choice = { type: "motor", style: 0 };
  private key = "";
  private since = 9;
  /** Yang terakhir tergambar, dipakai sampai gambar barunya siap. */
  private shown: readonly HTMLImageElement[] = [];

  frame(area: Area): void {
    this.area = { x: clamp(area.x, 0, 0.95), y: clamp(area.y, 0, 0.95), w: clamp(area.w, 0.05, 1), h: clamp(area.h, 0.05, 1) };
  }
  color(hex: string): void {
    this.color_ = COLORS.find((c) => c.hex === hex)?.id ?? COLORS[0].id;
  }
  vehicle(pick: Choice): void {
    this.pick = { type: pick.type, style: styleFor(pick.type, pick.style) };
  }

  /** Kamera diam di tengah jalan yang macet. */
  aim(k: Kamera): void {
    const p = toWorld(HOME.s, HOME.d);
    // Di HP, roda harus menapak di jalan dalam ruang sempit di atas pilihan kendaraan.
    k.cakrawala(this.area.y + this.area.h * 0.49);
    k.x = p.x;
    k.z = p.z;
    k.y = groundY(HOME.s, HOME.d) + HOME.up;
    k.arah(headingAt(HOME.s + 12) + HOME.pan);
  }

  private names(act: StageAct): string[] {
    const { type, style } = this.pick;
    if (act !== "naik") return [`${act}-${this.color_}`];
    // Sopir mobil tidak terlihat dari luar, jadi ia berdiri di sebelah pintunya.
    if (type === "suv") return [`suv-${style}`, `diam-${this.color_}`];
    const pakai: Record<Exclude<VehicleType, "suv">, string> = { motor: `motor-${style}-${this.color_}`, gerobak: `gerobak-0-${this.color_}`, perahu: `perahu-0-${this.color_}` };
    return [pakai[type]];
  }

  lukis(g: CanvasRenderingContext2D, k: Kamera, act: StageAct, dt: number, calm: boolean): void {
    const names = this.names(act);
    const ready = names.map(ambil);
    if (ready.every((i) => i !== null)) {
      this.shown = ready;
      if (names.join() !== this.key) {
        this.key = names.join();
        this.since = 0;
      }
    }
    this.since += dt;
    const [utama, orang] = this.shown;
    if (!utama) return;
    const { area } = this;
    const [ax, ay, aw, ah] = [area.x * k.w, area.y * k.h, area.w * k.w, area.h * k.h];
    // Orang di samping mobil: setinggi 1,75 m, mobilnya difoto dengan skala 202 piksel per meter dan orangnya 350.
    const samping = orang ? { w: orang.naturalWidth * (202 / 350), h: orang.naturalHeight * (202 / 350) } : null;
    const lebar = utama.naturalWidth + (samping ? samping.w * 0.75 : 0);
    const tinggi = Math.max(utama.naturalHeight, samping?.h ?? 0);
    const t = calm ? 1 : clamp(this.since / SWITCH_SECONDS, 0, 1);
    const skala = Math.min((aw * FILL.w) / lebar, (ah * FILL.h) / tinggi) * (0.94 + 0.06 * (1 - (1 - t) ** 3));
    const bawah = ay + ah * (1 - FOOT);
    const kiri = ax + (aw - lebar * skala) / 2;
    const alas = (x: number, w: number): void => {
      g.globalAlpha = 0.95;
      g.drawImage(PENDAR.gelap, x - w * 0.08, bawah - w * 0.13, w * 1.16, w * 0.2);
      g.globalAlpha = 1;
    };
    alas(kiri, utama.naturalWidth * skala);
    if (act === "naik" && this.pick.type === "motor") {
      const w = utama.naturalWidth * skala;
      const h = utama.naturalHeight * skala;
      for (const [x, y] of [[0.19, 0], [0.83, 0.135]]) {
        g.drawImage(PENDAR.gelap, kiri + w * (x - 0.18), bawah - h * y - w * 0.05, w * 0.36, w * 0.09);
      }
    }
    g.drawImage(utama, kiri, bawah - utama.naturalHeight * skala, utama.naturalWidth * skala, utama.naturalHeight * skala);
    if (!orang || !samping) return;
    const x = kiri + (lebar - samping.w) * skala;
    const turun = tinggi * skala * 0.035;
    alas(x, samping.w * skala);
    g.drawImage(orang, x, bawah + turun - samping.h * skala, samping.w * skala, samping.h * skala);
  }
}
