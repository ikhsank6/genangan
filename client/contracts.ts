// Batas antarbagian klien. Tiap modul memakai tipe di sini, bukan isi modul lain.
import type { VehicleType } from "../shared/config.ts";
import type { MisiId } from "../shared/map.ts";
import type { ArmadaView, MatchResult, RideMode, ServerEvents } from "../shared/state.ts";

// ---------- Pengaturan: client/settings.ts ----------

export interface Settings {
  /** 0..1 */
  volume: number;
  voiceVolume: number;
  /** "tekan" = tahan V untuk bicara, "terbuka" = mikrofon terus aktif setelah dinyalakan. */
  voiceMode: "tekan" | "terbuka";
  reducedShake: boolean;
}
export interface SettingsStore {
  get(): Readonly<Settings>;
  set(patch: Partial<Settings>): void;
  subscribe(cb: (s: Readonly<Settings>) => void): () => void;
}

// ---------- Jaringan: client/net.ts ----------

export interface Identity { id: string; name: string; color: string }
/** Galat REST. `code` mengikuti server, ditambah OFFLINE saat server tidak terjangkau. */
export class NetError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}
export type LeaveReason = "keluar" | "dikeluarkan" | "terputus";
export interface Session {
  readonly id: string;
  readonly code: string;
  readonly inviteUrl: string;
  readonly state: ArmadaView;
  send(type: string, payload?: object): void;
  on<K extends keyof ServerEvents>(type: K, cb: (e: ServerEvents[K]) => void): () => void;
  /** Dipanggil tiap patch dari server. */
  onPatch(cb: () => void): () => void;
  onLink(cb: (link: "tersambung" | "menyambung") => void): () => void;
  onLeave(cb: (reason: LeaveReason) => void): () => void;
  leave(): Promise<void>;
}
export interface Net {
  identity(): Identity | null;
  /** Membuat sesi tamu baru, atau memperbarui nama dan warna sesi yang ada. */
  signIn(name: string, color: string): Promise<Identity>;
  create(misi: MisiId): Promise<Session>;
  join(code: string): Promise<Session>;
  /** Kembali ke ruang terakhir jika browser ditutup kurang dari 60 detik. */
  resume(): Promise<Session | null>;
}

// ---------- UI: client/ui/index.ts → createUi(root, actions, settings) ----------

/** Kendaraan dan rupanya. */
export interface Choice { type: VehicleType; style: number }
export type Screen = "beranda" | "lobi" | "main" | "hasil" | "galat";
export interface AppActions {
  /** Kode dari ?armada=, sudah dibersihkan. Kosong jika tidak ada. */
  readonly invitedCode: string;
  identity(): Identity | null;
  /** Ketiganya melempar NetError yang pesannya ditampilkan di dekat tombol, dan selesai setelah jalannya siap. */
  signIn(name: string, color: string): Promise<void>;
  createArmada(pick: Choice, misi: MisiId): Promise<void>;
  joinArmada(code: string, pick: Choice): Promise<void>;
  leave(): void;
  pickVehicle(pick: Choice): void;
  /** Di layar depan langsung mengganti pemandangannya. Di dalam ruang hanya tuan rumah yang boleh. */
  pickMisi(id: MisiId): void;
  /** Siapa pun di ruang boleh memulai dan mengulang. `go` = langsung berangkat, tanpa kembali ke layar depan. */
  start(): void;
  again(go: boolean): void;
  /** Hanya tuan rumah. */
  kick(id: string): void;
  mute(id: string, muted: boolean): void;
  chat(text: string): void;
  phrase(index: number): void;
  talk(on: boolean): void;
  readonly touch: TouchSink;
  readonly stage: Stage;
  /** UI memberi tahu saat menu, peta, atau kolom obrolan mengambil alih papan ketik. */
  captured(by: "" | "obrolan" | "menu" | "peta"): void;
}
/** Gambar jalan di belakang menu. UI memberi tahu apa yang sedang dipilih, game yang menggambarnya. */
export interface Stage {
  /** Bagian layar yang bebas dari menu, 0..1 dari kiri atas. Kendaraan dan pengendaranya mengisi area ini. */
  frame(area: { x: number; y: number; w: number; h: number }): void;
  /** Warga yang dipilih, lewat warnanya. */
  color(hex: string): void;
  vehicle(pick: Choice): void;
}
/** Tombol di layar sentuh. Gas menyala sendiri. */
export interface TouchSink {
  /** −1 kiri .. 1 kanan, bertahan sampai diganti. */
  steer(v: number): void;
  /** Tombol aksi: true saat ditekan, false saat dilepas. */
  act(down: boolean): void;
}

