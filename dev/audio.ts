import { Client, type Room } from "@colyseus/sdk";
import { createAudio, CUES, renderCue } from "../client/audio.ts";
import { createVoice, parseSignal } from "../client/voice.ts";
import type { AudioFrame, Cue, Session, Settings, SettingsStore, Voice } from "../client/contracts.ts";
import { PHRASES } from "../shared/config.ts";
import type { ArmadaView } from "../shared/state.ts";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const on = (id: string): boolean => $<HTMLInputElement>(id).checked;
const pick = (id: string): string => $<HTMLSelectElement>(id).value;

// ---------- Setelan tiruan ----------

const listeners = new Set<(s: Settings) => void>();
let values: Settings = { quality: "sedang", volume: 0.8, voiceVolume: 1, look: 1, voiceMode: "tekan", toggleHold: false, reducedShake: false } as Settings;
const settings: SettingsStore = {
  get: () => values,
  set: (patch: Partial<Settings>) => { values = { ...values, ...patch }; for (const f of listeners) f(values); },
  subscribe: (f: (s: Settings) => void) => { listeners.add(f); return () => listeners.delete(f); }
} as SettingsStore;

const audio = createAudio(settings);
document.addEventListener("pointerdown", () => audio.unlock());

// ---------- Isyarat dan suasana ----------

for (const cue of Object.keys(CUES) as Cue[]) {
  const b = document.createElement("button");
  b.textContent = cue;
  b.onclick = () => audio.play(cue, on("placed") ? { x: 6, z: 0 } : undefined);
  $("cues").append(b);
}

PHRASES.forEach((text, i) => {
  for (const v of [0, 1] as const) {
    const b = document.createElement("button");
    b.textContent = `${text} (${v})`;
    b.onclick = () => audio.say(i, v, on("placed") ? { x: 6, z: 0 } : undefined);
    $("cues").append(b);
  }
});

const sliders: Record<string, [label: string, min: number, max: number, value: number]> = {
  volume: ["Volume permainan", 0, 1, 0.8], voiceVolume: ["Volume obrolan", 0, 1, 1],
  rain: ["Hujan", 0, 1, 0.5], roofed: ["Di bawah underpass", 0, 1, 0], current: ["Arus", 0, 1, 0],
  throttle: ["Gas", 0, 1, 0.3], distance: ["Jarak sumber (m)", 1, 60, 5], angle: ["Arah sumber (derajat, positif = kanan)", -180, 180, 45],
  speed: ["Laju langkah (m/dtk)", 0, 6, 0], depth: ["Dalam air (m)", 0, 1.2, 0.2]
};
const level: Record<string, number> = {};
for (const [key, [label, min, max, value]] of Object.entries(sliders)) {
  level[key] = value;
  const box = document.createElement("label");
  const out = document.createElement("output");
  const input = document.createElement("input");
  Object.assign(input, { type: "range", min: String(min), max: String(max), step: "0.01" });
  input.value = String(value);
  out.textContent = String(value);
  input.oninput = () => {
    level[key] = Number(input.value);
    out.textContent = input.value;
    if (key === "volume" || key === "voiceVolume") settings.set({ [key]: level[key] });
  };
  box.append(label, out, input);
  $("sliders").append(box);
}

function frame(): AudioFrame {
  const a = (level.angle * Math.PI) / 180;
  const at = { x: -Math.sin(a) * level.distance, z: Math.cos(a) * level.distance };
  return {
    x: 0, y: 1.6, z: 0, yaw: 0, rain: level.rain, roofed: level.roofed, current: level.current,
    engines: [
      { id: "motor", ...at, status: pick("motor") as "hidup", throttle: level.throttle, big: false },
      { id: "suv", ...at, status: pick("suv") as "hidup", throttle: level.throttle, big: true }
    ],
    swirls: on("swirl") ? [{ id: "lubang", ...at }] : [],
    steps: [{ id: "saya", x: 0, z: 0, speed: level.speed, depth: level.depth }]
  };
}

// ---------- Ruang uji untuk obrolan suara ----------

