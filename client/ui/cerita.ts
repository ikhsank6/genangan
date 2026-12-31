import { COLORS, type ColorId } from "../../shared/config.ts";
import type { Outcome } from "../../shared/state.ts";

// Teks cerita di layar. Kejadian nyata bersumber dari docs/gameplay.md, jangan menambah kalimat tanpa sumber.
// Orang yang menunggu dan pesannya karangan.

interface Chat { tanya: string; jawab: string }
export interface Penunggu {
  /** Siapa yang menunggu di flyover. */
  nama: string;
  awal: string;
  /** Pesannya saat masuk babak 2 dan 3, beserta balasan pemain. */
  jalan: Readonly<Record<number, Chat>>;
  tepat: string;
  telat: string;
}
export const PENUNGGU: Readonly<Record<ColorId, Penunggu>> = {
  merah: {
    nama: "Bu Wati", awal: "Mbak Sari, paket saya sampai jam 7, kan?",
    jalan: { 2: { tanya: "Mbak, posisi di mana?", jawab: "Udah deket, Bu!" }, 3: { tanya: "Dari tadi udah deket terus.", jawab: "Ini beneran, Bu. Lagi di Rasuna." } },
    tepat: "Paketnya kering! Bintang lima, Mbak.", telat: "Gapapa telat, yang penting Mbak selamat."
  },
  kuning: {
    nama: "Bang Oman", awal: "Ja, shift saya habis jam 7. Gantian, ya.",
    jalan: { 2: { tanya: "Ja, jangan bilang belum berangkat.", jawab: "Udah di underpass, Bang!" }, 3: { tanya: "Itu kerjaan parkir, bukan ngumpet.", jawab: "Lima menit lagi!" } },
    tepat: "Tumben tepat waktu. Peluitnya di laci.", telat: "Saya lembur jadinya. Kopi kamu yang bayar."
  },
  biru: {
    nama: "Kak Nisa", awal: "Bang, saya di bawah flyover. Jam 7, ya.",
    jalan: { 2: { tanya: "Bang, di peta kok diam aja?", jawab: "Nunggu giliran, Kak." }, 3: { tanya: "Abang belok ke mana itu?", jawab: "Ngikutin yang dangkal, Kak." } },
    tepat: "Cepat banget. Ini banjir, lho, Bang.", telat: "Saya sempat makan dulu, Bang. Aman."
  },
  hijau: {
    nama: "Dapur posko", awal: "Bu Tini, sayurnya ditunggu jam 7. Mau dimasak buat warga.",
    jalan: { 2: { tanya: "Bu, airnya sudah mendidih.", jawab: "Kecilin dulu apinya!" }, 3: { tanya: "Kangkungnya aman, Bu?", jawab: "Aman. Malah makin segar." } },
    tepat: "Pas! Malam ini semua kebagian sayur.", telat: "Telat sedikit, Bu. Yang penting semua makan."
  },
  ungu: {
    nama: "Raka drummer", awal: "Wa, kita main jam 7. Gue udah di lokasi.",
    jalan: { 2: { tanya: "Wa, cek sound tinggal kamu.", jawab: "OTW, dikit lagi!" }, 3: { tanya: "Penontonnya udah tiga orang!", jawab: "Tahan, jangan sampai pulang!" } },
    tepat: "Pas lagu pertama. Naik, Wa!", telat: "Gue solo drum dua lagu. Buruan naik."
  },
  oranye: {
    nama: "Posko RW", awal: "Pak Gino, obatnya bisa sampai jam 7?",
    jalan: { 2: { tanya: "Pak, lewat mana?", jawab: "Lewat yang masih kelihatan jalannya." }, 3: { tanya: "Pelan saja, Pak.", jawab: "Ini sudah pelan." } },
    tepat: "Obatnya lengkap. Terima kasih, Pak.", telat: "Sudah sampai, Pak. Duduk dulu, ada teh."
  }
};
/** Warna pemain datang sebagai id atau hex. */
export const penungguOf = (color: string): Penunggu => PENUNGGU[COLORS.find((c) => c.id === color || c.hex === color)?.id ?? COLORS[0].id];

export interface Kejadian { kapan: string; /** Tinggi air tertinggi yang diberitakan, cm. 0 = kering. */ cm: number; tinggi: string; catatan: string; /** Di papan nama jalan saat bermain. */ singkat: string }
/** Banjir yang benar-benar terjadi di tiap ruas rute, menurut nomor babak di shared/map.ts. */
export const KEJADIAN: Readonly<Record<number, Kejadian>> = {
  1: { kapan: "13 Desember 2026", cm: 90, tinggi: "90 cm", catatan: "Puncaknya 90 cm, kendaraan tidak bisa lewat. Di game airnya sudah mulai surut.", singkat: "13 Desember 2026, air di sini sampai 90 cm." },
  2: { kapan: "8 Maret 2026", cm: 50, tinggi: "40 sampai 50 cm", catatan: "Ditutup sementara, airnya dipompa petugas.", singkat: "8 Maret 2026, ditutup. Airnya sampai 50 cm." },
  3: { kapan: "7 Juli 2025", cm: 40, tinggi: "40 cm", catatan: "Hanya satu lajur yang bisa dilewati. Pengendara bergantian.", singkat: "7 Juli 2025, cuma satu lajur yang bisa lewat." }
};

/** Kata utama di layar hasil. */
export const ENDING: Readonly<Record<Outcome, string>> = { "": "Selesai", menang: "Sampai!", evakuasi: "Dijemput" };
export const EVACUATED = "Tim penolong datang duluan. Yang menunggu sudah dikabari.";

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
