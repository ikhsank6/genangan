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
export const EVACUATION_MS = 20 * 60_000;

export const KMH = 1 / 3.6;

export type VehicleType = "motor" | "suv" | "gerobak" | "perahu";
export const VEHICLE_TYPES: readonly VehicleType[] = ["motor", "suv", "gerobak", "perahu"];

export interface VehicleSpec {
  label: string;
  engine: boolean;
  /** Tinggi lubang knalpot dan filter udara dari jalan, meter. */
  exhaust: number;
  filter: number;
  seats: number;
  drySpeed: number;
  wetSpeed: number;
  /** Kedalaman minimum supaya bisa bergerak sendiri (perahu). */
  minDepth: number;
  /** Batas kedalaman kerja. */
  maxDepth: number;
  /** Laju dorong untuk 1, 2, dan 3 orang, m/s. */
  push: readonly [number, number, number];
  halfW: number;
  halfL: number;
  height: number;
  mass: number;
  accel: number;
  /** Laju belok maksimum, rad/s. */
  turn: number;
  wheels: readonly (readonly [number, number])[];
  strength: string;
  weakness: string;
}

export const VEHICLES: Record<VehicleType, VehicleSpec> = {
  motor: {
    label: "Motor",
    engine: true,
    exhaust: 0.3,
    filter: 0.45,
    seats: 2,
    drySpeed: 40 * KMH,
    wetSpeed: 15 * KMH,
    minDepth: 0,
    maxDepth: 0.45,
    push: [1.0, 1.6, 1.6],
    halfW: 0.38,
    halfL: 0.95,
    height: 1.1,
    mass: 110,
    accel: 3.2,
    turn: 1.5,
    wheels: [[0, 0.65], [0, -0.65]],
    strength: "Lincah dan mudah didorong",
    weakness: "Paling cepat mogok"
  },
  suv: {
    label: "Mobil",
    engine: true,
    exhaust: 0.45,
    filter: 0.75,
    seats: 4,
    drySpeed: 60 * KMH,
    wetSpeed: 20 * KMH,
    minDepth: 0,
    maxDepth: 0.75,
    push: [0.25, 0.6, 1.0],
    halfW: 0.95,
    halfL: 2.25,
    height: 1.75,
    mass: 1900,
    accel: 2.6,
    turn: 0.85,
    wheels: [[-0.75, 1.4], [0.75, 1.4], [-0.75, -1.4], [0.75, -1.4]],
    strength: "Tahan air dalam, bisa menarik",
    weakness: "Berat, ombaknya mengganggu motor"
  },
  gerobak: {
    label: "Gerobak",
    engine: false,
    exhaust: 0,
    filter: 0,
    seats: 3,
    drySpeed: 0,
    wetSpeed: 0,
    minDepth: 0,
    maxDepth: 0.9,
    push: [1.0, 1.4, 1.4],
    halfW: 0.7,
    halfL: 1.25,
    height: 1.1,
    mass: 90,
    accel: 2,
    turn: 0.9,
    wheels: [[-0.65, 0], [0.65, 0]],
    strength: "Membawa motor di air dalam",
    weakness: "Lambat, butuh orang"
  },
  perahu: {
    label: "Perahu karet",
    engine: false,
    exhaust: 0,
    filter: 0,
    seats: 4,
    drySpeed: 5 * KMH,
    wetSpeed: 5 * KMH,
    minDepth: 0.25,
    maxDepth: 99,
    push: [1.0, 1.0, 1.0],
    halfW: 0.85,
    halfL: 1.75,
    height: 0.6,
    mass: 70,
    accel: 1.1,
    turn: 0.9,
    wheels: [],
    strength: "Aman di air sangat dalam",
    weakness: "Terbawa arus, bisa bocor"
  }
};

/** Gaya motor hanya mengubah rupa. Kemampuannya sama. */
export const MOTOR_STYLES = [
  { id: 0, label: "Bebek lawas" },
  { id: 1, label: "Matic merah" },
  { id: 2, label: "Matic bongsor" },
  { id: 3, label: "Bebek biru" }
] as const;

/** Gaya mobil. Ukuran badan dan kemampuannya sama untuk semua gaya. */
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
/** Gaya yang tidak ada untuk jenis itu kembali ke gaya pertama. */
export const styleFor = (type: VehicleType, style: number): number => (STYLES[type][style] ? style : 0);