const notes: string[] = [];
let voice: Voice | null = null;
let session: Session | null = null;

async function api(path: string, body: object, token?: string): Promise<Record<string, never>> {
  const r = await fetch(`/api/v1${path}`, {
    method: "POST", body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", "X-Client-Version": "1", ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  });
  const data = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(data));
  return data;
}

async function enter(code?: string): Promise<string> {
  const me = await api("/sessions", { name: code ? "Tamu" : "Tuan Rumah", color: code ? "biru" : "merah" });
  const made = await api(code ? `/rooms/${code}/join` : "/rooms", code ? {} : { visibility: "private" }, me.token);
  const client = new Client(`${location.origin}/rt`);
  const room = await client.consumeSeatReservation(made.reservation as never) as Room;
  const roomCode = (code ?? made.code) as string;
  // Pesan yang tidak dipakai di halaman ini.
  room.onMessage("*", () => undefined);
  const never = (): (() => void) => () => undefined;
  session = {
    id: room.sessionId, code: roomCode, inviteUrl: "",
    get state() { return room.state as unknown as ArmadaView; },
    send: (type: string, payload?: object) => room.send(type, payload ?? {}),
    on: (type: string, cb: (e: never) => void) => room.onMessage(type, cb as (e: unknown) => void),
    onPatch: (cb: () => void) => { room.onStateChange(cb); return () => room.onStateChange.remove(cb); },
    onLink: never, onLeave: never,
    leave: async () => { await room.leave(); }
  } as unknown as Session;
  if (!(room.state as unknown as ArmadaView)?.players) await new Promise<void>((ok) => room.onStateChange.once(() => ok()));
  voice = createVoice(session, audio, settings, (text) => { notes.push(text); });
  room.send("loaded", { pct: 100 });
  $<HTMLInputElement>("code").value = roomCode;
  return roomCode;
}

const others = (): string[] => {
  const ids: string[] = [];
  session?.state.players.forEach((_p, id) => { if (id !== session!.id) ids.push(id); });
  return ids;
};
const report = (e: unknown): void => { notes.push(e instanceof Error ? e.message : String(e)); };
$("create").onclick = () => void enter().catch(report);
$("join").onclick = () => void enter($<HTMLInputElement>("code").value.trim()).catch(report);
const opened = (): boolean => settings.get().voiceMode === "terbuka";
$("talk").onpointerdown = () => voice?.talk(!(opened() && voice.status === "bicara"));
$("talk").onpointerup = $("talk").onpointercancel = () => { if (!opened()) voice?.talk(false); };
$("mode").onchange = () => settings.set({ voiceMode: pick("mode") as Settings["voiceMode"] });
$("mute").onchange = () => { for (const id of others()) voice?.mute(id, on("mute")); };
$("duck").onchange = () => audio.duck(on("duck"));

let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const f = frame();
  audio.update(f, dt);
  voice?.update({ x: 0, z: 0, yaw: 0, roofed: f.roofed > 0.5 },
    others().map((id) => ({ id, x: f.engines[0].x, z: f.engines[0].z, roofed: f.roofed > 0.5, swimming: on("swim") })));
  $("log").textContent = [
    `konteks: ${audio.context?.state ?? "belum dibuka"}`,
    `hidup: ${JSON.stringify((audio as unknown as { counts: object }).counts)}`,
    ...(voice && session ? [
      `ruang ${session.code}, saya ${session.id}, mikrofon ${voice.status}${voice.speaking(session.id) ? ", bersuara" : ""}`,
      ...others().map((id) => `teman ${id}: ${(voice as unknown as { links: Record<string, string> }).links[id] ?? "tidak ada sambungan"}${voice!.speaking(id) ? ", bersuara" : ""}`)
    ] : []),
    ...notes.slice(-6)
  ].join("\n");
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/** Pegangan untuk uji otomatis. */
Object.assign(window, { uji: { audio, settings, level, CUES, renderCue, parseSignal, enter, others, notes, voice: () => voice, session: () => session } });
