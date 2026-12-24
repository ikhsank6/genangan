// Pratinjau UI tanpa server. Semua data di sini contoh dan tidak pernah masuk ke permainan.
// ?layar=beranda|undangan|lobi|main|jalan|perahu|hasil|kalah|galat|versi|dikeluarkan|terputus|muat
// &panel=menu|pengaturan|kontrol|suara|keluar|peta|roda|obrolan &tab=alat|bengkel &tamu=1 &sendiri=1 &solo=1 &sentuh=1 &lipat=1 &hitung=1 &potongan=0 &babak=1 &dalam=0.4 &mobil=0 &sambung=1 &gagal=ROOM_FULL
import "@fontsource-variable/plus-jakarta-sans";
import { NetError, type AppActions, type HudModel, type Settings, type SettingsStore } from "../client/contracts.ts";
import { createUi } from "../client/ui/index.ts";
import type { ArmadaView, MatchResult, PlayerView } from "../shared/state.ts";

const q = new URLSearchParams(location.search);
const layar = q.get("layar") ?? "beranda";
const root = document.querySelector<HTMLElement>("#ui")!;
if (q.has("sentuh")) root.dataset.sentuh = "1";

let settings: Settings = { quality: "sedang", volume: 0.8, voiceVolume: 1, look: 1, voiceMode: "tekan", toggleHold: false, reducedShake: false };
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

const player = (id: string, name: string, color: string, more: Partial<PlayerView>): PlayerView => ({
  id, name, color, status: "lobi", loadPct: 100, ready: false, pick: "", style: 0, toolA: "tongkat", toolB: "penanda", slot: 0, markersLeft: 3, light: false,
  x: 0, z: 0, yaw: 0, anim: "diam", action: "", targetId: "", vehicleId: "", seat: 0, seq: 0, ping: 40, timer: 0, ropeFrom: "", carryId: "", ...more
});
const players = new Map<string, PlayerView>();
const pick = (q.get("pilih") ?? "suv") as PlayerView["pick"];
for (const p of q.has("sendiri") ? [player("a", "Sari", "merah", { pick })] : [
  player("a", "Sari", "merah", { pick, style: 1, ready: q.has("siap") }), player("b", "Budi", "hijau", { pick: "motor", style: 2, ready: true }),
  player("c", "Tono", "ungu", { status: "putus", timer: 48 }), player("d", "Wahyu Setiabudi", "kuning", { status: "memuat", loadPct: 42 })
]) players.set(p.id, p);
if (q.has("siap")) { players.delete("c"); players.delete("d"); }
const empty = new Map<string, never>();
const state: ArmadaView = {
  phase: q.has("hitung") ? "countdown" : "lobby", code: "K7RM2X", name: "Armada Sari", isPrivate: true, hostId: q.has("tamu") ? "b" : "a", tick: 0, elapsedMs: 0, countdownMs: 2400, sector: 1, stalls: 0,
  minPlayers: q.has("solo") ? 1 : 2, players, vehicles: empty, markers: empty, debris: empty, items: empty, money: 310_000, upgrades: "snorkel"
};
const refresh = (): void => ui.lobby(state, "a", `${location.origin}/?armada=K7RM2X`);
const me = players.get("a")!;

const actions: AppActions = {
  invitedCode: layar === "undangan" ? "K7RM2X" : "",
  identity: () => (q.has("kenal") ? { id: "a", name: "Sari", color: "merah" } : null),
  signIn: async (...a) => { log("signIn")(...a); await fail(); },
  createArmada: async () => { log("createArmada")(); await wait(300); ui.show("lobi"); refresh(); },
  joinArmada: async (c) => { log("joinArmada")(c); await wait(300); ui.show("lobi"); refresh(); },
  leave: () => { log("leave")(); ui.show("beranda"); },
  pickVehicle: (type, style) => { log("pickVehicle")(type, style); Object.assign(me, { pick: type, style, ready: false }); refresh(); },
  pickTools: (toolA, toolB) => { log("pickTools")(toolA, toolB); Object.assign(me, { toolA, toolB }); refresh(); },
  setReady: (ready) => { log("setReady")(ready); me.ready = ready; refresh(); },
  start: () => { log("start")(); ui.show("main"); },
  again: log("again"),
  kick: (id) => { log("kick")(id); players.delete(id); refresh(); },
  mute: log("mute"),
  buyUpgrade: (id) => { log("buyUpgrade")(id); state.upgrades += `,${id}`; refresh(); },
  chat: (t) => { log("chat")(t); ui.chat("Sari", "merah", t); },
  phrase: log("phrase"), startEngine: log("startEngine"), horn: log("horn"), useTool: log("useTool"), switchTool: log("switchTool"), context: log("context"), talk: log("talk"),
  stage: { frame: (a) => log("stage.frame")(...Object.values(a).map((v) => v.toFixed(2))), color: log("stage.color"), vehicle: log("stage.vehicle"), posing: log("stage.posing") },
  touch: { move: log("move"), gas: log("gas"), look: log("look") },
  captured: log("captured")
};
const ui = createUi(root, actions, store);

