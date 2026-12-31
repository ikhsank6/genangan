// Pratinjau UI tanpa server. Semua data di sini contoh dan tidak pernah masuk ke permainan.
// ?layar=beranda|undangan|lobi|main|hasil|kalah|galat|versi|dikeluarkan|terputus|muat
// &panel=menu|pengaturan|panduan|ajak|keluar|peta|roda|obrolan|kejadian &orang=1..4 &tamu=1 &naik=motor|suv|gerobak|perahu &rupa=1
// &basah=30 &rendam=1 &mode=mogok|nyangkut &ajakan=hidupkan|bantu &akhir=42 &tiba=1 &kebal=7 &ombak=1 &lubang=1 &aksi=1 &detik=95 &telat=1
// &misi=mampang|kemang|daan-mogot &sentuh=1 &hitung=1 &babak=1 &sambung=1 &pesan=1 &kenal=1 &gagal=ROOM_FULL
import "@fontsource-variable/plus-jakarta-sans";
import { NetError, type AppActions, type HudModel, type HudPrompt, type Moment, type Settings, type SettingsStore } from "../client/contracts.ts";
import { createUi } from "../client/ui/index.ts";
import { VEHICLES, type VehicleType } from "../shared/config.ts";
import { misi as misiOf, pakaiRute } from "../shared/map.ts";
import type { ArmadaView, MatchResult, PlayerView, RideMode } from "../shared/state.ts";

const q = new URLSearchParams(location.search);
const misi = misiOf(q.get("misi") ?? "").id;
pakaiRute(misi);
const layar = q.get("layar") ?? "beranda";
const orang = Number(q.get("orang") ?? 4);
const naik = (q.get("naik") ?? "motor") as VehicleType;
const root = document.querySelector<HTMLElement>("#ui")!;
if (q.has("sentuh")) root.dataset.sentuh = "1";

let settings: Settings = { volume: 0.8, voiceVolume: 1, voiceMode: "tekan", reducedShake: false };
const subs = new Set<(s: Settings) => void>();
const store: SettingsStore = {
  get: () => settings,
  set: (p) => { settings = { ...settings, ...p }; subs.forEach((f) => f(settings)); },
  subscribe: (f) => { subs.add(f); return () => subs.delete(f); }
};

const log = (name: string) => (...a: unknown[]): void => { console.info("aksi", name, ...a); };
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const fail = async (): Promise<void> => {
  await wait(500);
  const code = q.get("gagal");
  if (code) throw new NetError(code, code === "ROOM_FULL" ? "Armada sudah penuh." : "Server tidak bisa dihubungi. Periksa internetmu.");
};

const player = (id: string, name: string, color: string, more: Partial<PlayerView> = {}): PlayerView => ({
  id, name, color, status: "lobi", loadPct: 100, pick: "motor", style: 0, x: 0, z: 0, yaw: 0, speed: 0, steer: 0, y: 0, vy: 0, mode: "jalan", wet: 0, hold: 0, shield: 0, haul: 0,
  items: 0, points: 0, combo: 1, arrivedMs: 0, seq: 0, ping: 40, timer: 0, ...more
});
const players = new Map([
  player("a", "Sari", "merah", { pick: naik, style: Number(q.get("rupa") ?? 0) }), player("b", "Budi", "hijau", { pick: "suv", style: 2 }),
  player("c", "Tono", "ungu", { status: "putus", timer: 48 }), player("d", "Wahyu Setiabudi", "kuning", { status: "memuat", loadPct: 42, pick: "perahu" })
].slice(0, orang).map((p) => [p.id, p]));
const empty = new Map<string, never>();
const state: ArmadaView = {
  misi, phase: q.has("hitung") ? "countdown" : "lobby", code: "K7RM2X", name: "Armada Sari", isPrivate: true, hostId: q.has("tamu") ? "b" : "a", tick: 0, elapsedMs: 0, countdownMs: 2400, lastCallMs: 0,
  cat: false, players, debris: empty, items: empty
};
const refresh = (): void => ui.lobby(state, "a", `${location.origin}/?armada=K7RM2X`);

