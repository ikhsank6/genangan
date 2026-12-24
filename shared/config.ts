// Semua angka gameplay. Nilai awal dari PRD, diubah di sini saja.

export const PROTOCOL_VERSION = "1";
export const MAP_ID = "jakarta-01";

export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;
export const PATCH_MS = 50;
export const INTERP_MS = 100;

export const MAX_PLAYERS = 4;
export const RECONNECT_SECONDS = 60;
export const COUNTDOWN_MS = 3000;
/** Tim penolong menjemput yang belum sampai. */
export const EVACUATION_MS = 12 * 60_000;
/** Waktu untuk yang lain setelah orang pertama tiba. */
export const LAST_CALL_MS = 60_000;
/** Yang menyusul muncul sejauh ini di belakang pemain paling belakang. */
export const JOIN = { behind: 5, reach: 40 } as const;

export const KMH = 1 / 3.6;

export type VehicleType = "motor" | "suv" | "gerobak" | "perahu";
export const VEHICLE_TYPES: readonly VehicleType[] = ["motor", "suv", "gerobak", "perahu"];

export interface VehicleSpec {
  label: string;
  /** Satu kalimat di lobi. */
  kalimat: string;
  /** Laju di air dangkal dan di air dalam, m/s. */
  fast: number;
  deep: number;
  /** Kedalaman yang masih aman untuk mesin, meter. null = tidak punya mesin, tidak bisa mogok. */
  limit: number | null;
  accel: number;
  /** Laju belok, rad/s. */
  turn: number;
  /** Laju ke atas saat melompat, m/s. */
  jump: number;
  /** Laju saat didorong karena mogok, m/s. */
  push: number;
  /** Seberapa kuat arus menyeretnya, 0..1. */
  drift: number;
  halfW: number;
  halfL: number;
  height: number;
}

export const VEHICLES: Record<VehicleType, VehicleSpec> = {
  motor: {
    label: "Motor", kalimat: "Lincah, tapi gampang mogok.",
    fast: 23 * KMH, deep: 14 * KMH, limit: 0.3, accel: 5.5, turn: 1.9, jump: 4.8, push: 1.5, drift: 0.3, halfW: 0.38, halfL: 0.95, height: 1.1
  },
  suv: {
    label: "Mobil", kalimat: "Tahan air, susah menyelip.",
    fast: 21 * KMH, deep: 16 * KMH, limit: 0.48, accel: 3.8, turn: 1.15, jump: 3.4, push: 0.9, drift: 0.12, halfW: 0.95, halfL: 2.25, height: 1.75
  },
  gerobak: {
    label: "Gerobak", kalimat: "Pelan, tidak pernah mogok.",
    fast: 18 * KMH, deep: 14 * KMH, limit: null, accel: 4.5, turn: 1.6, jump: 3.8, push: 0, drift: 0.3, halfW: 0.7, halfL: 1.25, height: 1.1
  },
  perahu: {
    label: "Perahu karet", kalimat: "Ngebut di air dalam, seret di air dangkal.",
    fast: 14 * KMH, deep: 24 * KMH, limit: null, accel: 3, turn: 1.3, jump: 3.2, push: 0, drift: 0.8, halfW: 0.85, halfL: 1.75, height: 0.6
  }
};

/** Rupa motor. Kemampuannya sama. */
export const MOTOR_STYLES = [
  { id: 0, label: "Bebek lawas" },
  { id: 1, label: "Matic merah" },
  { id: 2, label: "Matic bongsor" },
  { id: 3, label: "Bebek biru" }
] as const;

/** Rupa mobil. Ukuran badan dan kemampuannya sama. */
export const CAR_STYLES = [
  { id: 0, label: "SUV kotak" },
  { id: 1, label: "MPV putih" },
  { id: 2, label: "Crossover merah" },
  { id: 3, label: "Van hitam" },
  { id: 4, label: "Angkot biru" }
] as const;

export const STYLES: Record<VehicleType, readonly { id: number; label: string }[]> = {
  motor: MOTOR_STYLES,
  suv: CAR_STYLES,
  gerobak: [{ id: 0, label: "Gerobak kayu" }],
  perahu: [{ id: 0, label: "Perahu oranye" }]
};
/** Rupa yang tidak ada untuk jenis itu kembali ke rupa pertama. */
export const styleFor = (type: VehicleType, style: number): number => (STYLES[type][style] ? style : 0);