const w = innerWidth;
const t = innerHeight;
const hud = (): HudModel => ({
  sectorName: "Underpass Kali Mati", progress: 0.42, risePerMin: 2, elapsedMs: 462_000, countdownMs: q.has("hitung") ? 2400 : 0, depth: q.has("dalam") ? Number(q.get("dalam")) : layar === "jalan" ? 0.94 : 0.41,
  vehicle: layar === "jalan" ? null : layar === "perahu"
    ? { type: "perahu", style: 0, label: "Perahu karet", engine: "tanpa", wet: 0, damage: 0, throttle: 0, speed: 4, exhaust: null, driver: true, tilt: 0.7 }
    : q.has("mobil") ? { type: "suv", style: Number(q.get("mobil")), label: "Mobil", engine: "hidup", wet: 12, damage: 0, throttle: 0.5, speed: 18, exhaust: 0.45, driver: true, tilt: null }
    : { type: "motor", style: 2, label: "Motor", engine: "batuk", wet: 68, damage: 0, throttle: 0.28, speed: 11, exhaust: 0.3, driver: true, tilt: null },
  tools: [{ id: "tongkat", left: null, active: true }, { id: "penanda", left: 2, active: false }],
  tap: layar === "main" ? "" : "Ambil Kucing oren", hold: layar === "main" ? "Keringkan mesin" : "Dorong Motor", effort: layar === "jalan" ? 0.6 : -1,
  alert: layar === "jalan" ? "Tersangkut di lubang, 12 dtk" : "", carrying: layar === "jalan" ? "Paket penting" : "", delivered: 2, items: 7, money: 310_000,
  team: [
    { id: "a", name: "Sari", color: "#d9503f", doing: "menyetir motor", ping: 42, lost: false, speaking: false, muted: false, me: true, helmet: true, mood: "biasa" },
    { id: "b", name: "Budi", color: "#4caf6d", doing: "mendorong", ping: 61, lost: false, speaking: true, muted: false, me: false, helmet: false, mood: "capek" },
    { id: "c", name: "Tono", color: "#9a78d0", doing: "menyambung ulang 48 dtk", ping: 0, lost: true, speaking: false, muted: false, me: false, helmet: false, mood: "biasa" },
    { id: "d", name: "Wahyu Setiabudi", color: "#f2c230", doing: "berenang", ping: 88, lost: false, speaking: false, muted: true, me: false, helmet: false, mood: "panik" }
  ],
  tags: [
    { id: "b", name: "Budi", color: "hijau", x: w * 0.55, y: t * 0.5, edge: null, distance: 6, mark: "bicara", say: "Awas lubang!" },
    { id: "d", name: "Wahyu Setiabudi", color: "kuning", x: w - 14, y: t * 0.52, edge: 0, distance: 34, mark: "tolong", say: "" },
    { id: "v", name: "Motor", color: "merah", x: 14, y: t * 0.58, edge: Math.PI, distance: 21, mark: "mogok", say: "" },
    { id: "p", name: "Perahu karet", color: "biru", x: w * 0.4, y: t * 0.42, edge: null, distance: 12, mark: "terbalik", say: "" }
  ],
  mic: "siap", link: q.has("sambung") ? "menyambung" : "tersambung",
  marks: [
    { id: "a", kind: "saya", s: 431, d: 1, color: "merah", name: "Sari" }, { id: "b", kind: "teman", s: 436, d: -1, color: "hijau", name: "Budi" },
    { id: "d", kind: "teman", s: 398, d: 2, color: "kuning", name: "Wahyu Setiabudi" }, { id: "v", kind: "kendaraan", s: 433, d: 1, color: "#f1f4ee", name: "Motor" },
    { id: "i", kind: "titipan", s: 640, d: 1, color: "#ffc52e", name: "Kucing oren" }
  ]
});
const result: MatchResult = {
  runId: "contoh", outcome: layar === "kalah" ? "evakuasi" : "menang", stars: layar === "kalah" ? 0 : 2, score: 1840, durationMs: 742_000, sector: 3, stalls: 3, vehiclesArrived: 2,
  players: [["a", "Sari", "merah"], ["b", "Budi", "hijau"], ["c", "Tono", "ungu"], ["d", "Wahyu Setiabudi", "kuning"]].map(([id, name, color], i) => ({ id, name, color, stallsHelped: i, pushesM: 40 * i, holesFound: 5 - i, timesSwept: i % 2, itemsCarried: 2 - (i % 3) })),
  items: [{ kind: "kucing", name: "Kucing oren", value: 150_000, delivered: true }, { kind: "paket", name: "Paket obat", value: 60_000, delivered: true }, { kind: "dispenser", name: "Dispenser", value: 120_000, delivered: false }],
  earned: 210_000, money: 520_000
};

