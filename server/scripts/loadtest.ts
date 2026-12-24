// Uji beban M0: N ruang penuh berisi bot yang berjalan, mendorong, dan menyetir.
// Pakai: npm run loadtest -w server -- [ruang=10] [detik=20]
import { spawn } from "node:child_process";
import { Client } from "@colyseus/sdk";
import { PROTOCOL_VERSION, TICK_RATE } from "../../shared/config.ts";

const rooms = Number(process.argv[2] ?? 10);
const seconds = Number(process.argv[3] ?? 20);
const PORT = 27567;
const ORIGIN = "http://localhost:5173";
const base = `http://127.0.0.1:${PORT}/api/v1`;

// Server dijalankan di proses terpisah supaya beban bot tidak ikut terhitung.
const server = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: ":memory:", MAX_ROOMS: String(rooms), ROOMS_PER_IP: "500", CLIENT_IP_HEADER: "x-real-ip", NODE_NO_WARNINGS: "1" },
  stdio: ["ignore", "ignore", "inherit"]
});
const stop = (code: number): never => { server.kill("SIGKILL"); process.exit(code); };
process.on("SIGINT", () => stop(1));

async function api(path: string, body?: unknown, token?: string): Promise<any> {
  const res = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "X-Client-Version": PROTOCOL_VERSION, "x-real-ip": crypto.randomUUID(), "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const json = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(json));
  return json;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 2000; i++) { if (check()) return; await sleep(10); }
  throw new Error(`Batas waktu habis: ${what}`);
}

for (let i = 0; ; i++) {
  try { await api("/healthz"); break; } catch { if (i > 100) stop(1); await sleep(100); }
}

let bytes = 0;
async function crew(): Promise<any[]> {
  const all: any[] = [];
  let code = "";
  for (let i = 0; i < 4; i++) {
    const { token } = await api("/sessions", { name: `Bot ${i + 1}`, color: "biru" });
    const r = await api(i === 0 ? "/rooms" : `/rooms/${code}/join`, {}, token);
    code = r.code;
    const room: any = await new Client(`ws://127.0.0.1:${PORT}`, { headers: { origin: ORIGIN } }).consumeSeatReservation(r.reservation);
    room.onMessage("*", () => undefined);
    const inner = room.connection.transport.ws;
    inner.addEventListener("message", (e: any) => { bytes += e.data.byteLength ?? 0; });
    await until(() => !!room.state?.players?.get(room.sessionId), "masuk");
    room.send("loaded", { pct: 100 });
    room.send("selectVehicle", { type: ["motor", "suv", "gerobak", "perahu"][i] });
    all.push(room);
  }
  const me = (r: any) => r.state.players.get(r.sessionId);
  await until(() => all.every((r) => me(r).pick && me(r).status === "lobi"), "lobi");
  all.forEach((r) => r.send("ready", { ready: true }));
  await until(() => all.every((r) => all[0].state.players.get(r.sessionId).ready), "siap");
  all[0].send("start", {});
  await until(() => all[0].state.phase === "playing", "berangkat");
  all.slice(0, 2).forEach((r) => {
    let mine: any;
    r.state.vehicles.forEach((v: any) => { if (v.type === me(r).pick) mine = v; });
    r.send("tap", { action: "enter", targetId: mine.id });
  });
  return all;
}

const crews = await Promise.all(Array.from({ length: rooms }, () => crew()));
console.log(`${rooms} ruang, ${rooms * 4} pemain, mengukur ${seconds} detik...`);
let seq = 0;
const timer = setInterval(() => {
  seq++;
  for (const c of crews) c.forEach((r, i) => {
    r.send("input", { seq, moveX: Math.sin(seq / 40 + i) * 0.4, moveY: 1, yaw: Math.sin(seq / 90 + i) * 0.3, throttle: 0.45 });
    if (seq % 45 === 0) r.send("useTool", {});
  });
}, 1000 / TICK_RATE);

const cpuTime = async (): Promise<number> => {
  const out = await new Promise<string>((res) => {
    let s = "";
    const p = spawn("ps", ["-o", "time=", "-p", String(server.pid)]);
    p.stdout.on("data", (d) => { s += d; });
    p.on("close", () => res(s.trim()));
  });
  return out.split(":").reduce((a, b) => a * 60 + Number(b), 0);
};
await sleep(2000);
const cpu0 = await cpuTime();
const t0 = performance.now();
bytes = 0;
await sleep(seconds * 1000);
const elapsed = (performance.now() - t0) / 1000;
const cpu = ((await cpuTime()) - cpu0) / elapsed;
const h = await api("/healthz");
clearInterval(timer);
const allRoomsMs = h.tickP95Ms * rooms;
console.log(JSON.stringify({
  ruang: h.rooms, pemain: h.players, putus: h.drops,
  tickP95PerRuangMs: h.tickP95Ms, semuaRuangP95Ms: Math.round(allRoomsMs * 100) / 100, batasMs: Math.round((1000 / TICK_RATE) * 10) / 10,
  cpuSatuIntiPersen: Math.round(cpu * 100), trafikPerPemainKBs: Math.round((bytes / elapsed / (rooms * 4) / 1024) * 10) / 10
}, null, 2));
const pass = allRoomsMs <= 1000 / TICK_RATE && cpu <= 0.7 && h.drops === 0;
console.log(pass ? "LULUS sasaran PRD bagian 10" : "BELUM memenuhi sasaran PRD bagian 10");
stop(pass ? 0 : 2);
