import RAPIER from "@dimforge/rapier3d-compat";
import {
  BUMP_SPEED, CARGO_PERSON_SECONDS, DT, EFFORT, ENGINE, EVACUATION_MS, hasUpgrade, HOLES, ITEMS, MARKERS_PER_PLAYER, RESCUE, ROPE_LENGTH,
  SEATS, SLIP, specFor, TICK_RATE, UPGRADES, usesSeat, VEHICLES, WAVES, WIN_BONUS, WINCH, type ToolId, type UpgradeId, type VehicleSpec, type VehicleType
} from "../../../shared/config.ts";
import { stepTilt, tiltGoal, type BalanceBody } from "../../../shared/balance.ts";
import { enginePower, isSkidding, keepVehicleOnRoad, stepDrive, type DriveBody } from "../../../shared/drive.ts";
import { canPushAt, effortPoints, pointsNeeded, pushPower, pushSpeed } from "../../../shared/effort.ts";
import { effectiveDepth, isRunning, stepEngine, tryStart, type EngineBody } from "../../../shared/engine.ts";
import { boxOf, loadableMotor, optionsFor, seatCount, sideOf } from "../../../shared/interact.ts";
import {
  BUMPS, clamp, currentAt, depthAt, FINISH_S, headingAt, inCanalStretch, lastSafePost, localToWorld, OBSTACLE_BOXES,
  roadEdge, S_MAX, sectorAt, toRoute, toWorld, worldToLocal, wrapAngle, type Box
} from "../../../shared/map.ts";
import { scoreFor, starsFor } from "../../../shared/score.ts";
import type {
  Anim, DebrisView, HazardView, HoldAction, InputMessage, MarkerView, MatchResult, Outcome, PlayerView, TapAction, VehicleView
} from "../../../shared/state.ts";
import { depthAtWorld, isSwimming, stepWalker } from "../../../shared/walker.ts";
import { generateHoles, mulberry32, type Rng } from "./holes.ts";
import { scatterItems, type ItemSim } from "./items.ts";

await RAPIER.init();

export interface PlayerSim extends PlayerView {
  connected: boolean;
  queue: InputMessage[];
  last: InputMessage;
  credit: number;
  maxS: number;
  /** Detik di keadaan bahaya sekarang (tersangkut, berenang, hanyut). */
  dangerFor: number;
  holdFor: number;
  stuckHole: string;
  pulledBy: string;
  grip: { lx: number; lz: number; dir: -1 | 1 };
  pose: Anim;
  poseFor: number;
  stats: { stallsHelped: number; pushesM: number; holesFound: number; timesSwept: number; itemsCarried: number };
}
export interface VehicleSim extends VehicleView, EngineBody, DriveBody, BalanceBody {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  stuckHole: string;
  immune: Set<string>;
  helpers: Set<string>;
  lastS: number;
  starterReadyAt: number;
  effectiveDepth: number;
  /** Laju belok langkah sebelumnya, rad/s. */
  turnRate: number;
  /** Detik setir dibanting, lalu sisa detik tergelincir. */
  skidFor: number;
  slipLeft: number;
}
export interface HoleSim extends HazardView { s: number; d: number }

export type SimEvent =
  | { type: "engineStalled" | "engineStarted" | "engineDead" | "starterFailed" | "vehicleStuck" | "vehicleFreed" | "boatLeak" | "bump"; vehicleId: string }
  | { type: "cargoLoaded" | "cargoUnloaded" | "vehicleSlipped" | "vehicleFlipped" | "vehicleRighted"; vehicleId: string }
  | { type: "itemTaken"; itemId: string; playerId: string }
  | { type: "itemDropped"; itemId: string }
  | { type: "itemDelivered"; itemId: string; value: number }
  | { type: "upgradeBought"; id: UpgradeId; name: string }
  | { type: "playerSwept" | "playerTrapped" | "playerRescued"; playerId: string }
  | { type: "holesFound"; playerId: string; count: number }
  | { type: "sectorReached"; sector: number };

const NO_STATS = { stallsHelped: 0, pushesM: 0, holesFound: 0, timesSwept: 0, itemsCarried: 0 };
const NO_INPUT: InputMessage = { seq: 0, moveX: 0, moveY: 0, yaw: 0, throttle: 0 };
const PARKING: readonly (readonly [number, number])[] = [[-5, -2.4], [-5, 2.4], [-11.5, -2.4], [-11.5, 2.4]];
const quatY = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

/** Seluruh permainan tanpa jaringan. Room menyalin hasilnya ke state Colyseus. */
export class Simulation {
  readonly players = new Map<string, PlayerSim>();
  readonly vehicles = new Map<string, VehicleSim>();
  readonly markers = new Map<string, MarkerView>();
  readonly debris = new Map<string, DebrisView>();
  readonly holes: HoleSim[] = [];
  readonly items = new Map<string, ItemSim>();
  /** Kas dan peningkatan bertahan selama ruangnya hidup, termasuk setelah main lagi. */
  money = 0;
  upgrades = "";
  earned = 0;
  events: SimEvent[] = [];
  running = false;
  elapsedMs = 0;
  tick = 0;
  stalls = 0;
  sector = 1;
  outcome: Outcome = "";
  seed = 0;

  private world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  private rng: Rng = mulberry32(1);
  private nextId = 1;
  private specs = { ...VEHICLES };
  private specsFor = "";

