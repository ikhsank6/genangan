import { CABANG, FINISH_S, mulut, RUTE, S_MAX, SAFE_POSTS, TUNNEL, type MisiId } from "../../shared/map.ts";
import type { Papan, Tulisan } from "./gambar.ts";

type Sisi = -1 | 1;
/** `kampung` = rumah dan ruko rapat ke jalan, `niaga` = deretan ruko, `besar` = gedung mundur di jalan lebar. */
export type Gaya = "kampung" | "niaga" | "besar";

/** Hiasan satu rute. Yang tidak ditulis di sini disusun sendiri dari data rutenya. */
export interface Rupa {
  bagian: readonly { from: number; to: number; gaya: Gaya }[];
  /** Bangunan yang sengaja tidak dibuat, supaya minimarket mendapat tempat. */
  toko: readonly (readonly [number, Sisi])[];
  baliho: readonly (readonly [number, Sisi, number])[];
  jpo: readonly number[];
  /** Rambu petunjuk di atas jalan: jarak, tulisan, lebar. */
  petunjuk: readonly (readonly [number, Papan | Tulisan, number])[];
  /** Papan nama jalan di tiang sendiri. */
  nama: readonly (readonly [number, Sisi, Papan | Tulisan])[];
  jualan: readonly (readonly [string, number, Sisi])[];
  becak: readonly (readonly [number, Sisi])[];
  /** Warga mendorong mobil mogok: `[s, d]`. */
  dorong: readonly (readonly [number, number])[];
  /** Jalur sepeda di trotoar kiri. */
  sepeda: { from: number; to: number } | null;
  /** Tempat kamera layar depan. */
  beranda: { s: number; d: number; up: number; pan: number };
}

const DAGANG = ["bakso", "kopi", "tahu", "siomay", "jas"] as const;
/** Pedagang berseling kiri dan kanan. */
const pedagang = (from: number, to: number, jarak: number): Rupa["jualan"] =>
  Array.from({ length: Math.floor((to - from) / jarak) }, (_, i) => [DAGANG[(i * 2 + 1) % 5], Math.round(from + i * jarak + ((i * 7) % 5)), i % 2 ? 1 : -1] as const);
const reklame = (from: number, to: number, jarak: number): Rupa["baliho"] =>
  Array.from({ length: Math.floor((to - from) / jarak) }, (_, i) => [Math.round(from + i * jarak), i % 2 ? -1 : 1, i % 2] as const);
const jalan = (teks: string, ...di: readonly (readonly [number, Sisi])[]): Rupa["nama"] => di.map(([s, sisi]) => [s, sisi, { teks }] as const);

const RUPA: Record<MisiId, Rupa> = {
  mampang: {
    bagian: [{ from: -36, to: 346, gaya: "kampung" }, { from: 548, to: 1004, gaya: "besar" }],
    toko: [[196, 1], [612, -1], [842, 1]],
    baliho: [
      [23, -1, 0], [57, 1, 1], [114, -1, 1], [159, 1, 0], [225, -1, 0], [278, 1, 1], [326, -1, 0],
      [579, 1, 0], [626, -1, 1], [670, 1, 0], [722, -1, 0], [769, 1, 1], [822, -1, 1], [872, 1, 0], [918, -1, 1], [980, 1, 0]
    ],
    jpo: [792],
    petunjuk: [
      [42, "arah", 5.1], [253, "mampang", 5.4], [340, "vms", 4.8], [546, "rasuna", 5.6], [650, "tujuan", 6.4], [780, "dekat", 6], [932, "flyover", 6], [1030, "sampai", 6.4]
    ],
    nama: [
      [16, 1, "pondok"], [118, -1, "pondok"], [240, 1, "pondok"], [276, -1, "prapatan"], [314, 1, "prapatan"],
      [600, 1, "rasuna"], [662, -1, "rasuna"], [730, 1, "rasuna"], [842, -1, "rasuna"], [926, 1, "rasuna"], [975, -1, "rasuna"]
    ],
    jualan: [
      ["bakso", 38, -1], ["kopi", 57, 1], ["tahu", 104, 1], ["siomay", 141, -1], ["jas", 162, 1], ["tahu", 226, -1], ["bakso", 287, 1], ["kopi", 312, -1],
      ["jas", 584, 1], ["siomay", 634, 1], ["bakso", 716, 1], ["tahu", 758, 1], ["jas", 808, 1], ["siomay", 868, 1], ["kopi", 902, 1], ["bakso", 956, 1], ["tahu", 990, 1]
    ],
    becak: [[46, 1], [131, 1], [250, -1]],
    dorong: [[945.2, 3.05], [945.2, 3.85], [257.2, 2.9], [106, 2.9]],
    sepeda: { from: 552, to: 1004 },
    beranda: { s: 884, d: 0, up: 2.3, pan: -0.02 }
  },
  kemang: {
    bagian: [{ from: -36, to: 290, gaya: "kampung" }, { from: 290, to: 690, gaya: "niaga" }, { from: 690, to: 1044, gaya: "kampung" }],
    toko: [[150, 1], [462, 1], [628, -1], [936, 1]],
    baliho: [...reklame(22, 290, 62), ...reklame(318, 680, 48), ...reklame(716, 980, 66)],
    jpo: [],
    petunjuk: [
      [16, { teks: "Kemang Raya", bawah: "Prapanca", arah: "lurus" }, 5.1], [300, { teks: "Jl. Kemang Raya", arah: "lurus" }, 5.6], [398, "vms", 4.8],
      [648, { teks: "Jl. Kemang Utara", arah: "lurus" }, 5.6], [780, { teks: "Jl. Prapanca", bawah: "200 m lagi", arah: "lurus" }, 5.4], [1000, { teks: "Jl. Prapanca", arah: "lurus" }, 6]
    ],
    nama: [
      ...jalan("Jl. Kemang Selatan", [12, 1], [112, 1], [226, 1]), ...jalan("Jl. Kemang Raya", [318, 1], [390, -1], [480, 1], [540, 1], [640, -1]),
      ...jalan("Jl. Kemang Utara", [700, -1], [776, 1], [870, 1], [960, -1])
    ],
    jualan: [...pedagang(34, 286, 27), ...pedagang(312, 676, 24), ...pedagang(704, 970, 29)],
    becak: [[88, 1], [192, 1], [930, -1]],
    dorong: [[243.6, 3.05], [459.2, 3.3], [778.2, 2.7]],
    sepeda: null,
    beranda: { s: 420, d: -0.6, up: 2.3, pan: 0 }
  },
  "daan-mogot": {
    bagian: [{ from: -36, to: 30, gaya: "niaga" }, { from: 30, to: 1084, gaya: "besar" }],
    toko: [[96, 1], [404, 1], [540, -1], [900, 1]],
    baliho: reklame(34, 1000, 52),
    jpo: [252, 520, 846],
    petunjuk: [
      [20, { teks: "Jl. Daan Mogot", bawah: "Halte Damai", arah: "lurus" }, 6], [240, { teks: "Jembatan Gantung", arah: "lurus" }, 6], [334, "vms", 5], [570, { teks: "Taman Kota", arah: "lurus" }, 6],
      [838, { teks: "Halte Damai", bawah: "200 m lagi", arah: "lurus" }, 6], [1040, { teks: "Halte Damai", arah: "lurus" }, 6.4]
    ],
    nama: jalan("Jl. Daan Mogot", [60, 1], [130, -1], [232, 1], [300, -1], [390, 1], [496, 1], [560, -1], [650, 1], [724, -1], [820, 1], [930, 1], [1000, -1]),
    jualan: pedagang(48, 1010, 26),
    becak: [[90, 1], [380, 1], [870, 1]],
    dorong: [[303.2, -5.2], [537.2, -3.2], [941.2, -4.4]],
    sepeda: null,
    beranda: { s: 640, d: 1.4, up: 2.3, pan: 0 }
  }
};

