import {
  EVACUATION_MS, HELP_RANGE, HOLES, ITEMS, JOIN, LAST_CALL_MS, SHIELD, START_LANES, STYLES, TICK_RATE, VEHICLE_TYPES, VEHICLES, WET, type VehicleType
} from "../../../shared/config.ts";
import {
  clamp, currentAt, distanceToBox, FINISH_S, headingAt, OBSTACLE_BOXES, pakaiRute, roadEdge, RUTE, S_MIN, toRoute, toWorld, type MisiId, type RoutePoint
} from "../../../shared/map.ts";
import { board, canTake, crank, newRide, stepRide, type Point, type RideBody, type RideInput, type RideWorld } from "../../../shared/ride.ts";
import { earlyPoints, starsFor } from "../../../shared/score.ts";
import type { InputMessage, MatchResult, Outcome, PlayerStatus, ServerEvents } from "../../../shared/state.ts";
import { Aksi, type Award } from "./aksi.ts";
import { generateHoles, mulberry32, type Rng } from "./holes.ts";
import { scatterItems, type ItemSim } from "./items.ts";

const TICK_MS = 1000 / TICK_RATE;
/** Kendaraan yang ditinggal putus mengerem sendiri. */
const IDLE: RideInput = { throttle: 0, steer: 0 };
/** Input yang lebih tua dari ini dianggap hilang. */
const STALE_TICKS = TICK_RATE;

type GameEvents = Pick<ServerEvents, "ride" | "cranked" | "started" | "taken" | "trick" | "arrived" | "lastCall" | "horn">;
export type SimEvent = { [K in keyof GameEvents]: { type: K } & GameEvents[K] }[keyof GameEvents];

export interface PlayerSim extends RideBody {
  id: string; name: string; color: string;
  status: PlayerStatus; loadPct: number;
  pick: VehicleType; style: number;
  connected: boolean;
  /** Ikut sejak awal. Yang menyusul tidak menahan akhir permainan. */
  late: boolean;
  slot: number;
  input: RideInput; seq: number; inputTick: number;
  /** Jatah ketukan bantuan, terisi lagi tiap detik. */
  taps: number;
  /** Id teman terakhir yang ikut mengetuk saat mogok. */
  helper: string;
  aksi: Aksi;
  items: number; arrivedMs: number; reached: number; helped: number; stalls: number;
  ping: number; timer: number;
}
export interface HoleSim extends Point, RoutePoint { id: string }
export interface DebrisSim extends Point { id: string; yaw: number }

/** Seluruh permainan, tanpa jaringan. Satu langkah = 1/30 detik. */
export class Simulation {
  readonly players = new Map<string, PlayerSim>();
  readonly items = new Map<string, ItemSim>();
  readonly debris = new Map<string, DebrisSim>();
  holes: HoleSim[] = [];
  events: SimEvent[] = [];
  tick = 0;
  elapsedMs = 0;
  lastCallMs = 0;
  /** Kucing oren sudah diselamatkan. */
  cat = false;
  seed = 0;
  running = false;
  outcome: Outcome = "";
  misi: MisiId;
  private rng: Rng = mulberry32(1);

  constructor(misi: MisiId = "mampang") {
    this.misi = misi;
  }

  /** Beberapa ruang berjalan di satu proses, jadi rute ruang ini dipasang dulu sebelum petanya dipakai. */
  private pasang(): void {
    pakaiRute(this.misi);
  }
  /** Ganti misi di lobi. Semua orang pindah ke titik berangkat yang baru. */
  pilihMisi(misi: MisiId): void {
    if (this.running) return;
    this.misi = misi;
    this.pasang();
    for (const p of this.players.values()) this.lineUp(p);
  }

  // ---------- Pemain ----------

