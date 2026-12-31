import { ITEMS, OMBAK, TRUK, type ItemKind } from "../../shared/config.ts";
import {
  asCabang, CABANG, clamp, groundY, headingAt, lebarCabang, localToWorld, mulut, OBSTACLES, roadEdge, ruasAt, S_MAX, SAFE_POSTS, toRoute, toWorld, walkEdge, waterRise, wrapAngle, type Rintangan
} from "../../shared/map.ts";
import { crestLine, trucksAt, wavesAt } from "../../shared/ombak.ts";
import type { DebrisView, HazardView, ItemView, ReadonlyMapLike } from "../../shared/state.ts";
import type { Efek } from "./efek.ts";
import { lukis, PENDAR, pantul } from "./gambar.ts";
import type { Kamera } from "./kamera.ts";
import { acak, trotoar } from "./kota.ts";
import { isiOmbak } from "./ombak.ts";
import { bisaDiTepi, diPetak, gayaDi, geserKeTepi, naikFlyover, rupa } from "./rupa.ts";

/** Yang dibutuhkan semua gambar pada satu bingkai. */
export interface Suasana {
  elapsed: number;
  waktu: number;
  /** Letak kendaraan sendiri dari kamera, supaya yang menutupinya bisa dibuat tembus. 0 = tidak ada. */
  maju: number;
  kanan: number;
  /** Dan letaknya di rute. */
  s: number;
}
/** Sesuatu di jalan. `s` menentukan urutan gambarnya. */
export interface Isi {
  s: number;
  /** Jalan tempatnya, sama seperti di `Benda`. Kosong = jalan utama. */
  ruas?: number;
  gedung?: boolean;
  urut?: number;
  lukis(g: CanvasRenderingContext2D, k: Kamera, jarak: number, e: Suasana): void;
}
/** Memasukkan satu gambar ke antrean bingkai ini. */
export type Tambah = (s: number, lukis: Isi["lukis"], ruas?: number) => void;

const DERAJAT = Math.PI / 180;
/** Sudut tiap petak gambar, derajat. */
const SUDUT = {
  macet: [0, 12, 25, 40, 60], bajaj: [0, 12, 25, 40, 60], pemotor: [0, 25, 55], bus: [0, 14, 32], truk: [0, 14, 34]
} as const;

function petak(sudut: readonly number[], a: number): number {
  const b = Math.abs(a) / DERAJAT;
  let i = 0;
  while (i < sudut.length - 1 && b > (sudut[i] + sudut[i + 1]) / 2) i++;
  return i;
}

