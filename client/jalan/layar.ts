import { asCabang, CABANG, clamp, headingAt, lebarCabang, roadEdge, ruasAt, RUTE, toRoute, TUNNEL, waterRise, type MisiId } from "../../shared/map.ts";
import type { DebrisView, HazardView, ItemView, ReadonlyMapLike } from "../../shared/state.ts";
import { JAUH, type Benda } from "./benda.ts";
import { Efek } from "./efek.ts";
import { isiTruk, percikTruk, pusaran, Sampah, susunIsi, Titipan, type Isi, type Suasana, type Tambah } from "./isi.ts";
import { Kamera } from "./kamera.ts";
import { susunKota } from "./kota.ts";
import { KABUT, Langit } from "./langit.ts";
import { Tanah } from "./tanah.ts";

/** Pemain sendiri dan orang lain di jalan ini, dan semua yang diketahui dari server. */
export interface Adegan {
  elapsed: number;
  waktu: number;
  dt: number;
  /** Tanpa hujan bergerak dan percikan. */
  tenang: boolean;
  truk: boolean;
  pengendara: readonly Isi[];
  /** Kendaraan sendiri di dunia, atau null di layar depan. */
  saya: { x: number; z: number } | null;
  items?: ReadonlyMapLike<ItemView>;
  debris?: ReadonlyMapLike<DebrisView>;
  hazards?: ReadonlyMapLike<HazardView>;
  /** Digambar paling depan, sebelum hujan. */
  depan?: (g: CanvasRenderingContext2D, k: Kamera) => void;
}

const LEBAT = 0.85;
/** Ketajaman tertinggi dan terendah, piksel kanvas per piksel layar. */
const TAJAM = [1.5, 0.75] as const;
/** Gambar yang lebih lama dari ini membuat ketajamannya diturunkan, milidetik. */
const BERAT_MS = 23;
const TAKSIR = 50;
/** Lapisan kabut: jarak dan pekatnya. */
const LAPIS = [[92, 0.3], [66, 0.24], [44, 0.18], [27, 0.12]] as const;
/** Selebar ini jaraknya, sudah ada bangunan di antara dua jalan, jadi orang dan kendaraan di sebelah tidak terlihat. */
const TERHALANG = 7;

/** Yang tidak bergerak di satu rute. Dibuat saat rutenya pertama kali dipasang. */
interface Panggung { tanah: Tanah; tetap: readonly Isi[]; lalu: ReturnType<typeof susunIsi>["lalu"] }
const urutan = (o: Isi): number => o.urut ?? o.s;
/** Jarak antara tepi jalan utama dan cabang ke-(ruas − 1). 0 = masih menyatu. */
function renggang(ruas: number, s: number): number {
  const c = CABANG[ruas - 1];
  return !c || s <= c.from || s >= c.to ? 0 : Math.max(0, Math.abs(asCabang(c, s)) - lebarCabang(c, s) - roadEdge(s, c.sisi));
}

