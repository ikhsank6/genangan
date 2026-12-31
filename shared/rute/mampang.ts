import { lerp, smoothstep } from "../hitung.ts";
import { antre, bajaj, bak, beton, bus, mobil, pemotor, type DefRute } from "./jenis.ts";

// Mampang ke Kuningan, dipadatkan menjadi ±1.030 m. Dalamnya air mengikuti laporan di docs/gameplay.md bagian 11:
// cekungan Pondok Karya 50 cm saat mulai surut, underpass 40 sampai 50 cm, Rasuna Said 40 sampai 50 cm dengan satu lajur dangkal.

function kampung(s: number, d: number, luar: number): number {
  const v = 0.21 + 0.06 * Math.sin(s * 0.055 + 0.6) * Math.cos(d * 0.22);
  const bowl = smoothstep(222, 240, s) * (1 - smoothstep(282, 300, s));
  return bowl === 0 ? v : lerp(v, 0.5, bowl * luar);
}
function underpass(s: number, luar: number): number {
  const inside = smoothstep(352, 392, s) * (1 - smoothstep(490, 528, s));
  return lerp(0.25, lerp(0.24, 0.5, luar), inside);
}
function rasuna(s: number, d: number, luar: number): number {
  const shallow = 0.22 + 0.04 * Math.sin(s * 0.045 + 1);
  return lerp(shallow, 0.47 + 0.06 * Math.sin(s * 0.031 + d * 0.3), luar);
}

