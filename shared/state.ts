import type { ItemKind, ToolId, UpgradeId, VehicleType } from "./config.ts";

export type Phase = "lobby" | "countdown" | "playing" | "results";
export type PlayerStatus = "memuat" | "lobi" | "main" | "putus";
export type EngineStatus = "tanpa" | "hidup" | "batuk" | "mogok" | "mati";
export type Outcome = "" | "menang" | "evakuasi" | "armada_habis";
export type Anim =
  | "diam" | "jalan" | "dorong" | "keringkan" | "duduk" | "tersangkut" | "berenang" | "hanyut" | "tusuk" | "melambai" | "gendong" | "terpeleset";
export type HoldAction = "" | "push" | "dry" | "load" | "unload" | "rescue" | "climb" | "winch" | "flip";
export type TapAction = "enter" | "exit" | "pickup" | "clear" | "take" | "stow" | "drop";

/** Bentuk state yang diterima klien. Kelas skemanya ada di server/src/state.ts. */
export interface PlayerView {
  id: string;
  name: string;
  color: string;
  status: PlayerStatus;
  loadPct: number;
  ready: boolean;
  pick: VehicleType | "";
  /** Gaya motor yang dipilih, indeks MOTOR_STYLES. */
  style: number;
  toolA: ToolId;
  toolB: ToolId;
  slot: number;
  markersLeft: number;
  light: boolean;
  x: number;
  z: number;
  yaw: number;
  anim: Anim;
  action: HoldAction;
  targetId: string;
  vehicleId: string;
  seat: number;
  seq: number;
  ping: number;
  /** Detik tersisa: sambung ulang, tersangkut, atau muncul kembali. */
  timer: number;
  ropeFrom: string;
  /** Titipan yang sedang digendong, id di `items`. */
  carryId: string;
}

export interface VehicleView {
  id: string;
  type: VehicleType;
  style: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  engine: EngineStatus;
  wet: number;
  damage: number;
  throttle: number;
  stuck: boolean;
  /** 0..100, kemajuan membebaskan atau memuat. */
  effort: number;
  pushers: number;
  driverId: string;
  towedBy: string;
  cargoId: string;
  carrierId: string;
  /** Kemiringan perahu dan gerobak, −1 (kanan) sampai 1 (kiri). Terbalik pada ±1. */
  tilt: number;
  flipped: boolean;
  /** Motor sedang tergelincir, setir tidak mempan. */
  slipping: boolean;
}

export interface MarkerView { id: string; x: number; z: number; ownerId: string }
export interface DebrisView { id: string; kind: "sampah" | "tajam"; x: number; z: number; yaw: number }
/** Titipan yang harus diantar ke posko. `holderId` berisi id pemain, id kendaraan, atau kosong saat tergeletak. */
export interface ItemView { id: string; kind: ItemKind; name: string; x: number; z: number; holderId: string; delivered: boolean }
export interface HazardView { id: string; x: number; z: number; revealed: boolean }

export interface ArmadaView {
  phase: Phase;
  code: string;
  name: string;
  isPrivate: boolean;
  hostId: string;
  tick: number;
  elapsedMs: number;
  countdownMs: number;
  sector: number;
  stalls: number;
  minPlayers: number;
  players: ReadonlyMapLike<PlayerView>;
  vehicles: ReadonlyMapLike<VehicleView>;
  markers: ReadonlyMapLike<MarkerView>;
  debris: ReadonlyMapLike<DebrisView>;
  /** Belum ada sampai server mengizinkan pemain melihat lubang pertamanya. */
  hazards?: ReadonlyMapLike<HazardView>;
  items: ReadonlyMapLike<ItemView>;
  /** Kas armada dalam rupiah. Berlaku selama ruangnya hidup. */
  money: number;
  /** Id peningkatan yang sudah dibeli, dipisah koma. Dibaca dengan hasUpgrade(). */
  upgrades: string;
}
export interface ReadonlyMapLike<T> {
  readonly size: number;
  get(key: string): T | undefined;
  forEach(cb: (value: T, key: string) => void): void;
}

export interface InputMessage { seq: number; moveX: number; moveY: number; yaw: number; throttle: number }

export interface ResultPlayer {
  id: string;
  name: string;
  color: string;
  stallsHelped: number;
  pushesM: number;
  holesFound: number;
  timesSwept: number;
  itemsCarried: number;
}
export interface ResultItem { kind: ItemKind; name: string; value: number; delivered: boolean }
export interface MatchResult {
  runId: string;
  outcome: Outcome;
  stars: number;
  score: number;
  durationMs: number;
  sector: number;
  stalls: number;
  vehiclesArrived: number;
  players: ResultPlayer[];
  items: ResultItem[];
  /** Uang dari permainan ini dan kas armada sesudahnya. */
  earned: number;
  money: number;
}

/** Kejadian dari server yang butuh suara, efek, atau pemberitahuan. */
export interface ServerEvents {
  playerJoined: { id: string; name: string };
  playerLeft: { id: string; name: string };
  playerReconnected: { id: string; name: string };
  notice: { text: string };
  chat: { id: string; name: string; text: string };
  phrase: { id: string; index: number; at: { x: number; z: number } | null };
  horn: { id: string; vehicleId: string };
  rtcConfig: { iceServers: { urls: string | string[]; username?: string; credential?: string }[] };
  rtcSignal: { from: string; data: string };
  matchEnded: MatchResult;
  engineStalled: { vehicleId: string };
  engineStarted: { vehicleId: string };
  engineDead: { vehicleId: string };
  starterFailed: { vehicleId: string };
  vehicleStuck: { vehicleId: string };
  vehicleFreed: { vehicleId: string };
  boatLeak: { vehicleId: string };
  bump: { vehicleId: string };
  cargoLoaded: { vehicleId: string };
  cargoUnloaded: { vehicleId: string };
  vehicleSlipped: { vehicleId: string };
  vehicleFlipped: { vehicleId: string };
  vehicleRighted: { vehicleId: string };
  playerSwept: { playerId: string };
  playerTrapped: { playerId: string };
  playerRescued: { playerId: string };
  holesFound: { playerId: string; count: number };
  sectorReached: { sector: number };
  itemTaken: { itemId: string; playerId: string };
  itemDropped: { itemId: string };
  itemDelivered: { itemId: string; value: number };
  upgradeBought: { id: UpgradeId; name: string };
}
