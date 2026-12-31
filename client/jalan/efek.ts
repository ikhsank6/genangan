import { asCabang, baseDepth, CABANG, clamp, groundY, lebarCabang, roadEdge, tahanDiJalan, toRoute, toWorld, waterRise } from "../../shared/map.ts";
import { PENDAR } from "./gambar.ts";
import type { Kamera } from "./kamera.ts";
import { acak } from "./kota.ts";

interface Butir { x: number; y: number; z: number; vx: number; vy: number; vz: number; umur: number; lama: number; besar: number; jenis: "air" | "asap" | "uap" }

const BUTIR = 160;
const RINTIK = 46;
/** Panjang jejak tetes air, detik ke belakang. */
const EKOR = 0.045;
const GARIS_HUJAN = 210;
/** Jarak antarbaris riak, meter. */
const BARIS = 1.05;
/** Hujan terlihat jatuh setinggi ini di layar per detik. */
const LAJU = 2.6;

/** Percikan, asap, rintik di air, dan hujan. */
export class Efek {
  private readonly butir: Butir[] = Array.from({ length: BUTIR }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, umur: 1, lama: 0, besar: 0, jenis: "air" }));
  private berikut = 0;
  private readonly hujan: { x: number; y: number; panjang: number }[] = [];
  private readonly rintik: { x: number; z: number; mulai: number }[] = [];

  constructor() {
    const r = acak(9);
    for (let i = 0; i < GARIS_HUJAN; i++) this.hujan.push({ x: r(), y: r(), panjang: 0.5 + r() });
    for (let i = 0; i < RINTIK; i++) this.rintik.push({ x: r() * 24, z: r() * 24, mulai: r() });
  }

  private pakai(): Butir {
    this.berikut = (this.berikut + 1) % BUTIR;
    return this.butir[this.berikut];
  }
  splash(x: number, y: number, z: number, kuat: number): void {
    for (let i = 0, n = 1 + Math.round(kuat * 5); i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.5 + Math.random()) * kuat;
      Object.assign(this.pakai(), { x, y, z, vx: Math.cos(a) * v * 1.5, vy: 1.4 + v * 2.4 * Math.random(), vz: Math.sin(a) * v * 1.5, umur: 0, lama: 0.35 + kuat * 0.35, besar: 0.03 + Math.random() * 0.05 * (0.5 + kuat), jenis: "air" });
    }
  }
  smoke(x: number, y: number, z: number, warna: "hitam" | "putih"): void {
    Object.assign(this.pakai(), { x, y, z, vx: (Math.random() - 0.5) * 0.3, vy: 0.75, vz: (Math.random() - 0.5) * 0.3, umur: 0, lama: 1.8, besar: 0.55, jenis: warna === "hitam" ? "asap" : "uap" });
  }
  bersih(): void {
    for (const b of this.butir) b.umur = b.lama;
  }

  maju(dt: number): void {
    for (const b of this.butir) {
      if (b.umur >= b.lama) continue;
      b.umur += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.jenis === "air") b.vy -= 9 * dt;
    }
  }

  lukisButir(g: CanvasRenderingContext2D, k: Kamera): void {
    g.strokeStyle = "#e9e1d6";
    g.lineCap = "round";
    for (const b of this.butir) {
      if (b.umur >= b.lama) continue;
      const maju = k.maju(b.x, b.z);
      if (maju < 0.7) continue;
      const t = b.umur / b.lama;
      if (b.jenis === "air") {
        // Tetes air memanjang searah terbangnya, bukan titik cahaya.
        const m = k.f / maju;
        const [x, y] = [k.px(k.kanan(b.x, b.z), maju), k.py(b.y, maju)];
        const [ex, ey] = [b.x - b.vx * EKOR, b.z - b.vz * EKOR];
        const jauh = k.maju(ex, ey);
        if (jauh < 0.7) continue;
        g.globalAlpha = (1 - t * t) * 0.62;
        g.lineWidth = Math.max(1, b.besar * m * 0.32);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(k.px(k.kanan(ex, ey), jauh), k.py(b.y - b.vy * EKOR, jauh));
        g.stroke();
        continue;
      }
      const r = (k.f * b.besar * (1 + t * 2)) / maju;
      g.globalAlpha = (1 - t) * 0.8;
      g.drawImage(PENDAR[b.jenis === "asap" ? "asap" : "uap"], k.px(k.kanan(b.x, b.z), maju) - r, k.py(b.y, maju) - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }

  /** Riak panjang di permukaan air: garis terang dan gelap yang bergoyang pelan. Makin dalam makin rapat, dan tidak ada di jalan kering. */
  lukisRiak(g: CanvasRenderingContext2D, k: Kamera, pusat: number, ruas: number, waktu: number, elapsed: number): void {
    const c = CABANG[ruas - 1];
    const dari = Math.ceil((pusat - 2) / BARIS);
    for (const [ganjil, warna] of [[0, "rgba(226,214,206,0.3)"], [1, "rgba(28,24,30,0.3)"]] as const) {
      g.strokeStyle = warna;
      g.lineWidth = Math.max(1, k.h / 560);
      g.beginPath();
      for (let b = dari; b < dari + 46; b++) {
        const s = b * BARIS;
        const gang = c && s > c.from && s < c.to;
        const [l, r] = gang ? [asCabang(c, s) - lebarCabang(c, s), asCabang(c, s) + lebarCabang(c, s)] : [-roadEdge(s, -1), roadEdge(s, 1)];
        const air = waterRise(s, elapsed);
        for (let i = ganjil; i < 9; i += 2) {
          const n = Math.abs(Math.sin(b * 12.9898 + i * 78.233) * 43758.5453) % 1;
          const d = l + ((i + n) / 9) * (r - l) + Math.sin(waktu * 0.7 + n * 20) * 0.25;
          if (baseDepth(s, d) + air < 0.1 + n * 0.14) continue;
          const p = toWorld(s + n * BARIS, d);
          const maju = k.maju(p.x, p.z);
          if (maju < 2.2 || maju > 46) continue;
          const m = k.f / maju;
          const [x, y] = [k.px(k.kanan(p.x, p.z), maju), k.py(air, maju)];
          const w = m * (0.22 + n * 0.5) * (0.75 + 0.25 * Math.sin(waktu * 1.9 + n * 40));
          g.moveTo(x - w, y);
          g.quadraticCurveTo(x, y - m * 0.045 * (n < 0.5 ? 1 : -1), x + w, y);
        }
      }
      g.stroke();
    }
  }

  /** Lingkaran kecil tempat rintik jatuh. Letaknya tetap di jalan, tidak ikut kamera. */
  lukisRintik(g: CanvasRenderingContext2D, k: Kamera, waktu: number, elapsed: number): void {
    g.strokeStyle = "#e6e0d4";
    g.lineWidth = Math.max(1, k.w / 1100);
    const cx = k.x + Math.sin(k.yaw) * 9;
    const cz = k.z + Math.cos(k.yaw) * 9;
    for (const r of this.rintik) {
      const fase = waktu * 1.5 + r.mulai;
      const n = Math.floor(fase);
      const t = fase - n;
      const x = cx + ((((r.x + n * 7.3 - cx) % 24) + 24) % 24) - 12;
      const z = cz + ((((r.z + n * 4.1 - cz) % 24) + 24) % 24) - 12;
      const maju = k.maju(x, z);
      if (maju < 2.5) continue;
      const { s, d } = toRoute(x, z);
      const air = waterRise(s, elapsed);
      if (tahanDiJalan(s, d, 0) !== d || groundY(s, d) > air) continue;
      const lebar = (k.f * (0.05 + t * 0.2)) / maju;
      g.globalAlpha = (1 - t) * 0.5;
      g.beginPath();
      g.ellipse(k.px(k.kanan(x, z), maju), k.py(air, maju), lebar, (lebar * (k.y - air)) / maju, 0, 0, 7);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  lukisHujan(g: CanvasRenderingContext2D, k: Kamera, waktu: number, lebat: number): void {
    if (lebat <= 0.02) return;
    const n = Math.round(GARIS_HUJAN * clamp(lebat, 0, 1) * clamp(k.w / 1100, 0.45, 1));
    for (const [lapis, laju, tebal, pekat] of [[0, 1, 0.8, 0.2], [1, 1.5, 1.4, 0.26]] as const) {
      g.strokeStyle = `rgba(222,226,236,${pekat})`;
      g.lineWidth = tebal * Math.max(1, k.h / 800);
      g.beginPath();
      for (let i = lapis; i < n; i += 2) {
        const r = this.hujan[i];
        const p = r.panjang * k.h * (lapis ? 0.075 : 0.045);
        const y = ((r.y + waktu * LAJU * laju * 0.8) % 1.1) * k.h - p;
        const x = ((r.x + y / k.h * 0.07) % 1) * k.w;
        g.moveTo(x, y);
        g.lineTo(x + p * 0.1, y + p);
      }
      g.stroke();
    }
  }
}