export const MAMPANG: DefRute = {
  id: "mampang", judul: "Mampang", tujuan: "Flyover Kuningan", finish: 1030,
  sectors: [
    { id: 1, name: "Jalan Pondok Karya", short: "Pondok Karya", from: 0, to: 350, riseCmPerMin: 1 },
    { id: 2, name: "Underpass Mampang", short: "Underpass", from: 350, to: 530, riseCmPerMin: 2 },
    { id: 3, name: "Jalan H.R. Rasuna Said", short: "Rasuna Said", from: 530, to: 1030, riseCmPerMin: 1.5 }
  ],
  bends: [[108, 142, 1.15], [212, 250, -1.25], [286, 318, 0.55], [548, 600, -0.6], [708, 780, 0.45], [900, 960, -0.35]],
  lebar: [[336, 4], [356, 5], [522, 5], [552, 9], [1012, 9], [1036, 5.5]],
  tunnel: { from: 372, to: 508, height: 4.6 },
  canal: { from: 565, to: 1005, width: 2.6, depth: 1.5 },
  truk: { from: 1008, to: 556, lane: 7.2 },
  arus: { from: 572, to: 1004 },
  bumps: [92, 208, 304],
  posts: [
    { id: 0, name: "Pos Siaga", s: -10, d: 0, from: -40, to: 2, side: 0, extra: 0 },
    { id: 1, name: "Teras pos ronda", s: 175, d: -6, from: 164, to: 186, side: -1, extra: 4 },
    { id: 2, name: "Bahu Jalan Mampang Prapatan", s: 335, d: 6.4, from: 324, to: 346, side: 1, extra: 4 },
    { id: 3, name: "Bahu Jalan Rasuna Said", s: 562, d: -10.8, from: 548, to: 576, side: -1, extra: 4 },
    { id: 4, name: "Halte Patra Kuningan", s: 690, d: -9.5, from: 676, to: 704, side: -1, extra: 3 },
    { id: 5, name: "Halte Karet Kuningan", s: 885, d: -9.5, from: 871, to: 899, side: -1, extra: 3 },
    { id: 6, name: "Flyover Kuningan", s: 1042, d: 0, from: 1030, to: 1075, side: 0, extra: 0 }
  ],
  obstacles: [
    // Mobil warga diparkir berseling, supaya Pondok Karya langsung minta berkelok.
    mobil(88, -2.9, 0.04, 2), mobil(112, 2.9, 0, 3), mobil(197, 2.9, -0.06, 6), mobil(217, -2.9, 0.05, 1), mobil(260, 2.9, 0.03, 2),
    bajaj(66, 3, 0.06, 0), bak(128, -3.4, 0.2), mobil(236, -3, -0.1, 4), bak(281, 3.3),
    beton(420, 0, 5), beton(462, 0, 5),
    bus(634, 3.6, 0.12), mobil(742, -5.4, 0.5, 2), beton(800, -0.8, 7), mobil(838, -4.6, -0.3, 3), mobil(948, 3.4, 0.2, 4), beton(975, 1.2, 7),
    // Mobil yang ragu turun ke underpass.
    ...antre(331.5, -2.7, [2, 7]),
    // Tertahan di belakang bus mogok. Lajur kiri dan celah di antara dua baris tetap bisa dilewati.
    ...antre(624, 3.7, [1, 5, 2, 1]), ...antre(627, 0.1, [4, 7, 6]),
    // Tertahan di belakang mobil mogok di Rasuna Said.
    ...antre(830.5, -4.7, [3, 6, 2, 4]),
    // Warga menyelamatkan mobilnya ke atas flyover.
    ...antre(1065, -4.3, [0, 5, 1]),
    // Jam pulang kantor. Antrean menutup lajur yang dalam, dan setiap beberapa mobil ada celah untuk pindah sisi.
    ...antre(318, 2.9, [0, 20, 1]), ...antre(558, 3.2, [1, 21]), ...antre(590, 3.6, [2, 11, 3]), ...antre(585, -7.7, [5]),
    ...antre(664, 3.7, [7, 10, 4, 12]), ...antre(667, 0.4, [3, 5, 0, 6]), ...antre(700, 3.6, [14, 3, 0, 4]), ...antre(697, 0.3, [6, 4, 7]),
    ...antre(738, 4.2, [11, 20]), ...antre(772, -7.5, [1, 5, 7]), ...antre(767, -4.4, [2, 3]), ...antre(875, 4.7, [2, 6]),
    ...antre(925, 3.9, [7, 14, 2, 13]), ...antre(928, 0.6, [1, 5, 3, 0]), ...antre(966, 4.2, [12, 20]), ...antre(958, 0.8, [6, 0]), ...antre(1000, 3.2, [2, 7, 1]),
    ...pemotor(
      [50, 3.2], [76, -3.2], [101, 3.2], [186, 3.2], [230, 3.2], [250, -3.2], [273, -3.2],
      [337, 1.6], [514, -3.9], [521, 4], [530, 3.6],
      [574, 1.2], [597, -1.6], [604, -7.9], [641, -1.8], [645, -8], [657, -2], [672, 1.8], [687, -1.2], [709, 2.6], [716, 0.4],
      [747, 3], [755, -4.2], [778, -6], [812, 0.2], [824, 0.1], [852, 0.4], [879, 2.6],
      [904, 1.2], [917, -1.6], [936, 2.4], [942, -8], [952, -1.4], [968, -1.8], [984, 3.4], [993, 0.6], [1008, -4.2]
    )
  ],
  jalur: [[352, 0], [382, -2.7], [428, -2.7], [462, 2.7], [504, 2.7], [545, 0], [598, -5], [716, -5], [776, 4], [846, 4], [902, -5], [982, -5], [1022, 0]],
  dalam(s, d, luar) {
    let v = kampung(s, d, luar);
    if (s > 340) v = lerp(v, underpass(s, luar), smoothstep(340, 358, s));
    if (s > 520) v = lerp(v, rasuna(s, d, luar), smoothstep(520, 546, s));
    return v;
  },
  tanjak: { from: 1008, to: 1072, tinggi: 3.4 },
  cabang: [
    {
      nama: "Gang belakang", kata: "Dangkal, banyak polisi tidur", sisi: 1, from: 22, to: 160, jauh: 18.5, lebar: 2.7, landai: 32, dangkal: 0.14, dalam: 0.22,
      bumps: [64, 84, 104, 122], lubang: 2, isi: [...pemotor([72, 1.9], [111, -1.9]), bak(94, 2)]
    },
    {
      nama: "Pinggir kali", kata: "Lengang, airnya dalam", sisi: -1, from: 192, to: 322, jauh: 18.5, lebar: 2.9, landai: 32, dangkal: 0.33, dalam: 0.44,
      bumps: [], lubang: 3, isi: [...pemotor([262, 2.1])]
    },
    {
      nama: "Jalan atas", kata: "Tidak masuk underpass, antre", sisi: -1, from: 342, to: 545, jauh: 19.5, lebar: 3.6, landai: 34, dangkal: 0.12, dalam: 0.2,
      bumps: [], lubang: 2, isi: [...antre(428, 2.3, [1, 5, 20]), ...antre(478, -2.3, [2, 7]), ...pemotor([398, 2.4], [446, 0.4], [456, 2.6], [492, 2.6])]
    },
    {
      nama: "Belakang kantor", kata: "Tidak kena ombak truk", sisi: -1, from: 708, to: 866, jauh: 25, lebar: 3.1, landai: 40, dangkal: 0.2, dalam: 0.34,
      bumps: [762, 812], lubang: 3, isi: [mobil(776, -2, 0.03, 6), bajaj(796, 2.3, 0, 1), ...pemotor([758, 2.3], [806, -2.3])]
    }
  ],
  lubang: [{ from: 14, to: 330, count: 14, selokan: true }, { from: 358, to: 522, count: 6 }, { from: 556, to: 1012, count: 16 }],
  titipan: {
    nasi: [30, 72, 112, 176, 222, 262, 296, 362, 396, 442, 478, 512, 566, 592, 640, 668, 706, 748, 784, 850, 886, 924, 982],
    obat: [{ from: 190, to: 330, side: 1 }, { from: 400, to: 500, side: -1 }, { from: 650, to: 730, side: 1 }, { from: 890, to: 940, side: 1 }],
    kresek: [338, 416, 556, 772],
    angkut: [[234, 1.6], [388, 2.6], [652, -2.2], [812, -1.4], [908, 2.2]]
  },
  sampah: [[40, 320, 5], [370, 510, 2], [580, 990, 5]]
};