const ERRORS: Record<string, { title: string; text: string; retry?: string; onRetry?: () => void }> = {
  galat: { title: "Server belum menjawab", text: "Periksa internetmu, lalu coba lagi.", retry: "Coba lagi", onRetry: log("retry") },
  versi: { title: "Ada versi baru", text: "Muat ulang halaman supaya versimu sama dengan server." },
  webgl: { title: "Browser ini tidak bisa menampilkan 3D", text: "Aktifkan akselerasi perangkat keras, atau buka dengan browser lain." },
  dikeluarkan: { title: "Kamu dikeluarkan dari armada", text: "Kamu masih bisa membuat armada sendiri.", retry: "Kembali ke beranda", onRetry: () => ui.show("beranda") },
  terputus: { title: "Sambungan terputus", text: "Armadamu masih berjalan. Masuk lagi dengan kode yang sama.", retry: "Masuk lagi", onRetry: log("retry") }
};
if (layar in ERRORS) ui.show("galat", { error: ERRORS[layar] });
else if (layar === "lobi" || layar === "muat") { ui.show("lobi"); refresh(); }
else if (layar === "hasil" || layar === "kalah") { refresh(); ui.show("hasil", { result }); }
else if (["main", "jalan", "perahu"].includes(layar)) { refresh(); ui.show("main"); }
else ui.show("beranda");
if (layar === "muat") ui.loading(38);
// Diulang terus supaya sempat dilihat.
const cuts = [["Mogok", "Motor Budi kemasukan air", "bahaya", "panik"], ["Byur", "Budi masuk lubang", "bahaya", "panik"], ["Sampai", "Kucing oren diantar Budi", "kabar", "senang"]] as const;
const cut = (i: number): void => { const [word, text, tone, mood] = cuts[i % 3]; ui.cutIn({ kind: String(i), word, text, color: "#4caf6d", helmet: true, mood, tone }); };
if (q.has("potongan")) { let i = Number(q.get("potongan")) || 0; cut(i); setInterval(() => cut(++i), 1450); }
if (q.has("babak")) { ui.chapter(2, "Underpass Kali Mati"); setInterval(() => ui.chapter(2, "Underpass Kali Mati"), 1500); }

const loop = (): void => { ui.hud(hud()); requestAnimationFrame(loop); };
loop();
const click = (label: string): void => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label && b.offsetParent)?.click();
if (q.has("tab")) click(q.get("tab") === "alat" ? "Alat" : "Bengkel");
if (q.has("lipat")) click("Sembunyikan pilihan");
if (q.has("pesan")) { ui.chat("Budi", "hijau", "Motor di kiri halte, airnya dangkal"); ui.chat("Tono", "ungu", "<b>oke</b>, saya dorong dari belakang"); ui.toast("Tono keluar"); ui.toast("Mesin mogok", "bahaya"); }
const panel = q.get("panel");
if (panel === "peta") ui.toggleMap();
else if (panel === "roda") { ui.wheel(true); ui.wheelMove(60, -20); }
else if (panel === "obrolan") ui.openChat();
else if (panel) {
  ui.toggleMenu();
  if (panel !== "menu") click({ pengaturan: "Pengaturan", kontrol: "Kontrol", suara: "Suara teman", keluar: "Keluar dari armada" }[panel] ?? "");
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
