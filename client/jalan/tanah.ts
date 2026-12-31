import { BUMPS, clamp, groundY, inCanalStretch, lerp, roadEdge, S_MAX, S_MIN, SAFE_POSTS, TUNNEL, walkEdge, waterRise, baseDepth, toWorld } from "../../shared/map.ts";
import type { Kamera } from "./kamera.ts";
import { acak, LEBAR_TROTOAR, trotoar } from "./kota.ts";
import { kanvas } from "./gambar.ts";

const KOLOM = 14;
const N = S_MAX - S_MIN + 1;
const X = new Float32Array(N * 2);
const Z = new Float32Array(N * 2);
const DALAM = new Float32Array(N * (KOLOM + 1));
for (let i = 0; i < N; i++) {
  const s = S_MIN + i;
  const [l, r] = [-roadEdge(s, -1), roadEdge(s, 1)];
  const [a, b] = [toWorld(s, l), toWorld(s, r)];
  X[i * 2] = a.x; Z[i * 2] = a.z; X[i * 2 + 1] = b.x; Z[i * 2 + 1] = b.z;
  for (let c = 0; c <= KOLOM; c++) DALAM[i * (KOLOM + 1) + c] = baseDepth(s, lerp(l, r, c / KOLOM));
}

/** Warna jalan menurut dalamnya air, per 1 cm. Makin dalam makin cokelat dan gelap. */
const WARNA = (() => {
  const kunci = [[0, 0x39, 0x3a, 0x40], [0.08, 0x4d, 0x51, 0x58], [0.22, 0x63, 0x64, 0x68], [0.34, 0x4c, 0x4c, 0x50], [0.5, 0x37, 0x35, 0x39], [0.75, 0x26, 0x24, 0x28]] as const;
  return Array.from({ length: 76 }, (_, cm) => {
    const m = cm / 100;
    const i = Math.max(1, kunci.findIndex(([d]) => d >= m));
    const [a, b] = [kunci[i - 1], kunci[i]];
    const t = clamp((m - a[0]) / (b[0] - a[0]), 0, 1);
    return `rgb(${[1, 2, 3].map((k) => Math.round(lerp(a[k], b[k], t))).join(",")})`;
  });
})();
const warna = (dalam: number): string => WARNA[clamp(Math.round(dalam * 100), 0, 75)];

export const adaTrotoar = (s: number): boolean => s < 346 || (s > 542 && s < 1008);
/** Jalur sepeda: separuh trotoar kiri di Jalan Rasuna Said, geserannya dari tepi jalan. */
export const SEPEDA = { from: 552, to: 1004, dalam: 0.18, luar: 1.4 } as const;
const GARIS = (s: number): readonly number[] => (s < 346 || s > 1012 ? [0] : s < 540 ? [] : [-6.1, -2.7, 2, 5.5]);

/** Butir aspal dan riak pendek dibuat sekali. Tepi ubin menyambung saat diulang. */
function permukaan(basah: boolean): CanvasPattern {
  const [ubin, g] = kanvas(512, 512);
  const rand = acak(basah ? 371 : 145);
  const piksel = g.createImageData(512, 512);
  for (let i = 0; i < piksel.data.length; i += 4) {
    const nilai = (rand() + rand()) * 112;
    piksel.data[i] = nilai;
    piksel.data[i + 1] = nilai;
    piksel.data[i + 2] = nilai + 9;
    piksel.data[i + 3] = 255;
  }
  g.putImageData(piksel, 0, 0);
  if (basah) {
    for (let i = 0; i < 6800; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const lebar = 2 + rand() ** 3 * 24;
      g.fillStyle = rand() > 0.46 ? "#1113218c" : "#f1ebe98f";
      g.beginPath();
      g.ellipse(x, y, lebar, 0.4 + rand() * 1.3, (rand() - 0.5) * 0.24, 0, Math.PI * 2);
      g.fill();
    }
  }
  return g.createPattern(ubin, "repeat")!;
}

/** Tanah, jalan, dan airnya. Digambar dari yang terjauh. */
export class Tanah {
  private readonly q: number[] = new Array<number>(12).fill(0);
  private readonly aspal = permukaan(false);
  private readonly genangan = permukaan(true);
  private readonly proyeksi = new DOMMatrix();

  /** Jalur tepi sejajar jalan dari geseran d0 ke d1, dari s ke s + n. */
  private pita(g: CanvasRenderingContext2D, k: Kamera, s: number, n: number, d0: number, d1: number, d2: number, d3: number, y0: number, y1: number, isi: string): void {
    const { q } = this;
    const [a, b, c, d] = [toWorld(s, d0), toWorld(s, d1), toWorld(s + n, d3), toWorld(s + n, d2)];
    q[0] = a.x; q[1] = y0; q[2] = a.z; q[3] = b.x; q[4] = y1; q[5] = b.z; q[6] = c.x; q[7] = y1; q[8] = c.z; q[9] = d.x; q[10] = y0; q[11] = d.z;
    if (!k.bidang(g, q)) return;
    g.fillStyle = isi;
    g.fill();
  }

