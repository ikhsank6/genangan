import { createHmac, randomInt, randomUUID } from "node:crypto";
import { type Client, type Deferred, Room, ServerError } from "@colyseus/core";
import { StateView } from "@colyseus/schema";
import { z } from "zod";
import {
  CHAT, COUNTDOWN_MS, MAX_PLAYERS, PATCH_MS, PHRASES, RECONNECT_SECONDS, styleFor, STYLES, TICK_RATE, TOOL_IDS, UPGRADE_IDS, VEHICLES, VEHICLE_TYPES,
  type ToolId, type UpgradeId
} from "../../shared/config.ts";
import type { MatchResult, Phase } from "../../shared/state.ts";
import { RateLimiter } from "./limits.ts";
import { registry, type RoomEntry } from "./registry.ts";
import { Simulation, type PlayerSim } from "./sim/Simulation.ts";
import { ArmadaState, DebrisState, HazardState, ItemState, MarkerState, PlayerState, VehicleState } from "./state.ts";
import { cleanChat } from "./text.ts";

export interface SeatAuth { playerId: string; name: string; color: string }
export interface CreateOptions { code: string; name: string; isPrivate: boolean; ownerIp: string }
export const KICKED = 4100;
export const KICKED_TEXT = "Dikeluarkan tuan rumah";

const unit = z.number().min(-1).max(1);
const MAX_STYLE = Math.max(...VEHICLE_TYPES.map((t) => STYLES[t].length)) - 1;
const coord = z.number().min(-5000).max(5000);
const shortId = z.string().max(24);
const Messages = {
  input: z.object({ seq: z.int().min(1).max(0xffffffff), moveX: unit, moveY: unit, yaw: z.number().min(-1000).max(1000), throttle: z.number().min(0).max(1) }),
  loaded: z.object({ pct: z.int().min(0).max(100) }),
  ready: z.object({ ready: z.boolean() }),
  selectVehicle: z.object({ type: z.enum([...VEHICLE_TYPES, ""]), style: z.int().min(0).max(MAX_STYLE).default(0) }),
  selectTools: z.object({ a: z.enum(TOOL_IDS as [ToolId, ...ToolId[]]), b: z.enum(TOOL_IDS as [ToolId, ...ToolId[]]) }),
  buyUpgrade: z.object({ id: z.enum(UPGRADE_IDS as [UpgradeId, ...UpgradeId[]]) }),
  start: z.object({}),
  again: z.object({}),
  kick: z.object({ id: shortId }),
  tap: z.object({ action: z.enum(["enter", "exit", "pickup", "clear", "take", "stow", "drop"]), targetId: shortId }),
  hold: z.object({ action: z.enum(["push", "dry", "load", "unload", "rescue", "climb", "winch", "flip", ""]), targetId: shortId, active: z.boolean() }),
  useTool: z.object({}),
  switchTool: z.object({ slot: z.union([z.literal(0), z.literal(1)]) }),
  startEngine: z.object({}),
  horn: z.object({}),
  phrase: z.object({ index: z.int().min(0).max(PHRASES.length - 1), at: z.object({ x: coord, z: coord }).nullable() }),
  chat: z.object({ text: z.string().min(1).max(400) }),
  mute: z.object({ id: shortId, muted: z.boolean() }),
  latency: z.object({ ms: z.number().min(0).max(60_000) }),
  rtcSignal: z.object({ to: shortId, data: z.string().max(12_000) })
};
type MessageMap = { [K in keyof typeof Messages]: z.infer<(typeof Messages)[K]> };

const round = (v: number, step: number): number => Math.round(v / step) * step;

export class ArmadaRoom extends Room<{ state: ArmadaState }> {
  override maxClients = MAX_PLAYERS;
  override maxMessagesPerSecond = 60;
  override patchRate = PATCH_MS;
  override state = new ArmadaState();