/** Letak kursi (kiri, depan) dari pusat kendaraan. Kursi 0 = pengemudi, kecuali di gerobak. */
export const SEATS: Record<VehicleType, readonly (readonly [number, number])[]> = {
  motor: [[0, -0.05], [0, -0.55]],
  suv: [[-0.4, 0.3], [0.4, 0.3], [-0.4, -0.65], [0.4, -0.65]],
  gerobak: [[0, 0.65], [0, 0], [0, -0.65]],
  perahu: [[0, -1.05], [-0.35, 0.9], [0.35, 0.9], [0, 0.1]]
};

/** Kedalaman yang dianggap "di air" penuh untuk batas laju. */
export const WET_SPEED_DEPTH = 0.15;

export const ENGINE = {
  gasHeld: 0.35,
  submergeFull: 0.15,
  wetGasHeld: 1.5,
  wetGasReleased: 12,
  dryRunning: 5,
  dryOff: 1,
  dryPerPerson: 4,
  coughAt: 60,
  stallAt: 100,
  startBelow: 40,
  filterGraceSeconds: 1,
  coughPower: 0.6,
  forcedStartDamage: 34,
  starterCooldownMs: 1500
} as const;

export const WAVES = {
  /** Muka air di depan kendaraan naik di atas laju ini. */
  bowFrom: 8 * KMH,
  bowPerKmh: 0.015,
  suvFrom: 10 * KMH,
  suvRise: 0.1,
  suvRadius: 6
} as const;

export const EFFORT = {
  needed: 2,
  pusher: 1,
  driver: 1,
  tow: 2,
  freeSeconds: 1.5
} as const;

export const WALK = {
  radius: 0.3,
  run: 4,
  wade: 2,
  deep: 1,
  swim: 0.8,
  runBelow: 0.3,
  wadeBelow: 0.7,
  pushBelow: 0.9,
  swimAbove: 1.2
} as const;

export const RESCUE = {
  holeSeconds: 15,
  swimSeconds: 12,
  respawnSeconds: 10,
  holdSeconds: 1,
  selfHoldSeconds: 3,
  ropeRange: 8,
  handRange: 2
} as const;

export const HOLES = {
  radius: 0.45,
  signRange: 8,
  probeRange: 2.5,
  clearOfStart: 10
} as const;

export const CARGO_PERSON_SECONDS = 3;
export const ROPE_LENGTH = 5;
export const TOWED_POWER = 0.55;
export const MARKERS_PER_PLAYER = 3;
export const BUMP_SPEED = 10 * KMH;
export const PING_SECONDS = 8;

export type ToolId = "tongkat" | "penanda" | "tali" | "senter";
export const TOOLS: Record<ToolId, { label: string; use: string }> = {
  tongkat: { label: "Tongkat duga", use: "Mencari lubang dalam jarak 2,5 m" },
  penanda: { label: "Penanda", use: "3 ranting berkain merah untuk menandai lubang" },
  tali: { label: "Tali tambang", use: "Menarik kendaraan, atau teman sejauh 8 m" },
  senter: { label: "Senter", use: "Menerangi underpass dan memberi aba-aba" }
};
export const TOOL_IDS = Object.keys(TOOLS) as ToolId[];

/** Titipan yang diantar ke Posko SAR. Nilainya rupiah, `slow` = pengali laju jalan saat digendong. */
export type ItemKind = "kucing" | "paket" | "dispenser" | "warga";
export interface ItemSpec { label: string; value: number; slow: number; count: number }
export const ITEMS: Record<ItemKind, ItemSpec> = {
  kucing: { label: "Kucing oren", value: 150_000, slow: 1, count: 1 },
  paket: { label: "Paket penting", value: 60_000, slow: 0.95, count: 3 },
  dispenser: { label: "Dispenser", value: 120_000, slow: 0.6, count: 1 },
  warga: { label: "Warga", value: 200_000, slow: 0.7, count: 2 }
};

/** Titipan yang memakan satu kursi saat dinaikkan ke kendaraan. Sisanya muat di sela-sela. */
export const usesSeat = (kind: ItemKind): boolean => kind === "warga" || kind === "dispenser";
/** Nama warga di permainan. Semuanya karangan. */
export const WARGA_NAMES: readonly string[] = [
  "Bu Sri", "Pak Darto", "Bu Tini", "Pak Slamet", "Nek Ijah", "Kek Karto", "Mbak Wulan", "Mas Yoga"
];
/** Tambahan kas saat misi menang, rupiah. */
export const WIN_BONUS = 150_000;
/** Jarak mengambil titipan, dan jarak yang lebih pendek saat ada kendaraan di samping pemain. */
export const ITEM_REACH = 1.4;
export const ITEM_REACH_BY_VEHICLE = 1;

