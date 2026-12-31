import { OMBAK } from "../../shared/config.ts";
import { clamp, toWorld, waterRise } from "../../shared/map.ts";
import { crestLine, wavesAt } from "../../shared/ombak.ts";
import { kanvas } from "./gambar.ts";
import type { Isi, Suasana } from "./isi.ts";
import type { Kamera } from "./kamera.ts";
import { acak } from "./kota.ts";

const TITIK = 61;
const RUAS = 5;
const garis = Array.from({ length: TITIK }, () => ({ s: 0, d: 0, power: 0 }));
type Titik = (typeof garis)[number];

/** Arah hadap ombaknya: tegak lurus punggungnya, ke kiri dan ke arah pemain. */
const HADAP = 1 / Math.hypot(1, OMBAK.spread);
const [KE_S, KE_D] = [-OMBAK.spread * HADAP, -HADAP];
/** Irisan gelombang dari kaki belakang ke kaki depan: jarak dari puncak dalam meter, dan tingginya 0..1. Depannya curam, belakangnya landai. */
const IRISAN = [[-3.1, 0], [-1.9, 0.2], [-1, 0.56], [-0.35, 0.92], [0.05, 1], [0.36, 0.7], [0.7, 0.28], [1.05, 0.08], [1.7, 0]] as const;
const PUNCAK = 4;
/** Warna tiap pita di antara dua irisan. Tipis di kedua kakinya supaya menyatu dengan air, dan terang di dekat puncak karena langit menembusnya. */
const PITA = ["rgba(104,98,110,0.28)", "rgba(112,105,114,0.62)", "rgba(132,122,126,0.86)", "rgba(166,151,146,0.94)", "rgba(134,120,114,0.96)", "rgba(94,85,88,0.9)", "rgba(76,69,76,0.5)", "rgba(76,69,76,0.16)"] as const;

// ---------- Buih ----------

const PETAK = 64;
const ULANG = 8;
/** Buih yang pecah: rapat di atas, lalu tinggal jalur dan bintik ke bawah. Kedua ujungnya bersambung. */
function buih(benih: number, rapat: number): HTMLCanvasElement {
  const [c, g] = kanvas(PETAK * ULANG, PETAK);
  const r = acak(benih);
  const bulat = (x: number, y: number, besar: number, pekat: number): void => {
    g.globalAlpha = pekat;
    for (const geser of [-c.width, 0, c.width]) {
      g.beginPath();
      g.ellipse(x + geser, y, besar * 1.5, besar, 0, 0, Math.PI * 2);
      g.fill();
    }
  };
  g.fillStyle = "#efe7da";
  for (let i = 0; i < 620 * rapat; i++) {
    const turun = r() ** 2.4;
    bulat(r() * c.width, 5 + turun * (PETAK - 10), 1 + (1 - turun) * r() * 3.4, (1 - turun * 0.75) * (0.35 + r() * 0.5));
  }
  for (let i = 0; i < 34 * rapat; i++) {
    const x = r() * c.width;
    const panjang = 14 + r() * 38;
    for (let y = 4; y < panjang; y += 2.2) bulat(x + Math.sin(y * 0.3 + i) * 1.8, y, 1.7 * (1 - y / (panjang + 6)) + 0.4, 0.55);
  }
  return c;
}
const PECAH = [buih(41, 1), buih(77, 1)] as const;
const SISA = buih(19, 0.42);

/** Menempelkan satu petak buih pada jajaran genjang: a dan b ujung atasnya, c di bawah a. Titik layar: [x, y]. */
function tempel(g: CanvasRenderingContext2D, dasar: DOMMatrix, gambar: HTMLCanvasElement, i: number, a: readonly number[], b: readonly number[], c: readonly number[]): void {
  g.setTransform(dasar);
  g.transform((b[0] - a[0]) / PETAK, (b[1] - a[1]) / PETAK, (c[0] - a[0]) / PETAK, (c[1] - a[1]) / PETAK, a[0], a[1]);
  g.drawImage(gambar, (i % ULANG) * PETAK, 0, PETAK, PETAK, 0, 0, PETAK, PETAK);
}

// ---------- Gelombang ----------