const actions: AppActions = {
  invitedCode: layar === "undangan" ? "K7RM2X" : "",
  identity: () => (q.has("kenal") ? { id: "a", name: "Rina", color: "biru" } : null),
  signIn: async (...a) => { log("signIn")(...a); await fail(); },
  createArmada: async (pick, id) => { log("createArmada")(pick, id); state.misi = id; await wait(300); ui.show("lobi"); refresh(); },
  joinArmada: async (c, pick) => { log("joinArmada")(c, pick); await wait(300); ui.show("lobi"); refresh(); },
  leave: () => { log("leave")(); ui.show("beranda"); },
  pickVehicle: ({ type, style }) => { log("pickVehicle")(type, style); Object.assign(players.get("a")!, { pick: type, style }); refresh(); },
  pickMisi: (id) => { log("pickMisi")(id); pakaiRute(id); state.misi = id; refresh(); },
  start: () => { log("start")(); ui.show("main"); },
  again: log("again"),
  kick: (id) => { log("kick")(id); players.delete(id); refresh(); },
  mute: log("mute"),
  chat: (t) => { log("chat")(t); ui.chat("Sari", "merah", t); },
  phrase: log("phrase"), talk: log("talk"),
  stage: { frame: (a) => log("stage.frame")(...Object.values(a).map((v) => v.toFixed(2))), color: log("stage.color"), vehicle: log("stage.vehicle") },
  touch: { steer: log("steer"), act: log("act") },
  captured: log("captured")
};
const ui = createUi(root, actions, store);

const w = innerWidth;
const t = innerHeight;
const prompts: Record<string, HudPrompt> = { hidupkan: { kind: "hidupkan" }, bantu: { kind: "bantu", name: "Wahyu Setiabudi" } };
const hud = (): HudModel => ({
  place: "Jalan H.R. Rasuna Said", ahead: { name: "Halte Karet Kuningan", metres: 280 }, speed: 43, haul: Number(q.get("angkut") ?? 0), countdownMs: q.has("hitung") ? 2400 : 0, leftMs: Number(q.get("akhir") ?? 0) * 1000, leftWhy: "Sisa",
  engine: VEHICLES[naik].limit !== null, soaking: q.has("rendam"), wet: Number(q.get("basah") ?? 0), mode: (q.get("mode") ?? "jalan") as RideMode,
  shield: Number(q.get("kebal") ?? 0), prompt: prompts[q.get("ajakan") ?? ""] ?? null, points: 1240, combo: 3, elapsedMs: Number(q.get("detik") ?? 72) * 1000, wave: q.has("ombak"), hole: q.has("lubang"), arrivedMs: q.has("tiba") ? 151_000 : 0,
  team: ([
    { id: "a", name: "Sari", color: "#d9503f", progress: 0.58, doing: "", lost: false, speaking: false, muted: false, me: true, mood: "biasa" },
    { id: "b", name: "Budi", color: "#4caf6d", progress: 0.66, doing: "", lost: false, speaking: true, muted: false, me: false, mood: "senang" },
    { id: "c", name: "Tono", color: "#9a78d0", progress: 0.2, doing: "putus, ditunggu 48 dtk", lost: true, speaking: false, muted: false, me: false, mood: "biasa" },
    { id: "d", name: "Wahyu Setiabudi", color: "#f2c230", progress: 0.43, doing: "mogok", lost: false, speaking: false, muted: true, me: false, mood: "panik" }
  ] satisfies HudModel["team"]).slice(0, orang),
  tags: ([
    { id: "b", name: "Budi", color: "#4caf6d", x: w * 0.6, y: t * 0.46, edge: null, distance: 6, mark: "bicara", say: "Awas lubang!" },
    { id: "d", name: "Wahyu Setiabudi", color: "#f2c230", x: w - 14, y: t * 0.52, edge: 0, distance: 34, mark: "mogok", say: "" },
    { id: "c", name: "Tono", color: "#9a78d0", x: w * 0.4, y: t * 0.4, edge: null, distance: 12, mark: "", say: "" }
  ] satisfies HudModel["tags"]).slice(0, layar === "lobi" ? 0 : Math.max(0, orang - 1)),
  mic: "siap", link: q.has("sambung") ? "menyambung" : "tersambung",
  marks: [
    { id: "a", kind: "saya" as const, s: 605, d: 1, color: "merah", name: "Sari" }, { id: "b", kind: "teman" as const, s: 645, d: -1, color: "hijau", name: "Budi" },
    { id: "d", kind: "teman" as const, s: 571, d: 2, color: "kuning", name: "Wahyu Setiabudi" }
  ].slice(0, orang)
});
const lost = layar === "kalah";
const result: MatchResult = {
  runId: "contoh", misi, outcome: lost ? "evakuasi" : "menang", stars: lost ? 0 : 2, cat: q.has("telat"), early: 0, points: lost ? 280 : 1840, durationMs: lost ? 720_000 : q.has("telat") ? 204_000 : 158_000,
  players: ([["a", "Sari", "merah"], ["b", "Budi", "hijau"], ["c", "Tono", "ungu"], ["d", "Wahyu Setiabudi", "kuning"]] as const).slice(0, orang).map(([id, name, color], i) => ({
    id, name, color, pick: "motor", style: 0, arrivedMs: lost || i === 2 ? 0 : 151_000 + i * 7_000, reached: 1030 - i * 90, items: [9, 6, 0, 8][i], points: [820, 610, 0, 410][i], combo: [5, 3, 1, 2][i], tricks: [14, 6, 0, 3][i], helped: [0, 3, 1, 0][i], stalls: [2, 1, 0, 3][i]
  }))
};
const moments: Moment[] = [
  { atMs: 74_000, s: 120, kind: "mogok", playerId: "d", name: "Wahyu Setiabudi", text: "Wahyu Setiabudi mogok di Jalan Pondok Karya" },
  { atMs: 91_000, s: 130, kind: "bantu", playerId: "b", name: "Budi", text: "Budi menghidupkan motor Wahyu Setiabudi" },
  { atMs: 188_000, s: 420, kind: "lubang", playerId: "a", name: "Sari", text: "Sari masuk lubang di Underpass Mampang" },
  { atMs: 302_000, s: 690, kind: "kucing", playerId: "a", name: "Sari", text: "Sari menyelamatkan kucing oren dekat Halte Patra Kuningan" },
  { atMs: 402_000, s: 1030, kind: "sampai", playerId: "a", name: "Sari", text: "Sari sampai duluan di Flyover Kuningan" }
];

