import { COLORS, type ColorId } from "../../shared/config.ts";
import { RUTE, type MisiId } from "../../shared/map.ts";
import type { Outcome } from "../../shared/state.ts";

// Teks cerita di layar. Kejadian nyata bersumber dari docs/gameplay.md, jangan menambah kalimat tanpa sumber.
// Orang yang menunggu dan pesannya karangan.

interface Chat { tanya: string; jawab: string }
export interface Penunggu {
  /** Siapa yang menunggu di tujuan. Kalimatnya harus cocok untuk semua misi. */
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
    jalan: { 2: { tanya: "Mbak, posisi di mana?", jawab: "Udah deket, Bu!" }, 3: { tanya: "Dari tadi udah deket terus.", jawab: "Ini beneran, Bu. Dikit lagi." } },
    tepat: "Paketnya kering! Bintang lima, Mbak.", telat: "Gapapa telat, yang penting Mbak selamat."
  },
  kuning: {
    nama: "Bang Oman", awal: "Ja, shift saya habis jam 7. Gantian, ya.",
    jalan: { 2: { tanya: "Ja, jangan bilang belum berangkat.", jawab: "Udah setengah jalan, Bang!" }, 3: { tanya: "Itu kerjaan parkir, bukan ngumpet.", jawab: "Lima menit lagi!" } },
    tepat: "Tumben tepat waktu. Peluitnya di laci.", telat: "Saya lembur jadinya. Kopi kamu yang bayar."
  },
  biru: {
    nama: "Kak Nisa", awal: "Bang, saya di titik jemput. Jam 7, ya.",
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
/** Banjir yang benar-benar terjadi di tiap ruas rute, menurut misi dan nomor babaknya. */
const KEJADIAN: Readonly<Record<MisiId, Readonly<Record<number, Kejadian>>>> = {
  mampang: {
    1: { kapan: "13 Desember 2026", cm: 90, tinggi: "90 cm", catatan: "Puncaknya 90 cm, kendaraan tidak bisa lewat. Di game airnya sudah mulai surut.", singkat: "13 Desember 2026, air di sini sampai 90 cm." },
    2: { kapan: "8 Maret 2026", cm: 50, tinggi: "40 sampai 50 cm", catatan: "Ditutup sementara, airnya dipompa petugas.", singkat: "8 Maret 2026, ditutup. Airnya sampai 50 cm." },
    3: { kapan: "7 Juli 2025", cm: 40, tinggi: "40 cm", catatan: "Hanya satu lajur yang bisa dilewati. Pengendara bergantian.", singkat: "7 Juli 2025, cuma satu lajur yang bisa lewat." }
  },
  kemang: {
    1: { kapan: "4 Oktober 2022", cm: 15, tinggi: "10 sampai 15 cm", catatan: "Tercatat di Jalan Kemang Selatan X. Kali Mampang dan Kali Krukut meluap.", singkat: "4 Oktober 2022, Kemang Selatan X tergenang 10 sampai 15 cm." },
    2: { kapan: "30 Oktober 2025", cm: 100, tinggi: "1 meter", catatan: "Jalannya ditutup dua hari. Di game airnya sudah mulai surut.", singkat: "30 Oktober 2025, airnya sampai 1 meter. Ditutup dua hari." },
    3: { kapan: "18 November 2025", cm: 50, tinggi: "50 cm", catatan: "Kendaraan dialihkan. Jalannya dibuka lagi sekitar pukul 16.30.", singkat: "18 November 2025, air di sini 50 cm. Kendaraan dialihkan." }
  },
  "daan-mogot": {
    1: { kapan: "12 Januari 2026", cm: 20, tinggi: "20 cm", catatan: "Sisi kiri lebih dalam. Banyak motor mogok dan didorong.", singkat: "12 Januari 2026, tergenang 20 cm. Sisi kiri lebih dalam." },
    2: { kapan: "23 Januari 2026", cm: 60, tinggi: "60 cm", catatan: "Hanya kendaraan besar yang bisa lewat.", singkat: "23 Januari 2026, airnya 60 cm. Hanya kendaraan besar yang lewat." },
    3: { kapan: "22 Januari 2026", cm: 40, tinggi: "40 cm", catatan: "Di sekitar Halte Taman Kota. Lajur paling kanan lebih tinggi.", singkat: "22 Januari 2026, airnya 40 cm. Lajur kanan lebih tinggi." }
  }
};
export const kejadianDi = (babak: number): Kejadian => KEJADIAN[RUTE.id][babak];

/** Kata utama di layar hasil. */
export const ENDING: Readonly<Record<Outcome, string>> = { "": "Selesai", menang: "Sampai!", evakuasi: "Dijemput" };
export const EVACUATED = "Tim penolong datang duluan. Yang menunggu sudah dikabari.";

const FACTS: readonly string[] = [
  "Januari 2026, seorang pekerja di Pondok Karya naik perahu karet ke kantor. Kantornya tidak libur.",
  "Maret 2026, Underpass Mampang ditutup. Airnya 40 sampai 50 cm.",
  "Juli 2025, hanya satu lajur Jalan Rasuna Said yang bisa dilewati. Pengendara bergantian.",
  "Mei 2026, ojek gerobak di Kembangan menyeberangkan motor dengan ongkos Rp20 ribu.",
  "Januari 2026, seorang pengantin di Kapuk digendong melewati genangan ke pelaminan.",
  "Maret 2025, warga Pejaten Timur memancing di depan sekolah yang terendam. Dapat lele.",
  "Februari 2020, penjual mie ayam di Sunter tetap buka. Pembelinya naik ke kursi."
];

/** Cerita dari jalan yang baru dilewati, didahulukan dari cerita umum. */
const FACTS_DI: Readonly<Record<MisiId, readonly string[]>> = {
  mampang: FACTS.slice(0, 3),
  kemang: ["Januari 2020, air di Jalan Kemang Utara IX sampai 2 meter. Warganya dijemput perahu karet."],
  "daan-mogot": ["Januari 2026, antrean di Jalan Daan Mogot sampai 5,5 km. Sebagian motor melawan arah lewat jalur busway."]
};
/** Satu cerita warga per permainan, sama untuk semua orang di armada itu. */
export function factFor(runId: string, misi: MisiId): string {
  const pilihan = [...FACTS_DI[misi], ...FACTS.slice(3)];
  return pilihan[[...runId].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % pilihan.length];
}