/** Goyangan di sepanjang punggungnya, supaya tidak lurus seperti papan. */
const goyang = (p: Titik, waktu: number): number => 1 + Math.sin(p.d * 1.15 + waktu * 2.6) * 0.13 + Math.sin(p.d * 2.9 - waktu * 4.1) * 0.08 + Math.sin(p.d * 6.3 + waktu * 6.5) * 0.04;

/** Semua ombak truk, dibagi per ruas supaya urutannya benar dengan mobil di sekitarnya. */
export function isiOmbak(e: Suasana, tambah: (s: number, lukis: Isi["lukis"]) => void): void {
  for (const n of wavesAt(e.elapsed)) {
    crestLine(n, e.elapsed, TITIK, garis);
    for (let i = 0; i + 1 < TITIK; i += RUAS) {
      const ruas = garis.slice(i, i + RUAS + 1).map((p) => ({ ...p }));
      if (ruas.every((p) => p.power < 0.03)) continue;
      tambah(ruas.reduce((a, p) => a + p.s, 0) / ruas.length, (g, k, jarak) => lukis(g, k, e, ruas, i, jarak));
    }
  }
}

function lukis(g: CanvasRenderingContext2D, k: Kamera, e: Suasana, ruas: readonly Titik[], awal: number, jarak: number): void {
  // Titik layar tiap irisan. Yang di belakang kamera membuat ruas ini dilewati.
  const layar: number[][][] = [];
  for (const [dari, naik] of IRISAN) {
    const baris: number[][] = [];
    for (const p of ruas) {
      const at = toWorld(p.s + KE_S * dari, p.d + KE_D * dari);
      const maju = k.maju(at.x, at.z);
      if (maju < 0.6) return;
      baris.push([k.px(k.kanan(at.x, at.z), maju), k.py(waterRise(p.s, e.elapsed) + naik * p.power * goyang(p, e.waktu) * OMBAK.height, maju)]);
    }
    layar.push(baris);
  }
  const kuat = clamp(ruas.reduce((a, p) => a + p.power, 0) / ruas.length / 0.3, 0, 1);
  const tengah = ruas[ruas.length >> 1];
  const c = toWorld(tengah.s, tengah.d);
  const muka = toWorld(tengah.s + KE_S, tengah.d + KE_D);
  // Sisi yang menghadap kamera digambar terakhir.
  const depan = (k.x - c.x) * (muka.x - c.x) + (k.z - c.z) * (muka.z - c.z) > 0;

  const pita = (j: number): void => {
    const [a, b] = [layar[j], layar[j + 1]];
    g.beginPath();
    g.moveTo(a[0][0], a[0][1]);
    for (const p of a) g.lineTo(p[0], p[1]);
    for (let i = b.length - 1; i >= 0; i--) g.lineTo(b[i][0], b[i][1]);
    g.closePath();
    g.globalAlpha = kuat;
    g.fillStyle = PITA[j];
    g.fill();
  };
  const dasar = g.getTransform();
  const lapisBuih = (gambar: HTMLCanvasElement, atas: number, bawah: number, pekat: number): void => {
    if (pekat < 0.03) return;
    for (let i = 0; i + 1 < ruas.length; i++) {
      g.globalAlpha = pekat * Math.min(1, ((ruas[i].power + ruas[i + 1].power) / 2) * 1.6);
      tempel(g, dasar, gambar, awal + i, layar[atas][i], layar[atas][i + 1], layar[bawah][i]);
    }
    g.setTransform(dasar);
  };
  const belakang = (): void => {
    for (let j = depan ? 0 : PUNCAK - 1; depan ? j < PUNCAK : j >= 0; j += depan ? 1 : -1) pita(j);
    if (jarak < 60) lapisBuih(SISA, PUNCAK, 0, 0.75);
  };
  const muncul = (): void => {
    for (let j = depan ? PUNCAK : PITA.length - 1; depan ? j < PITA.length : j >= PUNCAK; j += depan ? 1 : -1) pita(j);
    // Dua lembar buih bergantian, jadi tampak bergolak tanpa bergeser.
    const t = 0.5 + 0.5 * Math.sin(e.waktu * 5 + awal);
    lapisBuih(PECAH[0], PUNCAK, PUNCAK + 3, 0.45 + 0.5 * t);
    lapisBuih(PECAH[1], PUNCAK, PUNCAK + 3, 0.95 - 0.5 * t);
  };
  if (depan) { belakang(); muncul(); } else { muncul(); belakang(); }
  g.globalAlpha = 1;
}
