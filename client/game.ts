import * as THREE from "three";
import {
  colorHex, DT, ENGINE, INTERP_MS, ITEMS, PHRASES, PING_SECONDS, RESCUE, rupiah, SEATS, specFor, styleFor, TICK_RATE, TOOLS, UPGRADES, VEHICLES,
  type VehicleType
} from "../shared/config.ts";
import { enginePower, keepVehicleOnRoad, stepDrive } from "../shared/drive.ts";
import { effectiveDepth, isRunning } from "../shared/engine.ts";
import { boxOf, optionsFor, starterRisk, type Options } from "../shared/interact.ts";
import {
  clamp, currentAt, depthAt, distanceToBox, FINISH_S, groundY, headingAt, lerp, localToWorld, OBSTACLE_BOXES, OBSTACLES, riseRate, S_MAX, sectorAt, shallowLane,
  SECTORS, smoothstep, toRoute, toWorld, TUNNEL, walkEdge, waterRise, worldToLocal, wrapAngle, type Box
} from "../shared/map.ts";
import type { ArmadaView, InputMessage, ItemView, Phase, PlayerView, VehicleView } from "../shared/state.ts";
import { groundAtWorld, stepWalker } from "../shared/walker.ts";
import type {
  AudioEngine, AudioFrame, AvatarView, CreateFx, Cue, CutIn, Expression, Fx, HudModel, HudTag, HudTeam, HudVehicle, MakeAvatar, MomentKind, Session, SettingsStore, Symbol3,
  TagMark, Ui, Voice, VoicePeer
} from "./contracts.ts";
import { Input } from "./input.ts";
import { Journal, placeAt } from "./journal.ts";
import { body, FARTHEST, HOME, poseOf, Rig, STANDING, StageSet, YARD, type Mark, type Pose, type StageMode } from "./stage.ts";
import { makeDebris, makeItem, makeMarker } from "./world/props.ts";
import { makeVehicle, type VehicleModel } from "./world/vehicles.ts";
import { createWarga, type Warga } from "./world/warga.ts";
import { MAX_WAKES, swirlMesh } from "./world/water.ts";
import { World } from "./world/world.ts";

const TICK_MS = 1000 / TICK_RATE;
const EXTRAPOLATE_MS = 150;
/** Selisih di atas ini berarti dipindahkan server, bukan salah tebak. */
const TELEPORT = 3;
const MAX_SWIRLS = 24;
/** Klakson dari antrean hanya dari mobil yang agak jauh, supaya pelan. Jaraknya yang mengecilkan suaranya. */
const QUEUE_HORN = { near: 15, far: 45, gap: 6, spread: 8 };
const BOAT_DRAFT = 0.2;
const SWIM_DRAFT = 1.25;

/** Tinggi dudukan dan lantai muatan dari titik nol kendaraan. */
const SEAT_Y: Record<VehicleType, number> = { motor: 0.78, suv: 0.98, gerobak: 0.65, perahu: 0.46 };
const BED_Y: Record<VehicleType, number> = { motor: 0.95, suv: 1.78, gerobak: 0.65, perahu: 0.2 };
const ITEM_SLOTS: Record<VehicleType, readonly (readonly [number, number])[]> = {
  motor: [[0, -0.85], [0, 0.35]],
  suv: [[0.4, 0.2], [-0.4, 0.2], [0.4, -0.8], [-0.4, -0.8]],
  gerobak: [[0.3, -0.75], [-0.3, -0.75], [0.3, 0.2], [-0.3, 0.2]],
  perahu: [[0, -0.45], [0.3, 0.45], [-0.3, 0.45], [0, 1.2]]
};
const CAMERA: Record<VehicleType, { distance: number; height: number }> = {
  motor: { distance: 4.9, height: 1.55 },
  suv: { distance: 7.6, height: 2.0 },
  gerobak: { distance: 5.4, height: 1.7 },
  perahu: { distance: 6.0, height: 1.5 }
};

interface Body extends Pose { speed: number }
type Mode = "jalan" | "setir" | "ikut";
type Source = "tebakan" | "server";
export interface GameParts { makeAvatar: MakeAvatar; createFx: CreateFx }

const pose = (): Pose => ({ x: 0, z: 0, yaw: 0 });
const lower = (type: VehicleType): string => VEHICLES[type].label.toLowerCase();
const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
const roofedAt = (s: number): boolean => s > TUNNEL.from && s < TUNNEL.to;

/** Riwayat posisi dari server. Benda milik orang lain digambar sedikit di masa lalu supaya geraknya mulus. */
class Track {
  private list: (Pose & { t: number })[] = [];

  push(t: number, p: Pose): void {
    const last = this.list[this.list.length - 1];
    if (last && t <= last.t) return;
    if (last && Math.hypot(p.x - last.x, p.z - last.z) > TELEPORT + ((t - last.t) / 1000) * 20) this.list.length = 0;
    this.list.push({ t, x: p.x, z: p.z, yaw: p.yaw });
    if (this.list.length > 16) this.list.shift();
  }

  at(t: number, out: Pose): Pose {
    const n = this.list.length;
    if (n === 0) return out;
    let i = n - 1;
    while (i > 0 && this.list[i - 1].t > t) i--;
    const b = this.list[i];
    const a = this.list[i - 1] ?? b;
    const span = b.t - a.t;
    const k = span > 0 ? Math.max(0, Math.min((t - a.t) / span, 1 + EXTRAPOLATE_MS / span)) : 1;
    out.x = lerp(a.x, b.x, k);
    out.z = lerp(a.z, b.z, k);
    out.yaw = a.yaw + wrapAngle(b.yaw - a.yaw) * k;
    return out;
  }
}

/** Dasar benda bergerak: posisi tergambar mengejar sumbernya tanpa melompat saat sumbernya berganti. */
class Mover {
  readonly track = new Track();
  readonly at = pose();
  speed = 0;
  yawRate = 0;
  private readonly err = pose();
  private source: Source | "" = "";

  follow(target: Pose, source: Source, dt: number): void {
    const { at, err } = this;
    const fresh = this.source === "";
    if (!fresh && source !== this.source) {
      err.x = at.x - target.x;
      err.z = at.z - target.z;
      err.yaw = wrapAngle(at.yaw - target.yaw);
      if (Math.hypot(err.x, err.z) > TELEPORT) err.x = err.z = err.yaw = 0;
    }
    this.source = source;
    const keep = Math.exp(-dt * 9);
    err.x *= keep;
    err.z *= keep;
    err.yaw *= keep;
    const x = target.x + err.x;
    const z = target.z + err.z;
    const yaw = target.yaw + err.yaw;
    if (!fresh && dt > 0) {
      const moved = Math.hypot(x - at.x, z - at.z);
      const forward = (x - at.x) * Math.sin(yaw) + (z - at.z) * Math.cos(yaw);
      const v = moved > TELEPORT ? 0 : (Math.sign(forward) || 1) * (moved / dt);
      this.speed += (v - this.speed) * damp(12, dt);
      this.yawRate += (wrapAngle(yaw - at.yaw) / dt - this.yawRate) * damp(9, dt);
    }
    at.x = x;
    at.z = z;
    at.yaw = yaw;
  }
}

class VehicleActor extends Mover {
  y = NaN;
  pitch = 0;
  roll = 0;
  smokeIn = 0;
  splashIn = 0;
  stalledFor = 0;
  /** Pernah mogok sejak terakhir hidup. */
  stalled = false;
  /** Pengemudi terakhir, atau penumpang gerobak. Disimpan karena saat terbalik mereka sudah terlempar. */
  crew = "";
  constructor(readonly key: string, readonly type: VehicleType, readonly model: VehicleModel) {
    super();
    model.root.rotation.order = "YXZ";
    if (type === "suv") for (const w of model.wheels) w.rotation.order = "YXZ";
  }
}

class PlayerActor extends Mover {
  y = NaN;
  /** Arah badan yang tergambar. Kaki melangkah ke arah gerak, bukan selalu ke arah pandang. */
  facing = NaN;
  wave = 0;
  say = "";
  sayFor = 0;
  happyFor = 0;
  symbolIn = 0.6;
  splashIn = 0;
  workFor = 0;
  sweptFor = 0;
  mood: Expression = "biasa";
  /** Teman yang sedang menariknya keluar dari lubang. */
  helper = "";
  constructor(readonly key: string, readonly view: AvatarView) {
    super();
  }
}

interface Sitter { session: Session; voice: Voice | null; off: (() => void)[] }

export class Game {
  readonly world: World;
  readonly input: Input;
  private ui!: Ui;
  private readonly fx: Fx;
  private readonly warga: Warga;
  private sitting: Sitter | null = null;
  private readonly vehicles = new Map<string, VehicleActor>();
  private readonly players = new Map<string, PlayerActor>();
  private readonly props = new Map<string, THREE.Object3D>();
  private readonly swirls = swirlMesh(MAX_SWIRLS);
  readonly stage: StageSet;
  private readonly rig: Rig;
  /** Tempat regu berdiri di layar hasil. */
  private podium: Mark = YARD;
  private won = false;
  /** Pemegang terakhir tiap titipan, untuk wajah pengantarnya. */
  private readonly holders = new Map<string, string>();
  private readonly muted = new Set<string>();
  private readonly journal = new Journal();

  private phase: Phase | "" = "";
  private link: HudModel["link"] = "tersambung";
  private clock = NaN;
  private patchAt = 0;
  private lobbyKey = "";
  private options: Options = { tap: null, hold: null };
  /** Tinggal satu pemain yang tersambung. Dorongannya dihitung ganda di server. */
  private solo = false;
  private lastAction = "";
  private holdFor = 0;

  private seq = 0;
  private pending: InputMessage[] = [];
  private mode: Mode = "ikut";
  private body: Body = { ...pose(), speed: 0 };
  private before: Body = { ...pose(), speed: 0 };
  private readonly miss = pose();
  private lag = 0;

  private last = 0;
  private time = 0;
  private boom = 4;
  private fov = 62;
  private shake = 0;
  private hornIn = QUEUE_HORN.gap;
  private readonly aim = new THREE.Vector3();
  private aimed = false;
  private vehicleYaw = NaN;