const ERRORS: Record<string, { title: string; text: string; retry?: string; onRetry?: () => void }> = {
  galat: { title: "Server belum menjawab", text: "Periksa internetmu, lalu coba lagi.", retry: "Coba lagi", onRetry: log("retry") },
  versi: { title: "Ada versi baru", text: "Muat ulang halaman supaya versimu sama dengan server." },
  dikeluarkan: { title: "Kamu dikeluarkan dari armada", text: "Kamu masih bisa membuat armada sendiri.", retry: "Kembali ke beranda", onRetry: () => ui.show("beranda") },
  terputus: { title: "Sambungan terputus", text: "Armadamu masih berjalan. Masuk lagi dengan kode yang sama.", retry: "Masuk lagi", onRetry: log("retry") }
};
if (layar in ERRORS) ui.show("galat", { error: ERRORS[layar] });
else if (layar === "lobi") { ui.show("lobi"); refresh(); }
else if (layar === "muat") ui.show("main");
else if (layar === "hasil" || lost) { refresh(); ui.show("hasil", { result, moments }); }
else if (layar === "main") { refresh(); ui.show("main"); }
else ui.show("beranda");
if (layar === "muat") ui.loading(38);
if (q.has("aksi")) setInterval(() => ui.scored("Mepet", 150, 3), 900);
if (q.has("babak")) ui.chapter(2, "Underpass Mampang");

const loop = (): void => { ui.hud(hud()); requestAnimationFrame(loop); };
loop();
const click = (label: string): void => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label && b.offsetParent)?.click();
if (q.has("pesan")) { ui.chat("Budi", "hijau", "Kanan halte dangkal"); ui.chat("Tono", "ungu", "<b>oke</b>, saya bantu dari belakang"); ui.toast("Tono menyusul", "kabar"); }
const panel = q.get("panel");
if (panel === "peta") ui.toggleMap();
else if (panel === "roda") { ui.wheel(true); ui.wheelMove(60, -20); }
else if (panel === "obrolan") ui.openChat();
else if (panel === "kejadian") click("Kejadian");
else if (panel) {
  ui.toggleMenu();
  if (panel !== "menu") click({ pengaturan: "Pengaturan", panduan: "Cara main", ajak: "Ajak teman", keluar: "Keluar dari armada" }[panel] ?? "");
}
if (q.has("coba")) click(q.get("coba")!);

// Pengganti tombol yang di permainan diurus game.ts.
addEventListener("keydown", (e) => {
  if (ui.blocking) return;
  if (e.key === "Enter") ui.openChat();
  if (e.key === "Escape") ui.toggleMenu();
  if (e.code === "KeyM") ui.toggleMap();
  if (e.code === "KeyQ" && !e.repeat) ui.wheel(true);
});
addEventListener("keyup", (e) => { if (e.code === "KeyQ") log("roda")(ui.wheel(false)); });
Object.assign(window, { ui, siap: true });
