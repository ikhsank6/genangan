import url from "../gambar/lembar.webp?url";
import tepiUrl from "../gambar/tepi-jalan.webp?url";
import pohonUrl from "../gambar/pohon.webp?url";
import bangunanUrl from "../gambar/bangunan.webp?url";
import daftar from "../gambar/lembar.json";
import { clamp } from "../../shared/map.ts";
import type { Kamera } from "./kamera.ts";

type Sel = readonly number[];
const sel = daftar as unknown as Record<string, Sel>;
export const lembar = new Image();
const tepi = new Image();
const bangunan = new Image();
const pohon = new Image();
const potongan = new Map<number, HTMLCanvasElement>();

export async function muatGambar(): Promise<void> {
  lembar.src = url;
  tepi.src = tepiUrl;
  bangunan.src = bangunanUrl;
  pohon.src = pohonUrl;
  await Promise.all([lembar.decode(), tepi.decode(), bangunan.decode(), pohon.decode()]);
}

/** Dua baliho, empat ruko, lalu kaca kantor, beton dan dua rumah. */
export function gambarTepi(id: number): HTMLCanvasElement {
  const ada = potongan.get(id);
  if (ada) return ada;
  const [y, tinggi] = [[1, 312], [318, 482], [811, 441], [2, 622], [630, 622]][Math.floor(id / 2)];
  const [c, g] = kanvas(623, tinggi);
  g.drawImage(id < 6 ? tepi : bangunan, (id % 2) * 627 + 2, y, c.width, tinggi, 0, 0, c.width, tinggi);
  const teduh = g.createLinearGradient(0, 0, 0, tinggi);
  teduh.addColorStop(0, "rgba(46,51,80,0.18)");
  teduh.addColorStop(0.75, "rgba(34,38,58,0.12)");
  teduh.addColorStop(1, "rgba(22,24,38,0.36)");
  g.fillStyle = teduh;
  g.fillRect(0, 0, c.width, tinggi);
  potongan.set(id, c);
  return c;
}

export function gambarPohon(): HTMLCanvasElement[] {
  return [[0, 695], [700, 557], [1266, 508]].map(([x, w]) => {
    const [c, g] = kanvas(Math.round(w / 2), 437);
    g.drawImage(pohon, x, 0, w, 874, 0, 0, c.width, c.height);
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = "rgba(28,35,58,0.42)";
    g.fillRect(0, 0, c.width, c.height);
    return c;
  });
}

export interface CaraLukis {
  /** Dicerminkan kiri kanan. */
  balik?: boolean;
  /** Muka air. Yang di bawahnya tidak digambar. */
  air?: number;
  pekat?: number;
  besar?: number;
  /** Miring tambahan di layar, radian searah jarum jam. */
  miring?: number;
  /** Terang lampu rem pada foto kendaraan, 0 saat parkir. */
  rem?: number;
  /** Memudar saat hampir melewati kamera, meter. Untuk orang di trotoar. */
  pudar?: number;
}

/**
 * Menggambar satu petak sebagai papan yang berdiri di (x, y, z) dan menghadap kamera.
 * Mengembalikan jaraknya, atau 0 kalau tidak terlihat.
 */
export function lukis(g: CanvasRenderingContext2D, k: Kamera, nama: string, x: number, y: number, z: number, o: CaraLukis = {}): number {
  const s = sel[nama];
  if (!s) throw new Error(`Gambar ${nama} tidak ada di lembar.json`);
  const kanan = k.kanan(x, z);
  const tengah = k.maju(x, z);
  const besar = o.besar ?? 1;
  // Muka benda yang menghadap kamera lebih dekat daripada tengahnya.
  const jauh = Math.hypot(kanan, tengah);
  const maju = tengah * (1 - (s[7] * besar) / Math.max(jauh, s[7] * besar + 0.01));
  if (maju < 0.6) return 0;
  const sx = k.px(kanan * (maju / tengah), maju);
  const skala = (k.f / maju / s[6]) * besar;
  const [sw, ax] = [s[2], s[4]];
  if (sx + sw * skala < 0 || sx - sw * skala > k.w) return 0;
  let sh = s[3];
  if (o.air !== undefined) sh = Math.min(sh, s[5] - ((o.air - y) * s[6]) / besar);
  if (sh < 2) return 0;
  const sy = k.py(y, maju);
  g.globalAlpha = (o.pekat ?? 1) * (o.pudar ? clamp((maju - o.pudar * 0.45) / (o.pudar * 0.55), 0, 1) : 1);
  if (o.balik || o.miring || s.length > 8) {
    g.save();
    g.translate(sx, sy);
    const alas = (sh - s[5]) * skala;
    if (s.length > 8) {
      const w = sw * skala;
      const h = s[6] * skala * 0.44;
      g.drawImage(PENDAR.gelap, -ax * skala - w * 0.22, alas - h * 0.72, w * 1.44, h);
    }
    if (o.miring) g.rotate(o.miring);
    if (o.balik) g.scale(-1, 1);
    g.drawImage(lembar, s[0], s[1], sw, sh, -ax * skala, -s[5] * skala, sw * skala, sh * skala);
    if (o.rem && s.length > 8) {
      g.globalCompositeOperation = "lighter";
      const r = skala * s[6] * (s.length === 10 ? 0.23 : 0.34);
      for (let i = 8; i < s.length; i += 2) {
        if (s[i + 1] > sh) continue;
        const x = (s[i] - ax) * skala;
        const y = (s[i + 1] - s[5]) * skala;
        g.globalAlpha = o.rem;
        g.drawImage(PENDAR.merah, x - r, y - r, r * 2, r * 2);
        g.globalAlpha = 0.55 * o.rem;
        g.drawImage(PENDAR.merah, x - r, alas - r * 0.65, r * 2, r * 3.9);
      }
    }
    g.restore();
  } else g.drawImage(lembar, s[0], s[1], sw, sh, sx - ax * skala, sy - s[5] * skala, sw * skala, sh * skala);
  g.globalAlpha = 1;
  return maju;
}

