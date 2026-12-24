import "@fontsource-variable/plus-jakarta-sans";
import { CODE_ALPHABET, CODE_LENGTH } from "../shared/config.ts";
import { createAudio } from "./audio.ts";
import { NetError, type AppActions, type Session, type Stage, type TouchSink } from "./contracts.ts";
import { Game } from "./game.ts";
import { createNet } from "./net.ts";
import { createSettings } from "./settings.ts";
import { createUi } from "./ui/index.ts";
import { createVoice } from "./voice.ts";
import { makeAvatar } from "./world/avatar.ts";
import { createFx } from "./world/fx.ts";
import { loadModels } from "./world/models.ts";

const PARAM = "armada";

function invitedCode(): string {
  const raw = (new URLSearchParams(location.search).get(PARAM) ?? "").toUpperCase();
  const code = [...raw].filter((c) => CODE_ALPHABET.includes(c)).join("");
  return code.length === CODE_LENGTH ? code : "";
}
/** Alamat halaman selalu bisa disalin sebagai undangan selama pemain berada di ruang. */
function setAddress(code: string): void {
  const url = new URL(location.href);
  if (code) url.searchParams.set(PARAM, code);
  else url.searchParams.delete(PARAM);
  history.replaceState(null, "", url);
}
const hasWebGl = (): boolean => {
  try {
    return document.createElement("canvas").getContext("webgl2") !== null;
  } catch {
    return false;
  }
};

const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
const root = document.querySelector<HTMLElement>("#ui")!;
const settings = createSettings();
const net = createNet();
const audio = createAudio(settings);
/** Alamat halaman masih memuat kode ruang sendiri setelah dimuat ulang. Itu bukan undangan dari teman. */
const ownRoom = invitedCode() === net.lastCode ? net.lastCode : "";
let invited = ownRoom ? "" : invitedCode();
let session: Session | null = null;
let game: Game | null = null;
let gameReady!: (g: Game) => void;
const ready = new Promise<Game>((r) => { gameReady = r; });

async function sit(joined: Session): Promise<void> {
  const g = await ready;
  session = joined;
  invited = "";
  setAddress(joined.code);
  joined.onLeave((reason) => {
    if (session !== joined) return;
    session = null;
    g.exit();
    setAddress("");
    if (reason === "terputus") {
      return ui.show("galat", {
        error: { title: "Sambungan terputus", text: "Armada tidak bisa dihubungi lagi. Kalau ruangnya masih ada, kamu bisa masuk dengan kode yang sama.", retry: "Kembali ke awal", onRetry: () => ui.show("beranda") }
      });
    }
    ui.show("beranda");
    if (reason === "dikeluarkan") ui.toast("Tuan rumah mengeluarkan kamu dari armada ini.", "bahaya");
  });
  await g.enter(joined, joined.state.isPrivate ? createVoice(joined, audio, settings, (text) => ui.toast(text)) : null);
}

const send = (type: string, payload?: object): void => session?.send(type, payload);
/** UI sudah melepas joystick sebelum adegannya selesai dibuat. */
const noTouch: TouchSink = { move: () => undefined, gas: () => undefined, look: () => undefined };

/** UI menata panggung sejak layar pertama. Permintaan terakhirnya disimpan sampai adegannya siap. */
const waiting = new Map<keyof Stage, (stage: Stage) => void>();
const noStage: Stage = {
  frame: (area) => { waiting.set("frame", (s) => s.frame(area)); },
  color: (hex) => { waiting.set("color", (s) => s.color(hex)); },
  vehicle: (type, style) => { waiting.set("vehicle", (s) => s.vehicle(type, style)); },
  posing: (on) => { waiting.set("posing", (s) => s.posing(on)); }
};

