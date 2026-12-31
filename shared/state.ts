import type { ItemKind, TrickKind, VehicleType } from "./config.ts";
import type { MisiId } from "./rute/jenis.ts";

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
  /** Tinggi roda di atas jalan, meter. Lebih dari 0 hanya sesaat, sesudah polisi tidur dan lubang. */
  y: number;
  vy: number;
  mode: RideMode;
  /** 0..100. Penuh berarti mogok. */
  wet: number;
  /** Detik tersisa nyangkut di lubang. */
  hold: number;
  /** Detik tersisa kebal air dan lubang. */
  shield: number;
  /** Detik tersisa di atas ojek gerobak. */
  haul: number;
  /** Titipan yang diambil pemain ini. */
  items: number;
  points: number;
  /** Pengali poin, 1 sampai COMBO_MAX. */
  combo: number;
  /** Waktu tiba di tujuan, 0 = belum. */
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
  /** Rute yang dimainkan ruang ini. */
  misi: MisiId;
  code: string;
  name: string;
  isPrivate: boolean;
  hostId: string;
  tick: number;
  elapsedMs: number;
  countdownMs: number;
  /** Sisa waktu untuk yang belum sampai, dihitung sejak orang pertama tiba. 0 = belum ada yang tiba. */
  lastCallMs: number;
  /** Kucing oren sudah diselamatkan. */
  cat: boolean;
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

export interface InputMessage { seq: number; throttle: number; steer: number }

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
  points: number;
  /** Kombo tertinggi dan jumlah aksinya. */
  combo: number;
  tricks: number;
  helped: number;
  stalls: number;
}
export interface MatchResult {
  runId: string;
  misi: MisiId;
  outcome: Outcome;
  stars: number;
  /** Poin seregu, sudah termasuk `early` untuk yang tiba sebelum 19.00. */
  points: number;
  early: number;
  cat: boolean;
  durationMs: number;
  players: ResultPlayer[];
}

/** Kejadian di kendaraan. `ombak` = tersapu, `lolos` = dilewati dengan pelan. Dipakai server untuk disiarkan dan klien untuk prediksi suara. */
export type RideEvent = "mogok" | "lubang" | "lepas" | "tabrak" | "polisiTidur" | "sampah" | "ombak" | "lolos";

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
  taken: { id: string; itemId: string; kind: ItemKind; points: number };
  /** Aksi yang berhasil. `combo` = pengali yang dipakai. */
  trick: { id: string; kind: TrickKind; points: number; combo: number };
  arrived: { id: string; ms: number };
  lastCall: { seconds: number };
}