  /** `dari` ke `ke` boleh naik atau turun: yang pertama digambar lebih dulu. */
  lukis(g: CanvasRenderingContext2D, k: Kamera, pusat: number, elapsed: number, depan: boolean, belakang: boolean): void {
    const jalan = (jauh: number, arah: 1 | -1): void => {
      let s = Math.floor(pusat) + arah * jauh;
      while (jauh > 0) {
        const n = jauh > 64 ? 4 : jauh > 26 ? 2 : 1;
        // Petak selalu mulai di kelipatannya, supaya tidak bergetar saat kamera maju.
        const awal = arah > 0 ? Math.floor((s - n) / n) * n : Math.ceil(s / n) * n;
        this.petak(g, k, awal, n, elapsed, jauh);
        const maju = arah > 0 ? s - awal : awal + n - s;
        s -= arah * Math.max(1, maju);
        jauh -= Math.max(1, maju);
      }
    };
    if (belakang) jalan(depan ? 60 : 130, -1);
    if (depan) jalan(132, 1);
    this.petak(g, k, Math.floor(pusat), 1, elapsed, 0);
    this.petak(g, k, Math.floor(pusat) - 1, 1, elapsed, 0);
  }

  private petak(g: CanvasRenderingContext2D, k: Kamera, s0: number, n: number, elapsed: number, jauh: number): void {
    const s = clamp(s0, S_MIN, S_MAX - n - 1);
    if (s !== s0) return;
    const i = s - S_MIN;
    const j = i + n;
    const air = waterRise(s, elapsed);
    const [eL, eR] = [roadEdge(s, -1), roadEdge(s, 1)];
    const [fL, fR] = [roadEdge(s + n, -1), roadEdge(s + n, 1)];
    const terowong = s > TUNNEL.from - 4 && s < TUNNEL.to;

    if (!terowong) {
      const y = trotoar(s) - 0.02;
      const lahan = (Math.floor(s / 4) & 1) ? "#434339" : "#46453b";
      this.pita(g, k, s, n, -eL - 0.4, -eL - 70, -fL - 0.4, -fL - 70, y, y, lahan);
      this.pita(g, k, s, n, walkEdge(s, 1) + 0.4, eR + 70, walkEdge(s + n, 1) + 0.4, fR + 70, y, y, lahan);
    }

    // Badan jalan: warnanya berubah melintang. Yang dekat dibagi lagi memanjang supaya tidak terlihat berpita.
    const di = i * (KOLOM + 1);
    const dj = j * (KOLOM + 1);
    const tengah = Math.min(DALAM[di + KOLOM / 2], DALAM[di + 2], DALAM[di + KOLOM - 2]);
    const jauhnya = Math.min(DALAM[dj + KOLOM / 2], DALAM[dj + 2], DALAM[dj + KOLOM - 2]);
    const y0 = Math.max(air, -tengah);
    const y1 = Math.max(air, -jauhnya);
    const { q } = this;
    const iris = jauh < 9 ? 5 : jauh < 18 ? 3 : 1;
    for (let u = iris - 1; u >= 0; u--) {
      const [a, b] = [u / iris, (u + 1) / iris];
      const t = (a + b) / 2;
      q[0] = lerp(X[i * 2], X[j * 2], a); q[2] = lerp(Z[i * 2], Z[j * 2], a); q[3] = lerp(X[i * 2 + 1], X[j * 2 + 1], a); q[5] = lerp(Z[i * 2 + 1], Z[j * 2 + 1], a);
      q[6] = lerp(X[i * 2 + 1], X[j * 2 + 1], b); q[8] = lerp(Z[i * 2 + 1], Z[j * 2 + 1], b); q[9] = lerp(X[i * 2], X[j * 2], b); q[11] = lerp(Z[i * 2], Z[j * 2], b);
      q[1] = q[4] = lerp(y0, y1, a);
      q[7] = q[10] = lerp(y0, y1, b);
      if (!k.bidang(g, q)) continue;
      const [ma, mb] = [k.maju(q[0], q[2]), k.maju(q[3], q[5])];
      if (ma > 0.4 && mb > 0.4) {
        const isi = g.createLinearGradient(k.px(k.kanan(q[0], q[2]), ma), k.py(q[1], ma), k.px(k.kanan(q[3], q[5]), mb), k.py(q[1], mb));
        for (let c = 0; c <= KOLOM; c++) isi.addColorStop(c / KOLOM, warna(lerp(DALAM[di + c], DALAM[dj + c], t) + air));
        g.fillStyle = isi;
      } else g.fillStyle = warna(lerp(DALAM[di + KOLOM / 2], DALAM[dj + KOLOM / 2], t) + air);
      g.fill();
      // Celah sehalus rambut di antara dua petak ditutup dengan warna yang sama.
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 0.8;
      g.stroke();
      // Pusat setiap irisan mengikuti jarak di jalan agar tekstur ikut bergerak saat melaju.
      const jarak = (ma + mb) / 2;
      if (jarak > 0.8 && jarak < 24) {
        const pola = air > -tengah ? this.genangan : this.aspal;
        const p = this.proyeksi;
        const skala = k.f / jarak;
        const kanan = (k.kanan(q[0], q[2]) + k.kanan(q[3], q[5])) / 2;
        const y = k.py((q[1] + q[7]) / 2, jarak);
        p.a = skala / 128;
        p.d = -(y - k.hy) / jarak / 128;
        p.e = k.cx + kanan * skala;
        p.f = y - ((s + n * t) % 4) * 128 * p.d;
        pola.setTransform(p);
        g.fillStyle = pola;
        g.globalAlpha = 0.21 * Math.min(1, (24 - jarak) / 15);
        g.fill();
        g.globalAlpha = 1;
      }
    }

    if (inCanalStretch(s)) this.pita(g, k, s, n, eR, eR + 2.6, fR, fR + 2.6, air, air, (Math.floor(s / 2) & 1) ? "#33291f" : "#352b21");
    for (const p of SAFE_POSTS) {
      if (p.side === 0 || s < p.from + 1 || s >= p.to - 1 || 0.12 < air) continue;
      const tepi = roadEdge(s, p.side) * p.side;
      const dalam = tepi - p.side * (p.extra + 0.6);
      this.pita(g, k, s, n, dalam, tepi, dalam, tepi, 0.12, 0.12, (Math.floor(s / 2) & 1) ? "#74716c" : "#77746f");
      this.pita(g, k, s, n, dalam, dalam, dalam, dalam, air, 0.12, (s & 1) ? "#e8e4d8" : "#2b2c30");
    }

    if (jauh < 75) for (const d of GARIS(s)) {
      const u = ((s % 8) + 8) % 8;
      if (u >= 4) continue;
      const basah = baseDepth(s, d) + air;
      const pekat = clamp(0.92 - Math.max(0, basah) * 2.3, 0, 0.92);
      if (pekat < 0.06) continue;
      const panjang = Math.min(n, 3.4 - u);
      if (panjang <= 0) continue;
      const y = Math.max(air, -baseDepth(s, d)) + 0.01;
      const z = Math.max(air, -baseDepth(s + n, d)) + 0.01;
      this.pita(g, k, s, panjang, d - 0.08, d + 0.08, d - 0.08, d + 0.08, (y + z) / 2, (y + z) / 2, `rgba(233,230,218,${pekat.toFixed(2)})`);
    }

    if (!adaTrotoar(s)) return;
    const y = trotoar(s);
    for (const sisi of [-1, 1] as const) {
      const a = walkEdge(s, sisi) * sisi;
      const b = walkEdge(s + n, sisi) * sisi;
      this.pita(g, k, s, n, a, a + sisi * LEBAR_TROTOAR, b, b + sisi * LEBAR_TROTOAR, y, y, (Math.floor(s / 2) & 1) ? "#7a746d" : "#767069");
      if (jauh < 20) {
        this.pita(g, k, s, 0.018, a, a + sisi * LEBAR_TROTOAR, a, a + sisi * LEBAR_TROTOAR, y, y, "#524f4b");
        for (const jarak of [0.18, 0.98, 1.78]) {
          const kiri = a + sisi * jarak;
          const kanan = b + sisi * jarak;
          this.pita(g, k, s, n, kiri, kiri + 0.016, kanan, kanan + 0.016, y, y, "#524f4b");
        }
      }
      if (sisi < 0 && s >= SEPEDA.from && s < SEPEDA.to) {
        this.pita(g, k, s, n, a - SEPEDA.dalam, a - SEPEDA.luar, b - SEPEDA.dalam, b - SEPEDA.luar, y + 0.005, y + 0.005, "#3d7d63");
        if (jauh < 60) this.pita(g, k, s, n, a - SEPEDA.luar, a - SEPEDA.luar - 0.1, b - SEPEDA.luar, b - SEPEDA.luar - 0.1, y + 0.01, y + 0.01, "#dcd8cc");
      }
      this.pita(g, k, s, n, a, a, b, b, Math.min(y, Math.max(air, -tengah)), y, jauh > 45 ? "#8d8a85" : (Math.floor(s / n) & 1) ? "#e2dfd6" : "#27292e");
    }
  }

  /** Polisi tidur di atas air. */
  gundukan(g: CanvasRenderingContext2D, k: Kamera, pusat: number, elapsed: number): void {
    for (const s of BUMPS) {
      if (s < pusat || s > pusat + 60) continue;
      const w = roadEdge(s, 1) - 0.2;
      const y = Math.max(groundY(s, 0) + 0.1, waterRise(s, elapsed) + 0.01);
      for (let d = -w, i = 0; d < w; d += w / 6, i++) this.pita(g, k, s - 0.25, 0.5, d, d + w / 6, d, d + w / 6, y, y, i & 1 ? "#d9b23c" : "#2b2c30");
    }
  }
}