const actions: AppActions = {
  get invitedCode() { return invited; },
  identity: () => net.identity(),
  signIn: async (name, color) => { await net.signIn(name, color); },
  createArmada: async () => sit(await net.create()),
  joinArmada: async (code) => sit(await net.join(code)),
  leave: () => { void session?.leave(); },
  pickVehicle: (type, style) => send("selectVehicle", { type, style }),
  pickTools: (a, b) => send("selectTools", { a, b }),
  setReady: (on) => send("ready", { ready: on }),
  start: () => send("start"),
  again: () => send("again"),
  kick: (id) => send("kick", { id }),
  mute: (id, muted) => game?.mute(id, muted),
  buyUpgrade: (id) => send("buyUpgrade", { id }),
  chat: (text) => send("chat", { text }),
  phrase: (index) => game?.phrase(index),
  startEngine: () => send("startEngine"),
  horn: () => send("horn"),
  useTool: () => send("useTool"),
  switchTool: (slot) => game?.switchTool(slot),
  context: (down) => game?.input.context(down),
  talk: (on) => game?.talk(on),
  get touch() { return game?.input.touch ?? noTouch; },
  get stage() { return game?.stage ?? noStage; },
  captured: (by) => game?.input.capture(by)
};

// UI dibuat lebih dulu supaya dialog dan roda perintah menerima ketukan tombol sebelum permainan.
const ui = createUi(root, actions, settings);

// Browser hanya mengizinkan suara setelah ada ketukan dari pengguna.
for (const type of ["pointerdown", "keydown"] as const) window.addEventListener(type, () => audio.unlock(), { once: true, capture: true });
root.addEventListener("click", (e) => { if (e.target instanceof Element && e.target.closest("button")) audio.play("klik"); });

async function boot(): Promise<void> {
  if (!hasWebGl()) {
    return ui.show("galat", {
      error: { title: "Browser ini belum bisa menampilkan game", text: "Game ini butuh WebGL 2. Coba perbarui browser, atau nyalakan akselerasi perangkat keras di pengaturannya.", retry: "Coba lagi" }
    });
  }
  ui.show("beranda");
  ui.loading(10);
  const returning = net.resume();
  // Menu sempat tergambar sebelum penyusunan jalan menahan halaman sebentar.
  await Promise.all([loadModels(), new Promise((r) => requestAnimationFrame(() => setTimeout(r)))]);
  game = new Game(canvas, settings, audio, { makeAvatar, createFx });
  for (const ask of waiting.values()) ask(game.stage);
  game.start(ui);
  ui.loading(100);
  gameReady(game);
  canvas.addEventListener("webglcontextlost", () => ui.show("galat", {
    error: { title: "Gambar berhenti", text: "Kartu grafis menghentikan game ini. Muat ulang untuk kembali ke armada yang sama.", retry: "Muat ulang" }
  }));
  if (import.meta.env.DEV) Object.assign(window, { armada: { game, net, ui, audio, session: () => session } });

  const back = await returning;
  if (!back) return ownRoom ? rejoin(ownRoom) : undefined;
  if (session) return;
  if (invited && back.code !== invited) {
    // Undangan baru lebih penting daripada ruang lama.
    void back.leave();
    return;
  }
  await sit(back);
}

/** Kursi lama sudah dilepas server, tetapi ruangnya mungkin masih ada. */
async function rejoin(code: string): Promise<void> {
  try {
    const joined = await net.join(code);
    if (session) return void joined.leave();
    await sit(joined);
  } catch (e) {
    if (session) return;
    setAddress("");
    if (e instanceof NetError && e.code === "ROOM_NOT_FOUND") ui.toast(`Armada ${code} sudah tutup. Buat yang baru atau minta kode dari temanmu.`);
    else ui.toast(e instanceof NetError ? e.message : `Belum bisa kembali ke armada ${code}. Coba masuk lagi dengan kodenya.`);
  }
}

boot().catch((e: unknown) => {
  console.error(e);
  ui.show("galat", { error: { title: "Game gagal dimuat", text: "Ada bagian yang tidak bisa disiapkan. Muat ulang halaman untuk mencoba lagi.", retry: "Muat ulang" } });
});