  private sim = new Simulation();
  private entry!: RoomEntry;
  private limiter = new RateLimiter();
  private identities = new Map<string, string>();
  private banned = new Set<string>();
  private kicked = new Set<string>();
  private muted = new Map<string, Set<string>>();
  private lost = new Map<string, number>();
  /** Kursi yang ditahan untuk pemain yang putus. */
  private waiting = new Map<string, { token: string; seat: Deferred<Client> }>();
  private countdown = 0;
  private lastResult: MatchResult | null = null;

  override onCreate(o: CreateOptions): void {
    const s = this.state;
    s.phase = "lobby";
    s.code = o.code;
    s.name = o.name;
    s.isPrivate = o.isPrivate;
    s.hostId = "";
    s.sector = 1;
    s.minPlayers = registry().env.minPlayers;
    this.entry = { code: o.code, roomId: this.roomId, ownerIp: o.ownerIp, phase: "lobby", players: 0, isBanned: (id) => this.banned.has(id) };
    registry().rooms.set(o.code, this.entry);
    this.setFixedTimestep(() => this.update(), TICK_RATE);
    this.bindMessages();
  }

  override onJoin(client: Client, _options: unknown, auth?: SeatAuth): void {
    if (!auth?.playerId) throw new Error("Kursi tanpa identitas");
    const p = this.sim.addPlayer(client.sessionId, auth.name, auth.color);
    this.identities.set(client.sessionId, auth.playerId);
    if (!this.state.hostId) this.state.hostId = p.id;
    this.openView(client);
    this.sync();
    this.entry.players = this.sim.players.size;
    this.broadcast("playerJoined", { id: p.id, name: p.name }, { except: client });
  }

  override onDrop(client: Client): void {
    if (this.kicked.has(client.sessionId)) return;
    registry().recordDrop();
    const p = this.sim.players.get(client.sessionId);
    if (!p) return;
    p.status = "putus";
    p.ready = false;
    this.lost.set(p.id, RECONNECT_SECONDS * 1000);
    this.sim.setConnected(p.id, false);
    if (this.state.hostId === p.id) this.moveHost();
    const seat = this.allowReconnection(client, RECONNECT_SECONDS);
    seat.catch(() => undefined);
    this.waiting.set(p.id, { token: client.reconnectionToken, seat });
  }

  /** Dipanggil Colyseus saat klien meminta sambung ulang lewat HTTP. */
  override checkReconnectionToken(token: string): string {
    if (registry().isDenied(token)) throw new ServerError(KICKED, KICKED_TEXT);
    return super.checkReconnectionToken(token);
  }

  override onReconnect(client: Client): void {
    if (this.kicked.has(client.sessionId)) return client.leave(KICKED, KICKED_TEXT);
    const p = this.sim.players.get(client.sessionId);
    if (!p) return;
    this.lost.delete(p.id);
    this.waiting.delete(p.id);
    this.sim.setConnected(p.id, true);
    p.status = "memuat";
    p.timer = 0;
    this.openView(client);
    if (!this.sim.players.get(this.state.hostId)?.connected) this.state.hostId = p.id;
    this.broadcast("playerReconnected", { id: p.id, name: p.name }, { except: client });
  }

  override onLeave(client: Client): void {
    const p = this.sim.players.get(client.sessionId);
    if (!p) return;
    const picked = p.pick !== "";
    this.sim.removePlayer(p.id);
    this.identities.delete(p.id);
    this.muted.delete(p.id);
    this.lost.delete(p.id);
    this.waiting.delete(p.id);
    this.entry.players = this.sim.players.size;
    if (this.state.hostId === p.id) this.moveHost();
    if (picked && this.phase === "lobby") this.sim.parkPicks();
    if (this.phase === "countdown") this.setPhase("lobby");
    this.broadcast("playerLeft", { id: p.id, name: p.name });
  }

  override onDispose(): void {
    registry().rooms.delete(this.entry.code);
    this.sim.dispose();
  }

  private get phase(): Phase {
    return this.state.phase as Phase;
  }
  private setPhase(phase: Phase): void {
    this.state.phase = phase;
    this.entry.phase = phase;
    void (phase === "lobby" ? this.unlock() : this.lock());
  }

