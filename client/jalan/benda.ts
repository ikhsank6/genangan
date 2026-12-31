import { headingAt, toWorld } from "../../shared/map.ts";
import { kanvas, PENDAR, papanNama, type Papan, type Tulisan } from "./gambar.ts";
import type { Kamera } from "./kamera.ts";

interface Bidang {
  p: readonly number[];
  warna: string;
  cetak?: HTMLCanvasElement;
  /** Arah hadapnya. Yang membelakangi kamera tidak digambar. */
  n?: readonly [number, number, number];
  /** Detail kecil: hanya digambar sedekat ini, meter. */
  sampai: number;
}
interface Tiang { x: number; z: number; y0: number; y1: number; tebal: number; warna: string }
interface Kabel { a: readonly [number, number, number]; b: readonly [number, number, number]; lendut: number }
interface Gambar { x: number; y: number; z: number; lebar: number; tinggi: number; gambar: HTMLCanvasElement; balik: boolean }
interface Cahaya { x: number; y: number; z: number; besar: number; warna: keyof typeof PENDAR }

const teduh = (hex: string, k: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
};
export const JAUH = 130;

// Tekstur jauh diperkecil sekali supaya detail jendela tidak berkedip saat melaju.
const ukuran = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function kecil(c: HTMLCanvasElement): HTMLCanvasElement {
  const ada = ukuran.get(c);
  if (ada) return ada;
  const [hasil, g] = kanvas(c.width >> 1, c.height >> 1);
  g.drawImage(c, 0, 0, hasil.width, hasil.height);
  ukuran.set(c, hasil);
  return hasil;
}

/** Irisan vertikal mengikuti perspektif tembok. Jarak dihitung dari kedua ujung yang tampak. */
function tempel(g: CanvasRenderingContext2D, k: Kamera, p: readonly number[], gambar: HTMLCanvasElement): void {
  const z0 = k.maju(p[0], p[2]);
  const z1 = k.maju(p[3], p[5]);
  if (Math.max(z0, z1) < 0.5) return;
  const a = z0 < 0.5 ? (0.5 - z0) / (z1 - z0) : 0;
  const b = z1 < 0.5 ? (0.5 - z0) / (z1 - z0) : 1;
  const xa = k.kanan(p[0], p[2]);
  const xb = k.kanan(p[3], p[5]);
  const kiri = k.px(xa + (xb - xa) * a, Math.max(0.5, z0));
  const kanan = k.px(xa + (xb - xa) * b, Math.max(0.5, z1));
  if (kanan - kiri < 1 || kiri >= k.w || kanan <= 0) return;
  const inv0 = 1 / Math.max(0.5, z0);
  const inv1 = 1 / Math.max(0.5, z1);
  const tinggi = (p[7] - p[1]) * k.f;
  const lebar = kanan - kiri;
  while (gambar.width > 64 && gambar.width > lebar * 2.2 && gambar.height > tinggi * Math.max(inv0, inv1) * 1.6) gambar = kecil(gambar);
  const selisih = tinggi * Math.abs(inv0 - inv1);
  const langkah = selisih < 1 ? lebar : Math.max(1, Math.min(8, 1.8 * lebar / selisih));
  for (let x = Math.max(0, kiri); x < Math.min(kanan, k.w); x += langkah) {
    const ujung = Math.min(x + langkah, kanan);
    const u = (x - kiri) / (kanan - kiri);
    const v = (ujung - kiri) / (kanan - kiri);
    const awal = inv0 + (inv1 - inv0) * u;
    const akhir = inv0 + (inv1 - inv0) * v;
    const s0 = (a + (b - a) * u * inv1 / awal) * gambar.width;
    const s1 = (a + (b - a) * v * inv1 / akhir) * gambar.width;
    const m = k.f * (awal + akhir) / 2;
    g.drawImage(gambar, s0, 0, s1 - s0, gambar.height, x, k.hy + (k.y - p[7]) * m, ujung - x + 0.35, (p[7] - p[1]) * m);
  }
}

/** Satu bangunan atau perabot jalan. Semua titiknya dihitung sekali di awal, dan digambar dalam urutan ditambahkan. */
export class Benda {
  private readonly bidang: Bidang[] = [];
  private readonly tiang: Tiang[] = [];
  private readonly kabel: Kabel[] = [];
  private readonly gambar: Gambar[] = [];
  private readonly cahaya: Cahaya[] = [];
  /** `s` menentukan urutan: yang lebih jauh di rute digambar lebih dulu. `ruas` = jalan tempatnya, −1 = deretan di antara dua jalan. */
  constructor(readonly s: number, readonly ruas = 0) {}
  /** Bangunan tetap tampak menjulang dari jalan sebelah. */
  gedung = false;
  /** Urutan gambarnya pada bingkai ini. */
  urut = 0;