export type TagMark = "" | "mogok" | "nyangkut" | "sampai" | "bicara";
export interface HudTag {
  id: string;
  name: string;
  color: string;
  /** Piksel layar. Saat `edge` terisi, titiknya sudah dijepit ke tepi. */
  x: number;
  y: number;
  /** Arah panah dalam radian (0 = kanan), null jika benda terlihat di layar. */
  edge: number | null;
  distance: number;
  mark: TagMark;
  /** Teks di atas kepala: frasa atau pesan singkat. Kosong jika tidak ada. */
  say: string;
}
export interface HudTeam {
  id: string;
  name: string;
  color: string;
  /** 0..1 sepanjang seluruh rute. */
  progress: number;
  /** Satu kata keadaan: "mogok", "sampai", "putus". Kosong selama melaju biasa. */
  doing: string;
  lost: boolean;
  speaking: boolean;
  muted: boolean;
  me: boolean;
  mood: Expression;
}
/** Yang dilakukan tombol aksi sekarang selain mengerem. */
export type HudPrompt = null | { kind: "hidupkan" } | { kind: "bantu"; name: string };
export interface HudModel {
  /** Nama jalan di posisi pemain. */
  place: string;
  /** Tempat berikutnya dan jaraknya. `belok` = jalan lain yang mulutnya sudah dekat. */
  ahead: { name: string; metres: number; belok?: boolean } | null;
  /** km/jam. */
  speed: number;
  /** Sisa detik di atas ojek gerobak, 0 = tidak sedang diangkut. */
  haul: number;
  countdownMs: number;
  /** Sisa waktu yang perlu diketahui, dan sebabnya: "Sisa" atau "Dijemput". 0 = tidak sedang terbatas. */
  leftMs: number;
  leftWhy: string;
  /** false = gerobak dan perahu, yang tidak bisa mogok. */
  engine: boolean;
  /** Air sedang masuk ke mesin. */
  soaking: boolean;
  /** 0..100 */
  wet: number;
  mode: RideMode;
  /** Detik kebal tersisa, untuk kresek knalpot. */
  shield: number;
  prompt: HudPrompt;
  /** Poin sendiri dan pengalinya. */
  points: number;
  combo: number;
  /** Waktu permainan, untuk jam 18.57. */
  elapsedMs: number;
  /** Ombak truk segera sampai di kendaraan ini. */
  wave: boolean;
  /** Ada lubang di depan, dekat dengan lajur pemain. */
  hole: boolean;
  /** 0 = belum sampai. */
  arrivedMs: number;
  team: readonly HudTeam[];
  tags: readonly HudTag[];
  mic: "mati" | "siap" | "bicara" | "gagal" | "tidak-ada";
  link: "tersambung" | "menyambung";
  /** Posisi untuk peta: jarak rute s dan geser d. */
  marks: readonly { id: string; kind: "saya" | "teman"; s: number; d: number; color: string; name: string }[];
}

export type MomentKind = "mogok" | "lubang" | "bantu" | "kucing" | "sampai";
/** Kejadian asli di perjalanan ini, untuk layar hasil. Paling banyak lima, berurutan waktu. */
export interface Moment {
  atMs: number;
  /** Jarak di rute, untuk letaknya di peta jalur. */
  s: number;
  kind: MomentKind;
  playerId: string;
  /** Nama saat kejadian, karena pemainnya bisa sudah keluar. */
  name: string;
  /** Satu kalimat tanpa titik, misalnya "Rani mogok di Underpass Mampang". */
  text: string;
}

