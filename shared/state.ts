import type { ItemKind, VehicleType } from "./config.ts";

export type Phase = "lobby" | "countdown" | "playing" | "results";
export type PlayerStatus = "memuat" | "lobi" | "main" | "putus";
/** jalan = melaju, mogok = mesin mati dan didorong, nyangkut = roda masuk lubang sebentar. */
export type RideMode = "jalan" | "mogok" | "nyangkut";
export type Outcome = "" | "menang" | "evakuasi";

/** Bentuk state yang diterima klien. Kelas skemanya ada di server/src/state.ts. */
export interface PlayerView {
  id: string;
  name: string;
  color: string;
  status: PlayerStatus;
  loadPct: number;
  pick: VehicleType;
  /** Rupa kendaraan, indeks STYLES[pick]. */
  style: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  /** Tinggi roda di atas jalan, meter. Lebih dari 0 berarti di udara, di papan, atau di atap mobil. */
  y: number;
  vy: number;
  mode: RideMode;
  /** 0..100. Penuh berarti mogok. */
  wet: number;
  /** Detik tersisa nyangkut di lubang. */
  hold: number;
  /** Detik tersisa kebal air dan lubang. */
  shield: number;
  /** Titipan yang diambil pemain ini. */
  items: number;
  /** Waktu tiba di flyover, 0 = belum. */
  arrivedMs: number;
  /** Input terakhir yang sudah dihitung server. */
  seq: number;
  ping: number;
  /** Detik tersisa untuk menyambung ulang. */
  timer: number;
}

export interface DebrisView { id: string; x: number; z: number; yaw: number }
export interface ItemView { id: string; kind: ItemKind; x: number; z: number; y: number; taken: boolean }
export interface HazardView { id: string; x: number; z: number }

export interface ArmadaView {
  phase: Phase;
  code: string;
  name: string;
  isPrivate: boolean;
  hostId: string;
  tick: number;
  elapsedMs: number;
  countdownMs: number;
  /** Sisa waktu untuk yang belum sampai, dihitung sejak orang pertama tiba. 0 = belum ada yang tiba. */
  lastCallMs: number;
  /** Nilai titipan yang terkumpul bersama, dan jumlah seluruhnya. */
  score: number;
  total: number;
  players: ReadonlyMapLike<PlayerView>;
  items: ReadonlyMapLike<ItemView>;
  debris: ReadonlyMapLike<DebrisView>;
  /** Belum ada sampai server mengizinkan pemain melihat lubang pertamanya. */
  hazards?: ReadonlyMapLike<HazardView>;
}
export interface ReadonlyMapLike<T> {
  readonly size: number;
  get(key: string): T | undefined;
  forEach(cb: (value: T, key: string) => void): void;
}

export interface InputMessage { seq: number; throttle: number; steer: number; jump: boolean }

export interface ResultPlayer {
  id: string;
  name: string;
  color: string;
  pick: VehicleType;
  style: number;
  arrivedMs: number;
  /** Jarak terjauh di rute, meter. */
  reached: number;
  items: number;
  helped: number;
  stalls: number;
}
export interface MatchResult {
  runId: string;
  outcome: Outcome;
  stars: number;
  /** Titipan yang terkumpul dan seluruhnya, lalu nilai akhirnya. */
  score: number;
  total: number;
  points: number;
  durationMs: number;
  players: ResultPlayer[];
}

/** Kejadian di kendaraan. Dipakai server untuk disiarkan dan klien untuk prediksi suara. */
export type RideEvent = "lompat" | "mendarat" | "mogok" | "lubang" | "lepas" | "tabrak" | "polisiTidur" | "sampah";

/** Kejadian dari server yang butuh suara, efek, atau pemberitahuan. */
export interface ServerEvents {
  playerJoined: { id: string; name: string };
  playerLeft: { id: string; name: string };
  playerReconnected: { id: string; name: string };
  notice: { text: string };
  chat: { id: string; name: string; text: string };
  phrase: { id: string; index: number };
  horn: { id: string };
  rtcConfig: { iceServers: { urls: string | string[]; username?: string; credential?: string }[] };
  rtcSignal: { from: string; data: string };
  matchEnded: MatchResult;
  ride: { id: string; kind: RideEvent };
  /** Satu ketukan bantuan. `id` = yang mogok, `by` = yang mengetuk. */
  cranked: { id: string; by: string };
  /** Mesin hidup lagi. `by` = teman yang membantu, kosong kalau sendiri. */
  started: { id: string; by: string };
  taken: { id: string; itemId: string; kind: ItemKind };
  arrived: { id: string; ms: number };
  lastCall: { seconds: number };
}