  /** Peran tuan rumah pindah ke pemain tersambung yang paling lama bergabung. */
  private moveHost(): void {
    const next = [...this.sim.players.values()].find((p) => p.connected);
    this.state.hostId = next?.id ?? "";
  }

  // ---------- Pesan ----------

  /** Pesan yang bentuknya salah diabaikan. Pembanjiran diputus oleh maxMessagesPerSecond. */
  private on<K extends keyof MessageMap>(type: K, handler: (client: Client, p: PlayerSim, m: MessageMap[K]) => void): void {
    this.onMessage(type, (client: Client, raw: unknown) => {
      const p = this.sim.players.get(client.sessionId);
      const parsed = Messages[type].safeParse(raw ?? {});
      if (p && parsed.success) handler(client, p, parsed.data as MessageMap[K]);
    });
  }

  private bindMessages(): void {
    const inLobby = (): boolean => this.phase === "lobby";
    this.on("input", (_c, p, m) => this.sim.input(p.id, m));
    this.on("loaded", (client, p, m) => {
      p.loadPct = m.pct;
      if (m.pct < 100 || p.status !== "memuat") return;
      p.status = inLobby() ? "lobi" : "main";
      if (this.state.isPrivate) client.send("rtcConfig", this.iceServers(p.id));
      if (this.phase === "results" && this.lastResult) client.send("matchEnded", this.lastResult);
    });
    this.on("ready", (_c, p, m) => { if (inLobby() && p.status === "lobi") p.ready = m.ready; });
    this.on("selectVehicle", (_c, p, m) => {
      const style = m.type ? styleFor(m.type, m.style) : 0;
      if (!inLobby() || (p.pick === m.type && p.style === style)) return;
      p.pick = m.type;
      p.style = style;
      p.ready = false;
      this.sim.parkPicks();
    });
    this.on("selectTools", (_c, p, m) => {
      if (!inLobby() || m.a === m.b) return;
      p.toolA = m.a;
      p.toolB = m.b;
    });
    this.on("buyUpgrade", (client, p, m) => {
      if (!inLobby()) return;
      if (this.sim.buyUpgrade(m.id, p.name) === "poor") client.send("notice", { text: "Kas armada belum cukup" });
    });
    this.on("start", (client, p) => {
      if (p.id !== this.state.hostId || !inLobby()) return;
      const reason = this.whyNotStart();
      if (reason) return client.send("notice", { text: reason });
      this.countdown = COUNTDOWN_MS;
      this.setPhase("countdown");
    });
    this.on("again", (_c, p) => {
      if (p.id !== this.state.hostId || this.phase !== "results") return;
      this.sim.backToLobby();
      this.lastResult = null;
      for (const q of this.sim.players.values()) if (q.status === "main") q.status = "lobi";
      this.setPhase("lobby");
    });
    this.on("kick", (_c, p, m) => {
      const target = this.sim.players.get(m.id);
      if (p.id !== this.state.hostId || !inLobby() || !target || target.id === p.id) return;
      this.banned.add(this.identities.get(target.id) ?? "");
      this.kicked.add(target.id);
      const away = this.waiting.get(target.id);
      const token = away?.token ?? this.clients.getById(target.id)?.reconnectionToken;
      if (token) registry().denyReconnect(token);
      // Pemain yang sedang putus tidak punya klien. Menolak kursinya membuat Colyseus memanggil onLeave.
      if (away) away.seat.reject(new Error(KICKED_TEXT));
      else this.kickClient(target.id, KICKED, KICKED_TEXT);
    });

    this.on("tap", (_c, p, m) => { this.sim.tap(p.id, m.action, m.targetId); });
    this.on("hold", (_c, p, m) => { this.sim.hold(p.id, m.action, m.targetId, m.active); });
    this.on("useTool", (_c, p) => this.sim.useTool(p.id));
    this.on("switchTool", (_c, p, m) => this.sim.switchTool(p.id, m.slot));
    this.on("startEngine", (_c, p) => this.sim.startEngine(p.id));
    this.on("horn", (_c, p) => {
      if (this.limiter.allow(`horn:${p.id}`, 3, 1500)) this.broadcast("horn", { id: p.id, vehicleId: p.vehicleId });
    });

    this.on("phrase", (_c, p, m) => {
      if (!this.limiter.allow(`phrase:${p.id}`, 5, 4000)) return;
      const near = m.at && Math.hypot(m.at.x - p.x, m.at.z - p.z) < 40;
      this.broadcast("phrase", { id: p.id, index: m.index, at: m.index === 0 && near ? m.at : null });
    });
    this.on("chat", (client, p, m) => {
      if (!this.limiter.allow(`chat:${p.id}`, CHAT.burst, CHAT.windowMs)) {
        return client.send("notice", { text: "Terlalu banyak pesan. Tunggu beberapa detik." });
      }
      const text = cleanChat(m.text);
      if (!text) return;
      for (const c of this.clients) if (!this.muted.get(c.sessionId)?.has(p.id)) c.send("chat", { id: p.id, name: p.name, text });
    });
    this.on("mute", (_c, p, m) => {
      const set = this.muted.get(p.id) ?? new Set<string>();
      if (m.muted && this.sim.players.has(m.id)) set.add(m.id);
      else set.delete(m.id);
      this.muted.set(p.id, set);
    });
    this.on("latency", (_c, p, m) => { p.ping = Math.min(999, Math.round(m.ms)); });
    this.on("rtcSignal", (_c, p, m) => {
      if (!this.state.isPrivate || m.to === p.id) return;
      this.clients.getById(m.to)?.send("rtcSignal", { from: p.id, data: m.data });
    });
  }