export const rupa = (): Rupa => RUPA[RUTE.id];
export const gayaDi = (s: number): Gaya => rupa().bagian.find((b) => s >= b.from && s < b.to)?.gaya ?? "besar";
/** Rutenya berujung di flyover, bukan di jalan biasa. */
export const naikFlyover = (): boolean => RUTE.tanjak.tinggi > 2;

const diTerowongan = (s: number): boolean => s > TUNNEL.from - 26 && s < TUNNEL.to + 34;
export const adaTrotoar = (s: number, sisi: Sisi): boolean => !diTerowongan(s) && (!naikFlyover() || s < FINISH_S - 22) && !mulut(s, sisi);
/** Garis putus-putus lajur, menurut lebar jalannya. */
const BANYAK = [-6.1, -2.7, 2, 5.5];
export const garisLajur = (s: number, lebar: number): readonly number[] => (diTerowongan(s) ? [] : lebar > 7 && s < FINISH_S - 18 ? BANYAK : [0]);

/** true kalau `s` di dekat petak aman di sisi itu. */
export const diPetak = (s: number, sisi: Sisi, jarak: number): boolean => SAFE_POSTS.some((p) => p.side === sisi && s > p.from - jarak && s < p.to + jarak);
/** Di depan persimpangan, tempat papan pilihan jalannya harus terbaca. */
const depanCabang = (s: number, sisi: Sisi): boolean => CABANG.some((c) => c.sisi === sisi && s > c.from - 17 && s < c.from);
/** Tempat kosong di trotoar: bukan di sekitar mulut cabang, bukan di terowongan. */
export const bisaDiTepi = (s: number, sisi: Sisi, jarak = 1.5): boolean =>
  s > -36 && s < S_MAX - 2 && !depanCabang(s, sisi) && adaTrotoar(s - jarak, sisi) && adaTrotoar(s, sisi) && adaTrotoar(s + jarak, sisi);
/** Mundur sampai menemukan tempat kosong. */
export function geserKeTepi(s: number, sisi: Sisi, jarak = 1.5): number {
  let q = s;
  while (!bisaDiTepi(q, sisi, jarak) && q > s - 60) q--;
  return q;
}
/** Tempat ini sudah dipakai baliho, papan nama jalan, pedagang, atau tiang. */
export function dekatBarang(s: number, sisi: Sisi): boolean {
  const { baliho, nama, jualan } = rupa();
  const kena = (p: number, q: Sisi, jarak: number): boolean => q === sisi && Math.abs(p - s) < jarak;
  if (baliho.some(([p, q]) => kena(p, q, 5)) || nama.some(([p, q]) => kena(p, q, 4)) || jualan.some(([, p, q]) => kena(p, q, 3))) return true;
  const [mulai, jarak] = gayaDi(s) === "besar" ? [sisi < 0 ? 20 : 34, 30] : [sisi < 0 ? 0 : 11, 24];
  const sisa = (((s - mulai) % jarak) + jarak) % jarak;
  return sisa < 2 || sisa > jarak - 2;
}