/** Keseimbangan perahu dan gerobak. Angka = kemiringan yang dituju, terbalik pada 1. */
export const BALANCE = {
  /** Semua penumpang condong ke sisi yang sama. Dibagi jumlah penumpang, minimal dibagi leanMin. */
  lean: 1.6,
  leanMin: 2,
  /** Orang atau muatan berat di kursi paling pinggir. */
  seat: 0.2,
  /** Per m/s arus dari samping. */
  current: 0.16,
  /** Per m/s² gaya buang saat berbelok. */
  turn: 0.12,
  /** Ayunan saat dilewati ombak mobil. */
  wave: 0.18,
  /** Kecepatan respons, rad/s, dengan redaman kritis. */
  response: 1.1
} as const;

/** Motor tergelincir kalau setir dibanting terlalu lama di atas laju ini saat jalannya basah. */
export const SLIP = {
  from: 12 * KMH,
  steer: 0.7,
  minDepth: 0.05,
  graceSeconds: 0.4,
  seconds: 1.2,
  /** Laju yang hilang selama tergelincir, m/s². */
  drag: 3
} as const;

export const WINCH = { range: 10 } as const;

/** Peningkatan bengkel. Dibeli dari kas armada di Pos Siaga, berlaku untuk semua kendaraan jenis itu. */
export type UpgradeId = "snorkel" | "winch" | "offroad" | "dayung" | "tempel";
export interface UpgradeSpec { label: string; use: string; price: number; vehicle: VehicleType }
export const UPGRADES: Record<UpgradeId, UpgradeSpec> = {
  snorkel: { label: "Snorkel paralon", use: "Knalpot dan filter udara motor naik 15 cm", price: 250_000, vehicle: "motor" },
  winch: { label: "Winch", use: "Mobil menarik teman atau kendaraan dari lubang sejauh 10 m", price: 350_000, vehicle: "suv" },
  offroad: { label: "Ban off-road", use: "Mobil lebih cepat di air dan lebih mudah keluar dari lubang", price: 300_000, vehicle: "suv" },
  dayung: { label: "Dayung ganda", use: "Perahu melaju 8 km/jam", price: 150_000, vehicle: "perahu" },
  tempel: { label: "Mesin tempel", use: "Perahu melaju 12 km/jam", price: 400_000, vehicle: "perahu" }
};
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];
export const hasUpgrade = (list: string, id: UpgradeId): boolean => list.split(",").includes(id);

/** Angka kendaraan setelah peningkatan. Dipakai server dan prediksi klien. */
export function specFor(type: VehicleType, upgrades: string): VehicleSpec {
  const s = VEHICLES[type];
  if (type === "motor" && hasUpgrade(upgrades, "snorkel")) return { ...s, exhaust: s.exhaust + 0.15, filter: s.filter + 0.15, maxDepth: s.maxDepth + 0.15 };
  if (type === "suv" && hasUpgrade(upgrades, "offroad")) return { ...s, wetSpeed: 26 * KMH, accel: 3.2 };
  if (type === "perahu" && hasUpgrade(upgrades, "tempel")) return { ...s, drySpeed: 12 * KMH, wetSpeed: 12 * KMH, accel: 1.8 };
  if (type === "perahu" && hasUpgrade(upgrades, "dayung")) return { ...s, drySpeed: 8 * KMH, wetSpeed: 8 * KMH, accel: 1.4 };
  return s;
}
export const rupiah = (n: number): string => `Rp${Math.round(n).toLocaleString("id-ID")}`;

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

/** Warna jas hujan. */
export const COLORS = [
  { id: "kuning", label: "Kuning", hex: "#f2c230" },
  { id: "merah", label: "Merah", hex: "#d9503f" },
  { id: "biru", label: "Biru", hex: "#3f8fd2" },
  { id: "hijau", label: "Hijau", hex: "#4caf6d" },
  { id: "ungu", label: "Ungu", hex: "#9a78d0" },
  { id: "oranye", label: "Oranye", hex: "#e8853a" }
] as const;
export type ColorId = (typeof COLORS)[number]["id"];
export const colorHex = (id: string): string => COLORS.find((c) => c.id === id)?.hex ?? COLORS[0].hex;

export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
