import { acak } from "./kota.ts";
import { gambarTepi, kanvas } from "./gambar.ts";
import type { Kamera } from "./kamera.ts";

/** Warna kabut di garis cakrawala. Semua yang jauh memudar ke warna ini. */
export const KABUT = "139,132,146";
const LEBAR = 2048;
const TINGGI = 300;

/** Gedung-gedung di kejauhan. Siluetnya karangan. */
function kota(): HTMLCanvasElement {
  const [c, g] = kanvas(LEBAR, TINGGI);
  const r = acak(12);
  const kaca = gambarTepi(6);
  for (const [warna, dasar, tinggi, pekat] of [["#938699", 70, 115, 0.22], ["#706d80", 40, 162, 0.54]] as const) {
    for (let x = -20; x < LEBAR;) {
      const w = 22 + r() * 58;
      const h = dasar + r() ** 2 * tinggi;
      g.fillStyle = warna;
      g.fillRect(x, TINGGI - h, w, h);
      if (r() < 0.3) g.fillRect(x + w * 0.45, TINGGI - h - 22, 3, 22);
      g.globalAlpha = pekat;
      for (let y = TINGGI - h; y < TINGGI; y += w) g.drawImage(kaca, x, y, w, w);
      g.fillStyle = "#252736";
      g.fillRect(x, TINGGI - h, w * 0.23, h);
      g.globalAlpha = 1;
      x += w + r() * 16;
    }
  }
  const kabut = g.createLinearGradient(0, 100, 0, TINGGI);
  kabut.addColorStop(0, "rgba(186,157,152,0)");
  kabut.addColorStop(1, "rgba(220,172,153,0.58)");
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = kabut;
  g.fillRect(0, 0, LEBAR, TINGGI);
  return c;
}

function awan(): HTMLCanvasElement {
  const [c, g] = kanvas(1024, 256);
  const r = acak(4);
  for (let i = 0; i < 70; i++) {
    const [x, y, l] = [r() * 1024, 20 + r() * 200, 60 + r() * 150];
    const gelap = r() < 0.7;
    for (const ox of [-1024, 0, 1024]) {
      const q = g.createRadialGradient(0, 0, 0, 0, 0, l);
      q.addColorStop(0, gelap ? "rgba(38,42,60,0.3)" : "rgba(214,160,140,0.16)");
      q.addColorStop(1, "rgba(38,42,60,0)");
      g.setTransform(1, 0, 0, 0.34, x + ox, y);
      g.fillStyle = q;
      g.fillRect(-l, -l, l * 2, l * 2);
    }
  }
  return c;
}

export class Langit {
  private readonly kota = kota();
  private readonly awan = awan();
  private dasar: { h: number; isi: CanvasGradient } | null = null;

  lukis(g: CanvasRenderingContext2D, k: Kamera): void {
    if (this.dasar?.h !== k.hy) {
      const isi = g.createLinearGradient(0, 0, 0, k.hy);
      for (const [t, c] of [[0, "#363d54"], [0.42, "#817381"], [0.75, "#d69e89"], [1, "#e6b694"]] as const) isi.addColorStop(t, c);
      this.dasar = { h: k.hy, isi };
    }
    g.fillStyle = this.dasar.isi;
    g.fillRect(0, 0, k.w, k.hy + 2);
    // Satu putaran penuh kamera = dua kali lebar gambar, jadi sambungannya tidak terlihat.
    const geser = (k.yaw / (Math.PI * 2)) * 2;
    const ubin = (gambar: HTMLCanvasElement, w: number, y: number, h: number): void => {
      for (let x = (((geser * w) % w) + w) % w - w; x < k.w; x += w) g.drawImage(gambar, x, y, w, h);
    };
    ubin(this.awan, k.f * 3, 0, k.hy);
    const w = k.f * Math.PI;
    const h = (w * TINGGI) / LEBAR;
    ubin(this.kota, w, k.hy - h * 0.94, h);
  }
}