  /** Foto fasad atau baliho. Titik pertama adalah sisi kiri gambar dilihat dari jalan. */
  cetak(gambar: HTMLCanvasElement, s0: number, d0: number, s1: number, d1: number, bawah: number, atas: number): this {
    const a = toWorld(s0, d0);
    const b = toWorld(s1, d1);
    this.bidang.push({ p: [a.x, bawah, a.z, b.x, bawah, b.z, b.x, atas, b.z, a.x, atas, a.z], warna: "", sampai: JAUH, cetak: gambar });
    return this;
  }

  /** Bidang tegak sepanjang jalan dari s0 ke s1 pada geseran d. `hadap` −1 = menghadap ke kiri. */
  dinding(s0: number, s1: number, d: number, y0: number, y1: number, warna: string, hadap: -1 | 1 | 0 = 0, sampai = JAUH, d1 = d): this {
    const a = toWorld(s0, d);
    const b = toWorld(s1, d1);
    const h = headingAt((s0 + s1) / 2);
    this.bidang.push({ p: [a.x, y0, a.z, b.x, y0, b.z, b.x, y1, b.z, a.x, y1, a.z], warna, sampai, n: hadap ? [-Math.cos(h) * hadap, 0, Math.sin(h) * hadap] : undefined });
    return this;
  }
  /** Bidang tegak melintang jalan di `s`, menghadap yang datang. */
  muka(s: number, d0: number, d1: number, y0: number, y1: number, warna: string, sampai = JAUH): this {
    const a = toWorld(s, d0);
    const b = toWorld(s, d1);
    this.bidang.push({ p: [a.x, y0, a.z, b.x, y0, b.z, b.x, y1, b.z, a.x, y1, a.z], warna, sampai });
    return this;
  }
  /** Bidang bebas dari titik [s, d, y]. */
  bentuk(titik: readonly (readonly [number, number, number])[], warna: string, sampai = JAUH): this {
    this.bidang.push({ p: titik.flatMap(([s, d, y]) => { const q = toWorld(s, d); return [q.x, y, q.z]; }), warna, sampai });
    return this;
  }
  /** Balok: `panjang` searah jalan, `lebar` melintang. */
  balok(s: number, d: number, panjang: number, lebar: number, y0: number, y1: number, warna: string, putar = 0, sampai = JAUH): this {
    const c = toWorld(s, d);
    const h = headingAt(s) + putar;
    const [sin, cos] = [Math.sin(h), Math.cos(h)];
    const [l, w] = [panjang / 2, lebar / 2];
    const at = (x: number, z: number): [number, number] => [c.x + cos * x + sin * z, c.z - sin * x + cos * z];
    const sisi = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, k: number): void => {
      const [a, b] = [at(ax, az), at(bx, bz)];
      this.bidang.push({ p: [a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]], warna: teduh(warna, k), sampai, n: [cos * nx + sin * nz, 0, -sin * nx + cos * nz] });
    };
    sisi(-w, l, w, l, 0, 1, 0.7);
    sisi(w, l, w, -l, 1, 0, 0.86);
    sisi(-w, l, -w, -l, -1, 0, 0.86);
    sisi(-w, -l, w, -l, 0, -1, 1);
    const atap = [at(-w, -l), at(w, -l), at(w, l), at(-w, l)];
    this.bidang.push({ p: atap.flatMap(([x, z]) => [x, y1, z]), warna: teduh(warna, 1.14), sampai, n: [0, 1, 0] });
    this.bidang.push({ p: atap.flatMap(([x, z]) => [x, y0, z]), warna: teduh(warna, 0.5), sampai, n: [0, -1, 0] });
    return this;
  }
  tegak(s: number, d: number, y0: number, y1: number, tebal: number, warna: string): this {
    this.tiang.push({ ...toWorld(s, d), y0, y1, tebal, warna });
    return this;
  }
  bentang(a: readonly [number, number, number], b: readonly [number, number, number], lendut: number): this {
    const [p, q] = [toWorld(a[0], a[1]), toWorld(b[0], b[1])];
    this.kabel.push({ a: [p.x, a[2], p.z], b: [q.x, b[2], q.z], lendut });
    return this;
  }
  nama(id: Papan | Tulisan, s: number, d: number, y: number, lebar: number): this {
    return this.cetak(papanNama(id), s, d - lebar / 2, s, d + lebar / 2, y - lebar / 8, y + lebar / 8);
  }
  papan(gambar: HTMLCanvasElement, s: number, d: number, y: number, lebar: number, balik = false): this {
    this.gambar.push({ ...toWorld(s, d), y, lebar, tinggi: (lebar * gambar.height) / gambar.width, gambar, balik });
    return this;
  }
  sinar(s: number, d: number, y: number, besar: number, warna: keyof typeof PENDAR): this {
    this.cahaya.push({ ...toWorld(s, d), y, besar, warna });
    return this;
  }

  /** Pantulan lampunya di jalan basah, digambar sebelum benda apa pun. */
  pantulan(g: CanvasRenderingContext2D, k: Kamera, air: number): void {
    if (!this.cahaya.length) return;
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 0.34;
    for (const c of this.cahaya) {
      const maju = k.maju(c.x, c.z);
      if (maju < 2) continue;
      const m = k.f / maju;
      const w = Math.min(1.6, c.besar * 0.3) * m;
      g.drawImage(PENDAR[c.warna], k.px(k.kanan(c.x, c.z), maju) - w / 2, k.py(air, maju) - w * 0.3, w, Math.min(3.4, c.besar * 0.7) * m);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  lukis(g: CanvasRenderingContext2D, k: Kamera, jarak: number): void {
    for (const b of this.bidang) {
      if (jarak > b.sampai) continue;
      const { p, n } = b;
      if (b.cetak) {
        tempel(g, k, p, b.cetak);
        continue;
      }
      if (n && (k.x - p[0]) * n[0] + (k.y - p[1]) * n[1] + (k.z - p[2]) * n[2] <= 0) continue;
      if (!k.bidang(g, p)) continue;
      g.fillStyle = b.warna;
      g.fill();
    }
    for (const t of this.tiang) {
      const maju = k.maju(t.x, t.z);
      if (maju < 0.8) continue;
      const w = Math.max(1, (k.f * t.tebal) / maju);
      const y1 = k.py(t.y1, maju);
      g.fillStyle = t.warna;
      g.fillRect(k.px(k.kanan(t.x, t.z), maju) - w / 2, y1, w, k.py(t.y0, maju) - y1);
    }
    if (this.kabel.length && jarak < 70) {
      g.strokeStyle = "#1d2027";
      g.lineWidth = Math.max(0.8, k.w / 1100);
      g.beginPath();
      for (const { a, b, lendut } of this.kabel) {
        let mulai = true;
        for (let i = 0; i <= 5; i++) {
          const t = i / 5;
          const [x, z] = [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t];
          const maju = k.maju(x, z);
          if (maju < 1) { mulai = true; continue; }
          const [sx, sy] = [k.px(k.kanan(x, z), maju), k.py(a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * lendut, maju)];
          if (mulai) g.moveTo(sx, sy);
          else g.lineTo(sx, sy);
          mulai = false;
        }
      }
      g.stroke();
    }
    for (const q of this.gambar) {
      const maju = k.maju(q.x, q.z);
      if (maju < 1) continue;
      const m = k.f / maju;
      const sx = k.px(k.kanan(q.x, q.z), maju);
      if (sx + q.lebar * m < 0 || sx - q.lebar * m > k.w) continue;
      const sy = k.py(q.y + q.tinggi, maju);
      if (!q.balik) g.drawImage(q.gambar, sx - (q.lebar * m) / 2, sy, q.lebar * m, q.tinggi * m);
      else {
        g.save();
        g.translate(sx, sy);
        g.scale(-1, 1);
        g.drawImage(q.gambar, (-q.lebar * m) / 2, 0, q.lebar * m, q.tinggi * m);
        g.restore();
      }
    }
    if (!this.cahaya.length) return;
    g.globalCompositeOperation = "lighter";
    for (const c of this.cahaya) {
      const maju = k.maju(c.x, c.z);
      if (maju < 1) continue;
      const r = (k.f * c.besar) / maju;
      // Lampu yang dekat memenuhi layar, jadi dibuat lebih redup supaya tidak menyilaukan.
      g.globalAlpha = Math.min(1, (k.h * 0.22) / r);
      g.drawImage(PENDAR[c.warna], k.px(k.kanan(c.x, c.z), maju) - r / 2, k.py(c.y, maju) - r / 2, r, r);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }
}