/** Aturan naik kendaraan. Dipakai shared/ride.ts. */
export const RIDE = {
  /** Kedalaman tempat laju `fast` dan `deep` berlaku penuh, meter. */
  shallow: 0.3,
  deepAt: 0.6,
  /** Jalan kering sedikit lebih kencang. Perahu di jalan kering digotong. */
  dryBoost: 1.15,
  boatDry: 7 * KMH,
  reverse: 2,
  brake: 9,
  coast: 2.2,
  gravity: 14,
  /** Setir lepas: kendaraan meluruskan diri mengikuti jalan, per detik. */
  align: 1.7,
  /** Dorongan ke atas dari polisi tidur pada laju 7 m/s. */
  bump: 2.6,
  /** Pengali laju saat menerjang sampah. */
  trash: 0.55,
  trashRadius: 0.7
} as const;

export const WET = {
  /** Kenaikan per detik tepat di atas batas, dan tambahannya sampai `deepOver` meter di atas batas. */
  rise: 7,
  riseMore: 13,
  deepOver: 0.2,
  dry: 15,
  /** Mogok: kering sendiri pelan-pelan, jadi tidak pernah buntu. */
  stalledDry: 3,
  /** Satu ketukan E. */
  tap: 4,
  tapsPerSecond: 8,
  startBelow: 40,
  hole: 12
} as const;
export const SHIELD = { started: 3, hole: 1.5, kresek: 9 } as const;
/** Jarak menolong teman yang mogok, meter. */
export const HELP_RANGE = 7;

export const HOLES = { radius: 0.45, seconds: 1.4, pop: 4.2, clearOfStart: 10, sight: 34 } as const;

/** Yang diambil dengan melewatinya. `value` 0 = bukan titipan. */
export type ItemKind = "nasi" | "obat" | "kucing" | "kresek";
export interface ItemSpec { label: string; value: number; /** Detik sampai muncul lagi, 0 = sekali saja. */ again: number }
export const ITEMS: Record<ItemKind, ItemSpec> = {
  nasi: { label: "Nasi bungkus", value: 1, again: 0 },
  obat: { label: "Obat posko", value: 5, again: 0 },
  kucing: { label: "Kucing oren", value: 10, again: 0 },
  kresek: { label: "Kresek knalpot", value: 0, again: 6 }
};
export const ITEM_REACH = 0.75;
/** Bagian titipan yang terkumpul untuk bintang kedua dan ketiga. */
export const STARS = [0.4, 0.7] as const;
/** Nilai akhir. `par` = detik tempat bonus waktu habis. */
export const POINTS = { item: 10, help: 50, second: 2, par: 480 } as const;

export const TRASH_COUNT = 12;

export const PHRASES = [
  "Awas lubang!",
  "Gas terus!",
  "Pelan!",
  "Berhenti!",
  "Kiri",
  "Kanan",
  "Dorong!",
  "Tolong!"
] as const;

export const CHAT = { maxLength: 120, burst: 5, windowMs: 10_000 } as const;
export const NAME = { min: 2, max: 16 } as const;

/** Satu warna = satu tokoh. Memilih tokoh di beranda berarti memilih warnanya. */
export const COLORS = [
  { id: "merah", label: "Merah", hex: "#d9503f", tokoh: "Sari", kalimat: "Kurir malam. Belum pernah telat." },
  { id: "kuning", label: "Kuning", hex: "#f2c230", tokoh: "Jaja", kalimat: "Tukang parkir. Hafal semua lubang." },
  { id: "biru", label: "Biru", hex: "#3f8fd2", tokoh: "Rojak", kalimat: "Ojek pangkalan. Tahu jalan tikus." },
  { id: "hijau", label: "Hijau", hex: "#4caf6d", tokoh: "Bu Tini", kalimat: "Tukang sayur. Banjir tetap jualan." },
  { id: "ungu", label: "Ungu", hex: "#9a78d0", tokoh: "Dewa", kalimat: "Anak band. Gitarnya sudah diungsikan." },
  { id: "oranye", label: "Oranye", hex: "#e8853a", tokoh: "Pak Gino", kalimat: "Relawan RT. Pensiun cuma di kertas." }
] as const;
export type ColorId = (typeof COLORS)[number]["id"];
export const colorHex = (id: string): string => COLORS.find((c) => c.id === id)?.hex ?? COLORS[0].hex;

export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