  private whyNotStart(): string {
    const all = [...this.sim.players.values()];
    const active = all.filter((p) => p.connected);
    const min = this.state.minPlayers;
    if (active.length < min) return `Butuh minimal ${min} pemain untuk berangkat`;
    if (active.length < all.length) return "Masih ada pemain yang sedang menyambung ulang";
    if (!active.some((p) => p.pick !== "" && VEHICLES[p.pick].engine)) return "Pilih minimal satu motor atau mobil";
    const waiting = active.find((p) => !p.ready);
    return waiting ? `${waiting.name} belum siap` : "";
  }

  /** Kredensial TURN berlaku 4 jam, dibuat dari rahasia bersama dengan coturn. */
  private iceServers(sessionId: string): object {
    const { turnUrl, turnSecret } = registry().env;
    if (!turnUrl || !turnSecret) return { iceServers: [] };
    const username = `${Math.floor(Date.now() / 1000) + 4 * 3600}:${sessionId}`;
    const credential = createHmac("sha1", turnSecret).update(username).digest("base64");
    return { iceServers: [{ urls: turnUrl.split(",").map((u) => u.trim()), username, credential }] };
  }

  // ---------- Simulasi ----------

  private update(): void {
    const from = performance.now();
    const dt = 1000 / TICK_RATE;
    for (const [id, left] of this.lost) {
      const p = this.sim.players.get(id);
      this.lost.set(id, left - dt);
      if (p) p.timer = Math.max(0, Math.ceil((left - dt) / 1000));
    }
    if (this.phase === "countdown") {
      this.countdown -= dt;
      this.state.countdownMs = Math.max(0, Math.round(this.countdown));
      if (this.countdown <= 0) this.beginMatch();
    }
    this.sim.step();
    this.flushEvents();
    if (this.phase === "playing" && this.sim.outcome) this.finish();
    registry().recordTick(performance.now() - from);
  }

  private beginMatch(): void {
    this.sim.begin(randomInt(1, 2 ** 31), randomInt(1, 2 ** 31));
    for (const p of this.sim.players.values()) if (p.status === "lobi") p.status = "main";
    this.setPhase("playing");
  }

  private flushEvents(): void {
    for (const e of this.sim.events) {
      const { type, ...data } = e;
      this.broadcast(type, data);
    }
    this.sim.events = [];
  }

  private finish(): void {
    const result = this.sim.result(randomUUID());
    this.lastResult = result;
    this.setPhase("results");
    try {
      registry().db.saveRun(result, this.sim.seed, this.identities);
    } catch (e) {
      console.error("Gagal menyimpan hasil permainan", e);
    }
    this.broadcast("matchEnded", result);
  }

