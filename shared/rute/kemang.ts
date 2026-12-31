import { lerp, smoothstep } from "../hitung.ts";
import { antre, bajaj, bak, mobil, pemotor, type DefRute } from "./jenis.ts";

// Kemang Selatan ke Jalan Prapanca lewat Kemang Raya dan Kemang Utara. Jalannya sempit dan jalan kecilnya paling banyak.
// Dalamnya mengikuti docs/gameplay.md bagian 11, pada saat airnya mulai surut: Kemang Utara 50 cm, Kemang Raya pernah 1 m.

export const KEMANG: DefRute = {
  id: "kemang", judul: "Kemang", tujuan: "Jalan Prapanca", finish: 1000,
  sectors: [
    { id: 1, name: "Jalan Kemang Selatan", short: "Kemang Selatan", from: 0, to: 300, riseCmPerMin: 1 },
    { id: 2, name: "Jalan Kemang Raya", short: "Kemang Raya", from: 300, to: 690, riseCmPerMin: 1.5 },
    { id: 3, name: "Jalan Kemang Utara", short: "Kemang Utara", from: 690, to: 1000, riseCmPerMin: 2 }
  ],
  bends: [[58, 100, -0.7], [168, 214, 0.9], [330, 384, -0.8], [476, 530, 0.6], [630, 690, -0.85], [806, 860, 0.7], [910, 950, -0.4]],
  lebar: [[280, 4.2], [320, 5.2], [670, 5.2], [710, 4.4], [1010, 4.4], [1036, 5.5]],
  tunnel: null,
  canal: null,
  truk: null,
  arus: { from: 720, to: 900 },
  bumps: [44, 216, 540, 912],
  posts: [
    { id: 0, name: "Pos Siaga", s: -10, d: 0, from: -40, to: 2, side: 0, extra: 0 },
    { id: 1, name: "Halaman ruko Kemang Selatan", s: 210, d: 6.6, from: 198, to: 222, side: 1, extra: 4 },
    { id: 2, name: "Halaman kafe Kemang Raya", s: 368, d: -7.4, from: 356, to: 380, side: -1, extra: 4 },
    { id: 3, name: "Halaman galeri", s: 498, d: 7.4, from: 486, to: 510, side: 1, extra: 4 },
    { id: 4, name: "Bahu Jalan Kemang Utara", s: 672, d: -7, from: 660, to: 684, side: -1, extra: 4 },
    { id: 5, name: "Teras musala", s: 806, d: 6.8, from: 794, to: 818, side: 1, extra: 4 },
    { id: 6, name: "Jalan Prapanca", s: 1012, d: 0, from: 1000, to: 1045, side: 0, extra: 0 }
  ],
  obstacles: [
    mobil(72, -3, 0.05, 6), mobil(118, 3, -0.04, 2), bajaj(136, -3.2, 0.05, 1), bak(168, -3.4, 0.2), mobil(232, -3, 0.04, 3),
    mobil(404, -3.8, 0.06, 1), mobil(462, 3.7, -0.4, 5), bak(520, -4.3), mobil(546, 3.8, 0.03, 7), mobil(622, -3.8, 0.3, 2),
    mobil(781, 3.1, 0.35, 3), bak(782, -3.6, 0.1), mobil(852, 3.1, -0.05, 6), bajaj(904, -3.3, 0.1, 0), mobil(934, -3.1, 0.05, 4),
    ...antre(292, 3, [2, 5, 20]), ...antre(346, 3.6, [1, 7, 4]), ...antre(455.5, 3.7, [0, 6, 3]), ...antre(470, -3.95, [2, 5]),
    ...antre(539.5, 3.8, [1, 20, 4]), ...antre(606, 3.7, [6, 2]), ...antre(652, 3.7, [5, 0, 3]), ...antre(704, 3.1, [7, 1]),
    ...antre(774, 3.1, [2, 4]), ...antre(838, 3, [5, 21]), ...antre(960, 3, [1, 6, 0]), ...antre(1036, -4.1, [0, 5, 2]),
    ...pemotor(
      [36, 3.3], [90, 3.3], [104, -3.3], [150, 3.3], [160, -3.4], [226, 3.4], [262, -3.4], [312, -4.2], [324, 1.2], [352, 1.4], [392, 4.2],
      [412, 1.4], [398, -4.2], [456, 1.2], [482, 1.6], [516, 4.2], [546, -4.2], [580, -4.2], [596, 1.3], [614, 1.4], [642, -4.2], [668, 1.3], [696, -3.5],
      [756, 0.9], [768, -3.5], [798, -3.5], [826, -3.5], [846, 0.8], [872, 3.5], [900, 3.5], [922, 3.4], [948, 0.9], [972, -3.4]
    )
  ],
  jalur: [[300, 0], [340, -2], [500, -1.8], [560, -1.6], [650, -1.8], [710, -1.5], [780, -1.4], [830, -1.3], [900, 0], [990, 0]],
  dalam(s, d, luar) {
    const selatan = 0.17 + 0.05 * Math.sin(s * 0.05) * Math.cos(d * 0.25);
    const raya = lerp(0.23 + 0.03 * Math.sin(s * 0.04), 0.46 + 0.05 * Math.sin(s * 0.03 + d * 0.3), luar);
    const utara = lerp(0.25 + 0.02 * Math.sin(s * 0.05), 0.5 + 0.04 * Math.sin(s * 0.04 - d * 0.3), luar * (1 - smoothstep(880, 930, s)));
    return lerp(lerp(selatan, raya, smoothstep(290, 330, s)), utara, smoothstep(676, 706, s));
  },
  tanjak: { from: 968, to: 1020, tinggi: 0.5 },
  cabang: [
    {
      nama: "Gang belakang", kata: "Dangkal, banyak polisi tidur", sisi: -1, from: 24, to: 158, jauh: 18, lebar: 2.7, landai: 32, dangkal: 0.12, dalam: 0.2,
      bumps: [66, 88, 112], lubang: 2, isi: [...pemotor([76, -1.9], [102, 1.9]), bak(120, -2)]
    },
    {
      nama: "Pinggir Kali Krukut", kata: "Lengang, airnya dalam", sisi: -1, from: 176, to: 340, jauh: 19, lebar: 2.9, landai: 34, dangkal: 0.32, dalam: 0.45,
      bumps: [], lubang: 3, isi: [...pemotor([258, 2.1]), bak(286, -2.2)]
    },
    {
      nama: "Belakang kafe", kata: "Tidak macet, agak sempit", sisi: 1, from: 240, to: 432, jauh: 19, lebar: 2.8, landai: 34, dangkal: 0.2, dalam: 0.3,
      bumps: [300, 352], lubang: 4, isi: [bajaj(284, 1.9, 0, 0), ...pemotor([318, -2], [340, 2], [376, -2])]
    },
    {
      nama: "Jalan kampung", kata: "Dangkal, banyak polisi tidur", sisi: -1, from: 412, to: 610, jauh: 19.5, lebar: 2.7, landai: 34, dangkal: 0.15, dalam: 0.24,
      bumps: [456, 484, 512, 544], lubang: 4, isi: [bak(470, -2), ...pemotor([498, 1.9], [528, -1.9], [560, 1.9])]
    },
    {
      nama: "Gang musala", kata: "Lengang, awas lubang", sisi: 1, from: 556, to: 752, jauh: 19, lebar: 2.9, landai: 34, dangkal: 0.22, dalam: 0.32,
      bumps: [646], lubang: 7, isi: [...pemotor([606, 2.1], [690, -2.1]), bajaj(662, 2, 0, 1)]
    },
    {
      nama: "Jalan pintas", kata: "Dangkal, sempit", sisi: -1, from: 712, to: 896, jauh: 18.5, lebar: 2.6, landai: 32, dangkal: 0.16, dalam: 0.26,
      bumps: [768, 842], lubang: 3, isi: [...pemotor([784, 1.8], [812, -1.8], [830, 1.8])]
    }
  ],
  lubang: [{ from: 14, to: 280, count: 10, selokan: true }, { from: 320, to: 660, count: 11 }, { from: 700, to: 970, count: 9 }],
  titipan: {
    nasi: [28, 60, 106, 150, 200, 250, 300, 336, 372, 410, 452, 496, 536, 580, 626, 664, 712, 748, 790, 826, 866, 906, 944],
    obat: [{ from: 190, to: 236, side: 1 }, { from: 380, to: 420, side: 1 }, { from: 500, to: 556, side: 1 }, { from: 780, to: 860, side: 1 }],
    kresek: [326, 516, 700, 866],
    angkut: [[330, 1], [440, 0.6], [586, 0.8], [716, 1.2], [816, 1.2]]
  },
  sampah: [[40, 280, 4], [320, 660, 5], [700, 880, 3]]
};
