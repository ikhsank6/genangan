// Batas antarbagian klien. Tiap modul memakai tipe di sini, bukan isi modul lain.
import type { Group, Object3D, PerspectiveCamera, Scene } from "three";
import type { ItemKind, VehicleType } from "../shared/config.ts";
import type { ArmadaView, MatchResult, RideMode, ServerEvents } from "../shared/state.ts";

export type Quality = "rendah" | "sedang" | "tinggi";

// ---------- Pengaturan: client/settings.ts ----------

export interface Settings {
  quality: Quality;
  /** 0..1 */
  volume: number;
  voiceVolume: number;
  /** Pengali kecepatan pandang, 0.3..2. */
  look: number;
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
  create(): Promise<Session>;
  join(code: string): Promise<Session>;
  /** Kembali ke ruang terakhir jika browser ditutup kurang dari 60 detik. */
  resume(): Promise<Session | null>;
}

// ---------- UI: client/ui/index.ts → createUi(root, actions, settings) ----------

export type Screen = "beranda" | "lobi" | "main" | "hasil" | "galat";
export interface AppActions {
  /** Kode dari ?armada=, sudah dibersihkan. Kosong jika tidak ada. */
  readonly invitedCode: string;
  identity(): Identity | null;
  /** Ketiganya melempar NetError yang pesannya ditampilkan di dekat tombol. */
  signIn(name: string, color: string): Promise<void>;
  createArmada(): Promise<void>;
  joinArmada(code: string): Promise<void>;
  leave(): void;
  pickVehicle(type: VehicleType, style: number): void;
  /** Siapa pun di ruang boleh memulai dan mengulang. */
  start(): void;
  again(): void;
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
/** Adegan 3D di belakang menu. UI memberi tahu apa yang sedang dipilih, game yang menata kamera dan modelnya. */
export interface Stage {
  /** Bagian layar yang bebas dari menu, 0..1 dari kiri atas. Tokoh setinggi area ini, kendaraannya di kanan belakangnya. */
  frame(area: { x: number; y: number; w: number; h: number }): void;
  /** Beranda: warna jas hujan tokoh. */
  color(hex: string): void;
  /** Lobi: kendaraan yang sedang dilihat. Kosong = tokoh saja, untuk beranda. */
  vehicle(type: VehicleType | "", style: number): void;
}
/** Tombol di layar sentuh. Nilainya bertahan sampai diganti. */
export interface TouchSink {
  /** −1 kiri .. 1 kanan. */
  steer(v: number): void;
  /** 1 gas, −1 rem dan mundur, 0 lepas. */
  gas(v: number): void;
  jump(): void;
  /** Tombol E: true saat ditekan, false saat dilepas. Menahannya sama dengan mengetuk berulang. */
  assist(down: boolean): void;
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
  /** Kalimat pendek: "di depan 40 m", "mogok", "sudah sampai", "menyambung ulang 48 dtk". */
  doing: string;
  ping: number;
  lost: boolean;
  speaking: boolean;
  muted: boolean;
  me: boolean;
  mood: Expression;
}
/** Yang bisa dilakukan tombol E sekarang. */
export type HudPrompt = null | { kind: "hidupkan" } | { kind: "bantu"; name: string };
export interface HudModel {
  /** Nama jalan di posisi pemain. */
  place: string;
  /** Tempat bernama berikutnya di depan, null sesudah yang terakhir. */
  next: { name: string; meters: number } | null;
  /** 0..1 sepanjang seluruh rute. */
  progress: number;
  elapsedMs: number;
  countdownMs: number;
  /** Sisa waktu sesudah orang pertama sampai, 0 = belum ada. */
  lastCallMs: number;
  vehicle: VehicleType;
  /** Air di roda, meter, sudah dikurangi tinggi lompatan. */
  depth: number;
  /** Batas aman mesin, meter. null = tidak bisa mogok, bar Basah tidak ditampilkan. */
  limit: number | null;
  /** 0..100 */
  wet: number;
  /** km/jam */
  speed: number;
  mode: RideMode;
  /** Detik kebal tersisa, untuk kresek knalpot. */
  shield: number;
  prompt: HudPrompt;
  /** Titipan yang terkumpul bersama dan jumlah semuanya. */
  score: number;
  total: number;
  /** 0 = belum sampai. */
  arrivedMs: number;
  team: readonly HudTeam[];
  tags: readonly HudTag[];
  mic: "mati" | "siap" | "bicara" | "gagal" | "tidak-ada";
  link: "tersambung" | "menyambung";
  /** Posisi untuk peta: jarak rute s dan geser d. */
  marks: readonly { id: string; kind: "saya" | "teman"; s: number; d: number; color: string; name: string }[];
}

/** Potongan kejadian: wajah dan satu kata bunyi menyapu dari kanan. Aturan ukuran dan jedanya di DESIGN.md. */
export interface CutIn {
  /** Kunci jeda, misalnya "mogok". */
  kind: string;
  /** "Mogok", "Bruk", "Byur", "Sampai" */
  word: string;
  /** Kalimat pendek dengan nama, misalnya "Motor Rani kemasukan air". */
  text: string;
  color: string;
  mood: Expression;
  tone: "bahaya" | "kabar";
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
  cutIn(c: CutIn): void;
  /** Kartu babak saat masuk sektor baru. */
  chapter(id: number, name: string): void;
  /** Roda perintah: buka, gerakkan dengan mouse, lalu tutup dan ambil pilihan (-1 = batal). */
  wheel(open: boolean): number;
  wheelMove(dx: number, dy: number): void;
  openChat(): void;
  toggleMenu(): void;
  toggleMap(): void;
  readonly blocking: boolean;
}

// ---------- Karakter dan efek: client/world/avatar.ts, props.ts, fx.ts ----------

export type Expression = "biasa" | "panik" | "senang" | "capek";
/** diam = berdiri, naik = di kendaraan, dorong = berjalan mendorong kendaraan yang mogok, senang dan sedih = layar hasil. */
export type AvatarAct = "diam" | "naik" | "dorong" | "senang" | "sedih";
export interface AvatarPose {
  act: AvatarAct;
  /** Menentukan pose naik dan mendorong. */
  riding: VehicleType;
  /** m/s di tanah. */
  speed: number;
  /** −1..1, positif = kanan. Badan ikut miring. */
  steer: number;
  /** Tinggi roda di atas permukaan saat di udara, meter. 0 = menapak. */
  air: number;
  /** Kedalaman air di kaki. */
  depth: number;
  expression: Expression;
  talking: boolean;
  /** Sisa detik bergaya setelah tokoh atau kendaraannya baru dipilih, mulai 1,2. 0 = tidak bergaya. */
  flair: number;
  /** Sisa detik gerakan tangan untuk frasa. */
  wave: number;
  /** Kekuatan angin 0..1 untuk rambut dan baju. */
  wind: number;
  /** 0 = penuh, 1 = setengah transparan (menyambung ulang), 2 = siluet (memuat). */
  ghost: 0 | 1 | 2;
}
export interface AvatarView {
  /** Titik nol di telapak kaki, atau di dudukan saat `act` "naik". Wajah menghadap +z. */
  readonly root: Group;
  update(p: AvatarPose, dt: number, time: number): void;
  dispose(): void;
}
/** makeAvatar(colorHex): satu warna di COLORS = satu tokoh. */
export type MakeAvatar = (color: string) => AvatarView;
/** makeItem(kind, seed) */
export type MakeItem = (kind: ItemKind, seed: number) => Object3D;

export type Symbol3 = "panik" | "marah" | "pusing" | "kaget" | "keringat" | "hati" | "uang";
export interface Fx {
  /** Asap: "putih" saat batuk, "hitam" saat mogok (berbentuk simbol komikal). */
  smoke(x: number, y: number, z: number, kind: "putih" | "hitam"): void;
  symbol(x: number, y: number, z: number, kind: Symbol3): void;
  splash(x: number, y: number, z: number, strength: number): void;
  /** Garis kecepatan di tepi layar, 0..1. */
  speed(amount: number): void;
  ping(x: number, y: number, z: number, seconds: number): void;
  update(dt: number, camera: PerspectiveCamera): void;
  setQuality(q: Quality): void;
}
/** createFx(scene, quality) */
export type CreateFx = (scene: Scene, quality: Quality) => Fx;

// ---------- Suara: client/audio.ts, client/voice.ts ----------

export type Cue =
  | "klik" | "berangkat" | "mogok" | "starterGagal" | "starter" | "terperosok" | "bebas" | "guncang" | "klakson" | "lompat" | "cebur"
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