/** Bayangan cermin di air untuk bagian yang di atas air. */
export function pantul(g: CanvasRenderingContext2D, k: Kamera, nama: string, x: number, y: number, z: number, air: number, balik: boolean, pekat: number): void {
  const s = sel[nama];
  const kanan = k.kanan(x, z);
  const tengah = k.maju(x, z);
  const maju = tengah * (1 - s[7] / Math.max(Math.hypot(kanan, tengah), s[7] + 0.01));
  if (maju < 1.5) return;
  const skala = k.f / maju / s[6];
  const sh = Math.min(s[3], s[5] - Math.max(0, air - y) * s[6]);
  const sx = k.px(kanan * (maju / tengah), maju);
  if (sh < 4 || sx + s[2] * skala < 0 || sx - s[2] * skala > k.w) return;
  // Setengah tinggi saja: riaknya memecah pantulan yang lebih jauh.
  const potong = sh * 0.6;
  g.save();
  g.globalAlpha = pekat;
  g.translate(sx, k.py(y, maju) + (sh - s[5]) * skala);
  g.scale(balik ? -1 : 1, -0.8);
  g.drawImage(lembar, s[0], s[1] + sh - potong, s[2], potong, -s[4] * skala, -potong * skala, s[2] * skala, potong * skala);
  g.restore();
}

const kanvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
};
export { kanvas };

/** Bulatan cahaya lembut, dipakai untuk lampu, pantulannya, dan asap. */
function pendar(rgb: string, inti: number): HTMLCanvasElement {
  const [c, g] = kanvas(64, 64);
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, `rgba(${rgb},${inti})`);
  r.addColorStop(0.35, `rgba(${rgb},${inti * 0.35})`);
  r.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return c;
}
export const PENDAR = {
  etalase: pendar("255,229,184", 0.36),
  merah: pendar("255,52,30", 0.95), kuning: pendar("255,196,110", 0.8), putih: pendar("255,240,210", 0.95),
  asap: pendar("70,68,70", 0.5), uap: pendar("226,228,232", 0.45), buih: pendar("236,226,208", 0.85), gelap: pendar("16,15,18", 0.62)
} as const;

// ---------- Papan bertulisan ----------