  constructor() {
    this.world.timestep = DT;
    for (const o of OBSTACLE_BOXES) {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(o.x, 1, o.z).setRotation(quatY(o.yaw)));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(o.halfW, 1, o.halfL).setFriction(0.2), body);
    }
  }

  dispose(): void {
    this.world.free();
  }

  /** Angka kendaraan setelah peningkatan. */
  spec(type: VehicleType): VehicleSpec {
    if (this.specsFor !== this.upgrades) {
      this.specsFor = this.upgrades;
      for (const t of Object.keys(VEHICLES) as VehicleType[]) this.specs[t] = specFor(t, this.upgrades);
    }
    return this.specs[type];
  }

  // ---------- Anggota ----------

  addPlayer(id: string, name: string, color: string): PlayerSim {
    const spawn = this.lobbySpawn(this.players.size);
    const p: PlayerSim = {
      id, name, color, status: "memuat", loadPct: 0, ready: false, pick: "", style: 0, toolA: "tongkat", toolB: "penanda", slot: 0,
      markersLeft: MARKERS_PER_PLAYER, light: false, ...spawn, anim: "diam", action: "", targetId: "", vehicleId: "", seat: -1,
      seq: 0, ping: 0, timer: 0, ropeFrom: "", carryId: "",
      connected: true, queue: [], last: { ...NO_INPUT, yaw: spawn.yaw }, credit: 6, maxS: -20, dangerFor: 0, holdFor: 0, stuckHole: "",
      pulledBy: "", grip: { lx: 0, lz: 0, dir: 1 }, pose: "diam", poseFor: 0,
      stats: { ...NO_STATS }
    };
    this.players.set(id, p);
    return p;
  }

  removePlayer(id: string): void {
    const p = this.players.get(id);
    if (!p) return;
    this.release(p);
    this.dropItem(p);
    this.leaveVehicle(p);
    for (const o of this.players.values()) if (o.pulledBy === id) o.pulledBy = "";
    this.players.delete(id);
  }

  setConnected(id: string, on: boolean): void {
    const p = this.players.get(id);
    if (!p) return;
    p.connected = on;
    p.queue.length = 0;
    p.last = { ...NO_INPUT, seq: p.seq, yaw: p.yaw };
    if (on) return;
    this.release(p);
    this.dropItem(p);
    this.leaveVehicle(p);
    p.pulledBy = "";
  }

  get solo(): boolean {
    let n = 0;
    for (const p of this.players.values()) if (p.connected) n++;
    return n === 1;
  }

  private lobbySpawn(i: number): { x: number; z: number; yaw: number } {
    const s = -18.5 - Math.floor(i / 2) * 1.6;
    const p = toWorld(s, i % 2 === 0 ? -1.3 : 1.3);
    return { ...p, yaw: headingAt(s) };
  }

  // ---------- Kendaraan ----------

  /** Menyusun ulang kendaraan yang terparkir di Pos Siaga sesuai pilihan pemain. */
  parkPicks(): void {
    for (const v of [...this.vehicles.values()]) this.removeVehicle(v);
    let i = 0;
    for (const p of this.players.values()) if (p.pick) this.spawnVehicle(p.pick, i++).style = p.style;
  }

  spawnVehicle(type: VehicleType, slot: number): VehicleSim {
    const [s, d] = PARKING[slot % PARKING.length];
    return this.spawnVehicleAt(type, s, d);
  }

  spawnVehicleAt(type: VehicleType, s: number, d: number): VehicleSim {
    const spec = this.spec(type);
    const at = toWorld(s, d);
    const yaw = headingAt(s);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, spec.height / 2, at.z)
        .setRotation(quatY(yaw))
        .enabledTranslations(true, false, true)
        .enabledRotations(false, true, false)
        .setCanSleep(false)
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(spec.halfW, spec.height / 2, spec.halfL).setMass(spec.mass).setFriction(0.2).setRestitution(0.05),
      body
    );
    const v: VehicleSim = {
      id: `v${this.nextId++}`, type, style: 0, x: at.x, z: at.z, yaw, speed: 0, engine: spec.engine ? "hidup" : "tanpa", wet: 0, damage: 0,
      throttle: 0, stuck: false, effort: 0, pushers: 0, driverId: "", towedBy: "", cargoId: "", carrierId: "",
      tilt: 0, tiltRate: 0, turnRate: 0, flipped: false, slipping: false, skidFor: 0, slipLeft: 0, filterFor: 0, body, collider, stuckHole: "", immune: new Set(), helpers: new Set(), lastS: s, starterReadyAt: 0, effectiveDepth: 0
    };
    this.vehicles.set(v.id, v);
    return v;
  }

  private removeVehicle(v: VehicleSim): void {
    this.world.removeRigidBody(v.body);
    this.vehicles.delete(v.id);
  }

  // ---------- Awal dan akhir ----------

  /**
   * `scatter` mengacak sampah dan titipan, yang letaknya terlihat semua orang. Room mengisinya dengan angka lain
   * supaya seed lubang tidak bisa ditebak dari letak itu.
   */
  begin(seed: number, scatter = seed ^ 0x5bd1e995): void {
    this.seed = seed;
    this.rng = mulberry32(scatter);
    this.earned = 0;
    this.elapsedMs = 0;
    this.stalls = 0;
    this.sector = 1;
    this.outcome = "";
    this.markers.clear();
    this.debris.clear();
    this.holes.length = 0;
    generateHoles(seed).forEach((h, i) => {
      this.holes.push({ id: `h${i}`, ...toWorld(h.s, h.d), revealed: false, s: h.s, d: h.d });
    });
    this.scatterDebris();
    this.items.clear();
    for (const i of scatterItems(this.rng, this.holes)) this.items.set(i.id, i);
    for (const p of this.players.values()) {
      p.markersLeft = MARKERS_PER_PLAYER;
      p.maxS = -20;
      p.carryId = "";
      p.stats = { ...NO_STATS };
    }
    this.running = true;
  }

  backToLobby(): void {
    this.running = false;
    this.outcome = "";
    this.elapsedMs = 0;
    this.sector = 1;
    this.stalls = 0;
    this.markers.clear();
    this.debris.clear();
    this.holes.length = 0;
    this.items.clear();
    let i = 0;
    for (const p of this.players.values()) {
      this.release(p);
      p.carryId = "";
      p.poseFor = 0;
      p.vehicleId = "";
      p.seat = -1;
      p.stuckHole = "";
      p.pulledBy = "";
      p.dangerFor = 0;
      p.timer = 0;
      p.anim = "diam";
      p.light = false;
      p.ropeFrom = "";
      p.ready = false;
      Object.assign(p, this.lobbySpawn(i++));
      p.last = { ...NO_INPUT, seq: p.last.seq, yaw: p.yaw };
    }
    this.parkPicks();
  }

  /** Membeli peningkatan dari kas armada. Hanya di luar permainan. */
  buyUpgrade(id: UpgradeId, buyer: string): "ok" | "owned" | "poor" | "closed" {
    if (this.running || this.outcome) return "closed";
    if (hasUpgrade(this.upgrades, id)) return "owned";
    if (this.money < UPGRADES[id].price) return "poor";
    this.money -= UPGRADES[id].price;
    this.upgrades = this.upgrades ? `${this.upgrades},${id}` : id;
    this.events.push({ type: "upgradeBought", id, name: buyer });
    return "ok";
  }

  /** Permainan selesai. Kas bertambah dari titipan yang sampai, apa pun hasilnya. */
  private finish(outcome: Outcome): void {
    this.outcome = outcome;
    this.running = false;
    this.earned = outcome === "menang" ? WIN_BONUS : 0;
    for (const i of this.items.values()) if (i.delivered) this.earned += ITEMS[i.kind].value;
    this.money += this.earned;
  }

  result(runId: string): MatchResult {
    const engines = [...this.vehicles.values()].filter((v) => this.spec(v.type).engine);
    const arrived = engines.filter((v) => isRunning(v.engine) && this.vehicleS(v) >= FINISH_S).length;
    let swept = 0;
    for (const p of this.players.values()) swept += p.stats.timesSwept;
    const input = {
      outcome: this.outcome, elapsedMs: this.elapsedMs, arrivedRunning: arrived, engineVehicles: engines.length, stalls: this.stalls, swept
    };
    return {
      runId, outcome: this.outcome, stars: starsFor(input), score: scoreFor(input), durationMs: Math.round(this.elapsedMs),
      sector: this.sector, stalls: this.stalls, vehiclesArrived: arrived,
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, color: p.color, stallsHelped: p.stats.stallsHelped, pushesM: Math.round(p.stats.pushesM),
        holesFound: p.stats.holesFound, timesSwept: p.stats.timesSwept, itemsCarried: p.stats.itemsCarried
      })),
      items: [...this.items.values()].map((i) => ({ kind: i.kind, name: i.name, value: ITEMS[i.kind].value, delivered: i.delivered })),
      earned: this.earned, money: this.money
    };
  }

  // ---------- Perintah pemain ----------

  input(id: string, m: InputMessage): void {
    const p = this.players.get(id);
    if (!p || m.seq <= p.last.seq || (p.queue.length > 0 && m.seq <= p.queue[p.queue.length - 1].seq)) return;
    p.queue.push(m);
    if (p.queue.length > 10) p.queue.shift();
  }

  private interactWorld() {
    return {
      elapsedMs: this.elapsedMs, solo: this.solo, players: this.players, vehicles: this.vehicles, markers: this.markers, debris: this.debris,
      items: this.items, upgrades: this.upgrades
    };
  }

  tap(id: string, action: TapAction, targetId: string): boolean {
    const p = this.players.get(id);
    if (!p || !this.running) return false;
    const opt = optionsFor(p, this.interactWorld()).tap;
    if (!opt || opt.action !== action || opt.targetId !== targetId) return false;
    if (action === "exit") {
      this.release(p);
      this.leaveVehicle(p);
    } else if (action === "enter") {
      const v = this.vehicles.get(targetId)!;
      const seat = this.freeSeats(v)[0];
      if (seat === undefined) return false;
      this.release(p);
      p.vehicleId = v.id;
      p.seat = seat;
      p.ropeFrom = "";
      if (seat === 0 && v.type !== "gerobak") v.driverId = p.id;
    } else if (action === "pickup") {
      const m = this.markers.get(targetId)!;
      this.markers.delete(targetId);
      const owner = this.players.get(m.ownerId) ?? p;
      owner.markersLeft = Math.min(MARKERS_PER_PLAYER, owner.markersLeft + 1);
    } else if (action === "take") {
      this.takeItem(p, this.items.get(targetId)!);
    } else if (action === "stow") {
      this.stowItem(p, this.vehicles.get(targetId)!);
    } else if (action === "drop") {
      this.dropItem(p);
    } else {
      this.debris.delete(targetId);
    }
    return true;
  }

  hold(id: string, action: HoldAction, targetId: string, active: boolean): boolean {
    const p = this.players.get(id);
    if (!p || !this.running) return false;
    if (!active) {
      this.release(p);
      return true;
    }
    const opt = optionsFor(p, this.interactWorld()).hold;
    if (!opt || opt.action !== action || opt.targetId !== targetId) return false;
    p.action = action;
    p.targetId = targetId;
    p.holdFor = 0;
    const v = this.vehicles.get(targetId);
    if (v) {
      const at = worldToLocal(v, p.x, p.z);
      p.grip = { ...at, dir: sideOf(v, p.x, p.z) === -1 ? -1 : 1 };
      if (action === "push") {
        const spec = this.spec(v.type);
        if (p.grip.dir === 1 && at.lz < 0) p.grip.lz = -spec.halfL - 0.35;
        else if (p.grip.dir === -1) p.grip.lz = spec.halfL + 0.35;
        p.grip.lx = clamp(at.lx, -spec.halfW - 0.35, spec.halfW + 0.35);
      }
    }
    return true;
  }

  // ---------- Titipan ----------

  /** Nomor kursi yang masih kosong, dari depan. */
  private freeSeats(v: VehicleSim): number[] {
    const used = new Set<number>();
    for (const o of this.players.values()) if (o.vehicleId === v.id) used.add(o.seat);
    for (const i of this.items.values()) if (i.holderId === v.id) used.add(i.seat);
    return [...Array(seatCount(v)).keys()].filter((s) => !used.has(s));
  }

  private takeItem(p: PlayerSim, item: ItemSim): void {
    this.release(p);
    p.carryId = item.id;
    p.ropeFrom = "";
    item.holderId = p.id;
    item.seat = -1;
    item.carriers.add(p.id);
    this.events.push({ type: "itemTaken", itemId: item.id, playerId: p.id });
  }

  private stowItem(p: PlayerSim, v: VehicleSim): void {
    const item = this.items.get(p.carryId);
    p.carryId = "";
    if (!item) return;
    item.holderId = v.id;
    item.seat = usesSeat(item.kind) ? (this.freeSeats(v).pop() ?? -1) : -1;
  }

  private dropItem(p: PlayerSim): void {
    const item = this.items.get(p.carryId);
    p.carryId = "";
    if (item) this.putDown(item, p.x + Math.sin(p.yaw) * 0.5, p.z + Math.cos(p.yaw) * 0.5);
  }

  /** Meletakkan titipan di jalan: tidak di saluran dan tidak di dalam rintangan. */
  private putDown(item: ItemSim, x: number, z: number): void {
    item.holderId = "";
    item.seat = -1;
    Object.assign(item, this.onRoad(x, z));
    this.events.push({ type: "itemDropped", itemId: item.id });
  }

  private onRoad(x: number, z: number): { x: number; z: number } {
    const r = toRoute(x, z);
    const at = toWorld(r.s, clamp(r.d, -roadEdge(r.s, -1) + 0.5, roadEdge(r.s, 1) - 0.5));
    const body = { ...at, yaw: 0 };
    stepWalker(body, NO_INPUT, { elapsedMs: this.elapsedMs, boxes: [], maxS: S_MAX, anchored: true });
    return { x: body.x, z: body.z };
  }

  private stepItems(): void {
    for (const item of this.items.values()) {
      if (item.delivered) continue;
      const v = this.vehicles.get(item.holderId);
      const p = this.players.get(item.holderId);
      if (v) {
        const [lx, lz] = SEATS[v.type][item.seat] ?? [0, -this.spec(v.type).halfL * 0.75];
        Object.assign(item, localToWorld(v, lx, lz));
      } else if (p) {
        item.x = p.x;
        item.z = p.z;
      }
      // Muatan ikut kendaraannya, dan gandengan ikut dihitung begitu penariknya sampai.
      const puller = v && this.vehicles.get(v.towedBy);
      const s = v ? Math.max(this.vehicleS(v), puller ? this.vehicleS(puller) : -Infinity) : toRoute(item.x, item.z).s;
      if (s >= FINISH_S) this.deliver(item, v, p);
    }
  }

  private deliver(item: ItemSim, v: VehicleSim | undefined, p: PlayerSim | undefined): void {
    item.delivered = true;
    item.holderId = "";
    item.seat = -1;
    if (p) p.carryId = "";
    if (v) Object.assign(item, localToWorld(v, this.spec(v.type).halfW + 0.6, item.kind === "warga" ? 0 : -0.8));
    for (const id of item.carriers) {
      const helper = this.players.get(id);
      if (helper) helper.stats.itemsCarried++;
    }
    this.events.push({ type: "itemDelivered", itemId: item.id, value: ITEMS[item.kind].value });
  }

  switchTool(id: string, slot: 0 | 1): void {
    const p = this.players.get(id);
    if (p) p.slot = slot;
  }

  useTool(id: string): void {
    const p = this.players.get(id);
    if (!p || !this.running || p.vehicleId || p.carryId || p.anim === "hanyut" || p.anim === "tersangkut") return;
    const tool: ToolId = p.slot === 0 ? p.toolA : p.toolB;
    if (tool === "tongkat") this.probe(p);
    else if (tool === "penanda") this.plantMarker(p);
    else if (tool === "tali") this.useRope(p);
    else p.light = !p.light;
  }

  private probe(p: PlayerSim): void {
    p.pose = "tusuk";
    p.poseFor = 0.45;
    let found = 0;
    for (const h of this.holes) {
      if (h.revealed || Math.hypot(h.x - p.x, h.z - p.z) > HOLES.probeRange) continue;
      h.revealed = true;
      found++;
    }
    if (found === 0) return;
    p.stats.holesFound += found;
    this.events.push({ type: "holesFound", playerId: p.id, count: found });
  }

  private plantMarker(p: PlayerSim): void {
    if (p.markersLeft <= 0) return;
    const at = { x: p.x + Math.sin(p.yaw) * 1.1, z: p.z + Math.cos(p.yaw) * 1.1 };
    p.markersLeft--;
    const id = `m${this.nextId++}`;
    this.markers.set(id, { id, ...at, ownerId: p.id });
  }

  private useRope(p: PlayerSim): void {
    for (const o of this.players.values()) {
      if (o.id === p.id || (o.anim !== "tersangkut" && o.anim !== "berenang")) continue;
      if (Math.hypot(o.x - p.x, o.z - p.z) > RESCUE.ropeRange) continue;
      o.pulledBy = p.id;
      return;
    }
    let near: VehicleSim | null = null;
    let best = 2;
    for (const v of this.vehicles.values()) {
      if (v.carrierId || v.flipped) continue;
      const l = worldToLocal(v, p.x, p.z);
      const spec = this.spec(v.type);
      const d = Math.hypot(Math.max(0, Math.abs(l.lx) - spec.halfW), Math.max(0, Math.abs(l.lz) - spec.halfL));
      if (d < best) { best = d; near = v; }
    }
    if (!near) {
      p.ropeFrom = "";
      return;
    }
    const first = this.vehicles.get(p.ropeFrom);
    if (!first || first === near) {
      const towed = near.towedBy ? near : [...this.vehicles.values()].find((v) => v.towedBy === near.id);
      if (towed) {
        towed.towedBy = "";
        p.ropeFrom = "";
      } else {
        p.ropeFrom = first === near ? "" : near.id;
      }
      return;
    }
    p.ropeFrom = "";
    if (Math.hypot(first.x - near.x, first.z - near.z) > ROPE_LENGTH + 7) return;
    const swap = !isRunning(first.engine) && isRunning(near.engine);
    const [puller, load] = swap ? [near, first] : [first, near];
    if (puller.towedBy || load.towedBy || [...this.vehicles.values()].some((v) => v.towedBy === load.id || v.towedBy === puller.id)) return;
    load.towedBy = puller.id;
  }

  startEngine(id: string): void {
    const p = this.players.get(id);
    const v = p && this.vehicles.get(p.vehicleId);
    if (!v || v.driverId !== id || !this.running || this.elapsedMs < v.starterReadyAt) return;
    v.starterReadyAt = this.elapsedMs + ENGINE.starterCooldownMs;
    const r = tryStart(v, v.effectiveDepth, this.spec(v.type));
    if (r === "started") {
      for (const h of v.helpers) {
        const helper = this.players.get(h);
        if (helper) helper.stats.stallsHelped++;
      }
      v.helpers.clear();
      this.events.push({ type: "engineStarted", vehicleId: v.id });
    } else if (r !== "ignored") {
      this.events.push({ type: r === "dead" ? "engineDead" : "starterFailed", vehicleId: v.id });
    }
  }

  private release(p: PlayerSim): void {
    p.action = "";
    p.targetId = "";
    p.holdFor = 0;
  }

  private leaveVehicle(p: PlayerSim): void {
    const v = this.vehicles.get(p.vehicleId);
    p.vehicleId = "";
    p.seat = -1;
    if (!v) return;
    if (v.driverId === p.id) {
      v.driverId = "";
      v.throttle = 0;
    }
    const side = this.spec(v.type).halfW + 0.45;
    const l = localToWorld(v, side, 0);
    const r = localToWorld(v, -side, 0);
    const rl = toRoute(l.x, l.z);
    const free = Math.abs(rl.d) < roadEdge(rl.s, rl.d < 0 ? -1 : 1) - 0.3;
    p.x = free ? l.x : r.x;
    p.z = free ? l.z : r.z;
  }

  // ---------- Langkah simulasi ----------

  step(): void {
    this.tick++;
    if (this.running) this.elapsedMs += 1000 / TICK_RATE;
    for (const p of this.players.values()) this.stepPlayer(p);
    if (this.running) {
      this.stepVehicles();
      this.stepDebris();
      this.stepProgress();
    }
  }

  private takeInput(p: PlayerSim): void {
    p.credit = Math.min(6, p.credit + 1);
    const next = p.queue.shift();
    if (next) {
      p.credit--;
      p.last = next;
      p.seq = next.seq;
    } else {
      p.last = { ...p.last, moveX: p.vehicleId ? p.last.moveX : 0, moveY: p.vehicleId ? p.last.moveY : 0 };
    }
  }

  private walk(p: PlayerSim, boxes: readonly Box[], anchored: boolean): void {
    const carried = this.items.get(p.carryId);
    const slow = carried ? ITEMS[carried.kind].slow : 1;
    stepWalker(p, p.last, { elapsedMs: this.elapsedMs, boxes, maxS: this.running ? S_MAX : 0, anchored, slow });
  }

  private stepPlayer(p: PlayerSim): void {
    if (!p.connected) return;
    this.takeInput(p);
    p.poseFor = Math.max(0, p.poseFor - DT);
    if (p.anim === "hanyut") return this.stepSwept(p);
    if (p.vehicleId) {
      while (p.queue.length > 3) this.takeInput(p);
      p.anim = "duduk";
      p.yaw = this.vehicles.get(p.vehicleId)?.yaw ?? p.yaw;
      if (p.action === "winch") this.stepWinch(p);
      return;
    }
    if (p.stuckHole) return this.stepTrapped(p);

    const held = p.action !== "";
    if (!held) {
      const boxes = [...this.vehicles.values()].filter((v) => !v.carrierId).map(boxOf);
      this.walk(p, boxes, false);
      while (p.queue.length > 2 && p.credit >= 1) {
        this.takeInput(p);
        this.walk(p, boxes, false);
      }
    }
    const depth = depthAtWorld(p.x, p.z, this.elapsedMs);
    const moving = !held && Math.hypot(p.last.moveX, p.last.moveY) > 0.05;
    if (isSwimming(depth)) return this.stepSwimming(p);
    p.dangerFor = 0;
    p.timer = 0;
    p.pulledBy = "";
    if (held) p.anim = p.action === "push" || p.action === "flip" ? "dorong" : "keringkan";
    else if (p.poseFor > 0) p.anim = p.pose;
    else if (p.carryId) p.anim = "gendong";
    else p.anim = moving ? "jalan" : "diam";
    if (this.running && !held) this.checkFootHole(p);
    if (p.action === "rescue") this.stepRescue(p);
  }

  private checkFootHole(p: PlayerSim): void {
    for (const h of this.holes) {
      if (h.revealed || Math.hypot(h.x - p.x, h.z - p.z) > HOLES.radius) continue;
      this.dropItem(p);
      p.stuckHole = h.id;
      p.x = h.x;
      p.z = h.z;
      p.dangerFor = 0;
      p.anim = "tersangkut";
      p.ropeFrom = "";
      this.events.push({ type: "playerTrapped", playerId: p.id });
      return;
    }
  }

  private stepTrapped(p: PlayerSim): void {
    p.anim = "tersangkut";
    p.dangerFor += DT;
    p.timer = Math.ceil(RESCUE.holeSeconds - p.dangerFor);
    if (p.action === "climb" && this.solo) {
      p.holdFor += DT;
      if (p.holdFor >= RESCUE.selfHoldSeconds) return this.freeFromHole(p, null);
    }
    const puller = this.players.get(p.pulledBy);
    if (puller) return this.freeFromHole(p, puller);
    if (p.dangerFor >= RESCUE.holeSeconds) this.sweep(p);
  }

  private stepRescue(p: PlayerSim): void {
    const o = this.players.get(p.targetId);
    if (!o?.stuckHole) return this.release(p);
    p.holdFor += DT;
    if (p.holdFor < RESCUE.holdSeconds) return;
    this.freeFromHole(o, p);
    this.release(p);
  }

  /** Pengemudi mobil menahan winch. Kendaraan terperosok dihitung di stepStuck supaya kemajuannya terlihat. */
  private stepWinch(p: PlayerSim): void {
    const from = this.vehicles.get(p.vehicleId);
    const o = this.players.get(p.targetId);
    const load = this.vehicles.get(p.targetId);
    const at = o?.stuckHole ? o : load?.stuck ? load : undefined;
    if (!from || !at || !isRunning(from.engine) || Math.hypot(at.x - from.x, at.z - from.z) > WINCH.range + 1) return this.release(p);
    if (!o) return;
    p.holdFor += DT;
    if (p.holdFor < EFFORT.freeSeconds) return;
    this.freeFromHole(o, from);
    this.release(p);
  }

  private freeFromHole(p: PlayerSim, by: { x: number; z: number } | null): void {
    const h = this.holes.find((q) => q.id === p.stuckHole);
    if (h) h.revealed = true;
    p.stuckHole = "";
    p.pulledBy = "";
    p.dangerFor = 0;
    p.timer = 0;
    p.anim = "diam";
    this.release(p);
    const dx = by ? by.x - p.x : -Math.sin(p.yaw);
    const dz = by ? by.z - p.z : -Math.cos(p.yaw);
    const len = Math.hypot(dx, dz) || 1;
    p.x += (dx / len) * 1.1;
    p.z += (dz / len) * 1.1;
    this.events.push({ type: "playerRescued", playerId: p.id });
  }

  private stepSwimming(p: PlayerSim): void {
    this.release(p);
    this.dropItem(p);
    p.anim = "berenang";
    p.dangerFor += DT;
    p.timer = Math.ceil(RESCUE.swimSeconds - p.dangerFor);
    const puller = this.players.get(p.pulledBy);
    if (puller && !puller.vehicleId) {
      const dx = puller.x - p.x;
      const dz = puller.z - p.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.8) {
        p.x += (dx / len) * 3 * DT;
        p.z += (dz / len) * 3 * DT;
      }
      return;
    }
    if (p.dangerFor >= RESCUE.swimSeconds) this.sweep(p);
  }

  private sweep(p: PlayerSim): void {
    p.stuckHole = "";
    p.pulledBy = "";
    p.ropeFrom = "";
    this.release(p);
    this.dropItem(p);
    p.anim = "hanyut";
    p.dangerFor = 0;
    p.timer = RESCUE.respawnSeconds;
    p.stats.timesSwept++;
    this.events.push({ type: "playerSwept", playerId: p.id });
  }

  private stepSwept(p: PlayerSim): void {
    p.dangerFor += DT;
    p.timer = Math.ceil(RESCUE.respawnSeconds - p.dangerFor);
    if (p.dangerFor < RESCUE.respawnSeconds) return;
    const post = lastSafePost(p.maxS);
    const at = toWorld(post.s + (this.rng() - 0.5) * 3, post.d);
    p.x = at.x;
    p.z = at.z;
    p.yaw = headingAt(post.s);
    p.dangerFor = 0;
    p.timer = 0;
    p.anim = "diam";
  }

  private vehicleS(v: VehicleSim): number {
    return toRoute(v.x, v.z).s;
  }

  private stepVehicles(): void {
    const all = [...this.vehicles.values()];
    const solo = this.solo;
    const flows = new Map<string, { x: number; z: number }>();

    for (const v of all) {
      if (v.carrierId) continue;
      const spec = this.spec(v.type);
      const r = toRoute(v.x, v.z);
      const still = depthAt(r.s, r.d, this.elapsedMs);
      const wave = all.some((o) => o.type === "suv" && o !== v && Math.abs(o.speed) > WAVES.suvFrom && Math.hypot(o.x - v.x, o.z - v.z) < WAVES.suvRadius);
      v.effectiveDepth = effectiveDepth(still, v.speed, wave);

      const crew = [...this.players.values()].filter((p) => p.targetId === v.id && p.action !== "");
      const pushers = crew.filter((p) => p.action === "push" && canPushAt(depthAtWorld(p.x, p.z, this.elapsedMs)));
      const dryers = crew.filter((p) => p.action === "dry");
      v.pushers = pushers.length;
      const driver = this.players.get(v.driverId);
      const cmd = driver?.last;
      v.throttle = cmd ? clamp(cmd.throttle, 0, 1) : 0;

      if (stepEngine(v, spec, { depth: v.effectiveDepth, throttle: v.throttle, dryers: dryers.length }, DT) === "stalled") {
        this.stalls++;
        v.helpers.clear();
        this.events.push({ type: "engineStalled", vehicleId: v.id });
      }
      this.stepBalance(v, still, wave);
      if (v.flipped) {
        this.stepFlipped(v, crew.filter((p) => p.action === "flip"), solo);
        this.setVelocity(v, 0, 0, 0);
        continue;
      }
      this.stepCare(v, dryers);
      this.stepCargo(v, crew, all);

      const puller = this.vehicles.get(v.towedBy);
      const load = all.find((o) => o.towedBy === v.id);
      if (v.stuck) {
        v.slipping = false;
        v.turnRate = 0;
        this.stepStuck(v, pushers.length, solo, puller, crew.some((p) => p.action === "winch"));
        this.setVelocity(v, 0, 0, 0);
        continue;
      }

      let signed = 0;
      let steer = 0;
      for (const p of pushers) {
        signed += p.grip.dir * (p.last.moveY < -0.3 ? -1 : 1);
        steer += p.last.moveX * p.grip.dir;
      }
      if (v.type === "motor") this.stepSlip(v, cmd?.moveX ?? 0, still);
      const lift = v.type === "perahu" && still < spec.minDepth && pushPower(pushers.length, solo) < 2;
      const push = lift ? 0 : Math.sign(signed) * pushSpeed(v.type, Math.abs(signed), solo);
      const leak = v.type === "perahu" ? 1 - 0.6 * (v.damage / 100) : 1;
      const yawRate = stepDrive(
        v,
        { throttle: v.throttle, steer: cmd?.moveX ?? 0, brake: Math.max(0, -(cmd?.moveY ?? 0)) },
        {
          spec, depth: Math.max(0, still), power: driver ? enginePower(spec, v.engine, still) * leak : 0, push,
          pushSteer: clamp(steer, -1, 1), towing: !!load, slipping: v.slipping
        }
      );
      v.turnRate = yawRate;
      if (load && this.isTaut(v, load) && load.stuck) v.speed = Math.min(v.speed, 0);
      const flow = v.type === "perahu" && still >= spec.minDepth ? currentAt(r.s, r.d, this.elapsedMs) : { x: 0, z: 0 };
      flows.set(v.id, { x: flow.x * 0.6, z: flow.z * 0.6 });
      if (puller && this.towStep(v, puller)) continue;
      this.setVelocity(v, Math.sin(v.yaw) * v.speed + flow.x * 0.6, Math.cos(v.yaw) * v.speed + flow.z * 0.6, yawRate);
    }

    this.world.step();

    for (const v of all) {
      if (v.carrierId) continue;
      const t = v.body.translation();
      const q = v.body.rotation();
      const vel = v.body.linvel();
      v.x = t.x;
      v.z = t.z;
      v.yaw = 2 * Math.atan2(q.y, q.w);
      const flow = flows.get(v.id) ?? { x: 0, z: 0 };
      const along = (vel.x - flow.x) * Math.sin(v.yaw) + (vel.z - flow.z) * Math.cos(v.yaw);
      if (v.towedBy || Math.abs(along) < Math.abs(v.speed) - 0.05 || Math.abs(along) > Math.abs(v.speed) + 0.4) v.speed = along;
      const before = { x: v.x, z: v.z };
      if (keepVehicleOnRoad(v, this.spec(v.type))) {
        const lost = Math.hypot(v.x - before.x, v.z - before.z) / DT;
        v.speed = Math.sign(v.speed) * Math.max(0, Math.abs(v.speed) - lost * 0.35);
        v.body.setTranslation({ x: v.x, y: t.y, z: v.z }, true);
      }
      this.checkBumps(v);
      this.checkWheels(v);
      this.checkDebris(v);
    }

    for (const v of all) {
      const carrier = this.vehicles.get(v.carrierId);
      if (!carrier) continue;
      v.x = carrier.x;
      v.z = carrier.z;
      v.yaw = carrier.yaw;
      v.speed = 0;
      v.effectiveDepth = 0;
      v.slipping = false;
      stepEngine(v, this.spec(v.type), { depth: 0, throttle: 0, dryers: 0 }, DT);
    }
    this.seatCrew();
    this.stepItems();
  }

  /** Oleng menurut letak orang, condong badan, arus, belokan, dan ombak. */
  private stepBalance(v: VehicleSim, still: number, wave: boolean): void {
    if (v.flipped || (v.type !== "perahu" && v.type !== "gerobak")) return;
    const seats: number[] = [];
    const leans: number[] = [];
    for (const p of this.players.values()) {
      if (p.vehicleId !== v.id) continue;
      seats.push(SEATS[v.type][p.seat]?.[0] ?? 0);
      if (v.type === "gerobak" || p.seat !== 0) leans.push(p.last.moveX);
    }
    for (const i of this.items.values()) if (i.holderId === v.id && i.seat >= 0) seats.push(SEATS[v.type][i.seat]?.[0] ?? 0);
    const loose = v.type === "perahu" ? still >= this.spec("perahu").minDepth : seats.length > 0 || Math.abs(v.speed) > 0.2;
    let goal = 0;
    if (loose) {
      const r = toRoute(v.x, v.z);
      const flow = currentAt(r.s, r.d, this.elapsedMs);
      goal = tiltGoal({
        seats, leans, current: flow.x * Math.cos(v.yaw) - flow.z * Math.sin(v.yaw), turn: v.turnRate * v.speed,
        wave: wave ? Math.sin(this.elapsedMs * 0.0022) : 0
      });
    }
    if (stepTilt(v, goal)) this.flip(v);
  }

  /** Terbalik: orang, titipan, dan motor muatan jatuh di sampingnya. */
  private flip(v: VehicleSim): void {
    const side = v.tilt < 0 ? -1 : 1;
    const spec = this.spec(v.type);
    v.flipped = true;
    v.tilt = side;
    v.tiltRate = 0;
    v.turnRate = 0;
    v.speed = 0;
    v.effort = 0;
    v.towedBy = "";
    for (const o of this.vehicles.values()) if (o.towedBy === v.id) o.towedBy = "";
    let n = 0;
    const beside = () => {
      const row = n++;
      return this.onRoad(...this.at(v, side * (spec.halfW + 0.7 + (row % 2) * 0.6), spec.halfL * (0.8 - (row % 4) * 0.5)));
    };
    for (const p of this.players.values()) {
      if (p.targetId === v.id) this.release(p);
      if (p.ropeFrom === v.id) p.ropeFrom = "";
      if (p.vehicleId !== v.id) continue;
      this.release(p);
      this.leaveVehicle(p);
      Object.assign(p, beside());
      p.pose = "terpeleset";
      p.poseFor = 0.9;
    }
    for (const i of this.items.values()) {
      if (!i.holderId || (i.holderId !== v.id && i.holderId !== v.cargoId)) continue;
      const at = beside();
      this.putDown(i, at.x, at.z);
    }
    if (v.cargoId) this.unload(v);
    this.events.push({ type: "vehicleFlipped", vehicleId: v.id });
  }

  private at(v: VehicleSim, lx: number, lz: number): [number, number] {
    const p = localToWorld(v, lx, lz);
    return [p.x, p.z];
  }

  private stepFlipped(v: VehicleSim, helpers: readonly PlayerSim[], solo: boolean): void {
    v.pushers = helpers.length;
    if (pushPower(helpers.length, solo) * EFFORT.pusher < EFFORT.needed) {
      v.effort = Math.max(0, v.effort - 40 * DT);
      return;
    }
    v.effort = Math.min(100, v.effort + (100 / EFFORT.freeSeconds) * DT);
    if (v.effort < 100) return;
    v.effort = 0;
    v.flipped = false;
    v.tilt = 0;
    for (const p of helpers) this.release(p);
    this.events.push({ type: "vehicleRighted", vehicleId: v.id });
  }

  private stepSlip(v: VehicleSim, steer: number, depth: number): void {
    if (v.slipping) {
      v.slipLeft -= DT;
      v.slipping = v.slipLeft > 0;
      return;
    }
    v.skidFor = isSkidding(v.speed, steer, depth) ? v.skidFor + DT : Math.max(0, v.skidFor - DT);
    if (v.skidFor < SLIP.graceSeconds) return;
    v.skidFor = 0;
    v.slipLeft = SLIP.seconds;
    v.slipping = true;
    this.events.push({ type: "vehicleSlipped", vehicleId: v.id });
  }

  private setVelocity(v: VehicleSim, x: number, z: number, yawRate: number): void {
    v.body.setLinvel({ x, y: 0, z }, true);
    v.body.setAngvel({ x: 0, y: yawRate, z: 0 }, true);
  }

  private stepCare(v: VehicleSim, dryers: readonly PlayerSim[]): void {
    for (const p of dryers) if (v.engine === "mogok") v.helpers.add(p.id);
    if (v.type === "perahu" && dryers.length) v.damage = Math.max(0, v.damage - 15 * dryers.length * DT);
    const done = v.type === "perahu" ? v.damage === 0 : v.wet === 0 || isRunning(v.engine);
    if (done) for (const p of dryers) this.release(p);
  }

  private stepCargo(v: VehicleSim, crew: readonly PlayerSim[], all: readonly VehicleSim[]): void {
    if (v.type !== "gerobak" && v.type !== "perahu") return;
    const workers = crew.filter((p) => p.action === "load" || p.action === "unload");
    if (v.stuck) return;
    if (workers.length === 0) {
      v.effort = Math.max(0, v.effort - 60 * DT);
      return;
    }
    v.effort = Math.min(100, v.effort + ((100 * pushPower(workers.length, this.solo)) / CARGO_PERSON_SECONDS) * DT);
    if (v.effort < 100) return;
    v.effort = 0;
    for (const p of workers) this.release(p);
    if (v.cargoId) this.unload(v);
    else {
      const motor = loadableMotor(v, all) as VehicleSim | null;
      const riders = [...this.players.values()].some((p) => p.vehicleId === motor?.id);
      const heavy = [...this.items.values()].filter((i) => i.holderId === v.id && usesSeat(i.kind));
      const seated = [...this.players.values()].filter((p) => p.vehicleId === v.id).length + heavy.length;
      if (!motor || riders || seated > (v.type === "perahu" ? 2 : 0)) return;
      motor.carrierId = v.id;
      motor.towedBy = "";
      for (const o of all) if (o.towedBy === motor.id) o.towedBy = "";
      motor.collider.setEnabled(false);
      v.cargoId = motor.id;
      for (const i of heavy) if (i.seat >= seatCount(v)) i.seat = this.freeSeats(v).pop() ?? i.seat;
      this.events.push({ type: "cargoLoaded", vehicleId: v.id });
    }
  }

  private unload(carrier: VehicleSim): void {
    const motor = this.vehicles.get(carrier.cargoId);
    carrier.cargoId = "";
    if (!motor) return;
    motor.carrierId = "";
    const at = localToWorld(carrier, 0, -this.spec(carrier.type).halfL - VEHICLES.motor.halfL - 0.4);
    motor.x = at.x;
    motor.z = at.z;
    motor.yaw = carrier.yaw;
    motor.speed = 0;
    keepVehicleOnRoad(motor, VEHICLES.motor);
    motor.lastS = this.vehicleS(motor);
    motor.body.setTranslation({ x: motor.x, y: VEHICLES.motor.height / 2, z: motor.z }, true);
    motor.body.setRotation(quatY(motor.yaw), true);
    motor.collider.setEnabled(true);
    this.setVelocity(motor, 0, 0, 0);
    this.events.push({ type: "cargoUnloaded", vehicleId: carrier.id });
  }

  private stepStuck(v: VehicleSim, pushers: number, solo: boolean, puller: VehicleSim | undefined, winched: boolean): void {
    const pulling = !!puller && isRunning(puller.engine) && puller.throttle >= ENGINE.gasHeld;
    const driverGas = isRunning(v.engine) && v.throttle >= ENGINE.gasHeld;
    const points = effortPoints({ pushers, driverGas, towed: pulling || winched, solo });
    v.speed = 0;
    if (points < pointsNeeded(v.type, this.upgrades, driverGas)) {
      v.effort = Math.max(0, v.effort - 40 * DT);
      return;
    }
    v.effort = Math.min(100, v.effort + (100 / EFFORT.freeSeconds) * DT);
    if (v.effort < 100) return;
    v.effort = 0;
    v.stuck = false;
    v.immune.add(v.stuckHole);
    v.stuckHole = "";
    this.events.push({ type: "vehicleFreed", vehicleId: v.id });
  }

  private restLength(a: VehicleSim, b: VehicleSim): number {
    return this.spec(a.type).halfL + this.spec(b.type).halfL + ROPE_LENGTH;
  }
  private isTaut(a: VehicleSim, b: VehicleSim): boolean {
    return Math.hypot(a.x - b.x, a.z - b.z) >= this.restLength(a, b);
  }

  /** Menggerakkan kendaraan yang ditarik. Mengembalikan true jika tali sedang tegang. */
  private towStep(v: VehicleSim, puller: VehicleSim): boolean {
    const dx = puller.x - v.x;
    const dz = puller.z - v.z;
    const dist = Math.hypot(dx, dz);
    const rest = this.restLength(v, puller);
    if (dist > rest + 6) {
      v.towedBy = "";
      return false;
    }
    if (dist < rest) return false;
    const ux = dx / dist;
    const uz = dz / dist;
    const lead = Math.max(0, puller.speed * (Math.sin(puller.yaw) * ux + Math.cos(puller.yaw) * uz));
    const pull = lead + (dist - rest) * 2;
    const turn = clamp(wrapAngle(Math.atan2(ux, uz) - v.yaw) * 2.5, -1.2, 1.2);
    v.speed = pull;
    this.setVelocity(v, ux * pull, uz * pull, turn);
    return true;
  }

  private checkBumps(v: VehicleSim): void {
    const s = this.vehicleS(v);
    for (const b of BUMPS) {
      if ((v.lastS < b) === (s < b) || Math.abs(v.speed) <= BUMP_SPEED || v.type === "perahu") continue;
      v.speed *= 0.35;
      this.events.push({ type: "bump", vehicleId: v.id });
    }
    v.lastS = s;
  }

  private checkWheels(v: VehicleSim): void {
    const spec = this.spec(v.type);
    for (const id of v.immune) {
      const h = this.holes.find((q) => q.id === id);
      if (!h || Math.hypot(h.x - v.x, h.z - v.z) > spec.halfL + 1.4) v.immune.delete(id);
    }
    if (v.stuck) return;
    for (const h of this.holes) {
      if (v.immune.has(h.id) || Math.hypot(h.x - v.x, h.z - v.z) > spec.halfL + 1) continue;
      for (const [lx, lz] of spec.wheels) {
        const w = localToWorld(v, lx, lz);
        if (Math.hypot(w.x - h.x, w.z - h.z) > HOLES.radius) continue;
        v.stuck = true;
        v.stuckHole = h.id;
        v.speed = 0;
        v.effort = 0;
        h.revealed = true;
        this.setVelocity(v, 0, 0, 0);
        this.events.push({ type: "vehicleStuck", vehicleId: v.id });
        return;
      }
    }
  }

  private checkDebris(v: VehicleSim): void {
    const spec = this.spec(v.type);
    for (const d of this.debris.values()) {
      const l = worldToLocal(v, d.x, d.z);
      if (Math.abs(l.lx) > spec.halfW + 0.35 || Math.abs(l.lz) > spec.halfL + 0.35) continue;
      if (d.kind === "tajam" && v.type === "perahu") {
        v.damage = Math.min(100, v.damage + 34);
        this.debris.delete(d.id);
        this.events.push({ type: "boatLeak", vehicleId: v.id });
        continue;
      }
      v.speed *= 1 - 1.6 * DT;
      const out = localToWorld(v, (l.lx < 0 ? -1 : 1) * (spec.halfW + 0.4), l.lz);
      d.x += (out.x - d.x) * 0.15;
      d.z += (out.z - d.z) * 0.15;
    }
  }

  private seatCrew(): void {
    for (const p of this.players.values()) {
      const seatIn = this.vehicles.get(p.vehicleId);
      if (seatIn) {
        const [lx, lz] = SEATS[seatIn.type][p.seat] ?? [0, 0];
        Object.assign(p, localToWorld(seatIn, lx, lz));
        continue;
      }
      const v = p.action ? this.vehicles.get(p.targetId) : undefined;
      if (!v) continue;
      Object.assign(p, localToWorld(v, p.grip.lx, p.grip.lz));
      p.yaw = Math.atan2(v.x - p.x, v.z - p.z);
      if (p.action !== "push") continue;
      p.stats.pushesM += Math.abs(v.speed) * DT;
      const r = toRoute(p.x, p.z);
      if (!canPushAt(depthAt(r.s, r.d, this.elapsedMs))) this.release(p);
    }
  }

  private scatterDebris(): void {
    for (let i = 0; i < 14; i++) {
      const s = i < 5 ? 40 + this.rng() * 280 : i < 7 ? 370 + this.rng() * 140 : 580 + this.rng() * 410;
      const d = (this.rng() * 2 - 1) * (roadEdge(s, 1) - 1);
      const id = `d${i}`;
      this.debris.set(id, { id, kind: i % 4 === 3 ? "tajam" : "sampah", ...toWorld(s, d), yaw: this.rng() * 6.28 });
    }
  }

  private stepDebris(): void {
    for (const d of this.debris.values()) {
      const r = toRoute(d.x, d.z);
      const flow = currentAt(r.s, r.d, this.elapsedMs);
      if (flow.x === 0 && flow.z === 0) continue;
      d.x += flow.x * 0.5 * DT;
      d.z += flow.z * 0.5 * DT;
      d.yaw += 0.15 * DT;
      const edge = roadEdge(r.s, 1) + (inCanalStretch(r.s) ? 1 : 0);
      if (r.d > edge - 0.4 || r.s > FINISH_S - 25) {
        const s = 580 + this.rng() * 380;
        Object.assign(d, toWorld(s, -roadEdge(s, -1) + 0.6));
      }
    }
  }

  private stepProgress(): void {
    let everyone = true;
    let anyone = false;
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      anyone = true;
      const s = p.anim === "hanyut" ? -Infinity : toRoute(p.x, p.z).s;
      p.maxS = Math.max(p.maxS, s);
      if (s < FINISH_S) everyone = false;
      const sector = sectorAt(p.maxS).id;
      if (sector > this.sector) {
        this.sector = sector;
        this.events.push({ type: "sectorReached", sector });
      }
    }
    const engines = [...this.vehicles.values()].filter((v) => this.spec(v.type).engine);
    if (anyone && everyone && engines.some((v) => v.engine !== "mati" && this.vehicleS(v) >= FINISH_S)) this.finish("menang");
    else if (engines.length > 0 && engines.every((v) => v.engine === "mati")) this.finish("armada_habis");
    else if (this.elapsedMs >= EVACUATION_MS) this.finish("evakuasi");
  }

  // ---------- Yang boleh dilihat pemain ----------

  /** Lubang terungkap terlihat semua orang. Tandanya hanya terlihat pejalan kaki dalam 8 m. */
  canSeeHole(p: PlayerSim, h: HoleSim): boolean {
    if (h.revealed) return true;
    return !p.vehicleId && p.connected && Math.hypot(h.x - p.x, h.z - p.z) <= HOLES.signRange;
  }

  depthUnder(p: { x: number; z: number }): number {
    return depthAtWorld(p.x, p.z, this.elapsedMs);
  }
}