  // ---------- Salinan ke state ----------

  override onBeforePatch(): void {
    this.sync();
  }

  private openView(client: Client): void {
    client.view = new StateView();
  }

  private sync(): void {
    const s = this.state;
    const sim = this.sim;
    s.tick = sim.tick;
    s.elapsedMs = Math.round(sim.elapsedMs);
    s.sector = sim.sector;
    s.stalls = sim.stalls;
    s.money = sim.money;
    s.upgrades = sim.upgrades;
    mirror(sim.players, s.players, PlayerState, (from, to) => {
      const { x, z, yaw, ...rest } = pick(from, PLAYER_FIELDS);
      Object.assign(to, rest, { x: round(x, 0.01), z: round(z, 0.01), yaw: round(yaw, 0.01) });
    });
    mirror(sim.vehicles, s.vehicles, VehicleState, (from, to) => {
      const { x, z, yaw, speed, wet, damage, effort, throttle, tilt, ...rest } = pick(from, VEHICLE_FIELDS);
      Object.assign(to, rest, {
        x: round(x, 0.01), z: round(z, 0.01), yaw: round(yaw, 0.005), speed: round(speed, 0.01), throttle: round(throttle, 0.01),
        wet: Math.round(wet), damage: Math.round(damage), effort: Math.round(effort), tilt: round(tilt, 0.01)
      });
    });
    mirror(sim.markers, s.markers, MarkerState, (from, to) => Object.assign(to, from));
    mirror(sim.debris, s.debris, DebrisState, (from, to) => {
      Object.assign(to, { id: from.id, kind: from.kind, x: round(from.x, 0.05), z: round(from.z, 0.05), yaw: round(from.yaw, 0.05) });
    });
    mirror(sim.items, s.items, ItemState, (from, to) => {
      const { id, kind, name, holderId, delivered } = from;
      Object.assign(to, { id, kind, name, x: round(from.x, 0.05), z: round(from.z, 0.05), holderId, delivered });
    });
    const holes = new Map(sim.holes.map((h) => [h.id, h]));
    mirror(holes, s.hazards, HazardState, (from, to) => Object.assign(to, { id: from.id, x: from.x, z: from.z, revealed: from.revealed }));
    for (const client of this.clients) {
      const p = sim.players.get(client.sessionId);
      const view = client.view;
      if (!p || !view) continue;
      for (const h of sim.holes) {
        const item = s.hazards.get(h.id);
        if (!item) continue;
        const show = sim.canSeeHole(p, h);
        if (show !== view.has(item)) show ? view.add(item) : view.remove(item);
      }
    }
  }
}

const PLAYER_FIELDS = [
  "id", "name", "color", "status", "loadPct", "ready", "pick", "style", "toolA", "toolB", "slot", "markersLeft", "light", "x", "z", "yaw", "anim", "action",
  "targetId", "vehicleId", "seat", "seq", "ping", "timer", "ropeFrom", "carryId"
] as const;
const VEHICLE_FIELDS = [
  "id", "type", "style", "x", "z", "yaw", "speed", "engine", "wet", "damage", "throttle", "stuck", "effort", "pushers", "driverId", "towedBy", "cargoId", "carrierId",
  "tilt", "flipped", "slipping"
] as const;

function pick<T, K extends keyof T>(o: T, keys: readonly K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const k of keys) out[k] = o[k];
  return out;
}

interface MapLike<V> { get(k: string): V | undefined; set(k: string, v: V): unknown; delete(k: string): unknown; keys(): Iterable<string>; size: number }
function mirror<A, B extends object>(from: ReadonlyMap<string, A>, to: MapLike<B>, make: new () => B, copy: (a: A, b: B) => void): void {
  for (const id of [...to.keys()]) if (!from.has(id)) to.delete(id);
  for (const [id, a] of from) {
    let b = to.get(id);
    const fresh = !b;
    b ??= new make();
    copy(a, b);
    if (fresh) to.set(id, b);
  }
}