/** Nama jalan, halte, dan flyover asli. Nama usaha karangan (docs/gameplay.md). */
const PAPAN = {
  arah: ["Mampang Prapatan", "Kuningan", "#175739", "#f0f0e9"],
  tujuan: ["Kuningan", "Jl. H.R. Rasuna Said", "#175739", "#f0f0e9"],
  pondok: ["Jl. Pondok Karya", "", "#1c6b43", "#ffffff"],
  mampang: ["Underpass Mampang", "", "#1c6b43", "#ffffff"],
  rasuna: ["Jl. H.R. Rasuna Said", "", "#1c6b43", "#ffffff"],
  prapatan: ["Jl. Mampang Prapatan", "", "#1c6b43", "#ffffff"],
  keluar: ["Jl. H.R. Rasuna Said", "Keluar 80 m lagi", "#1c6b43", "#ffffff"],
  dekat: ["Flyover Kuningan", "250 m lagi", "#1c6b43", "#ffffff"],
  flyover: ["Flyover Kuningan", "100 m lagi, jalannya kering", "#1c6b43", "#ffffff"],
  sampai: ["Flyover Kuningan", "", "#1c6b43", "#ffffff"],
  patra: ["Halte Patra Kuningan", "", "#17357a", "#ffffff"],
  karet: ["Halte Karet Kuningan", "", "#17357a", "#ffffff"],
  vms: ["Banjir di depan", "Jangan diterobos", "#0b0d0c", "#ffb43a"],
  lampu: ["Nyalakan lampu", "", "#e0b02c", "#20262c"],
  ronda: ["Pos Ronda RT 05", "", "#e9e3d2", "#17357a"],
  mie: ["Mie Ayam Bu Narti", "Banjir tetap buka", "#f1f4ee", "#bf1f1c"],
  mart: ["Mampir Mart", "24 jam", "#e4dfd3", "#a8322c"],
  kopi: ["Kopi Tubruk", "", "#231a14", "#ecc27a"],
  apotek: ["Apotek 24 Jam", "", "#14382c", "#c4e6d2"],
  servis: ["Servis Motor", "Busi basah, ke sini", "#1b2a3a", "#c3d9e6"],
  martabak: ["Martabak Manis", "", "#4a1a14", "#efbd6c"],
  kos: ["Kos Putra Putri", "", "#23283a", "#d3d8e6"],
  laundry: ["Laundry Kilat", "Kering 2 hari", "#e4eef2", "#1f5f7a"],
  pulsa: ["Pulsa dan Token", "", "#e2b93b", "#2a2420"]
} as const;
export type Papan = keyof typeof PAPAN;
/** Papan yang tulisannya ikut rute: nama jalan, cabang, dan tujuan. */
export interface Tulisan { teks: string; bawah?: string; /** Panah di kiri papan. */ arah?: "lurus" | "kiri" | "kanan"; halte?: boolean }
const papan = new Map<string, { c: HTMLCanvasElement; isi: Tulisan & { latar: string; tinta: string } }>();
const LURUS: ReadonlySet<string> = new Set(["arah", "tujuan", "mampang", "rasuna", "prapatan", "keluar", "dekat", "flyover", "sampai"]);
const PANAH = "M52 100 V60 H29 L60 24 L91 60 H68 V100 Z";

function tulis(c: HTMLCanvasElement, { teks, bawah, arah, latar, tinta }: Tulisan & { latar: string; tinta: string }): void {
  const g = c.getContext("2d")!;
  g.fillStyle = latar;
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = tinta;
  g.lineWidth = 5;
  g.globalAlpha = 0.8;
  g.strokeRect(7, 7, 498, 114);
  g.globalAlpha = 1;
  g.fillStyle = tinta;
  if (arah) {
    g.save();
    if (arah !== "lurus") {
      g.translate(58, 64);
      g.rotate(arah === "kiri" ? -Math.PI / 4 : Math.PI / 4);
      g.translate(-60, -62);
    }
    g.fill(new Path2D(PANAH));
    g.restore();
    g.fillRect(109, 10, 3, 108);
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  const baris = (t: string, besar: number, berat: number, y: number): void => {
    g.font = `${berat} ${besar}px "Plus Jakarta Sans Variable", sans-serif`;
    const ruang = arah ? 362 : 462;
    g.font = `${berat} ${Math.floor(besar * Math.min(1, ruang / g.measureText(t).width))}px "Plus Jakarta Sans Variable", sans-serif`;
    g.fillText(t, arah ? 307 : 256, y);
  };
  baris(teks, 60, 800, bawah ? 50 : 67);
  if (bawah) baris(bawah, 30, 600, 95);
  const kilap = g.createLinearGradient(0, 0, 210, 128);
  kilap.addColorStop(0, "#e5eaff2a");
  kilap.addColorStop(1, "#10132125");
  g.fillStyle = kilap;
  g.fillRect(0, 0, 512, 128);
}
/** Kanvas 4 banding 1. */
export function papanNama(id: Papan | Tulisan): HTMLCanvasElement {
  const kunci = typeof id === "string" ? id : JSON.stringify(id);
  const ada = papan.get(kunci);
  if (ada) return ada.c;
  const [c] = kanvas(512, 128);
  let isi: Tulisan & { latar: string; tinta: string };
  if (typeof id === "string") {
    const [teks, bawah, latar, tinta] = PAPAN[id];
    isi = { teks, bawah, latar, tinta, arah: LURUS.has(id) ? "lurus" : undefined };
  } else isi = { ...id, latar: id.halte ? "#17357a" : "#1c6b43", tinta: "#ffffff" };
  papan.set(kunci, { c, isi });
  tulis(c, isi);
  return c;
}
void document.fonts.load('800 60px "Plus Jakarta Sans Variable"').then(() => { for (const { c, isi } of papan.values()) tulis(c, isi); }, () => undefined);