export interface Lampu { x: number; y: number; z: number }
/** Lampu belakang dan pantulannya di jalan basah. `terang` 1 = mengerem. */
export function lampuBelakang(g: CanvasRenderingContext2D, k: Kamera, b: { x: number; z: number; yaw: number }, l: Lampu, y: number, air: number, terang: number): void {
  g.globalCompositeOperation = "lighter";
  for (const x of [-l.x, l.x]) {
    const p = localToWorld(b, x, l.z);
    const maju = k.maju(p.x, p.z);
    if (maju < 1.5) continue;
    const m = k.f / maju;
    const sx = k.px(k.kanan(p.x, p.z), maju);
    if (sx < -m || sx > k.w + m) continue;
    const dasar = k.py(Math.max(y, air), maju);
    g.globalAlpha = 0.62 * terang;
    g.drawImage(PENDAR.merah, sx - m * 0.24, dasar - m * 0.18, m * 0.48, m * 1.25);
    if (y + l.y < air) continue;
    const r = m * 0.62;
    g.globalAlpha = 0.75 * terang;
    g.drawImage(PENDAR.merah, sx - r / 2, k.py(y + l.y, maju) - r / 2, r, r);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
}

/** Bayangan lembut di bawah badan. */
export function bayangan(g: CanvasRenderingContext2D, k: Kamera, x: number, y: number, z: number, lebar: number, panjang: number, pekat = 0.9): void {
  const maju = k.maju(x, z);
  if (maju < 1.2) return;
  const m = k.f / maju;
  const tinggi = Math.max(3, k.py(y, Math.max(0.8, maju - panjang / 2)) - k.py(y, maju + panjang / 2)) * 1.5;
  const w = lebar * m * 1.5;
  g.globalAlpha = pekat;
  g.drawImage(PENDAR.gelap, k.px(k.kanan(x, z), maju) - w / 2, k.py(y, maju) - tinggi / 2, w, tinggi);
  g.globalAlpha = 1;
}

/** Menerawang kalau benda ini tergambar di depan kendaraan sendiri dan menutupinya. */
const tembus = (k: Kamera, e: Suasana, b: { x: number; z: number; yaw: number }, s: number, halfW: number, halfL: number): number => {
  if (!e.maju || s > e.s) return 1;
  const [sin, cos] = [Math.abs(Math.sin(b.yaw - k.yaw)), Math.abs(Math.cos(b.yaw - k.yaw))];
  const dekat = Math.max(0.8, k.maju(b.x, b.z) - sin * halfW - cos * halfL);
  if (dekat > e.maju - 0.1) return 1;
  // Bayangannya di jarak pemain: benda yang lebih dekat tampak lebih lebar.
  const kali = e.maju / dekat;
  return Math.abs(k.kanan(b.x, b.z) * kali - e.kanan) < (cos * halfW + sin * halfL) * kali + 0.5 ? 0.25 : 1;
};

// ---------- Antrean macet ----------

const LAMPU: Record<"truk" | "bus" | "bajaj", Lampu> = {
  truk: { x: 0.86, y: 0.85, z: -3.05 }, bus: { x: 0.95, y: 0.95, z: -5.35 }, bajaj: { x: 0.5, y: 0.7, z: -1.3 }
};

class Kendaraan implements Isi {
  readonly s: number;
  readonly ruas: number;
  urut = 0;
  private readonly at: { x: number; y: number; z: number; yaw: number };
  private readonly rem: number;
  constructor(private readonly o: Rintangan, i: number) {
    this.s = o.s;
    this.ruas = o.ruas;
    this.at = { ...toWorld(o.s, o.d), y: groundY(o.s, o.d), yaw: headingAt(o.s) + o.turn };
    this.rem = 0.75 + ((i * 37) % 10) / 40;
  }
  lukis(g: CanvasRenderingContext2D, k: Kamera, jarak: number, e: Suasana): void {
    const { o, at } = this;
    const pandang = Math.atan2(at.x - k.x, at.z - k.z);
    const sudut = wrapAngle(at.yaw - pandang);
    const jenis = o.kind === "mobil" ? "macet" : o.kind === "motor" ? "pemotor" : (o.kind as "truk" | "bus" | "bajaj");
    const n = petak(SUDUT[jenis], sudut);
    const nama = o.kind === "bus" ? `bus:${n}` : `${jenis}:${o.gaya ?? 0}:${n}`;
    const air = waterRise(o.s, e.elapsed);
    const pekat = tembus(k, e, at, o.s, o.halfW, o.halfL);
    if (jarak < 60) bayangan(g, k, at.x, Math.max(at.y, air), at.z, o.halfW * 2, o.halfL * 2, 0.75 * pekat);
    const rem = o.macet && pekat === 1 && Math.abs(sudut) < 1.3 ? this.rem : 0;
    // Yang dilihat lurus dari belakang tidak dicerminkan, supaya tulisannya terbaca.
    const cara = { balik: sudut < 0 && SUDUT[jenis][n] !== 0, air, pekat, rem };
    if (jarak < 45 && air > at.y) pantul(g, k, nama, at.x, at.y, at.z, air, cara.balik, 0.15 * pekat);
    if (!lukis(g, k, nama, at.x, at.y, at.z, cara)) return;
    // Yang diparkir atau mogok lampunya mati. Letak lampunya mengikuti sudut gambarnya, bukan sudut mobil yang sebenarnya.
    if (rem && (jenis === "truk" || jenis === "bus" || jenis === "bajaj")) {
      lampuBelakang(g, k, { x: at.x, z: at.z, yaw: pandang + Math.sign(sudut) * SUDUT[jenis][n] * DERAJAT }, LAMPU[jenis], at.y, air, rem);
    }
  }
}

// ---------- Orang ----------

interface Diam { s: number; d: number; nama: string; balik: boolean; y?: number; besar?: number }

class Papan implements Isi {
  readonly s: number;
  urut = 0;
  private readonly at: { x: number; y: number; z: number };
  constructor(private readonly o: Diam, readonly ruas = 0) {
    this.s = o.s;
    this.at = { ...toWorld(o.s, o.d), y: o.y ?? trotoar(o.s) };
  }
  lukis(g: CanvasRenderingContext2D, k: Kamera, jarak: number, e: Suasana): void {
    if (jarak > 95) return;
    const { o, at } = this;
    if (jarak < 40) bayangan(g, k, at.x, at.y, at.z, 0.7 * (o.besar ?? 1), 0.6, 0.6);
    lukis(g, k, o.nama, at.x, at.y, at.z, { balik: o.balik, air: waterRise(o.s, e.elapsed), besar: o.besar, pudar: 4.5 });
  }
}

/** Dua warga mendorong mobil yang mogok. */
class Pendorong implements Isi {
  urut = 0;
  constructor(readonly s: number, private readonly d: number, private readonly v: number) {}
  lukis(g: CanvasRenderingContext2D, k: Kamera, jarak: number, e: Suasana): void {
    if (jarak > 90) return;
    const p = toWorld(this.s, this.d);
    lukis(g, k, `dorong:${this.v}:${Math.floor(e.waktu * 1.6 + this.v * 0.5) % 2}`, p.x, groundY(this.s, this.d), p.z, { air: waterRise(this.s, e.elapsed), pekat: tembus(k, e, { ...p, yaw: k.yaw }, this.s, 0.4, 0.3) });
  }
}

interface Pejalan { dari: number; ke: number; laju: number; mulai: number; sisi: -1 | 1; geser: number; jenis: "orang" | "tuntun" | "sepeda"; rupa: number; bingkai: number }
/** Semua yang berjalan, menuntun motor, atau bersepeda di tepi jalan. Letaknya fungsi waktu, jadi tidak perlu disimpan. */
class Lalu implements Isi {
  s = 0;
  urut = 0;
  constructor(private readonly o: Pejalan) {}
  maju(waktu: number): void {
    const { dari, ke, laju, mulai } = this.o;
    const p = (((mulai + (waktu * Math.abs(laju)) / (ke - dari)) % 1) + 1) % 1;
    this.s = laju > 0 ? dari + (ke - dari) * p : ke - (ke - dari) * p;
  }
  lukis(g: CanvasRenderingContext2D, k: Kamera, jarak: number, e: Suasana): void {
    if (jarak > 95) return;
    const { o, s } = this;
    const d = o.sisi * (walkEdge(s, o.sisi) + o.geser);
    const p = toWorld(s, d);
    // Di mulut cabang trotoarnya putus, jadi mereka turun menyeberang lewat air.
    const turun = mulut(s, o.sisi);
    const y = turun ? groundY(s, d) : trotoar(s);
    const air = turun ? waterRise(s, e.elapsed) : undefined;
    const pekat = clamp(Math.min(s - o.dari, o.ke - s) / 5, 0, 1);
    if (pekat <= 0.02) return;
    const f = Math.floor(e.waktu * o.bingkai + o.mulai * 40);
    // Yang searah terlihat punggungnya, yang berlawanan terlihat mukanya.
    const depan = o.laju < 0 === Math.cos(k.yaw - headingAt(s)) > 0;
    const nama = o.jenis === "orang" ? `orang:${o.rupa}:${depan ? 1 : 0}:${f % 4}` : o.jenis === "tuntun" ? `tuntun:${o.rupa}:${f % 2}` : `sepeda:${o.rupa}:${jarak < 11 ? 1 : 0}:${f % 4}`;
    if (jarak < 40) bayangan(g, k, p.x, y, p.z, 0.7, 0.6, 0.55 * pekat);
    lukis(g, k, nama, p.x, y, p.z, { balik: o.sisi > 0, pekat, air, pudar: 4.5 });
  }
}

/** Kendaraan dan orang di sepanjang rute yang sedang dipasang. Susunannya selalu sama. */
export function susunIsi(): { diam: Isi[]; lalu: Lalu[] } {
  const { toko, jpo, jualan, becak, dorong, sepeda } = rupa();
  const diam: Isi[] = [];
  OBSTACLES.forEach((o, i) => { if (o.kind !== "beton" && o.kind !== "bak") diam.push(new Kendaraan(o, i)); });
  const r = acak(31);
  const orang = (s: number, sisi: -1 | 1, geser: number, rupa: number): void => {
    if (!mulut(s, sisi)) diam.push(new Papan({ s, d: sisi * (walkEdge(s, sisi) + geser), nama: `diam:${rupa}`, balik: sisi < 0 }));
  };
  // Berteduh dan menunggu: halte, teras, jembatan penyeberangan, minimarket.
  for (const p of SAFE_POSTS) {
    const { side } = p;
    if (side === 0) continue;
    if (p.name.startsWith("Halte")) for (let i = 0; i < 9; i++) orang(p.s - 6 + i * 1.45, side, 1.5 + r() * 0.7, [0, 2, 1, 6, 3, 2, 0, 5, 7][i]);
    else for (let i = 0; i < 4; i++) orang(p.s - 4 + i * 2.6, side, 1.3 + r() * 0.8, [5, 1, 4, 6][i]);
  }
  for (const s of jpo) for (let i = 0; i < 6; i++) for (const sisi of [-1, 1] as const) orang(s - 1.4 + i * 0.7, sisi, 1.5 + (i % 3) * 0.45, (i * 3 + (sisi > 0 ? 1 : 0)) % 8);
  for (const [s, sisi] of toko) for (let i = 0; i < 6; i++) orang(s - 5 + i * 1.8 + r(), sisi, 2 + r() * 0.8, (i * 5 + 1) % 8);
  // Di bawah tenda ruko.
  for (const sisi of [-1, 1] as const) for (let s = 20 + r() * 8; s < S_MAX; s += 13 + r() * 12) if (gayaDi(s) !== "besar" && bisaDiTepi(s, sisi) && !diPetak(s, sisi, 3)) orang(s, sisi, 1.7 + r() * 0.6, Math.floor(r() * 8));

  // Pedagang, masing-masing dengan pembelinya.
  jualan.forEach(([apa, asal, sisi], i) => {
    if (diPetak(asal, sisi, 2)) return;
    const s = geserKeTepi(asal, sisi, 3);
    diam.push(new Papan({ s, d: sisi * (walkEdge(s, sisi) + 1.25), nama: `dagang:${apa}:${sisi < 0 ? 0 : 1}`, balik: false }));
    orang(s - 1.5, sisi, 0.75, [3, 2, 7, 1][i % 4]);
    if (i % 2) orang(s - 1.1, sisi, 1.7, [6, 0, 4][i % 3]);
  });
  for (const [asal, sisi] of becak) {
    const s = geserKeTepi(asal, sisi, 3);
    diam.push(new Papan({ s, d: sisi * (walkEdge(s, sisi) + 1.2), nama: "becak", balik: sisi > 0 }));
  }
  // Angkot dan mobil yang mogok didorong ramai-ramai.
  dorong.forEach(([s, d], i) => diam.push(new Pendorong(s, d, i % 2)));
  // Warga gang menonton air dari depan rumahnya.
  CABANG.forEach((c, i) => {
    for (let s = c.from + c.landai; s < c.to - c.landai; s += 9 + r() * 9) {
      const sisi = r() < 0.5 ? -1 : 1;
      diam.push(new Papan({ s, d: asCabang(c, s) + sisi * (lebarCabang(c, s) + 0.45), nama: `diam:${Math.floor(r() * 8)}`, balik: sisi < 0 }, i + 1));
    }
  });

  const lalu: Lalu[] = [];
  const jalan = (dari: number, ke: number, n: number, sisi: -1 | 1, geser: readonly [number, number]): void => {
    for (let i = 0; i < n; i++) {
      const tuntun = r() < 0.12;
      lalu.push(new Lalu({
        dari, ke, mulai: (i + r() * 0.7) / n, sisi, geser: geser[0] + r() * (geser[1] - geser[0]), jenis: tuntun ? "tuntun" : "orang", rupa: Math.floor(r() * (tuntun ? 2 : 8)),
        laju: (tuntun ? 0.7 : 1 + r() * 0.5) * (r() < 0.6 || tuntun ? 1 : -1), bingkai: tuntun ? 2 : 4.4
      }));
    }
  };
  // Trotoarnya putus di underpass dan sebelum flyover, jadi pejalan kakinya dibagi per potongan.
  const { bagian } = rupa();
  const potongan = naikFlyover() ? bagian.map(({ from, to }) => [Math.max(6, from), to]) : [[6, bagian[bagian.length - 1].to]];
  for (const [dari, ke] of potongan) {
    for (const sisi of [-1, 1] as const) {
      const tepi = sisi < 0 && sepeda !== null && dari > sepeda.from - 20;
      jalan(dari, ke, Math.round((ke - dari) / 11.5), sisi, tepi ? [1.7, 2.3] : [0.4, 1.2]);
    }
  }
  if (sepeda) for (let i = 0; i < 15; i++) lalu.push(new Lalu({ dari: sepeda.from, ke: sepeda.to, laju: 3.4 + r() * 0.8, mulai: (i + r() * 0.6) / 15, sisi: -1, geser: 0.75, jenis: "sepeda", rupa: i % 3, bingkai: 5 }));
  return { diam, lalu };
}

// ---------- Truk dari depan dan ombaknya ----------

const TITIK = 26;
const garis = Array.from({ length: TITIK }, () => ({ s: 0, d: 0, power: 0 }));

/** Truk yang melawan arah dan ombaknya, dibagi per ruas supaya urutannya benar. */
export function isiTruk(e: Suasana, tambah: Tambah): void {
  for (const t of trucksAt(e.elapsed)) tambah(t.s, (g, k) => {
    const air = waterRise(t.s, e.elapsed);
    const y = groundY(t.s, Math.min(t.d, roadEdge(t.s, 1) - 0.3));
    const sudut = wrapAngle(t.yaw - Math.PI - Math.atan2(t.x - k.x, t.z - k.z));
    const nama = `lawan:${t.n % 4}:${petak(SUDUT.truk, sudut)}`;
    bayangan(g, k, t.x, air, t.z, TRUK.halfW * 2, TRUK.halfL * 2);
    pantul(g, k, nama, t.x, y, t.z, air, sudut < 0, 0.2);
    const maju = lukis(g, k, nama, t.x, y, t.z, { balik: sudut < 0, air });
    if (!maju) return;
    // Haluan air di depan bemper.
    const depan = localToWorld(t, 0, TRUK.halfL + 0.3);
    const m = k.f / Math.max(1, k.maju(depan.x, depan.z));
    const sx = k.px(k.kanan(depan.x, depan.z), k.f / m);
    const sy = k.py(air, k.f / m);
    g.globalAlpha = 0.9;
    for (const [x, w, h] of [[-0.9, 1.9, 1], [0.9, 1.9, 1], [0, 2.4, 0.8]] as const) g.drawImage(PENDAR.buih, sx + (x - w / 2) * m, sy - h * m * (0.6 + Math.sin(e.waktu * 17 + x) * 0.06), w * m, h * m);
    g.globalCompositeOperation = "lighter";
    for (const x of [-0.92, 0.92]) {
      const p = localToWorld(t, x, TRUK.halfL);
      const mm = k.f / Math.max(1, k.maju(p.x, p.z));
      const q = k.px(k.kanan(p.x, p.z), k.f / mm);
      g.globalAlpha = 0.9;
      g.drawImage(PENDAR.putih, q - mm * 0.9, k.py(y + 0.95, k.f / mm) - mm * 0.9, mm * 1.8, mm * 1.8);
      g.globalAlpha = 0.4;
      g.drawImage(PENDAR.putih, q - mm * 0.35, k.py(air, k.f / mm) - mm * 0.2, mm * 0.7, mm * 2.6);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  });
  isiOmbak(e, tambah);
}

// ---------- Titipan, sampah, dan lubang ----------

const MELETUP = 0.24;
/** Jeda sebelum tebakan sendiri dikalahkan kabar dari server. */
const PERCAYA = 1;
const BESAR: Record<ItemKind, number> = { nasi: 1.15, obat: 1.35, kucing: 1.5, kresek: 1.45, angkut: 1 };
interface Tampil { s: number; ruas: number; tanah: number; diambil: boolean; umur: number }

export class Titipan {
  private readonly tahu = new Map<string, Tampil>();

  /** Meletup tanpa menunggu kabar berikutnya. false = sudah diambil. */
  pop(id: string): boolean {
    const t = this.tahu.get(id);
    if (!t || t.diambil) return false;
    t.diambil = true;
    t.umur = 0;
    return true;
  }
  bersih(): void {
    this.tahu.clear();
  }

  isi(items: ReadonlyMapLike<ItemView>, k: Kamera, e: Suasana, dt: number, tambah: Tambah): void {
    items.forEach((i) => {
      let t = this.tahu.get(i.id);
      if (!t) {
        const r = toRoute(i.x, i.z);
        this.tahu.set(i.id, (t = { s: r.s, ruas: ruasAt(r.s, r.d), tanah: groundY(r.s, r.d), diambil: i.taken, umur: 9 }));
      }
      if (t.diambil !== i.taken && (i.taken || t.umur > PERCAYA)) {
        t.diambil = i.taken;
        t.umur = 0;
      }
      t.umur += dt;
      if (t.diambil && (t.umur > MELETUP || i.kind === "angkut")) return;
      if (Math.hypot(i.x - k.x, i.z - k.z) > 75) return;
      const { s, tanah, umur, diambil } = t;
      tambah(s, (g, q) => {
        const air = waterRise(s, e.elapsed);
        if (i.kind === "angkut") return gerobakMenunggu(g, q, i, tanah, air, s);
        const u = Math.min(1, umur / MELETUP);
        const besar = BESAR[i.kind] * (diambil ? 1 + u * 0.7 : u < 1 ? u * (1.6 - 0.6 * u) : 1);
        const kucing = i.kind === "kucing";
        const naik = kucing ? 0 : Math.sin(e.waktu * 2.4 + s * 0.9) * 0.06;
        const y = Math.max(tanah + i.y - 0.15, air + (kucing ? 0 : 0.2)) + naik + (diambil ? u * 0.8 : 0);
        const maju = q.maju(i.x, i.z);
        if (maju < 1) return;
        const m = q.f / maju;
        const [sx, sy] = [q.px(q.kanan(i.x, i.z), maju), q.py(y + 0.2, maju)];
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = diambil ? (1 - u) * 0.9 : 0.45;
        g.drawImage(PENDAR.kuning, sx - m * 0.8, sy - m * 0.8, m * 1.6, m * 1.6);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
        lukis(g, q, i.kind, i.x, y, i.z, { besar, pekat: diambil ? 1 - u : 1 });
      }, t.ruas);
    });
  }
}

const PAPAN_ANGKUT = ITEMS.angkut.label;
function gerobakMenunggu(g: CanvasRenderingContext2D, k: Kamera, i: { x: number; z: number }, y: number, air: number, s: number): void {
  const p = localToWorld({ x: i.x, z: i.z, yaw: headingAt(s) }, 0, 0.9);
  bayangan(g, k, p.x, air, p.z, 1.4, 2.4, 0.8);
  const maju = lukis(g, k, "angkut:0", p.x, y, p.z, { air });
  if (!maju) return;
  // Tulisan di atasnya, karena gerobak kosong sendirian belum menjelaskan gunanya.
  const m = k.f / maju;
  const huruf = clamp(m * 0.3, 11, 24);
  g.font = `800 ${huruf}px "Plus Jakarta Sans Variable", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const w = g.measureText(PAPAN_ANGKUT).width + huruf;
  const [sx, sy] = [k.px(k.kanan(p.x, p.z), maju), k.py(y + 2.15, maju)];
  g.fillStyle = "#0b4a9b";
  g.beginPath();
  g.roundRect(sx - w / 2, sy - huruf * 0.85, w, huruf * 1.7, 4);
  g.fill();
  g.fillStyle = "#ffffff";
  g.fillText(PAPAN_ANGKUT, sx, sy);
}

/** Sampah hanyut. Kabar letaknya jarang, jadi geraknya dihaluskan. */
export class Sampah {
  private readonly at = new Map<string, { x: number; z: number }>();
  bersih(): void {
    this.at.clear();
  }
  isi(debris: ReadonlyMapLike<DebrisView>, k: Kamera, e: Suasana, dt: number, tambah: Tambah): void {
    const halus = 1 - Math.exp(-dt * 8);
    debris.forEach((d) => {
      let p = this.at.get(d.id);
      if (!p || Math.hypot(p.x - d.x, p.z - d.z) > 4) this.at.set(d.id, (p = { x: d.x, z: d.z }));
      p.x += (d.x - p.x) * halus;
      p.z += (d.z - p.z) * halus;
      const { x, z } = p;
      if (Math.hypot(x - k.x, z - k.z) > 70) return;
      const { s, d: geser } = toRoute(x, z);
      const y = Math.max(groundY(s, geser), waterRise(s, e.elapsed) - 0.12) + Math.sin(e.waktu * 1.8 + s) * 0.02;
      tambah(s, (g, q) => { lukis(g, q, "sampah", x, y, z, { besar: 1.2 }); });
    });
  }
}

/** Pusaran di atas lubang yang sudah terlihat. */
export function pusaran(g: CanvasRenderingContext2D, k: Kamera, h: HazardView, e: Suasana): void {
  const maju = k.maju(h.x, h.z);
  if (maju < 1.2) return;
  const { s, d } = toRoute(h.x, h.z);
  const y = Math.max(waterRise(s, e.elapsed), groundY(s, d));
  const m = k.f / maju;
  const [x, sy] = [k.px(k.kanan(h.x, h.z), maju), k.py(y, maju)];
  const pipih = clamp((k.y - y) / maju, 0.08, 0.7);
  g.save();
  g.translate(x, sy);
  g.scale(m, m * pipih);
  g.fillStyle = "rgba(24,18,15,0.75)";
  g.beginPath(); g.arc(0, 0, 0.62, 0, 7); g.fill();
  g.fillStyle = "#0e0b0a";
  g.beginPath(); g.arc(0, 0, 0.34, 0, 7); g.fill();
  g.strokeStyle = "rgba(236,226,208,0.8)";
  g.lineWidth = 0.07;
  g.lineCap = "round";
  const putar = e.waktu * 3.4;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    for (let q = 0; q <= 8; q++) {
      const a = putar + (i * Math.PI * 2) / 3 - q * 0.26;
      const r = 0.3 + q * 0.065;
      if (q) g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.stroke();
  }
  g.restore();
}

/** Percikan di sepanjang ombak dan bemper truk. */
export function percikTruk(e: Suasana, k: Kamera, efek: Efek): void {
  for (const n of wavesAt(e.elapsed)) {
    crestLine(n, e.elapsed, TITIK, garis);
    const p = garis[Math.floor(Math.random() * TITIK)];
    if (p.power < 0.2) continue;
    const at = toWorld(p.s, p.d);
    if (Math.hypot(at.x - k.x, at.z - k.z) < 55) efek.splash(at.x, waterRise(p.s, e.elapsed) + OMBAK.height * p.power, at.z, 0.5);
  }
}
