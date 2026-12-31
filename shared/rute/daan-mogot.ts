import { lerp, smoothstep } from "../hitung.ts";
import { antre, bajaj, beton, bus, mobil, pemotor, type DefRute } from "./jenis.ts";

// Jalan Daan Mogot dari Halte Pulo Nangka ke Halte Damai. Lajur kanan lebih tinggi dan sisi kirinya lebih dalam,
// dan pengendara memotong lewat jalan kecil di seberang Kali Mookervart (docs/gameplay.md bagian 11).

export const DAAN_MOGOT: DefRute = {
  id: "daan-mogot", judul: "Daan Mogot", tujuan: "Halte Damai", finish: 1040,
  sectors: [
    { id: 1, name: "Jalan Daan Mogot, Pulo Nangka", short: "Pulo Nangka", from: 0, to: 330, riseCmPerMin: 1 },
    { id: 2, name: "Jalan Daan Mogot, Jembatan Gantung", short: "Jembatan Gantung", from: 330, to: 660, riseCmPerMin: 1.5 },
    { id: 3, name: "Jalan Daan Mogot, Taman Kota", short: "Taman Kota", from: 660, to: 1040, riseCmPerMin: 1.5 }
  ],
  bends: [[150, 214, -0.3], [388, 446, 0.35], [640, 700, -0.3], [896, 956, 0.28]],
  lebar: [[6, 5.5], [34, 9], [1012, 9], [1040, 7]],
  tunnel: null,
  canal: { from: 520, to: 1010, width: 2.6, depth: 1.5 },
  truk: { from: 1014, to: 506, lane: 7.2 },
  arus: { from: 530, to: 1000 },
  bumps: [120, 470],
  posts: [
    { id: 0, name: "Pos Siaga", s: -10, d: 0, from: -40, to: 2, side: 0, extra: 0 },
    { id: 1, name: "Bahu Jalan Daan Mogot", s: 246, d: -10.6, from: 232, to: 260, side: -1, extra: 4 },
    { id: 2, name: "Halte Jembatan Gantung", s: 500, d: -9.5, from: 486, to: 514, side: -1, extra: 3 },
    { id: 3, name: "Bahu dekat rel", s: 354, d: 10.6, from: 340, to: 368, side: 1, extra: 4 },
    { id: 4, name: "Halte Taman Kota", s: 830, d: -9.5, from: 816, to: 844, side: -1, extra: 3 },
    { id: 5, name: "Halte Damai", s: 1052, d: 0, from: 1040, to: 1085, side: 0, extra: 0 }
  ],
  obstacles: [
    bus(196, -3.4, -0.1), mobil(306, -5.6, 0.4, 2), beton(396, 0.6, 7), mobil(540, -3.6, 0.25, 4), bus(574, -3.6, 0.08), beton(716, 0.4, 7), mobil(778, 3.4, 0.2, 3), mobil(944, -4, -0.3, 6),
    // Sisi kiri yang dalam penuh antrean. Celah untuk pindah lajur ada setiap beberapa kendaraan.
    ...antre(74, -3, [1, 11, 2]), ...antre(80, -6.6, [20, 5]), ...antre(134, -3.4, [14, 3, 0]), ...antre(140, 0.2, [6, 4, 7]),
    ...antre(186, -3.4, [2, 13, 5]), ...antre(250, -3.6, [7, 10, 1]), ...antre(268, -0.1, [3, 21]), ...antre(280.6, 0.2, [0, 12]),
    ...antre(330, -3.6, [4, 14, 2]), ...antre(378, -3.4, [1, 5, 7]), ...antre(424, -3.6, [11, 3, 0]), ...antre(428, 0.1, [2, 6]),
    ...antre(468, -3.4, [20, 14, 5]), ...antre(530, -3.6, [1, 7]), ...antre(562, -3.6, [2, 12]), ...antre(560, 0.2, [6, 0, 5]),
    ...antre(660, -3.4, [13, 1, 21]), ...antre(700, -3.5, [7, 14, 3]), ...antre(752, 3.8, [2, 10, 4]), ...antre(764, 0.2, [5, 0]),
    ...antre(806, 3.8, [1, 11, 6]), ...antre(858, 3.7, [3, 14]), ...antre(862, 0.2, [7, 2, 20]), ...antre(936, -3.8, [4, 12, 5]),
    ...antre(964, -3.6, [0, 14, 1]), ...antre(1018, -3.4, [6, 3]), ...antre(1078, -5.2, [2, 5]),
    ...pemotor(
      [48, 3.4], [62, 1.4], [92, -5], [104, 3.2], [148, -1.6], [160, 4.8], [172, 1.2], [208, 1.4], [252, 1.6], [264, -1.5], [290, 5],
      [298, 1.6], [318, -1.4], [344, 1.4], [362, -1.6], [386, 5.2], [410, -1.6], [440, -1.8], [452, 1.4], [484, 1.4], [522, -1.4], [548, 1.6], [566, -1.7],
      [580, 2.2], [618, 1.3], [640, 1.2], [672, 0.6], [684, 1.2], [728, -5.6], [736, -6.8], [772, -6.2], [788, 1.4], [798, -1], [818, 0.4], [846, 1.8], [876, 1.2], [890, 1],
      [928, 1.4], [942, -1.4], [956, 1], [976, 1.6], [990, -1.2]
    )
  ],
  jalur: [[30, 3], [110, 4.6], [300, 4.8], [330, 4.6], [640, 4.4], [716, 4.4], [768, -5], [872, -5], [924, 3.4], [1000, 3], [1030, 0]],
  dalam(s, d, luar) {
    const kiri = smoothstep(6, -8, d) * 0.06;
    const dangkal = 0.2 + 0.03 * Math.sin(s * 0.04);
    const dalam = lerp(0.36, 0.48, smoothstep(300, 350, s)) + 0.04 * Math.sin(s * 0.03 + d * 0.25) + kiri;
    return lerp(dangkal, dalam, luar);
  },
  tanjak: { from: 1006, to: 1062, tinggi: 0.55 },
  cabang: [
    {
      nama: "Jalan kampung", kata: "Dangkal, banyak polisi tidur", sisi: -1, from: 44, to: 224, jauh: 24, lebar: 2.8, landai: 38, dangkal: 0.14, dalam: 0.23,
      bumps: [92, 118, 144, 172], lubang: 4, isi: [bajaj(104, -1.9, 0, 1), ...pemotor([130, 2], [158, -2])]
    },
    {
      nama: "Belakang pabrik", kata: "Lengang, awas lubang", sisi: 1, from: 118, to: 334, jauh: 24, lebar: 3.2, landai: 40, dangkal: 0.23, dalam: 0.35,
      bumps: [], lubang: 8, isi: [mobil(204, 2.1, 0.03, 3), ...pemotor([236, -2.3], [262, 2.3])]
    },
    {
      nama: "Gang pasar", kata: "Dangkal, ramai", sisi: -1, from: 268, to: 482, jauh: 24, lebar: 3, landai: 38, dangkal: 0.13, dalam: 0.2,
      bumps: [330, 384], lubang: 3, isi: [bajaj(322, 2.1, 0, 0), ...pemotor([346, -2.2], [360, 2.2], [378, -2.2], [396, 2.2]), bajaj(414, -2.1, 0, 1)]
    },
    {
      nama: "Seberang Kali Mookervart", kata: "Jalan potong, tidak kena ombak", sisi: 1, from: 540, to: 790, jauh: 27, lebar: 2.9, landai: 42, dangkal: 0.24, dalam: 0.36,
      bumps: [622, 700], lubang: 5, isi: [...pemotor([636, 2.1], [664, -2.1], [690, 2.1])]
    },
    {
      nama: "Jalan pinggir rel", kata: "Sepi, airnya dalam", sisi: -1, from: 584, to: 806, jauh: 24, lebar: 2.9, landai: 38, dangkal: 0.33, dalam: 0.45,
      bumps: [], lubang: 4, isi: [...pemotor([660, 2.1], [720, -2.1])]
    },
    {
      nama: "Gang warung", kata: "Dangkal, banyak polisi tidur", sisi: -1, from: 850, to: 1004, jauh: 23, lebar: 2.8, landai: 36, dangkal: 0.15, dalam: 0.24,
      bumps: [900, 926, 950], lubang: 2, isi: [...pemotor([912, -2], [938, 2])]
    }
  ],
  lubang: [{ from: 40, to: 320, count: 13 }, { from: 340, to: 640, count: 11 }, { from: 670, to: 1010, count: 13 }],
  titipan: {
    nasi: [30, 66, 100, 146, 186, 226, 262, 302, 342, 376, 414, 458, 496, 536, 574, 620, 658, 700, 746, 786, 834, 872, 924, 966],
    obat: [{ from: 90, to: 200, side: -1 }, { from: 340, to: 460, side: -1 }, { from: 620, to: 700, side: -1 }, { from: 870, to: 960, side: 1 }],
    kresek: [160, 330, 520, 744],
    angkut: [[154, 1.8], [312, 1.8], [446, 1.8], [634, 2.6], [882, -1]]
  },
  sampah: [[50, 320, 4], [340, 640, 4], [670, 1000, 4]]
};