/** Kanvas 2D untuk seluruh jalan. Tidak memakai WebGL. */
export class Layar {
  readonly kamera = new Kamera();
  readonly efek = new Efek();
  readonly titipan = new Titipan();
  readonly sampah = new Sampah();
  /** Lebatnya hujan di kamera, 0..1. */
  hujan = LEBAT;
  rasio = 1;
  private readonly g: CanvasRenderingContext2D;
  private readonly langit = new Langit();
  private readonly panggung = new Map<MisiId, Panggung>();
  private readonly antre: Isi[] = [];
  private tajam: number = TAJAM[0];
  private lama = 0;
  private hitung = 0;
  private basah: { h: number; hy: number; isi: CanvasGradient } | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext("2d", { alpha: false })!;
    this.siap();
    this.ukur();
  }

  /** Jalan, bangunan, dan orang untuk rute yang sedang dipasang. */
  siap(): Panggung {
    let p = this.panggung.get(RUTE.id);
    if (!p) {
      const { diam, lalu } = susunIsi();
      this.panggung.set(RUTE.id, (p = { tanah: new Tanah(), tetap: [...susunKota(), ...diam].sort((a, b) => a.s - b.s), lalu }));
    }
    return p;
  }

  ukur(): void {
    this.rasio = Math.min(devicePixelRatio || 1, this.tajam);
    const w = Math.max(1, Math.round(innerWidth * this.rasio));
    const h = Math.max(1, Math.round(innerHeight * this.rasio));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.kamera.layar(w, h);
    this.basah = null;
  }

  /** Kalau perangkatnya kewalahan, gambarnya dibuat lebih kasar. Tidak pernah dinaikkan lagi, supaya tidak bolak-balik. */
  private timbang(dt: number): void {
    if (dt <= 0 || dt > 0.09) return;
    this.lama += dt * 1000;
    if (++this.hitung < TAKSIR) return;
    const rata = this.lama / this.hitung;
    this.lama = this.hitung = 0;
    if (rata < BERAT_MS || this.rasio <= TAJAM[1]) return;
    this.tajam = Math.max(TAJAM[1], this.rasio - 0.25);
    this.ukur();
  }

  private cari(tetap: readonly Isi[], s: number): number {
    let [a, b] = [0, tetap.length];
    while (a < b) {
      const m = (a + b) >> 1;
      if (tetap[m].s < s) a = m + 1;
      else b = m;
    }
    return a;
  }

  lukis(a: Adegan): void {
    const { g, kamera: k, antre } = this;
    this.timbang(a.dt);
    const { elapsed, waktu } = a;
    const { s: pusat, d: geser } = toRoute(k.x, k.z);
    const ruas = ruasAt(pusat, geser);
    const { tanah, tetap, lalu } = this.siap();
    const serong = Math.cos(k.yaw - headingAt(pusat));
    const depan = serong > -0.35;
    const belakang = serong < 0.35;
    const e: Suasana = { elapsed, waktu, maju: a.saya ? k.maju(a.saya.x, a.saya.z) : 0, kanan: a.saya ? k.kanan(a.saya.x, a.saya.z) : 0, s: a.saya ? toRoute(a.saya.x, a.saya.z).s : 0 };
    const gua = ruas === 0 && pusat > TUNNEL.from && pusat < TUNNEL.to;
    this.hujan += ((gua ? 0.12 : LEBAT) - this.hujan) * (1 - Math.exp(-a.dt * 4));

    this.langit.lukis(g, k);
    g.fillStyle = "#3a3a38";
    g.fillRect(0, k.hy, k.w, k.h - k.hy);
    tanah.lukis(g, k, pusat, ruas, elapsed, depan, belakang);
    tanah.gundukan(g, k, pusat, elapsed);
    this.kilap(gua);
    this.efek.lukisRiak(g, k, pusat, ruas, a.tenang ? 0 : waktu, elapsed);
    if (!a.tenang && !gua) this.efek.lukisRintik(g, k, waktu, elapsed);

    antre.length = 0;
    const [dari, ke] = [belakang ? pusat - JAUH : pusat - 8, depan ? pusat + JAUH : pusat + 8];
    /** Mengatur urutan gambarnya. false = terhalang deretan bangunan atau tembok underpass. */
    const tampak = (o: Isi): boolean => {
      const di = o.ruas ?? 0;
      o.urut = o.s;
      if (di === ruas) return true;
      if (gua) return o.s > TUNNEL.to;
      if (di < 0) return true;
      const jarak = renggang(di || ruas, o.s);
      if (!o.gedung) return jarak < TERHALANG;
      // Yang di jalan sebelah berada di belakang bangunan sejajarnya.
      o.urut += Math.sign(o.s - pusat) * 14 * clamp(jarak / 8, 0, 1);
      return true;
    };
    for (let i = this.cari(tetap, dari); i < tetap.length && tetap[i].s <= ke; i++) if (tampak(tetap[i])) antre.push(tetap[i]);
    for (const b of antre) if (Math.abs(b.s - pusat) < 60) (b as Benda).pantulan?.(g, k, waterRise(b.s, elapsed));
    a.hazards?.forEach((h) => pusaran(g, k, h, e));
    for (const o of lalu) {
      o.maju(waktu);
      if (o.s > dari && o.s < ke && tampak(o)) antre.push(o);
    }
    const tambah: Tambah = (s, lukis, di = 0) => {
      const o: Isi = { s, ruas: di, lukis };
      if (s > dari && s < ke && tampak(o)) antre.push(o);
    };
    if (a.items) this.titipan.isi(a.items, k, e, a.dt, tambah);
    if (a.debris) this.sampah.isi(a.debris, k, e, a.dt, tambah);
    if (a.truk) {
      isiTruk(e, tambah);
      if (!a.tenang) percikTruk(e, k, this.efek);
    }
    for (const p of a.pengendara) if (tampak(p)) antre.push(p);

    if (depan && belakang) antre.sort((p, q) => Math.abs(urutan(q) - pusat) - Math.abs(urutan(p) - pusat));
    else antre.sort(depan ? (p, q) => urutan(q) - urutan(p) : (p, q) => urutan(p) - urutan(q));
    let lapis = 0;
    for (const o of antre) {
      const jarak = Math.abs(urutan(o) - pusat);
      while (lapis < LAPIS.length && jarak < LAPIS[lapis][0]) {
        this.kabut(LAPIS[lapis][0], LAPIS[lapis][1], gua);
        lapis++;
      }
      o.lukis(g, k, jarak, e);
    }
    this.efek.maju(a.dt);
    this.efek.lukisButir(g, k);
    a.depan?.(g, k);
    if (!a.tenang) this.efek.lukisHujan(g, k, waktu, this.hujan);
  }

  /** Langit senja memantul di seluruh permukaan yang basah. */
  private kilap(gua: boolean): void {
    const { g, kamera: k } = this;
    if (gua) return;
    if (!this.basah || this.basah.h !== k.h || this.basah.hy !== k.hy) {
      const isi = g.createLinearGradient(0, k.hy, 0, k.h);
      for (const [t, w] of [[0, "rgba(214,164,140,0.55)"], [0.1, "rgba(190,146,136,0.34)"], [0.35, "rgba(120,116,142,0.2)"], [1, "rgba(60,66,96,0.16)"]] as const) isi.addColorStop(t, w);
      this.basah = { h: k.h, hy: k.hy, isi };
    }
    g.fillStyle = this.basah.isi;
    g.fillRect(0, k.hy, k.w, k.h - k.hy);
  }

  private kabut(jarak: number, pekat: number, gua: boolean): void {
    const { g, kamera: k } = this;
    const warna = gua ? "30,29,33" : KABUT;
    const bawah = k.hy + (k.f * (k.y + 0.3)) / jarak;
    const atas = k.hy - k.h * 0.34;
    const isi = g.createLinearGradient(0, atas, 0, bawah);
    const t = (k.hy - atas) / (bawah - atas);
    isi.addColorStop(0, `rgba(${warna},0)`);
    isi.addColorStop(t * 0.75, `rgba(${warna},${pekat * 0.8})`);
    isi.addColorStop(t, `rgba(${warna},${pekat})`);
    isi.addColorStop(1, `rgba(${warna},0)`);
    g.fillStyle = isi;
    g.fillRect(0, atas, k.w, bawah - atas);
  }
}
