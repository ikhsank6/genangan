// Bentuk data satu rute. Koordinatnya dijelaskan di shared/map.ts.

export type MisiId = "mampang" | "kemang" | "daan-mogot";

export interface Sector { id: number; name: string; short: string; from: number; to: number; riseCmPerMin: number }

export interface SafePost { id: number; name: string; s: number; d: number; from: number; to: number; side: -1 | 0 | 1; extra: number }

/** `gaya` = nomor CAR_STYLES, MOTOR_STYLES, rupa truk 0 sampai 4 (4 = bus sedang), atau rupa bajaj 0 dan 1. `macet` = yang masih menyala dan mengantre, bukan yang mogok. Motor ada penunggangnya. */
export interface Obstacle { kind: "mobil" | "motor" | "truk" | "bus" | "bajaj" | "beton" | "bak"; s: number; d: number; halfW: number; halfL: number; h: number; turn: number; gaya?: number; macet?: boolean }

type Kunci = readonly (readonly [number, number])[];

/** Jalan lain di samping jalan utama: keluar di `from`, sejajar, lalu menyambung lagi di `to`. Semua kendaraan bisa lewat. */
export interface Cabang {
  nama: string;
  /** Alasan memilihnya, ditulis di papan sebelum persimpangan. */
  kata: string;
  sisi: -1 | 1;
  from: number;
  to: number;
  /** Jarak as jalannya dari as jalan utama saat sejajar, dan setengah lebarnya, meter. */
  jauh: number;
  lebar: number;
  /** Panjang belokan keluar dan masuknya. */
  landai: number;
  /** Kedalaman di jalurnya dan di pinggirnya pada menit 0. */
  dangkal: number;
  dalam: number;
  bumps: readonly number[];
  lubang: number;
  /** `d` dihitung dari as cabang ini. */
  isi: readonly Obstacle[];
}

export interface DefRute {
  id: MisiId;
  /** Tulisan di pilihan misi. */
  judul: string;
  tujuan: string;
  finish: number;
  sectors: readonly Sector[];
  /** Tikungan [dari, sampai, sudut]. Sudut positif = ke kiri. */
  bends: readonly (readonly [number, number, number])[];
  /** Setengah lebar jalan utama. */
  lebar: Kunci;
  tunnel: { from: number; to: number; height: number } | null;
  /** Saluran terbuka di kanan jalan. Kendaraan tertahan tiang di tepinya. */
  canal: { from: number; to: number; width: number; depth: number } | null;
  /** Truk melawan arah di lajur kanan. Masuk dan keluar lewat jalan samping. */
  truk: { from: number; to: number; lane: number } | null;
  /** Arus menyamping. */
  arus: { from: number; to: number } | null;
  bumps: readonly number[];
  posts: readonly SafePost[];
  obstacles: readonly Obstacle[];
  /** Tengah jalur dangkal. */
  jalur: Kunci;
  /** Kedalaman jalan utama pada menit 0. `luar` = 0 di jalur dangkal, 1 di luarnya. */
  dalam(s: number, d: number, luar: number): number;
  /** Tanjakan kering di ujung rute. */
  tanjak: { from: number; to: number; tinggi: number };
  cabang: readonly Cabang[];
  /** `selokan` = kebanyakan lubangnya di dekat selokan. */
  lubang: readonly { from: number; to: number; count: number; selokan?: boolean }[];
  titipan: {
    /** Awal tiap deret nasi bungkus. Deretnya mengikuti jalur dangkal, jadi sekaligus menunjukkan jalan. */
    nasi: readonly number[];
    obat: readonly { from: number; to: number; side: -1 | 1 }[];
    kresek: readonly number[];
    /** Ojek gerobak menunggu tepat sebelum airnya dalam: `[s, d]`. */
    angkut: readonly (readonly [number, number])[];
  };
  /** Sampah hanyut: [dari, sampai, banyaknya]. */
  sampah: readonly (readonly [number, number, number])[];
}

const CAR_TOP = 1.7;
/** Nomor gaya mulai dari sini di dalam antrean adalah truk. Badannya lebih lebar ke kanan, jadi celah di kirinya tetap. */
const TRUK = 10;
/** Dan mulai dari sini bajaj: lebih kecil dari mobil. */
const BAJAJ = 20;
/** Antrean macet, disusun ke belakang dari kendaraan terdepan di `s`. */
export const antre = (s: number, d: number, gaya: readonly number[]): Obstacle[] =>
  gaya.map((g, i) => {
    const at = { s: s - i * 6.3, d: d + ((i * 7) % 3 - 1) * 0.12, turn: ((i * 5) % 3 - 1) * 0.035, macet: true };
    if (g >= BAJAJ) return { ...at, kind: "bajaj", halfW: 0.66, halfL: 1.34, h: CAR_TOP, gaya: g - BAJAJ };
    return g < TRUK ? { ...at, kind: "mobil", halfW: 0.9, halfL: 2.1, h: CAR_TOP, gaya: g } : { ...at, kind: "truk", d: at.d + 0.22, halfW: 1.12, halfL: 3.05, h: 2.9, gaya: g - TRUK };
  });

/** Pemotor yang terjebak macet, masing-masing `[s, d]`. */
export const pemotor = (...at: readonly (readonly [number, number])[]): Obstacle[] =>
  at.map(([s, d], i) => ({
    kind: "motor", s, d, halfW: 0.42, halfL: 0.95, h: CAR_TOP, turn: ((i * 5) % 7 - 3) * 0.05, gaya: (i * 3 + Math.round(s)) % 5, macet: true
  }));

/** Yang diparkir atau mogok. */
export const mobil = (s: number, d: number, turn: number, gaya: number): Obstacle => ({ kind: "mobil", s, d, halfW: 0.9, halfL: 2.1, h: CAR_TOP, turn, gaya });
export const bajaj = (s: number, d: number, turn: number, gaya: number): Obstacle => ({ kind: "bajaj", s, d, halfW: 0.66, halfL: 1.34, h: CAR_TOP, turn, gaya });
export const bak = (s: number, d: number, turn = 0): Obstacle => ({ kind: "bak", s, d, halfW: 0.5, halfL: 0.8, h: 1, turn });
export const beton = (s: number, d: number, halfL: number): Obstacle => ({ kind: "beton", s, d, halfW: 0.25, halfL, h: 0.95, turn: 0 });
export const bus = (s: number, d: number, turn: number): Obstacle => ({ kind: "bus", s, d, halfW: 1.25, halfL: 5.4, h: 3.1, turn });