  constructor(canvas: HTMLCanvasElement, private readonly settings: SettingsStore, private readonly audio: AudioEngine, private readonly parts: GameParts) {
    this.world = new World(canvas, settings.get().quality);
    this.fx = parts.createFx(this.world.scene, settings.get().quality);
    this.warga = createWarga(this.world.scene, this.world.porches, settings.get().quality);
    this.rig = new Rig(this.world.camera);
    this.stage = new StageSet(parts.makeAvatar, () => this.turnCamera());
    this.world.scene.add(this.swirls, this.stage.root);
    this.input = new Input(canvas, settings, {
      tap: () => this.tap(),
      hold: (on) => this.hold(on),
      canTap: () => this.options.tap !== null,
      tool: () => this.send("useTool"),
      slot: (i) => this.switchTool(i),
      starter: () => this.send("startEngine"),
      horn: () => this.send("horn"),
      wheel: (open, pick) => {
        if (!this.sitting) return;
        const i = this.ui.wheel(open);
        if (!open && pick && i >= 0) this.phrase(i);
      },
      wheelMove: (dx, dy) => this.ui.wheelMove(dx, dy),
      phrase: (i) => this.phrase(i),
      talk: (on) => this.talkKey(on),
      chat: () => { if (this.sitting) this.ui.openChat(); },
      menu: () => this.ui.toggleMenu(),
      map: () => this.ui.toggleMap(),
      playing: () => this.phase === "playing" || this.phase === "countdown"
    });
    settings.subscribe((s) => {
      this.world.setQuality(s.quality);
      this.fx.setQuality(s.quality);
      this.warga.setQuality(s.quality);
    });
    window.addEventListener("resize", () => this.world.resize());
    // Loop gambar berhenti di tab tersembunyi. Tanpa ini server memakai gas terakhir sampai pemain kembali.
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) return;
      this.input.release();
      this.input.update(1);
      this.step();
    });
  }

  start(ui: Ui): void {
    this.ui = ui;
    this.last = performance.now();
    this.world.renderer.setAnimationLoop((now) => this.frame(now));
  }

  // ---------- Masuk dan keluar ruang ----------

  /** Pemanggil membuat `voice` lebih dulu supaya konfigurasi suara dari server tidak terlewat. */
  async enter(session: Session, voice: Voice | null): Promise<void> {
    this.exit();
    const off: (() => void)[] = [];
    this.sitting = { session, voice, off };
    const me = session.state.players.get(session.id);
    this.seq = me?.seq ?? 0;
    this.input.yaw = me?.yaw ?? 0;
    this.input.pitch = 0.18;
    this.link = "tersambung";
    this.turnCamera();
    this.bindEvents(session, off);
    off.push(session.onPatch(() => this.onPatch()));
    off.push(session.onLink((link) => {
      this.link = link;
      this.clock = NaN;
      if (link === "tersambung") return;
      this.pending = [];
      this.input.holdEnded();
    }));
    this.ui.loading(60);
    session.send("loaded", { pct: 60 });
    this.onPatch();
    // Tokoh beranda dibuang sebelum kompilasi. Bahan yang hilang di tengah jalan membuat kompilasinya tidak pernah selesai.
    this.stage.clear();
    // Shader dikompilasi sebelum pemain dianggap siap, supaya gerakan pertama tidak tersendat.
    const compiled = this.world.renderer.compileAsync(this.world.scene, this.world.camera).then(() => undefined, () => undefined);
    await Promise.race([compiled, new Promise((r) => setTimeout(r, 4000))]);
    this.ui.loading(100);
    if (this.sitting?.session !== session) return;
    session.send("loaded", { pct: 100 });
    if (session.state.phase !== "playing") return;
    // Menyusul di tengah jalan: babaknya mengikuti pemain yang paling depan.
    let front = 0;
    session.state.players.forEach((p) => { front = Math.max(front, toRoute(p.x, p.z).s); });
    this.chapter(sectorAt(front).id);
  }

  /** Kartu babak, bersama bunyi tiang listrik diketuk tiga kali. */
  private chapter(id: number): void {
    const sector = SECTORS.find((q) => q.id === id);
    if (!sector) return;
    this.audio.play("sektor");
    this.ui.chapter(sector.id, sector.name);
  }

  exit(): void {
    const s = this.sitting;
    if (!s) return;
    this.sitting = null;
    for (const off of s.off) off();
    s.voice?.close();
    this.audio.duck(false);
    this.input.unlock();
    this.input.release();
    for (const a of this.vehicles.values()) this.world.scene.remove(a.model.root);
    for (const a of this.players.values()) this.dropPlayer(a);
    for (const p of this.props.values()) this.world.scene.remove(p);
    this.vehicles.clear();
    this.players.clear();
    this.props.clear();
    this.muted.clear();
    this.holders.clear();
    this.journal.clear();
    this.swirls.count = 0;
    this.fx.ropes([]);
    this.fx.speed(0);
    this.pending = [];
    this.phase = "";
    this.lobbyKey = "";
    this.clock = NaN;
    this.mode = "ikut";
    this.lastAction = "";
    this.options = { tap: null, hold: null };
    this.vehicleYaw = NaN;
    this.turnCamera();
    this.world.setElapsed(0);
  }

  private get state(): ArmadaView | null { return this.sitting?.session.state ?? null; }
  private get me(): PlayerView | null {
    const s = this.sitting?.session;
    return s?.state.players.get(s.id) ?? null;
  }
  private upgrades(): string { return this.state?.upgrades ?? ""; }
  /** Waktu banjir sekarang, bukan waktu patch terakhir. */
  private elapsed(): number {
    const s = this.state;
    if (!s) return 0;
    return s.phase === "playing" ? s.elapsedMs + Math.min(250, performance.now() - this.patchAt) : s.elapsedMs;
  }

  // ---------- Permintaan pemain ----------

  send(type: string, payload?: object): void {
    this.sitting?.session.send(type, payload);
  }
  private tap(): void {
    const o = this.options.tap;
    if (o) this.send("tap", { action: o.action, targetId: o.targetId });
  }
  private hold(on: boolean): boolean {
    if (!on) {
      this.send("hold", { action: "", targetId: "", active: false });
      return false;
    }
    const o = this.options.hold;
    if (!o) return false;
    this.send("hold", { action: o.action, targetId: o.targetId, active: true });
    return true;
  }
  switchTool(slot: 0 | 1): void {
    this.send("switchTool", { slot });
  }
  phrase(index: number): void {
    if (!PHRASES[index]) return;
    this.send("phrase", { index, at: index === 0 ? this.lookPoint() : null });
  }
  /** Pada mode terbuka, tiap tekanan membalik keadaan mikrofon yang sebenarnya, supaya tekanan setelah izin ditolak tetap meminta lagi. */
  talk(on: boolean): void {
    const voice = this.sitting?.voice;
    voice?.talk(this.settings.get().voiceMode === "terbuka" ? voice.status !== "bicara" : on);
  }
  private talkKey(on: boolean): void {
    if (on || this.settings.get().voiceMode === "tekan") this.talk(on);
  }
  mute(id: string, muted: boolean): void {
    if (muted) this.muted.add(id);
    else this.muted.delete(id);
    this.sitting?.voice?.mute(id, muted);
    this.send("mute", { id, muted });
  }

  /** Titik di jalan yang sedang dipandang, paling jauh 30 m dari pemain. */
  private lookPoint(): { x: number; z: number } | null {
    const me = this.me && this.players.get(this.me.id);
    if (!me) return null;
    const eye = this.world.camera.position;
    const dir = this.world.camera.getWorldDirection(new THREE.Vector3());
    const elapsed = this.elapsed();
    let at = { x: me.at.x, z: me.at.z };
    for (let t = 1; t < 45; t += 0.4) {
      const x = eye.x + dir.x * t;
      const z = eye.z + dir.z * t;
      if (Math.hypot(x - me.at.x, z - me.at.z) > 30) break;
      const r = toRoute(x, z);
      at = { x, z };
      if (Math.abs(r.d) > walkEdge(r.s, r.d < 0 ? -1 : 1)) break;
      if (eye.y + dir.y * t <= Math.max(groundY(r.s, r.d), waterRise(r.s, elapsed))) break;
    }
    return at;
  }

  // ---------- State dari server ----------

  private onPatch(): void {
    const session = this.sitting?.session;
    if (!session) return;
    const s = session.state;
    const now = performance.now();
    const t = s.tick * TICK_MS;
    const offset = t - now;
    this.clock = Number.isNaN(this.clock) || Math.abs(offset - this.clock) > 250 ? offset : this.clock + (offset - this.clock) * 0.08;
    this.patchAt = now;

    if (s.phase !== this.phase) this.changePhase(s.phase);
    this.syncActors(s, t);
    this.reconcile(s);

    const action = this.me?.action ?? "";
    if (this.lastAction && !action) this.input.holdEnded();
    if (action !== this.lastAction) this.holdFor = 0;
    this.lastAction = action;

    this.updateLobby(s, session);
  }

  private changePhase(phase: Phase): void {
    const from = this.phase;
    if (from === "lobby" || from === "results" || phase === "results") this.turnCamera();
    this.phase = phase;
    this.input.holdEnded();
    this.pending = [];
    if (phase === "lobby") {
      this.lobbyKey = "";
      this.input.unlock();
      this.ui.show("lobi");
    } else if (phase === "results") {
      this.input.unlock();
      this.podium = this.findPodium();
    } else if (from !== "countdown") {
      this.ui.show("main");
    }
    if (phase === "countdown") this.audio.play("berangkat");
    if (phase === "playing" && from === "countdown") {
      this.won = false;
      this.journal.clear();
      this.chapter(SECTORS[0].id);
      const session = this.sitting?.session;
      // Setelah kartu babaknya hilang, karena keduanya tampil di tempat yang sama.
      setTimeout(() => {
        if (session && this.sitting?.session === session && this.phase === "playing") this.ui.toast("Bawa minimal satu kendaraan bermesin sampai ke flyover.", "kabar");
      }, 2100);
    }
  }

  /** Lobi digambar ulang hanya saat isinya berubah, bukan pada tiap patch posisi. Saat bermain UI hanya butuh kode armada dan tuan rumahnya. */
  private updateLobby(s: ArmadaView, session: Session): void {
    const parts: (string | number | boolean)[] = [s.phase, s.hostId];
    if (s.phase !== "playing") parts.push(s.name, s.code, s.money ?? 0, s.upgrades ?? "", Math.ceil(s.countdownMs / 1000));
    if (s.phase !== "playing") s.players.forEach((p) => parts.push(
      p.id, p.name, p.color, p.status, p.loadPct, p.ready, p.pick, p.style, p.toolA, p.toolB, p.status === "putus" ? p.timer : Math.round(p.ping / 10)
    ));
    const key = parts.join("|");
    if (key === this.lobbyKey) return;
    this.lobbyKey = key;
    this.ui.lobby(s, session.id, session.inviteUrl);
  }

  private syncActors(s: ArmadaView, t: number): void {
    const { scene } = this.world;
    // Layar hasil memakai posisi terakhir di permainan.
    const frozen = s.phase === "results";
    s.vehicles.forEach((v) => {
      const style = styleFor(v.type, v.style);
      const key = `${v.type}:${style}`;
      let a = this.vehicles.get(v.id);
      if (a && a.key !== key) {
        scene.remove(a.model.root);
        a = undefined;
      }
      const fresh = !a;
      if (!a) {
        a = new VehicleActor(key, v.type, makeVehicle(v.type, style));
        this.vehicles.set(v.id, a);
        scene.add(a.model.root);
      }
      if (!frozen || fresh) a.track.push(t, v);
      if (v.driverId) a.crew = v.driverId;
      a.stalled = v.engine === "mogok" || (a.stalled && v.engine !== "hidup");
    });
    for (const [id, a] of this.vehicles) {
      if (s.vehicles.get(id)) continue;
      scene.remove(a.model.root);
      this.vehicles.delete(id);
    }
    s.players.forEach((p) => {
      const key = `${p.color}:${p.pick === "motor"}`;
      let a = this.players.get(p.id);
      if (a && a.key !== key) {
        this.dropPlayer(a);
        a = undefined;
      }
      const fresh = !a;
      if (!a) {
        a = new PlayerActor(key, this.parts.makeAvatar(colorHex(p.color), p.pick === "motor"));
        this.players.set(p.id, a);
        scene.add(a.view.root);
      }
      if (!frozen || fresh) a.track.push(t, p);
      const ride = this.vehicles.get(p.vehicleId || p.targetId);
      if (ride && (ride.type === "gerobak" || !ride.crew)) ride.crew = p.id;
      const pulled = p.action === "rescue" ? this.players.get(p.targetId) : undefined;
      if (pulled) pulled.helper = p.id;
    });
    for (const [id, a] of this.players) {
      if (s.players.get(id)) continue;
      this.dropPlayer(a);
      this.players.delete(id);
    }

    const seen = new Set<string>();
    const prop = (id: string, make: () => THREE.Object3D): THREE.Object3D => {
      seen.add(id);
      let o = this.props.get(id);
      if (!o) {
        this.props.set(id, (o = make()));
        scene.add(o);
      }
      return o;
    };
    const elapsed = this.elapsed();
    s.markers.forEach((m) => prop(m.id, makeMarker).position.set(m.x, groundAtWorld(m.x, m.z), m.z));
    s.debris.forEach((d) => {
      const r = toRoute(d.x, d.z);
      prop(d.id, () => makeDebris(d.kind)).userData.goal = { x: d.x, z: d.z, yaw: d.yaw, y: Math.max(waterRise(r.s, elapsed), groundY(r.s, r.d)) };
    });
    s.items?.forEach((i) => {
      prop(`titipan:${i.id}`, () => makeItem(i.kind, hash(i.id)));
      if (i.holderId) this.holders.set(i.id, i.holderId);
    });
    for (const [id, o] of this.props) {
      if (seen.has(id)) continue;
      scene.remove(o);
      this.props.delete(id);
    }
  }

  private dropPlayer(a: PlayerActor): void {
    this.world.scene.remove(a.view.root);
    a.view.dispose();
  }

  // ---------- Prediksi ----------

  private modeOf(s: ArmadaView, me: PlayerView): Mode {
    if (this.link !== "tersambung" || s.phase === "results" || (me.status !== "lobi" && me.status !== "main")) return "ikut";
    if (me.vehicleId) {
      const v = s.vehicles.get(me.vehicleId);
      const alone = v && v.driverId === me.id && s.phase === "playing" && !v.stuck && !v.towedBy && !v.pushers && !v.carrierId && !v.flipped;
      return alone ? "setir" : "ikut";
    }
    return me.action || me.anim === "hanyut" || me.anim === "tersangkut" ? "ikut" : "jalan";
  }

  /** Satu input pada tubuh milik sendiri, dengan aturan yang sama seperti di server. */
  private advance(b: Body, m: InputMessage, elapsedMs: number, s: ArmadaView, me: PlayerView): void {
    if (this.mode === "jalan") {
      const boxes: Box[] = [];
      s.vehicles.forEach((v) => { if (!v.carrierId) boxes.push(boxOf(v)); });
      const carried = me.carryId ? s.items?.get(me.carryId) : undefined;
      stepWalker(b, m, { elapsedMs, boxes, maxS: s.phase === "playing" ? S_MAX : 0, anchored: false, slow: carried ? ITEMS[carried.kind].slow : 1 });
      return;
    }
    const v = s.vehicles.get(me.vehicleId);
    if (!v) return;
    const spec = specFor(v.type, this.upgrades());
    const r = toRoute(b.x, b.z);
    const still = depthAt(r.s, r.d, elapsedMs);
    let towing = false;
    s.vehicles.forEach((o) => { towing ||= o.towedBy === v.id; });
    const leak = v.type === "perahu" ? 1 - 0.6 * (v.damage / 100) : 1;
    const rate = stepDrive(
      b,
      { throttle: m.throttle, steer: m.moveX, brake: Math.max(0, -m.moveY) },
      { spec, depth: Math.max(0, still), power: enginePower(spec, v.engine, still) * leak, push: 0, pushSteer: 0, towing, slipping: v.slipping }
    );
    const flow = v.type === "perahu" && still >= spec.minDepth ? currentAt(r.s, r.d, elapsedMs) : { x: 0, z: 0 };
    b.x += (Math.sin(b.yaw) * b.speed + flow.x * 0.6) * DT;
    b.z += (Math.cos(b.yaw) * b.speed + flow.z * 0.6) * DT;
    b.yaw += rate * DT;
    const own = { ...b, halfW: spec.halfW, halfL: spec.halfL };
    for (const o of OBSTACLE_BOXES) if (Math.abs(o.x - b.x) < 12 && Math.abs(o.z - b.z) < 12) bounce(b, own, o);
    s.vehicles.forEach((o) => { if (o.id !== v.id && !o.carrierId && o.towedBy !== v.id) bounce(b, own, boxOf(o)); });
    const { x, z } = b;
    if (keepVehicleOnRoad(b, spec)) b.speed = Math.sign(b.speed) * Math.max(0, Math.abs(b.speed) - (Math.hypot(b.x - x, b.z - z) / DT) * 0.35);
  }

  /** Mulai lagi dari posisi server, lalu ulangi input yang belum dijawab. Selisihnya diluruhkan pelan. */
  private reconcile(s: ArmadaView): void {
    const me = this.me;
    if (!me) return;
    const mode = this.modeOf(s, me);
    const same = mode === this.mode;
    this.mode = mode;
    this.pending = this.pending.filter((m) => m.seq > me.seq);
    if (mode === "ikut") return;
    const base = mode === "setir" ? s.vehicles.get(me.vehicleId) : me;
    if (!base) return;
    const shown = this.predicted();
    this.body = { x: base.x, z: base.z, yaw: base.yaw, speed: mode === "setir" ? (base as VehicleView).speed : 0 };
    this.before = { ...this.body };
    let elapsed = s.elapsedMs;
    for (const m of this.pending) {
      this.before = { ...this.body };
      this.advance(this.body, m, (elapsed += TICK_MS), s, me);
    }
    const raw = this.blend();
    const keep = same && Math.hypot(shown.x - raw.x, shown.z - raw.z) < TELEPORT;
    this.miss.x = keep ? shown.x - raw.x : 0;
    this.miss.z = keep ? shown.z - raw.z : 0;
    this.miss.yaw = keep ? wrapAngle(shown.yaw - raw.yaw) : 0;
  }
  private blend(): Pose {
    const k = clamp(this.lag / DT, 0, 1);
    const { before: a, body: b } = this;
    return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), yaw: a.yaw + wrapAngle(b.yaw - a.yaw) * k };
  }
  private predicted(): Pose {
    const p = this.blend();
    return { x: p.x + this.miss.x, z: p.z + this.miss.z, yaw: p.yaw + this.miss.yaw };
  }

  /** Satu langkah 30 Hz: kirim input dan langsung jalankan di layar sendiri. */
  private step(): void {
    const s = this.state;
    const me = this.me;
    if (!s || !me || this.link !== "tersambung" || s.phase === "results") return;
    const round = (v: number): number => Math.round(v * 1000) / 1000;
    const { input } = this;
    const m: InputMessage = this.stageMode() === "lobi"
      ? { seq: ++this.seq, moveX: 0, moveY: 0, yaw: round(wrapAngle(me.yaw)), throttle: 0 }
      : { seq: ++this.seq, moveX: round(input.moveX), moveY: round(input.moveY), yaw: round(wrapAngle(input.yaw)), throttle: round(input.throttle) };
    this.send("input", m);
    this.pending.push(m);
    if (this.pending.length > 45) this.pending.shift();
    this.before = { ...this.body };
    if (this.mode !== "ikut") this.advance(this.body, m, this.elapsed(), s, me);
  }

  // ---------- Loop gambar ----------

  private frame(now: number): void {
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    this.time += dt;
    this.input.update(dt);
    const s = this.state;
    const me = this.me;
    if (s && me) this.drawRoom(s, me, dt);
    else this.drawHome(dt);
    this.fx.update(dt, this.world.camera);
    this.warga.update(dt, this.world.camera.position, [...this.players.values()].map((p) => p.at));
    this.world.render(dt);
  }

  private drawRoom(s: ArmadaView, me: PlayerView, dt: number): void {
    this.lag += dt;
    while (this.lag >= DT) {
      this.lag -= DT;
      this.step();
    }
    const fade = Math.exp(-dt * 10);
    this.miss.x *= fade;
    this.miss.z *= fade;
    this.miss.yaw *= fade;
    if (me.action) this.holdFor += dt;

    const elapsed = this.elapsed();
    this.world.setElapsed(elapsed);
    this.world.moving.length = 0;
    const at = performance.now() + (this.clock || 0) - INTERP_MS;
    const mine = this.mode === "ikut" ? null : this.predicted();
    const ropes: { from: THREE.Vector3; to: THREE.Vector3 }[] = [];

    s.vehicles.forEach((v) => {
      if (!v.carrierId) this.drawVehicle(v, s, at, elapsed, this.mode === "setir" && v.id === me.vehicleId ? mine : null, dt);
    });
    s.vehicles.forEach((v) => {
      if (v.carrierId) this.drawCargo(v);
      const puller = this.vehicles.get(v.towedBy);
      const load = this.vehicles.get(v.id);
      if (puller && load) ropes.push({ from: anchor(puller, -1), to: anchor(load, 1) });
    });
    const staged = this.stageMode();
    let order = 0;
    s.players.forEach((p) => {
      if (staged === "hasil") return this.drawOnPodium(p, order++, s.players.size, dt);
      this.drawPlayer(p, s, at, elapsed, this.mode === "jalan" && p.id === me.id ? mine : null, dt);
      const a = this.players.get(p.id);
      const tied = this.vehicles.get(p.ropeFrom);
      if (a && tied) ropes.push({ from: new THREE.Vector3(a.at.x, a.y + 1, a.at.z), to: anchor(tied, Math.sign(worldToLocal(tied.at, a.at.x, a.at.z).lz) || 1) });
    });
    this.fx.ropes(ropes);
    this.drawProps(s, elapsed, dt);
    this.drawHazards(s, elapsed);
    this.drawWakes(s, elapsed);
    const self = this.players.get(me.id);
    if (!self) return;
    const ride = me.vehicleId ? this.vehicles.get(me.vehicleId) : undefined;
    if (staged === "hasil") this.podiumCamera(s.players.size);
    else if (staged) this.poseCamera(staged, dt);
    else {
      this.stage.clear();
      this.moveCamera(self, ride, elapsed, dt);
    }
    this.rig.apply(dt, this.calm);
    this.updateSpeedLines(ride, elapsed);
    this.updateSound(s, me, self, elapsed, dt);
    this.updateOptions(s, me, elapsed);
    if (s.phase !== "results") this.ui.hud(this.hud(s, me, self, ride, elapsed));
  }

  // ---------- Kendaraan ----------

  private drawVehicle(v: VehicleView, s: ArmadaView, t: number, elapsed: number, mine: Pose | null, dt: number): void {
    const a = this.vehicles.get(v.id);
    if (!a) return;
    a.follow(mine ?? a.track.at(t, scratch), mine ? "tebakan" : "server", dt);
    const { at, model } = a;
    const spec = VEHICLES[v.type];
    const boat = v.type === "perahu";
    const rest = (lx: number, lz: number): number => {
      const p = localToWorld(at, lx, lz);
      const r = toRoute(p.x, p.z);
      const ground = groundY(r.s, r.d);
      return boat ? Math.max(ground, waterRise(r.s, elapsed) - BOAT_DRAFT) : ground;
    };
    const axle = spec.wheels[0]?.[1] || spec.halfL * 0.7;
    const front = rest(0, axle);
    const rear = rest(0, -axle);
    let pitch = -Math.atan2(front - rear, axle * 2);
    let roll = 0;
    if (v.type === "suv" || v.type === "gerobak") roll = Math.atan2(rest(spec.halfW, 0) - rest(-spec.halfW, 0), spec.halfW * 2);
    let y = (front + rear) / 2;
    const depth = waterAt(at, elapsed) - y;
    if (boat && depth > 0.05) {
      y += Math.sin(this.time * 1.7 + at.x) * 0.025;
      pitch += Math.sin(this.time * 1.3 + at.z) * 0.02;
    }
    if (v.type === "motor") roll += v.driverId ? clamp(a.yawRate * a.speed * -0.05, -0.4, 0.4) : -0.11;
    roll -= clamp(v.tilt || 0, -1, 1) * 0.55;
    if (v.stuck) {
      const [lx, lz] = this.sunkWheel(v, s, at);
      pitch += Math.sign(lz) * 0.1;
      roll -= Math.sign(lx) * 0.09;
      y -= 0.08;
    }
    if (v.slipping) roll += 1.05;
    if (v.flipped) {
      roll = Math.PI;
      pitch = 0;
      y += boat ? 0.62 : spec.height * 0.85;
    }
    if (v.engine === "batuk") y += Math.sin(this.time * 47) * 0.012;
    if (Number.isNaN(a.y)) {
      a.y = y;
      a.pitch = pitch;
      a.roll = roll;
    }
    a.y += (y - a.y) * damp(16, dt);
    a.pitch += (pitch - a.pitch) * damp(12, dt);
    a.roll += (roll - a.roll) * damp(v.flipped || v.slipping ? 7 : 10, dt);
    model.root.position.set(at.x, a.y, at.z);
    model.root.rotation.set(a.pitch, at.yaw, a.roll);
    model.root.updateMatrixWorld(true);

    const steer = clamp(a.yawRate * 0.55, -0.5, 0.5);
    if (model.steer) model.steer.rotation.y = steer;
    model.wheels.forEach((w, i) => {
      w.rotation.x = (w.rotation.x + (a.speed / model.wheelRadius) * dt) % (Math.PI * 2);
      if (v.type === "suv" && i < 2) w.rotation.y = steer;
    });
    this.lightVehicle(v, a);
    this.smokeVehicle(v, a, dt);

    a.splashIn -= dt;
    const pace = Math.abs(a.speed);
    if (depth > 0.04 && pace > 2.2 && a.splashIn <= 0) {
      a.splashIn = 0.14;
      for (const side of [-1, 1]) {
        const p = localToWorld(at, side * spec.halfW, axle * Math.sign(a.speed));
        this.fx.splash(p.x, a.y + depth, p.z, clamp(pace / 9, 0.2, 1));
      }
    }
  }

  /** Roda yang paling dekat dengan lubang yang sudah terungkap. */
  private sunkWheel(v: VehicleView, s: ArmadaView, at: Pose): readonly [number, number] {
    let best: readonly [number, number] = VEHICLES[v.type].wheels[0] ?? [0, 0.65];
    let bestD = Infinity;
    s.hazards?.forEach((h) => {
      if (!h.revealed) return;
      for (const w of VEHICLES[v.type].wheels) {
        const p = localToWorld(at, w[0], w[1]);
        const d = Math.hypot(p.x - h.x, p.z - h.z);
        if (d < bestD) { bestD = d; best = w; }
      }
    });
    return best;
  }

  private lightVehicle(v: VehicleView, a: VehicleActor): void {
    const lamp = a.model.headlight;
    if (!lamp || !isRunning(v.engine)) return;
    const f = localToWorld(a.at, lamp.x, lamp.z + 2.2);
    this.world.moving.push({ x: f.x, y: a.y + lamp.y, z: f.z, color: 0xfff0c8, power: v.type === "suv" ? 2 : 1.6, flicker: v.engine === "batuk" ? 1 : 0 });
    if (v.throttle > 0.05 && Math.abs(a.speed) > 0.5) return;
    const b = localToWorld(a.at, 0, -VEHICLES[v.type].halfL - 0.3);
    this.world.moving.push({ x: b.x, y: a.y + 0.7, z: b.z, color: 0xff3524, power: 1, flicker: 0 });
  }

  private smokeVehicle(v: VehicleView, a: VehicleActor, dt: number): void {
    a.stalledFor = v.engine === "mogok" ? a.stalledFor + dt : 0;
    a.smokeIn -= dt;
    if (a.smokeIn > 0 || (v.engine !== "batuk" && v.engine !== "mogok" && v.engine !== "mati")) return;
    const cough = v.engine === "batuk";
    a.smokeIn = cough ? 0.28 : v.engine === "mogok" && a.stalledFor < 6 ? 0.45 : 1.8;
    const big = v.type === "suv";
    const p = cough ? localToWorld(a.at, -0.2, -VEHICLES[v.type].halfL) : localToWorld(a.at, 0, big ? 1.5 : -0.2);
    this.fx.smoke(p.x, a.y + (cough ? 0.4 : big ? 1.15 : 0.8), p.z, cough ? "putih" : "hitam");
  }

  /** Motor di atas gerobak atau perahu ikut miring dan bergoyang bersama alasnya. */
  private drawCargo(v: VehicleView): void {
    const a = this.vehicles.get(v.id);
    const c = this.vehicles.get(v.carrierId);
    if (!a || !c) return;
    const p = c.model.root.localToWorld(new THREE.Vector3(0, BED_Y[c.type], 0));
    a.follow(c.at, "server", 0);
    a.y = p.y;
    a.speed = a.yawRate = 0;
    a.model.root.position.copy(p);
    a.model.root.quaternion.copy(c.model.root.quaternion);
  }

  // ---------- Pemain ----------

  private drawPlayer(p: PlayerView, s: ArmadaView, t: number, elapsed: number, mine: Pose | null, dt: number): void {
    const a = this.players.get(p.id);
    if (!a) return;
    const v = p.vehicleId ? s.vehicles.get(p.vehicleId) : undefined;
    const ride = v && this.vehicles.get(v.id);
    const root = a.view.root;
    let depth = 0;
    a.sweptFor = p.anim === "hanyut" ? a.sweptFor + dt : 0;
    root.visible = a.sweptFor < 3.5;
    if (v && ride) {
      const [lx, lz] = SEATS[v.type][p.seat] ?? [0, 0];
      root.position.copy(ride.model.root.localToWorld(new THREE.Vector3(lx, SEAT_Y[v.type], lz)));
      root.quaternion.copy(ride.model.root.quaternion);
      a.follow({ x: root.position.x, z: root.position.z, yaw: ride.at.yaw }, "server", 0);
      a.y = root.position.y;
      a.speed = ride.speed;
      a.facing = ride.at.yaw;
    } else {
      a.follow(mine ?? a.track.at(t, scratch), mine ? "tebakan" : "server", dt);
      const { at } = a;
      const drift = a.sweptFor > 0 ? sweepDrift(at, a.sweptFor, elapsed) : { x: 0, z: 0 };
      const x = at.x + drift.x;
      const z = at.z + drift.z;
      const r = toRoute(x, z);
      const ground = groundY(r.s, r.d);
      const water = waterRise(r.s, elapsed);
      depth = water - ground;
      let y = ground;
      if (p.anim === "berenang" || p.anim === "hanyut") y = Math.max(ground, water - SWIM_DRAFT - a.sweptFor * 0.12);
      else if (p.anim === "tersangkut") y = ground - 0.42;
      a.y = Number.isNaN(a.y) || Math.abs(y - a.y) > 2 ? y : a.y + (y - a.y) * damp(14, dt);
      this.turnBody(a, p, dt);
      root.position.set(x, a.y, z);
      root.rotation.set(0, a.facing, 0);
      this.splashSteps(a, water, depth, dt);
      if (p.light) this.world.moving.push({ x: x + Math.sin(at.yaw) * 3, y: a.y + 1.2, z: z + Math.cos(at.yaw) * 3, color: 0xfff6d8, power: 2.1, flicker: 0 });
    }
    a.wave = Math.max(0, a.wave - dt);
    a.happyFor = Math.max(0, a.happyFor - dt);
    a.sayFor = Math.max(0, a.sayFor - dt);
    a.workFor = p.action ? a.workFor + dt : 0;
    const mood = (a.mood = moodOf(p, v, a));
    this.emote(p, a, mood, dt);
    const carried = p.carryId ? s.items?.get(p.carryId) : undefined;
    const posing = p.id === this.me?.id && this.stageMode() === "lobi";
    a.view.update({
      anim: p.anim,
      speed: v ? 0 : Math.abs(a.speed),
      depth,
      expression: mood,
      tool: v || p.action || carried || posing ? "" : p.slot === 0 ? p.toolA : p.toolB,
      carry: carried?.kind ?? "",
      light: p.light,
      wind: clamp(0.25 + this.world.rainLevel * 0.4 + Math.abs(a.speed) * 0.06, 0, 1),
      ghost: p.status === "putus" ? 1 : p.status === "memuat" && !posing ? 2 : 0,
      wave: a.wave,
      flair: posing ? this.stage.flair : 0,
      talking: this.sitting?.voice?.speaking(p.id) ?? false,
      riding: v?.type ?? "",
      driving: v?.driverId === p.id
    }, dt, this.time);
  }

  private turnBody(a: PlayerActor, p: PlayerView, dt: number): void {
    const look = a.at.yaw;
    if (Number.isNaN(a.facing)) a.facing = look;
    let goal = a.facing;
    if (p.action !== "" || p.anim === "tusuk" || p.anim === "tersangkut") goal = look;
    else if (Math.abs(a.speed) > 0.5) {
      const from = a.view.root.position;
      const dx = a.at.x - from.x;
      const dz = a.at.z - from.z;
      goal = Math.hypot(dx, dz) < 0.004 ? look : look + clamp(wrapAngle(Math.atan2(dx, dz) + (a.speed < 0 ? Math.PI : 0) - look), -1.3, 1.3);
    } else if (Math.abs(wrapAngle(look - a.facing)) > 1.1) goal = look;
    a.facing += wrapAngle(goal - a.facing) * damp(11, dt);
  }

  private splashSteps(a: PlayerActor, water: number, depth: number, dt: number): void {
    a.splashIn -= dt;
    const pace = Math.abs(a.speed);
    if (depth < 0.04 || pace < 0.7 || a.splashIn > 0) return;
    a.splashIn = pace > 2.5 ? 0.24 : 0.48;
    this.fx.splash(a.at.x, water, a.at.z, clamp(pace / 7, 0.12, 0.6));
  }

  private emote(p: PlayerView, a: PlayerActor, mood: Expression, dt: number): void {
    a.symbolIn -= dt;
    if (a.symbolIn > 0 || p.anim === "hanyut" || p.status === "putus") return;
    if (mood === "panik") this.symbolOver(a, "panik");
    else if (p.action === "push" || p.action === "flip" || p.action === "load") this.symbolOver(a, "keringat");
    else return;
    a.symbolIn = 1.7;
  }
  private symbolOver(a: PlayerActor | undefined, kind: Symbol3): void {
    if (a) this.fx.symbol(a.view.root.position.x, a.y + 1.95, a.view.root.position.z, kind);
  }

  // ---------- Benda, lubang, dan riak ----------

  private drawProps(s: ArmadaView, elapsed: number, dt: number): void {
    const k = damp(8, dt);
    s.debris.forEach((d) => {
      const o = this.props.get(d.id);
      const g = o?.userData.goal as (Pose & { y: number }) | undefined;
      if (!o || !g) return;
      const far = Math.hypot(g.x - o.position.x, g.z - o.position.z) > 4;
      o.position.set(far ? g.x : lerp(o.position.x, g.x, k), g.y + Math.sin(this.time * 1.4 + d.x) * 0.02, far ? g.z : lerp(o.position.z, g.z, k));
      o.rotation.set(Math.sin(this.time + d.z) * 0.06, g.yaw, Math.cos(this.time * 0.8 + d.x) * 0.06);
    });
    const slots = new Map<string, number>();
    s.items?.forEach((i) => this.drawItem(i, s, elapsed, slots));
  }

  private drawItem(i: ItemView, s: ArmadaView, elapsed: number, slots: Map<string, number>): void {
    const o = this.props.get(`titipan:${i.id}`);
    if (!o) return;
    // Yang digendong digambar oleh karakternya sendiri.
    o.visible = !s.players.get(i.holderId);
    if (!o.visible) return;
    const v = this.vehicles.get(i.holderId);
    if (v) {
      const n = slots.get(i.holderId) ?? 0;
      slots.set(i.holderId, n + 1);
      const list = ITEM_SLOTS[v.type];
      const inside = i.kind === "warga" && v.type === "suv";
      const [lx, lz] = inside ? SEATS.suv[2 + (n % 2)] : list[n % list.length];
      o.position.copy(v.model.root.localToWorld(new THREE.Vector3(lx, inside ? 0.3 : BED_Y[v.type] + Math.floor(n / list.length) * 0.4, lz)));
      o.quaternion.copy(v.model.root.quaternion);
      return;
    }
    const r = toRoute(i.x, i.z);
    o.position.set(i.x, Math.max(groundY(r.s, r.d), waterRise(r.s, elapsed) - 0.08), i.z);
    o.rotation.set(0, headingAt(r.s) + Math.PI + (hash(i.id) % 7) * 0.2, 0);
  }

  private drawHazards(s: ArmadaView, elapsed: number): void {
    const shown = this.swirls.geometry.getAttribute("aShown") as THREE.InstancedBufferAttribute;
    let n = 0;
    s.hazards?.forEach((h) => {
      if (n >= MAX_SWIRLS) return;
      const r = toRoute(h.x, h.z);
      matrix.makeTranslation(h.x, Math.max(waterRise(r.s, elapsed), groundY(r.s, r.d)) + 0.025, h.z);
      this.swirls.setMatrixAt(n, matrix);
      shown.setX(n++, h.revealed ? 1 : 0);
    });
    this.swirls.count = n;
    this.swirls.instanceMatrix.needsUpdate = shown.needsUpdate = true;
    (this.swirls.material as THREE.ShaderMaterial).uniforms.uTime.value = this.time;
  }

  private drawWakes(s: ArmadaView, elapsed: number): void {
    const wakes = this.world.water.uniforms.uWakes.value as THREE.Vector4[];
    let n = 0;
    const add = (at: Pose, radius: number, strength: number): void => {
      if (n < MAX_WAKES && strength > 0.05) wakes[n++].set(at.x, at.z, radius, Math.min(1, strength));
    };
    s.vehicles.forEach((v) => {
      const a = this.vehicles.get(v.id);
      if (!a || v.carrierId || waterAt(a.at, elapsed) - a.y < 0.03) return;
      const idle = v.type === "perahu" ? 0.18 : isRunning(v.engine) ? 0.12 : 0;
      add(a.at, VEHICLES[v.type].halfW * 0.8, idle + Math.abs(a.speed) / 6);
    });
    s.players.forEach((p) => {
      const a = this.players.get(p.id);
      if (a && !p.vehicleId && waterAt(a.at, elapsed) - a.y > 0.03) add(a.at, 0.2, p.anim === "berenang" ? 0.6 : Math.abs(a.speed) / 5);
    });
    for (; n < MAX_WAKES; n++) wakes[n].w = 0;
  }

  // ---------- Panggung menu ----------

  private get calm(): boolean {
    return this.settings.get().reducedShake || stillness.matches;
  }
  private turnCamera(): void {
    this.rig.move();
    this.aimed = false;
    this.vehicleYaw = NaN;
    if (!this.me) return;
    this.input.yaw = this.me.yaw;
    this.input.pitch = 0.18;
  }
  private stageMode(): StageMode {
    if (!this.sitting) return "beranda";
    if (this.phase === "results") return "hasil";
    return this.phase === "lobby" && this.stage.wantsPose ? "lobi" : "";
  }

  private drawHome(dt: number): void {
    this.world.moving.length = 0;
    for (const w of this.world.water.uniforms.uWakes.value as THREE.Vector4[]) w.w = 0;
    this.poseCamera("beranda", dt);
    this.rig.apply(dt, this.calm);
  }

  /** Pemain sendiri dipindah ke panggung hanya di layar ini. Di server ia tetap berdiri di tempatnya. */
  private poseCamera(mode: "beranda" | "lobi", dt: number): void {
    const { stage, world } = this;
    const base = poseOf(HOME);
    const lens = this.rig.portrait(base, stage.area);
    if (this.calm) stage.flair = 0;
    if (mode === "beranda") stage.home(base, lens, this.time, dt);
    else {
      stage.lobby(base, lens, dt);
      const root = this.me && this.players.get(this.me.id)?.view.root;
      if (root) stage.stand(root, base);
    }
    const lamp = stage.headlight;
    if (lamp) world.moving.push({ x: lamp.x, y: lamp.y, z: lamp.z, color: 0xfff0c8, power: 1.2, flicker: 0 });
    world.focus.set(base.x, 0, base.z);
    (world.water.uniforms.uWakes.value as THREE.Vector4[])[0].set(base.x, base.z, 0.2, 0.16);
  }

  /** Seluruh regu berjajar di layar hasil. */
  private podiumCamera(n: number): void {
    const base = poseOf(this.podium);
    this.stage.clear();
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) points.push(...body(base, ...podiumSpot(i, n)));
    this.rig.fit(points, base.yaw, this.stage.area, FARTHEST);
    this.world.focus.set(base.x, 0, base.z);
  }

  private drawOnPodium(p: PlayerView, i: number, n: number, dt: number): void {
    const a = this.players.get(p.id);
    if (!a) return;
    const base = poseOf(this.podium);
    const at = localToWorld(base, ...podiumSpot(i, n));
    const r = toRoute(at.x, at.z);
    const ground = groundY(r.s, r.d);
    a.y = ground;
    a.view.root.visible = true;
    a.view.root.position.set(at.x, ground, at.z);
    a.view.root.rotation.set(0, base.yaw, 0);
    const beat = (this.time + i * 1.3) % 5;
    a.view.update({
      ...STANDING, depth: waterRise(r.s, this.elapsed()) - ground, expression: this.won ? "senang" : "capek", light: false,
      wave: this.won && beat < 1.4 ? 1.4 - beat : 0, ghost: p.status === "putus" ? 1 : 0
    }, dt, this.time);
  }

  /** Flyover saat menang. Saat kalah, jalan lapang terdekat di belakang tempat terakhir, supaya sisa jalannya terlihat di latar. */
  private findPodium(): Mark {
    const cars = [...this.vehicles.values()].map((v) => toRoute(v.at.x, v.at.z).s + VEHICLES[v.type].halfL);
    if (this.won) return { s: clamp(Math.max(FINISH_S + 11, ...cars.map((c) => c + 1.6)), FINISH_S, S_MAX - FARTHEST - 3), d: 0, look: -1 };
    const self = this.me && this.players.get(this.me.id);
    const from = self ? toRoute(self.at.x, self.at.z).s : 0;
    const elapsed = this.elapsed();
    for (let q = from - 2.5; q > from - 60 && q > 14; q -= 2.5) {
      const d = q > 545 && q < 1022 ? shallowLane(q) : 0;
      if (roofedAt(q + 3) || roofedAt(q - FARTHEST - 3) || depthAt(q, d, elapsed) > 0.5) continue;
      if (cars.some((c) => c > q - FARTHEST && c < q + 4.5)) continue;
      const base = poseOf({ s: q, d, look: 1 });
      const clear = (lx: number, lz: number): boolean => {
        const p = localToWorld(base, lx, lz);
        return !this.isSolid(p.x, 1.3, p.z, elapsed);
      };
      let open = true;
      for (let lz = -1; lz <= FARTHEST && open; lz += 1) open = clear(-1.8 * (1 - lz / 14), lz) && clear(1.8 * (1 - lz / 14), lz);
      if (open) return { s: q, d, look: 1 };
    }
    return YARD;
  }

  // ---------- Kamera ----------

  private moveCamera(self: PlayerActor, ride: VehicleActor | undefined, elapsed: number, dt: number): void {
    const { input } = this;
    const { calm } = this;
    // Di kendaraan pandangan ikut berbelok, lalu kembali ke depan setelah mouse didiamkan.
    if (ride) {
      if (!Number.isNaN(this.vehicleYaw)) input.yaw += wrapAngle(ride.at.yaw - this.vehicleYaw);
      this.vehicleYaw = ride.at.yaw;
      if (input.lookIdle > 1.3 && Math.abs(ride.speed) > 0.8) {
        const k = damp(2.2, dt);
        input.yaw += wrapAngle(ride.at.yaw - input.yaw) * k;
        input.pitch += (0.2 - input.pitch) * k;
      }
    } else this.vehicleYaw = NaN;

    const view = ride ? CAMERA[ride.type] : { distance: 3.7, height: 1.5 };
    const pace = ride ? Math.abs(ride.speed) : 0;
    const feet = self.view.root.position;
    // Sedikit ke samping supaya jalan di depan tidak tertutup badan sendiri.
    const side = ride ? 0 : 0.42;
    const goal = scratch3.set(
      (ride?.at.x ?? feet.x) - Math.cos(input.yaw) * side, (ride?.y ?? self.y) + view.height, (ride?.at.z ?? feet.z) + Math.sin(input.yaw) * side
    );
    // Datar mengikuti persis, tinggi diredam supaya jalan bergelombang tidak menggoyang kamera.
    const jump = !this.aimed || goal.distanceTo(this.aim) > 6;
    this.aim.set(goal.x, jump ? goal.y : lerp(this.aim.y, goal.y, damp(9, dt)), goal.z);
    this.aimed = true;

    const flat = Math.cos(input.pitch);
    const dir = new THREE.Vector3(-Math.sin(input.yaw) * flat, Math.sin(input.pitch), -Math.cos(input.yaw) * flat);
    const free = this.freeDistance(dir, view.distance + pace * 0.11, elapsed);
    this.boom = lerp(this.boom, free, damp(free < this.boom ? 22 : 3.5, dt));
    const cam = this.world.camera;
    cam.position.copy(this.aim).addScaledVector(dir, this.boom);
    const r = toRoute(cam.position.x, cam.position.z);
    cam.position.y = Math.max(cam.position.y, Math.max(groundY(r.s, r.d), waterRise(r.s, elapsed)) + 0.32);
    if (roofedAt(r.s)) cam.position.y = Math.min(cam.position.y, TUNNEL.height - 0.45);
    cam.lookAt(this.aim.x - dir.x * 4, this.aim.y - dir.y * 4 + 0.1, this.aim.z - dir.z * 4);

    this.shake = calm ? 0 : this.shake * Math.exp(-dt * 6);
    if (this.shake > 0.002) {
      cam.position.y += Math.sin(this.time * 61) * this.shake;
      cam.rotateZ(Math.sin(this.time * 47) * this.shake * 0.25);
    }
    this.fov = lerp(this.fov, 62 + (calm ? 0 : smoothstep(3, 14, pace) * 9), damp(4, dt));
    this.rig.take(this.fov);
    this.world.focus.set(this.aim.x - dir.x * 5, 0, this.aim.z - dir.z * 5);
  }

  /** Jarak terjauh dari bidikan tanpa menembus dinding, rintangan, atap underpass, dan air. */
  private freeDistance(dir: THREE.Vector3, want: number, elapsed: number): number {
    const step = want / 12;
    for (let d = step; d <= want + 0.001; d += step) {
      if (this.isSolid(this.aim.x + dir.x * d, this.aim.y + dir.y * d, this.aim.z + dir.z * d, elapsed)) return Math.max(0.7, d - step - 0.1);
    }
    return want;
  }
  private isSolid(x: number, y: number, z: number, elapsed: number): boolean {
    const r = toRoute(x, z);
    if (y < Math.max(groundY(r.s, r.d), waterRise(r.s, elapsed)) + 0.2) return true;
    const out = Math.abs(r.d) - walkEdge(r.s, r.d < 0 ? -1 : 1);
    if (roofedAt(r.s) && (y > TUNNEL.height - 0.35 || out > 0.05)) return true;
    if (out > 1.5 && y < 4) return true;
    return OBSTACLE_BOXES.some((b, i) => y < OBSTACLES[i].h + 0.15 && distanceToBox(b, x, z) < 0.2);
  }

  private updateSpeedLines(ride: VehicleActor | undefined, elapsed: number): void {
    let amount = 0;
    if (ride && !this.calm) {
      const r = toRoute(ride.at.x, ride.at.z);
      const flow = currentAt(r.s, r.d, elapsed);
      amount = smoothstep(6.5, 14, Math.abs(ride.speed));
      if (ride.type === "perahu") amount = Math.max(amount, smoothstep(0.45, 1.3, Math.hypot(flow.x, flow.z)) * 0.8);
    }
    this.fx.speed(amount);
  }

  // ---------- Suara ----------

  private updateSound(s: ArmadaView, me: PlayerView, self: PlayerActor, elapsed: number, dt: number): void {
    const cam = this.world.camera.position;
    const here = toRoute(self.at.x, self.at.z);
    const flow = currentAt(here.s, here.d, elapsed);
    const engines: AudioFrame["engines"][number][] = [];
    const swirls: AudioFrame["swirls"][number][] = [];
    const steps: AudioFrame["steps"][number][] = [];
    const peers: VoicePeer[] = [];
    s.vehicles.forEach((v) => {
      const a = this.vehicles.get(v.id);
      if (!a || (v.engine !== "hidup" && v.engine !== "batuk" && v.engine !== "mogok")) return;
      const throttle = v.driverId === me.id ? this.input.throttle : v.throttle;
      engines.push({ id: v.id, x: a.at.x, z: a.at.z, status: v.engine, throttle, big: v.type === "suv" });
    });
    s.hazards?.forEach((h) => swirls.push({ id: h.id, x: h.x, z: h.z }));
    s.players.forEach((p) => {
      const a = this.players.get(p.id);
      if (!a) return;
      if (!p.vehicleId) steps.push({ id: p.id, x: a.at.x, z: a.at.z, speed: Math.abs(a.speed), depth: Math.max(0, waterAt(a.at, elapsed) - a.y) });
      if (p.id !== me.id) peers.push({ id: p.id, x: a.at.x, z: a.at.z, roofed: roofedAt(toRoute(a.at.x, a.at.z).s), swimming: p.anim === "berenang" || p.anim === "hanyut" });
    });
    this.hornIn -= dt;
    if (this.hornIn <= 0 && s.phase === "playing" && !this.ui.blocking) this.honkQueue(self.at);
    const roofed = roofedAt(here.s);
    const { yaw } = this.input;
    this.audio.update({ x: cam.x, y: cam.y, z: cam.z, yaw, rain: this.world.rainLevel, roofed: roofed ? 1 : 0, engines, swirls, steps, current: Math.hypot(flow.x, flow.z) }, dt);
    const voice = this.sitting?.voice;
    if (!voice) return;
    voice.update({ x: self.at.x, z: self.at.z, yaw, roofed }, peers);
    this.audio.duck(peers.some((p) => voice.speaking(p.id)));
  }

  /** Pengemudi di antrean macet yang tidak sabar. */
  private honkQueue(at: Pose): void {
    this.hornIn = QUEUE_HORN.gap + Math.random() * QUEUE_HORN.spread;
    const queue = OBSTACLE_BOXES.filter((b, i) => {
      const away = Math.hypot(b.x - at.x, b.z - at.z);
      return OBSTACLES[i].macet && away > QUEUE_HORN.near && away < QUEUE_HORN.far;
    });
    const car = queue[Math.floor(Math.random() * queue.length)];
    if (car) this.audio.play("klakson", { x: car.x, y: 0.8, z: car.z });
  }

  // ---------- Kejadian ----------

  private bindEvents(session: Session, off: (() => void)[]): void {
    const { audio } = this;
    const name = (id: string): string => session.state.players.get(id)?.name ?? "Pemain";
    const toast = (text: string, tone?: "biasa" | "bahaya" | "kabar"): void => this.ui.toast(text, tone);
    const on: Session["on"] = (type, cb) => {
      const stop = session.on(type, cb);
      off.push(stop);
      return stop;
    };
    const crewOf = (vehicleId: string): PlayerActor[] => {
      const out: PlayerActor[] = [];
      session.state.players.forEach((p) => {
        const a = this.players.get(p.id);
        if (a && p.vehicleId === vehicleId) out.push(a);
      });
      return out;
    };
    /** Bunyi di kendaraan, simbol di atas awaknya, dan guncangan bila pemain ada di dalamnya. Mengembalikan nama kendaraannya. */
    const atVehicle = (id: string, cue: Cue, symbol?: Symbol3, shake = 0): string => {
      const a = this.vehicles.get(id);
      audio.play(cue, a && { x: a.at.x, y: a.y, z: a.at.z });
      if (symbol) for (const p of crewOf(id)) this.symbolOver(p, symbol);
      if (this.me?.vehicleId === id) this.shake = Math.max(this.shake, shake);
      return a ? VEHICLES[a.type].label : "Kendaraan";
    };
    const atPlayer = (id: string, cue: Cue, symbol?: Symbol3): PlayerActor | undefined => {
      const a = this.players.get(id);
      audio.play(cue, a && { x: a.at.x, y: a.y, z: a.at.z });
      if (symbol) this.symbolOver(a, symbol);
      return a;
    };

    /** Potongan kejadian dengan wajah satu pemain. */
    const cut = (id: string, kind: string, word: string, text: string, tone: CutIn["tone"]): void => {
      const p = session.state.players.get(id);
      if (!p) return toast(text, tone);
      this.ui.cutIn({ kind, word, text, color: colorHex(p.color), helmet: p.pick === "motor", mood: tone === "kabar" ? "senang" : "panik", tone });
    };
    /** Kendaraan yang belum pernah dipakai siapa pun hanya diberi tahu lewat teks. */
    const cutVehicle = (id: string, kind: string, word: string, what: string, tone: CutIn["tone"]): void => {
      const a = this.vehicles.get(id);
      const crew = a?.crew ?? "";
      const label = a ? VEHICLES[a.type].label : "Kendaraan";
      cut(crew, kind, word, session.state.players.get(crew) ? `${label} ${name(crew)} ${what}` : `${label} ${what}`, tone);
    };

    /** Mencatat kejadian untuk layar hasil. `what` menerima tempatnya, misalnya "di Underpass Mampang". */
    const note = (kind: MomentKind, id: string, at: { x: number; z: number } | undefined, what: (place: string) => string): void => {
      const p = session.state.players.get(id);
      if (!p || !at) return;
      const s = clamp(toRoute(at.x, at.z).s, 0, FINISH_S);
      this.journal.add({ atMs: Math.round(this.elapsed()), s, kind, playerId: id, name: p.name, text: what(placeAt(s)) });
    };
    const noteVehicle = (id: string, kind: MomentKind, what: (crew: string, vehicle: string, place: string) => string): void => {
      const a = this.vehicles.get(id);
      if (a) note(kind, a.crew, a.at, (place) => what(name(a.crew), VEHICLES[a.type].label, place));
    };

    // Selama permainan, kedatangannya sudah dikabarkan UI dari daftar regu.
    on("playerJoined", (e) => { if (this.phase !== "playing") toast(`${e.name} bergabung`); });
    on("playerLeft", (e) => toast(`${e.name} keluar`));
    on("playerReconnected", (e) => toast(`${e.name} tersambung lagi`));
    on("notice", (e) => toast(e.text));
    on("chat", (e) => {
      if (this.muted.has(e.id)) return;
      this.ui.chat(e.name, colorHex(session.state.players.get(e.id)?.color ?? ""), e.text);
      if (e.id !== session.id) audio.play("pesan");
      this.speak(e.id, e.text.length > 48 ? `${e.text.slice(0, 47)}…` : e.text, 5);
    });
    on("phrase", (e) => {
      const a = this.players.get(e.id);
      if (a) a.wave = 1.4;
      if (!this.muted.has(e.id)) audio.say(e.index, (hash(e.id) & 1) as 0 | 1, a && { x: a.at.x, y: a.y, z: a.at.z });
      this.speak(e.id, PHRASES[e.index] ?? "", 3.5);
      if (!e.at) return;
      const r = toRoute(e.at.x, e.at.z);
      this.fx.ping(e.at.x, Math.max(groundY(r.s, r.d), waterRise(r.s, this.elapsed())), e.at.z, PING_SECONDS);
    });
    on("horn", (e) => { if (e.vehicleId) atVehicle(e.vehicleId, "klakson"); else atPlayer(e.id, "klakson"); });
    on("matchEnded", (e) => {
      audio.play(e.outcome === "menang" ? "menang" : "kalah");
      this.won = e.outcome === "menang";
      this.podium = this.findPodium();
      if (this.won) {
        // Yang paling depan di antara mesin yang masih hidup, karena kendaraan itulah yang memenangkan perjalanannya.
        let first = "";
        let best = FINISH_S - 1;
        session.state.vehicles.forEach((v) => {
          const { s } = toRoute(v.x, v.z);
          if (isRunning(v.engine) && s > best && this.vehicles.get(v.id)?.crew) [first, best] = [v.id, s];
        });
        noteVehicle(first, "sampai", (crew, vehicle) => `${vehicle} ${crew} sampai di Flyover Kuningan`);
      }
      this.ui.show("hasil", { result: e, moments: this.journal.best() });
    });
    on("engineStalled", (e) => {
      atVehicle(e.vehicleId, "mogok", "kaget");
      cutVehicle(e.vehicleId, "mogok", "Mogok", "kemasukan air", "bahaya");
      noteVehicle(e.vehicleId, "mogok", (crew, _, place) => `${crew} mogok ${place}`);
      const a = this.vehicles.get(e.vehicleId);
      if (a) a.stalled = true;
    });
    on("engineStarted", (e) => {
      atVehicle(e.vehicleId, "starter", "hati");
      const a = this.vehicles.get(e.vehicleId);
      if (a?.stalled) cutVehicle(e.vehicleId, "hidup", "Brum", "hidup lagi", "kabar");
      if (a) a.stalled = false;
      for (const a of crewOf(e.vehicleId)) a.happyFor = 3;
    });
    on("engineDead", (e) => toast(`Mesin ${atVehicle(e.vehicleId, "mati", "pusing").toLowerCase()} rusak total`, "bahaya"));
    on("starterFailed", (e) => atVehicle(e.vehicleId, "starterGagal", "marah", 0.05));
    on("vehicleStuck", (e) => {
      atVehicle(e.vehicleId, "terperosok", "kaget", 0.16);
      cutVehicle(e.vehicleId, "bruk", "Bruk", "masuk lubang", "bahaya");
      noteVehicle(e.vehicleId, "bruk", (crew, vehicle, place) => `${vehicle} ${crew} masuk lubang ${place}`);
    });
    on("vehicleFreed", (e) => atVehicle(e.vehicleId, "bebas"));
    on("boatLeak", (e) => {
      atVehicle(e.vehicleId, "bocor", "kaget", 0.08);
      toast("Perahu bocor. Tambal dari samping.", "bahaya");
    });
    on("bump", (e) => atVehicle(e.vehicleId, "guncang", "kaget", 0.14));
    on("cargoLoaded", (e) => atVehicle(e.vehicleId, "ambil"));
    on("cargoUnloaded", (e) => atVehicle(e.vehicleId, "ambil"));
    on("vehicleSlipped", (e) => atVehicle(e.vehicleId, "tergelincir", "pusing", 0.12));
    on("vehicleFlipped", (e) => {
      atVehicle(e.vehicleId, "terbalik", undefined, 0.2);
      cutVehicle(e.vehicleId, "gubrak", "Gubrak", "terbalik", "bahaya");
      noteVehicle(e.vehicleId, "gubrak", (crew, vehicle, place) => `${vehicle} ${crew} terbalik ${place}`);
      const a = this.vehicles.get(e.vehicleId);
      if (a) for (let i = -1; i < 2; i++) this.fx.splash(a.at.x + i, a.y + 0.3, a.at.z, 1);
    });
    on("vehicleRighted", (e) => atVehicle(e.vehicleId, "bebas"));
    on("playerSwept", (e) => {
      const a = atPlayer(e.playerId, "hanyut");
      cut(e.playerId, "byur", "Byur", `${name(e.playerId)} terbawa arus`, "bahaya");
      note("hanyut", e.playerId, a?.at, (place) => `${name(e.playerId)} terbawa arus ${place}`);
    });
    on("playerTrapped", (e) => {
      const a = atPlayer(e.playerId, "cebur", "kaget");
      if (a) this.fx.splash(a.at.x, waterAt(a.at, this.elapsed()), a.at.z, 0.9);
      if (a) a.helper = "";
      if (e.playerId !== session.id) toast(`${name(e.playerId)} tersangkut di lubang. Tarik dari dekat.`, "bahaya");
    });
    on("playerRescued", (e) => {
      const a = atPlayer(e.playerId, "tertolong", "hati");
      if (a) a.happyFor = 3;
      cut(e.playerId, "selamat", "Selamat", `${name(e.playerId)} sudah keluar dari lubang`, "kabar");
      const helper = a?.helper;
      note("selamat", e.playerId, a?.at, (place) =>
        helper ? `${name(helper)} menarik ${name(e.playerId)} keluar dari lubang ${place}` : `${name(e.playerId)} memanjat keluar dari lubang ${place}`);
    });
    on("holesFound", (e) => {
      atPlayer(e.playerId, "lubang");
      toast(`${name(e.playerId)} menemukan ${e.count} lubang`);
    });
    on("sectorReached", (e) => {
      this.chapter(e.sector);
    });
    on("itemTaken", (e) => atPlayer(e.playerId, session.state.items?.get(e.itemId)?.kind === "kucing" ? "meong" : "ambil"));
    on("itemDropped", (e) => {
      const i = session.state.items?.get(e.itemId);
      audio.play("ambil", i && { x: i.x, z: i.z });
    });
    on("itemDelivered", (e) => {
      const i = session.state.items?.get(e.itemId);
      audio.play("antar");
      if (i) this.fx.symbol(i.x, 1.6 + groundAtWorld(i.x, i.z), i.z, "uang");
      const holder = this.holders.get(e.itemId) ?? "";
      const carrier = this.vehicles.get(holder)?.crew ?? holder;
      const what = i?.name ?? "Titipan";
      cut(carrier, "antar", "Sampai", `${what} tiba di posko, ${rupiah(e.value)}`, "kabar");
      note("antar", carrier, i, () => `${name(carrier)} mengantar ${what} sampai posko`);
    });
    on("upgradeBought", (e) => {
      audio.play("beli");
      toast(`${UPGRADES[e.id].label} terpasang, dibeli ${e.name}`, "kabar");
    });
  }

  private speak(id: string, text: string, seconds: number): void {
    const a = this.players.get(id);
    if (!a) return;
    a.say = text;
    a.sayFor = seconds;
  }

  // ---------- HUD ----------

  private updateOptions(s: ArmadaView, me: PlayerView, elapsedMs: number): void {
    let online = 0;
    s.players.forEach((p) => { if (p.status !== "putus") online++; });
    this.solo = online === 1;
    this.options = s.phase === "playing"
      ? optionsFor(me, { elapsedMs, solo: this.solo, players: s.players, vehicles: s.vehicles, markers: s.markers, debris: s.debris, items: s.items, upgrades: s.upgrades })
      : { tap: null, hold: null };
  }

  private hud(s: ArmadaView, me: PlayerView, self: PlayerActor, ride: VehicleActor | undefined, elapsed: number): HudModel {
    const v = me.vehicleId ? s.vehicles.get(me.vehicleId) : undefined;
    const at = ride?.at ?? self.at;
    const r = toRoute(at.x, at.z);
    const depth = Math.max(0, depthAt(r.s, r.d, elapsed));
    let items = 0;
    let delivered = 0;
    s.items?.forEach((i) => { items++; if (i.delivered) delivered++; });
    const carried = me.carryId ? s.items?.get(me.carryId) : undefined;
    return {
      sectorName: sectorAt(r.s).name,
      progress: clamp(r.s / FINISH_S, 0, 1),
      risePerMin: Math.round(riseRate(r.s) * 1000) / 10,
      elapsedMs: elapsed,
      countdownMs: s.countdownMs,
      depth,
      vehicle: v && ride ? this.hudVehicle(v, ride, me) : null,
      tools: [me.toolA, me.toolB].map((id, i) => ({ id, left: id === "penanda" ? me.markersLeft : null, active: me.slot === i })),
      tap: this.options.tap?.label ?? "",
      hold: this.options.hold?.label ?? "",
      effort: this.effort(s, me, v),
      alert: this.alert(me, v, ride, depth, elapsed),
      carrying: carried ? carried.name || ITEMS[carried.kind].label : "",
      delivered,
      items,
      money: s.money ?? 0,
      team: this.team(s, me),
      tags: this.tags(s, me, self),
      mic: this.sitting?.voice?.status ?? "tidak-ada",
      link: this.link,
      marks: marksOf(s, me)
    };
  }

  private hudVehicle(v: VehicleView, a: VehicleActor, me: PlayerView): HudVehicle {
    const spec = specFor(v.type, this.upgrades());
    const driver = v.driverId === me.id;
    return {
      type: v.type, style: styleFor(v.type, v.style), label: spec.label, engine: v.engine, wet: v.wet, damage: v.damage, throttle: driver ? this.input.throttle : v.throttle,
      speed: Math.abs(a.speed) * 3.6, exhaust: spec.engine ? spec.exhaust : null, driver,
      tilt: v.type === "perahu" || v.type === "gerobak" ? v.tilt || 0 : null
    };
  }

  private effort(s: ArmadaView, me: PlayerView, ride: VehicleView | undefined): number {
    const target = s.vehicles.get(me.targetId);
    if (me.action === "rescue") return Math.min(1, this.holdFor / RESCUE.holdSeconds);
    if (me.action === "climb") return Math.min(1, this.holdFor / RESCUE.selfHoldSeconds);
    if (me.action === "dry" && target) return 1 - (target.type === "perahu" ? target.damage : target.wet) / 100;
    if (target && (me.action !== "push" || target.stuck)) return target.effort / 100;
    return ride?.stuck && ride.effort > 0 ? ride.effort / 100 : -1;
  }

  private alert(me: PlayerView, v: VehicleView | undefined, ride: VehicleActor | undefined, depth: number, elapsed: number): string {
    if (this.link !== "tersambung") return "Sambungan putus. Menyambung ulang";
    if (me.anim === "tersangkut") return `Tersangkut di lubang, ${me.timer} dtk`;
    if (me.anim === "hanyut") return `Hanyut. Kembali ke jalan dalam ${me.timer} dtk`;
    if (me.anim === "berenang") return `Terlalu dalam. Berenang ke tepi, ${me.timer} dtk`;
    if (!v || !ride) return "";
    if (v.flipped) return this.solo ? "Terbalik. Turun lalu balikkan" : "Terbalik. Turun lalu balikkan bersama";
    if (v.stuck) return this.solo ? "Roda terperosok. Turun lalu angkat" : "Roda terperosok. Turun lalu angkat berdua";
    if (v.engine === "mati") return "Mesin rusak total. Pindah kendaraan";
    if (Math.abs(v.tilt || 0) > 0.55) return v.tilt > 0 ? "Miring ke kiri. Condong ke kanan dengan D" : "Miring ke kanan. Condong ke kiri dengan A";
    const spec = specFor(v.type, this.upgrades());
    if (v.driverId !== me.id || !spec.engine) return "";
    if (v.engine === "mogok") return starterRisk(v, elapsed, this.upgrades()) || "Mesin mogok. Tekan R untuk menyalakan";
    const faced = effectiveDepth(depth, ride.speed, false);
    if (depth > spec.filter) return "Air masuk filter udara. Mundur sekarang";
    if (faced > spec.filter) return "Terlalu kencang, ombak masuk filter udara";
    if (depth <= spec.exhaust && faced > spec.exhaust) return "Terlalu kencang, ombak masuk knalpot";
    if (depth > spec.exhaust && this.input.throttle < ENGINE.gasHeld) return "Knalpot terendam. Tahan gas pelan";
    return v.wet >= ENGINE.coughAt ? "Mesin batuk. Cari air yang dangkal" : "";
  }

  private team(s: ArmadaView, me: PlayerView): HudTeam[] {
    const voice = this.sitting?.voice;
    const out: HudTeam[] = [];
    s.players.forEach((p) => out.push({
      id: p.id, name: p.name, color: colorHex(p.color), doing: doingOf(p, s), ping: p.ping, lost: p.status === "putus",
      speaking: voice?.speaking(p.id) ?? false, muted: this.muted.has(p.id), me: p.id === me.id,
      helmet: p.pick === "motor", mood: this.players.get(p.id)?.mood ?? "biasa"
    }));
    return out;
  }

  private tags(s: ArmadaView, me: PlayerView, self: PlayerActor): HudTag[] {
    const out: HudTag[] = [];
    const add = (id: string, name: string, color: string, p: THREE.Vector3, mark: TagMark, say: string): void => {
      out.push({ id, name, color, ...this.project(p), distance: Math.hypot(p.x - self.at.x, p.z - self.at.z), mark, say });
    };
    // Di panggung lobi teman berada di belakang kamera, dan wajahnya sudah ada di menu.
    const posing = this.stageMode() === "lobi";
    s.players.forEach((p) => {
      const a = this.players.get(p.id);
      if (!a || (p.id === me.id ? a.sayFor <= 0 : posing)) return;
      const danger = p.anim === "tersangkut" || p.anim === "berenang" || p.anim === "hanyut";
      const mark: TagMark = danger ? "tolong" : this.sitting?.voice?.speaking(p.id) ? "bicara" : "";
      const at = a.view.root.position;
      add(p.id, p.name, colorHex(p.color), scratch3.set(at.x, a.y + (p.vehicleId ? 1.35 : 2.05), at.z), mark, a.sayFor > 0 ? a.say : "");
    });
    s.vehicles.forEach((v) => {
      const a = this.vehicles.get(v.id);
      if (!a || v.carrierId || v.id === me.vehicleId) return;
      const mark: TagMark = v.flipped ? "terbalik" : v.stuck ? "terperosok" : v.engine === "mogok" || v.engine === "mati" ? "mogok" : "";
      if (mark) add(v.id, VEHICLES[v.type].label, "#f1f4ee", scratch3.set(a.at.x, a.y + VEHICLES[v.type].height + 0.5, a.at.z), mark, "");
    });
    return out;
  }

  /** Titik dunia ke piksel. Yang di luar layar dijepit ke tepi dengan arah panahnya. */
  private project(p: THREE.Vector3): { x: number; y: number; edge: number | null } {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const q = p.clone().applyMatrix4(this.world.camera.matrixWorldInverse);
    const behind = q.z > -0.1;
    q.applyMatrix4(this.world.camera.projectionMatrix);
    const flip = behind ? -1 : 1;
    const x = (q.x * flip * 0.5 + 0.5) * w;
    const y = (-q.y * flip * 0.5 + 0.5) * h;
    const pad = Math.min(56, w * 0.09);
    if (!behind && x > pad && x < w - pad && y > pad && y < h - pad) return { x, y, edge: null };
    const dx = x - w / 2;
    const dy = behind ? Math.abs(y - h / 2) + h * 0.1 : y - h / 2;
    const k = Math.min((w / 2 - pad) / (Math.abs(dx) || 1), (h / 2 - pad) / (Math.abs(dy) || 1));
    return { x: w / 2 + dx * k, y: h / 2 + dy * k, edge: Math.atan2(dy, dx) };
  }
}

