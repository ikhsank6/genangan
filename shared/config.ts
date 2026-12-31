// Semua angka gameplay. Penjelasannya di docs/gameplay.md, diubah di sini saja.

export const PROTOCOL_VERSION = "2";
export const MAP_ID = "jakarta-01";

export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;
export const PATCH_MS = 50;
export const INTERP_MS = 100;

export const MAX_PLAYERS = 4;
/** Lajur awal tiap pemain. Yang pertama di tengah, supaya pemain yang belum menyentuh tombol tidak langsung menabrak mobil parkir. */
export const START_LANES: readonly number[] = [0, -2.7, 2.7, 5.4];
export const RECONNECT_SECONDS = 60;
export const COUNTDOWN_MS = 3000;
/** Tim penolong menjemput yang belum sampai. */
export const EVACUATION_MS = 12 * 60_000;
/** Jam di cerita: berangkat 18.57, ditunggu di flyover `parMs` kemudian. Yang telat tetap sampai. */
export const JAM = { mulai: 18 * 60 + 57, parMs: 180_000 } as const;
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
    fast: 32 * KMH, deep: 19 * KMH, limit: 0.3, accel: 7.5, turn: 1.9, push: 1.5, drift: 0.3, halfW: 0.38, halfL: 0.95, height: 1.1
  },
  suv: {
    label: "Mobil", kalimat: "Tahan air, susah menyelip.",
    fast: 29 * KMH, deep: 22 * KMH, limit: 0.48, accel: 5.4, turn: 1.3, push: 0.9, drift: 0.12, halfW: 0.95, halfL: 2.25, height: 1.75
  },
  gerobak: {
    label: "Gerobak", kalimat: "Pelan, tidak pernah mogok.",
    fast: 26 * KMH, deep: 20 * KMH, limit: null, accel: 6.2, turn: 1.6, push: 0, drift: 0.3, halfW: 0.7, halfL: 1.25, height: 1.1
  },
  perahu: {
    label: "Perahu karet", kalimat: "Ngebut di air dalam, seret di air dangkal.",
    fast: 20 * KMH, deep: 34 * KMH, limit: null, accel: 4.6, turn: 1.3, push: 0, drift: 0.8, halfW: 0.85, halfL: 1.75, height: 0.6
  }
};

/** Rupa motor. Kemampuannya sama. */
export const MOTOR_STYLES = [
  { id: 0, label: "Bebek merah" },
  { id: 1, label: "Matic striping" },
  { id: 2, label: "Matic bongsor" },
  { id: 3, label: "Bebek toska" },
  { id: 4, label: "Motor klasik" }
] as const;

/** Rupa mobil. Ukuran badan dan kemampuannya sama. */
export const CAR_STYLES = [
  { id: 0, label: "SUV toska" },
  { id: 1, label: "MPV putih" },
  { id: 2, label: "Crossover merah" },
  { id: 3, label: "Van hitam" },
  { id: 4, label: "Angkot biru" },
  { id: 5, label: "Angkot kuning" },
  { id: 6, label: "Listrik mungil" },
  { id: 7, label: "Taksi biru" }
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
  boatDry: 11 * KMH,
  reverse: 2,
  brake: 9,
  coast: 2.2,
  gravity: 14,
  /** Setir lepas: kendaraan meluruskan diri mengikuti jalan, per detik. */
  align: 1.7,
  /** Dorongan ke atas dari polisi tidur pada laju 7 m/s. Hanya sentakan, bukan lompatan. */
  bump: 1.3,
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

export const HOLES = { radius: 0.45, seconds: 1.4, pop: 1.4, clearOfStart: 10, sight: 34 } as const;

/** Truk yang melawan arah di lajur kanan Jalan Rasuna Said. Masuk dan keluar lewat jalan samping. */
export const TRUK = {
  /** Jarak antartruk dan truk pertama, milidetik. */
  every: 30_000, first: 6_000,
  speed: 9, lane: 7.2, halfW: 1.25, halfL: 3.6,
  /** Mulut jalan samping tempat masuk dan keluar, dan panjangnya. */
  from: 1008, to: 556, side: 20,
  /** Haluan airnya sudah mendorong sejauh ini di depan bemper, dan sekuat ini, m/s. */
  shove: 3, push: 8
} as const;
/** Ombak dari truk: menyapu jalan dari kanan ke kiri di belakang bempernya. */
export const OMBAK = {
  /** Meter ke samping untuk tiap meter truk melaju. */
  spread: 0.42, height: 0.55,
  /** Yang melaju di bawah ini, m/s, lolos: airnya tidak masuk ke knalpot. */
  calm: 2.6,
  /** Poinnya hanya sekali untuk tiap potong jalan sepanjang ini, meter. */
  patch: 60,
  wet: 25, slow: 0.45,
  /** Peringatan muncul selama ini sebelum ombaknya sampai, detik. */
  warn: 1.7
} as const;

/** Yang diambil dengan melewatinya. `value` = poin sebelum dikali kombo, 0 = hanya alat. */
export type ItemKind = "nasi" | "obat" | "kucing" | "kresek" | "angkut";
export interface ItemSpec { label: string; value: number; /** Detik sampai muncul lagi, 0 = sekali saja. */ again: number }
export const ITEMS: Record<ItemKind, ItemSpec> = {
  nasi: { label: "Nasi bungkus", value: 10, again: 0 },
  obat: { label: "Obat posko", value: 50, again: 0 },
  kucing: { label: "Kucing oren", value: 200, again: 0 },
  kresek: { label: "Kresek knalpot", value: 0, again: 6 },
  angkut: { label: "Ojek gerobak", value: 0, again: 10 }
};
/** Ojek gerobak: warga mengangkut motor melewati air dalam. Kebal air, lubang, dan ombak, tapi pelan. Mengerem = turun lebih cepat. */
export const ANGKUT = { seconds: 7, laju: 4.6 } as const;
export const ITEM_REACH = 0.75;
/** Kucing di atap mobil terjangkau dari samping mobilnya. */
export const CAT_REACH = 1.9;

/** Aksi berisiko. Masing-masing memberi poin dikali kombo, lalu menaikkan kombonya. */
export type TrickKind = "mepet" | "ombak" | "bantu";
export const TRICKS: Record<TrickKind, { label: string; points: number }> = {
  mepet: { label: "Mepet", points: 50 },
  ombak: { label: "Lolos ombak", points: 100 },
  bantu: { label: "Bantu teman", points: 100 }
};
/** Kombo kembali ke 1 saat menabrak, masuk lubang, mogok, atau tersapu ombak. */
export const COMBO_MAX = 5;
/** Celah ke badan rintangan yang dihitung mepet, dan laju terendahnya, m/s. */
export const MEPET = { gap: 0.65, speed: 4 } as const;
/** Poin untuk tiap detik sebelum 19.00. */
export const EARLY_POINTS = 20;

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