  addPlayer(id: string, name: string, color: string): PlayerSim {
    this.pasang();
    const used = new Set([...this.players.values()].map((p) => p.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const p: PlayerSim = {
      ...newRide(0, 0, 0), id, name, color, status: "memuat", loadPct: 0, pick: "motor", style: slot % STYLES.motor.length, connected: true, late: this.running, slot,
      input: IDLE, seq: 0, inputTick: 0, taps: WET.tapsPerSecond, helper: "", aksi: new Aksi(), items: 0, arrivedMs: 0, reached: 0, helped: 0, stalls: 0, ping: 0, timer: 0
    };
    this.players.set(id, p);
    if (this.running) this.placeLate(p);
    else this.lineUp(p);
    return p;
  }
  removePlayer(id: string): void {
    this.players.delete(id);
  }
  setConnected(id: string, on: boolean): void {
    const p = this.players.get(id);
    if (!p) return;
    p.connected = on;
    if (!on) p.input = IDLE;
    else p.inputTick = this.tick;
  }
  choose(p: PlayerSim, type: VehicleType, style: number): void {
    if (!VEHICLE_TYPES.includes(type)) return;
    p.pick = type;
    p.style = style;
  }

  /** Berjajar di Pos Siaga, menghadap ke jalan. */
  private lineUp(p: PlayerSim): void {
    const s = -13;
    const at = toWorld(s, START_LANES[p.slot % START_LANES.length]);
    Object.assign(p, newRide(at.x, at.z, headingAt(s)));
  }

  /** Yang menyusul muncul di belakang pemain paling belakang, bebas dari lubang, mobil, dan pemain lain. */
  private placeLate(p: PlayerSim): void {
    const going = [...this.players.values()].filter((q) => q !== p && !q.arrivedMs && q.connected);
    const crew = going.length ? going : [...this.players.values()].filter((q) => q !== p);
    const last = crew.length ? Math.min(...crew.map((q) => toRoute(q.x, q.z).s)) : 0;
    const from = clamp(last - JOIN.behind, S_MIN + 4, FINISH_S - 20);
    const wide = VEHICLES.suv.halfL + 0.4;
    for (let k = 0; k < JOIN.reach; k++) {
      const s = Math.max(S_MIN + 4, from - k);
      const edge = Math.min(roadEdge(s, -1), roadEdge(s, 1)) - 1.4;
      for (let d = 0; d <= edge; d += 0.7) for (const side of d ? [1, -1] : [1]) {
        const at = toWorld(s, side * d);
        const clear = this.holes.every((h) => Math.hypot(h.x - at.x, h.z - at.z) > wide) &&
          OBSTACLE_BOXES.every((b) => distanceToBox(b, at.x, at.z) > wide) &&
          [...this.players.values()].every((q) => q === p || Math.hypot(q.x - at.x, q.z - at.z) > wide);
        if (clear) return void Object.assign(p, newRide(at.x, at.z, headingAt(s)));
      }
    }
    Object.assign(p, newRide(toWorld(-10, 0).x, toWorld(-10, 0).z, headingAt(-10)));
  }

  // ---------- Mulai dan selesai ----------

  begin(seed: number, scatter = seed): void {
    this.pasang();
    this.seed = seed;
    this.rng = mulberry32(scatter ^ 0x5bd1e995);
    this.elapsedMs = this.lastCallMs = 0;
    this.cat = false;
    this.outcome = "";
    this.running = true;
    this.events = [];
    this.holes = generateHoles(seed).map((h, i) => ({ id: `h${i}`, ...h, ...toWorld(h.s, h.d) }));
    this.items.clear();
    for (const i of scatterItems(mulberry32(scatter), this.holes)) this.items.set(i.id, i);
    this.debris.clear();
    for (const [from, to, count] of RUTE.sampah) {
      for (let i = 0; i < count; i++) {
        const id = `d${this.debris.size}`;
        this.debris.set(id, { id, ...this.trashSpot(from, to), yaw: this.rng() * 6.28 });
      }
    }
    for (const p of this.players.values()) {
      Object.assign(p, { input: IDLE, aksi: new Aksi(), items: 0, arrivedMs: 0, reached: 0, helped: 0, stalls: 0, late: false, helper: "" });
      this.lineUp(p);
    }
  }
  backToLobby(): void {
    this.pasang();
    this.running = false;
    this.outcome = "";
    this.elapsedMs = this.lastCallMs = 0;
    this.cat = false;
    this.holes = [];
    this.items.clear();
    this.debris.clear();
    for (const p of this.players.values()) {
      p.input = IDLE;
      p.late = false;
      p.aksi = new Aksi();
      p.arrivedMs = p.items = 0;
      this.lineUp(p);
    }
  }

  result(runId: string): MatchResult {
    this.pasang();
    const list = [...this.players.values()];
    // Waktu regu = waktu orang pertama yang sampai.
    const first = Math.min(...list.filter((p) => p.arrivedMs).map((p) => p.arrivedMs), this.elapsedMs);
    const durationMs = Math.round(first);
    const early = earlyPoints(this.outcome, durationMs);
    return {
      runId, misi: this.misi, outcome: this.outcome, stars: starsFor(this.outcome, durationMs, this.cat), cat: this.cat, durationMs, early,
      points: list.reduce((n, p) => n + p.aksi.points, early),
      players: list.map(({ id, name, color, pick, style, arrivedMs, reached, items, aksi, helped, stalls }) => ({
        id, name, color, pick, style, arrivedMs, reached: Math.round(clamp(reached, 0, FINISH_S)), items, points: aksi.points, combo: aksi.best, tricks: aksi.count, helped, stalls
      }))
    };
  }

  // ---------- Perintah pemain ----------

  input(id: string, m: InputMessage): void {
    const p = this.players.get(id);
    if (!p || m.seq <= p.seq) return;
    p.seq = m.seq;
    p.inputTick = this.tick;
    p.input = { throttle: m.throttle, steer: m.steer };
  }

  /** Tombol E: menghidupkan mesin sendiri, lalu menolong teman terdekat, lalu membunyikan klakson. */
  assist(id: string): void {
    const p = this.players.get(id);
    if (!p?.connected) return;
    const target = p.mode === "mogok" ? p : this.nearestStalled(p);
    if (!target || !this.running) return void this.events.push({ type: "horn", id });
    if (p.taps < 1) return;
    p.taps--;
    if (target !== p) target.helper = p.id;
    this.events.push({ type: "cranked", id: target.id, by: p.id });
    if (crank(target)) this.started(target);
  }
  nearestStalled(p: PlayerSim): PlayerSim | null {
    let best: PlayerSim | null = null;
    let reach = HELP_RANGE;
    for (const q of this.players.values()) {
      const far = Math.hypot(q.x - p.x, q.z - p.z);
      if (q !== p && q.mode === "mogok" && far < reach) { best = q; reach = far; }
    }
    return best;
  }
  private started(p: PlayerSim): void {
    const helper = this.players.get(p.helper);
    if (helper) {
      helper.helped++;
      this.award(helper, helper.aksi.trick("bantu"));
    }
    this.events.push({ type: "started", id: p.id, by: helper?.id ?? "" });
    p.helper = "";
  }

  private award(p: PlayerSim, { kind, points, combo }: Award): void {
    this.events.push({ type: "trick", id: p.id, kind, points, combo });
  }

  canSeeHole(p: PlayerSim, h: HoleSim): boolean {
    return Math.hypot(p.x - h.x, p.z - h.z) < HOLES.sight;
  }

  // ---------- Langkah ----------

  step(): void {
    this.tick++;
    if (!this.running || this.outcome) return;
    this.pasang();
    this.elapsedMs += TICK_MS;
    const trash = [...this.debris.values()];
    const list = [...this.players.values()];
    for (const p of list) {
      p.taps = Math.min(WET.tapsPerSecond, p.taps + WET.tapsPerSecond / TICK_RATE);
      if (p.connected && this.tick - p.inputTick > STALE_TICKS) p.input = IDLE;
      const world: RideWorld = { elapsedMs: this.elapsedMs, holes: this.holes, trash, others: list.filter((q) => q !== p && q.status !== "memuat") };
      const was = p.mode;
      stepRide(p, p.pick, p.input, world, (kind) => {
        const got = p.aksi.heard(kind, toRoute(p.x, p.z).s);
        if (got) this.award(p, got);
        else if (kind !== "lolos") this.events.push({ type: "ride", id: p.id, kind });
      });
      for (const got of p.aksi.watch(p, p.pick)) this.award(p, got);
      if (p.mode === "mogok" && was !== "mogok") p.stalls++;
      else if (was === "mogok" && p.mode === "jalan") this.started(p);
      this.progress(p);
    }
    this.takeItems(list);
    this.floatTrash();
    this.finish(list);
  }

  private progress(p: PlayerSim): void {
    const { s } = toRoute(p.x, p.z);
    p.reached = Math.max(p.reached, s);
    if (p.arrivedMs || s < FINISH_S) return;
    p.arrivedMs = Math.round(this.elapsedMs);
    this.events.push({ type: "arrived", id: p.id, ms: p.arrivedMs });
    if (this.lastCallMs) return;
    this.lastCallMs = LAST_CALL_MS;
    if (this.waiting().length) this.events.push({ type: "lastCall", seconds: LAST_CALL_MS / 1000 });
  }
  /** Yang masih ditunggu: ikut sejak awal, tersambung, dan belum sampai. */
  private waiting(): PlayerSim[] {
    return [...this.players.values()].filter((p) => p.connected && !p.late && !p.arrivedMs);
  }

  private takeItems(list: readonly PlayerSim[]): void {
    for (const i of this.items.values()) {
      if (i.taken) {
        if (i.back > 0 && (i.back -= 1 / TICK_RATE) <= 0) i.taken = false;
        continue;
      }
      const by = list.find((p) => canTake(p, p.pick, i));
      if (!by) continue;
      const { value, again } = ITEMS[i.kind];
      i.taken = true;
      i.back = again;
      if (value) by.items++;
      if (i.kind === "kucing") this.cat = true;
      if (i.kind === "kresek") by.shield = Math.max(by.shield, SHIELD.kresek);
      if (i.kind === "angkut") board(by);
      this.events.push({ type: "taken", id: by.id, itemId: i.id, kind: i.kind, points: by.aksi.pick(value) });
    }
  }

  private trashSpot(from: number, to: number): Point {
    let at = toWorld(from, 0);
    for (let tries = 0; tries < 20; tries++) {
      const s = from + this.rng() * (to - from);
      at = toWorld(s, (this.rng() * 2 - 1) * (roadEdge(s, 1) - 1));
      if (OBSTACLE_BOXES.every((b) => distanceToBox(b, at.x, at.z) > 0.5)) break;
    }
    return at;
  }
  private floatTrash(): void {
    // Yang hanyut sampai ke saluran muncul lagi di zona sampah terakhir.
    const [from, to] = RUTE.sampah[RUTE.sampah.length - 1];
    for (const d of this.debris.values()) {
      const r = toRoute(d.x, d.z);
      const flow = currentAt(r.s, r.d, this.elapsedMs);
      if (flow.x === 0 && flow.z === 0) continue;
      d.x += (flow.x * 0.4) / TICK_RATE;
      d.z += (flow.z * 0.4) / TICK_RATE;
      d.yaw += 0.15 / TICK_RATE;
      if (r.d > roadEdge(r.s, 1) - 0.5 || r.s > FINISH_S - 25) Object.assign(d, this.trashSpot(from, to));
    }
  }

  private finish(list: readonly PlayerSim[]): void {
    const arrived = list.some((p) => p.arrivedMs);
    if (arrived) {
      this.lastCallMs = Math.max(0, this.lastCallMs - TICK_MS);
      if (this.lastCallMs === 0 || !this.waiting().length) this.outcome = "menang";
    } else if (this.elapsedMs >= EVACUATION_MS) this.outcome = "evakuasi";
  }
}