const scratch = pose();
const scratch3 = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const stillness = matchMedia("(prefers-reduced-motion: reduce)");
/** Berdiri berselang-seling supaya tidak seperti foto kartu identitas. */
const podiumSpot = (i: number, n: number): [number, number] => [(i - (n - 1) / 2) * 0.95, i % 2 ? -0.35 : 0];

const waterAt = (p: Pose, elapsed: number): number => waterRise(toRoute(p.x, p.z).s, elapsed);

/** Titik ikat tali di ujung depan (1) atau belakang (−1) kendaraan. */
const anchor = (a: VehicleActor, end: number): THREE.Vector3 => a.model.root.localToWorld(new THREE.Vector3(0, 0.45, end * VEHICLES[a.type].halfL));

function hash(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

/** Server menahan posisi pemain yang hanyut sampai ia muncul lagi, jadi hanyutnya hanya digambar. */
function sweepDrift(at: Pose, seconds: number, elapsed: number): { x: number; z: number } {
  const r = toRoute(at.x, at.z);
  const flow = currentAt(r.s, r.d, elapsed);
  const len = Math.hypot(flow.x, flow.z);
  const h = headingAt(r.s);
  const dir = len > 0.1 ? { x: flow.x / len, z: flow.z / len } : { x: Math.sin(h), z: Math.cos(h) };
  return { x: dir.x * seconds * 1.3, z: dir.z * seconds * 1.3 };
}

function moodOf(p: PlayerView, v: VehicleView | undefined, a: PlayerActor): Expression {
  if (p.anim === "tersangkut" || p.anim === "berenang" || p.anim === "hanyut" || p.anim === "terpeleset") return "panik";
  if (v && (v.engine === "batuk" || v.engine === "mogok" || v.stuck || v.slipping || Math.abs(v.tilt || 0) > 0.6)) return "panik";
  if (a.happyFor > 0) return "senang";
  return a.workFor > 3 ? "capek" : "biasa";
}

function doingOf(p: PlayerView, s: ArmadaView): string {
  if (p.status === "putus") return `menyambung ulang ${p.timer} dtk`;
  if (p.status === "memuat") return `memuat ${p.loadPct}%`;
  const target = s.vehicles.get(p.targetId);
  const what = target ? lower(target.type) : "";
  if (p.anim === "tersangkut") return `tersangkut, ${p.timer} dtk`;
  if (p.anim === "berenang") return `berenang, ${p.timer} dtk`;
  if (p.anim === "hanyut") return `hanyut, kembali ${p.timer} dtk`;
  switch (p.action) {
    case "push": return target?.stuck ? `mengangkat ${what}` : `mendorong ${what}`;
    case "dry": return target?.type === "perahu" ? "menambal perahu" : `mengeringkan ${what}`;
    case "load": return "menaikkan motor";
    case "unload": return "menurunkan motor";
    case "rescue": return "menarik teman";
    case "climb": return "memanjat keluar";
    case "winch": return "menderek";
    case "flip": return `membalikkan ${what}`;
  }
  const v = s.vehicles.get(p.vehicleId);
  if (v?.driverId === p.id) return v.type === "perahu" ? "mendayung perahu" : `menyetir ${lower(v.type)}`;
  if (v) return `menumpang ${lower(v.type)}`;
  const item = p.carryId ? s.items?.get(p.carryId) : undefined;
  if (item) return `menggendong ${item.name || ITEMS[item.kind].label}`;
  if (p.anim === "tusuk") return "memeriksa jalan";
  return p.anim === "jalan" ? "berjalan" : `memegang ${TOOLS[p.slot === 0 ? p.toolA : p.toolB].label.toLowerCase()}`;
}

function marksOf(s: ArmadaView, me: PlayerView): HudModel["marks"] {
  const out: HudModel["marks"][number][] = [];
  s.items?.forEach((i) => {
    if (!i.delivered && !i.holderId) out.push({ id: i.id, kind: "titipan", ...toRoute(i.x, i.z), color: "#ffc52e", name: i.name || ITEMS[i.kind].label });
  });
  s.vehicles.forEach((v) => {
    if (!v.carrierId) out.push({ id: v.id, kind: "kendaraan", ...toRoute(v.x, v.z), color: "#f1f4ee", name: VEHICLES[v.type].label });
  });
  s.players.forEach((p) => out.push({ id: p.id, kind: p.id === me.id ? "saya" : "teman", ...toRoute(p.x, p.z), color: colorHex(p.color), name: p.name }));
  return out;
}

/** Dorong keluar dari kotak lain. Server memakai mesin fisika, ini cukup supaya tebakan tidak menembus benda. */
function bounce(b: Body, own: Box, o: Box): void {
  own.x = b.x;
  own.z = b.z;
  own.yaw = b.yaw;
  const dx = b.x - o.x;
  const dz = b.z - o.z;
  let best = Infinity;
  let nx = 0;
  let nz = 0;
  for (const yaw of [own.yaw, own.yaw + Math.PI / 2, o.yaw, o.yaw + Math.PI / 2]) {
    const ax = Math.sin(yaw);
    const az = Math.cos(yaw);
    const reach = (q: Box): number =>
      Math.abs(ax * Math.sin(q.yaw) + az * Math.cos(q.yaw)) * q.halfL + Math.abs(ax * Math.cos(q.yaw) - az * Math.sin(q.yaw)) * q.halfW;
    const gap = dx * ax + dz * az;
    const over = reach(own) + reach(o) - Math.abs(gap);
    if (over <= 0) return;
    if (over < best) {
      best = over;
      nx = Math.sign(gap || 1) * ax;
      nz = Math.sign(gap || 1) * az;
    }
  }
  b.x += nx * best;
  b.z += nz * best;
  const into = (Math.sin(b.yaw) * nx + Math.cos(b.yaw) * nz) * Math.sign(b.speed);
  if (into < 0) b.speed *= 1 + into;
}