export interface Ui {
  /** `moments` dikirim bersama `result`. */
  show(screen: Screen, data?: { result?: MatchResult; moments?: readonly Moment[]; error?: { title: string; text: string; retry?: string; onRetry?: () => void } }): void;
  /** Dipanggil saat state lobi berubah. */
  lobby(state: ArmadaView, myId: string, inviteUrl: string): void;
  /** Dipanggil tiap frame saat bermain. UI mengatur sendiri seberapa sering DOM diperbarui. */
  hud(m: HudModel): void;
  chat(name: string, color: string, text: string): void;
  toast(text: string, tone?: "biasa" | "bahaya" | "kabar"): void;
  loading(pct: number): void;
  /** Aksi atau titipan sendiri yang baru memberi poin. `combo` = pengali yang dipakai. */
  scored(label: string, points: number, combo: number): void;
  /** Papan nama jalan saat masuk babak baru, lalu pesan dari yang menunggu. */
  chapter(id: number, name: string): void;
  /** Roda perintah: buka, gerakkan dengan mouse, lalu tutup dan ambil pilihan (-1 = batal). */
  wheel(open: boolean): number;
  wheelMove(dx: number, dy: number): void;
  openChat(): void;
  toggleMenu(): void;
  toggleMap(): void;
  readonly blocking: boolean;
}

/** Wajah pemain di HUD dan hasil. */
export type Expression = "biasa" | "panik" | "senang" | "capek";

// ---------- Suara: client/audio.ts, client/voice.ts ----------

export type Cue =
  | "klik" | "berangkat" | "mogok" | "starterGagal" | "starter" | "terperosok" | "bebas" | "guncang" | "klakson" | "cebur" | "ombak" | "aksi"
  | "ambil" | "ambilBesar" | "kresek" | "sampai" | "sektor" | "menang" | "kalah" | "frasa" | "pesan" | "meong";
export interface AudioFrame {
  /** Posisi kamera dan arah pandangnya. */
  x: number; y: number; z: number; yaw: number;
  rain: number;
  /** 1 di dalam underpass. */
  roofed: number;
  engines: readonly { id: string; x: number; z: number; status: "hidup" | "batuk" | "mogok"; throttle: number; big: boolean }[];
  swirls: readonly { id: string; x: number; z: number }[];
  /** Langkah kaki pemain di sekitar: laju dan kedalaman. */
  steps: readonly { id: string; x: number; z: number; speed: number; depth: number }[];
  current: number;
}
export interface AudioEngine {
  /** Dipanggil dari ketukan pertama pengguna. */
  unlock(): void;
  readonly context: AudioContext | null;
  play(cue: Cue, at?: { x: number; y?: number; z: number }): void;
  /** Frasa cepat diucapkan: indeks PHRASES dan suara 0 atau 1, tetap untuk tiap pemain. */
  say(phrase: number, voice: 0 | 1, at?: { x: number; y?: number; z: number }): void;
  update(f: AudioFrame, dt: number): void;
  /** Mengecilkan hujan dan mesin saat ada yang bicara. */
  duck(on: boolean): void;
}
/** createAudio(settings) */
export type CreateAudio = (settings: SettingsStore) => AudioEngine;

export interface VoicePeer { id: string; x: number; z: number; roofed: boolean; swimming: boolean }
export interface Voice {
  /** Mikrofon baru diminta saat pertama kali menyala. */
  talk(on: boolean): void;
  readonly status: HudModel["mic"];
  speaking(id: string): boolean;
  mute(id: string, muted: boolean): void;
  /** Dipanggil tiap frame. Suara mengecil dan teredam menurut jarak, bergema di underpass. */
  update(me: { x: number; z: number; yaw: number; roofed: boolean }, peers: readonly VoicePeer[]): void;
  close(): void;
}
/** createVoice(session, audio, settings, onNotice) */
export type CreateVoice = (session: Session, audio: AudioEngine, settings: SettingsStore, onNotice: (text: string) => void) => Voice;
