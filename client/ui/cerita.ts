import type { Outcome } from "../../shared/state.ts";

// Teks cerita di layar. Sumber tiap kejadian ada di docs/riset-cerita.md, jangan menambah kalimat tanpa sumber.

/** Satu kalimat untuk tiap babak. Nama jalannya dari shared/map.ts. */
export const CHAPTER_STORY: Readonly<Record<number, string>> = {
  1: "Ada yang ke kantor naik perahu karet. Kita coba dulu yang ada.",
  2: "Pompanya menyala, airnya belum habis.",
  3: "Cuma satu lajur yang dangkal. Gantian."
};

/** Kata utama dan kalimatnya di layar hasil. */
export const ENDING: Readonly<Record<Outcome, readonly [string, string]>> = {
  "": ["Selesai", ""],
  menang: ["Sampai!", "Flyover Kuningan, kering. Tinggal absen."],
  evakuasi: ["Dijemput", "Tim penolong datang duluan. Kantor sudah dikabari."]
};

export const FACTS: readonly string[] = [
  "Januari 2026, seorang pekerja di Pondok Karya naik perahu karet ke kantor. Kantornya tidak libur.",
  "Maret 2026, Underpass Mampang ditutup. Airnya 40 sampai 50 cm.",
  "Juli 2025, hanya satu lajur Jalan Rasuna Said yang bisa dilewati. Pengendara bergantian.",
  "Mei 2026, ojek gerobak di Kembangan menyeberangkan motor dengan ongkos Rp20 ribu.",
  "Januari 2026, seorang pengantin di Kapuk digendong melewati genangan ke pelaminan.",
  "Maret 2025, warga Pejaten Timur memancing di depan sekolah yang terendam. Dapat lele.",
  "Februari 2020, penjual mie ayam di Sunter tetap buka. Pembelinya naik ke kursi."
];

/** Satu cerita warga per permainan, sama untuk semua orang di armada itu. */
export const factFor = (runId: string): string => FACTS[[...runId].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % FACTS.length];
