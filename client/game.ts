import * as THREE from "three";
import { colorHex, DT, INTERP_MS, ITEMS, PHRASES, SHIELD, TICK_RATE, VEHICLES, type ItemKind } from "../shared/config.ts";
import { clamp, currentAt, FINISH_S, groundY, OBSTACLE_BOXES, OBSTACLES, sectorAt, SECTORS, smoothstep, toRoute, waterRise } from "../shared/map.ts";
import { canTake, type RideWorld } from "../shared/ride.ts";
import type { ArmadaView, InputMessage, Phase, PlayerView, RideEvent, RideMode } from "../shared/state.ts";
import { ChaseCam, roofedAt } from "./camera.ts";
import type {
  AudioEngine, AudioFrame, AvatarAct, CreateFx, Cue, CutIn, Fx, HudModel, MakeAvatar, MomentKind, Session, SettingsStore, Symbol3, Ui, Voice, VoicePeer
} from "./contracts.ts";
import { hudModel, stalledNear } from "./hud.ts";
import { Input } from "./input.ts";
import { Journal, placeAt } from "./journal.ts";
import { Predictor } from "./predict.ts";
import { COUGH_AT, Rider } from "./rider.ts";
import { HOME, poseOf, Rig, StageSet } from "./stage.ts";
import { ItemField, setBubbleTime, TrashField } from "./world/props.ts";
import { createWarga, type Warga } from "./world/warga.ts";
import { MAX_WAKES, swirlMesh } from "./world/water.ts";
import { World } from "./world/world.ts";

const TICK_MS = 1000 / TICK_RATE;
const MAX_SWIRLS = 24;
/** Klakson dari antrean hanya dari mobil yang agak jauh, supaya pelan. Jaraknya yang mengecilkan suaranya. */
const QUEUE_HORN = { near: 15, far: 45, gap: 6, spread: 8 };
/** Kejadian yang sama tidak dirayakan lagi secepat ini, supaya tebakan yang dikoreksi server tidak berbunyi dua kali. */
const AGAIN_SECONDS = 1.2;
const CRANK_SOUND_SECONDS = 0.45;
const HELP = PHRASES.indexOf("Tolong!");

export interface GameParts { makeAvatar: MakeAvatar; createFx: CreateFx }
interface Sitting { session: Session; voice: Voice | null; off: (() => void)[] }

const stillness = matchMedia("(prefers-reduced-motion: reduce)");
const matrix = new THREE.Matrix4();

function hash(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

export class Game {
  readonly world: World;
  readonly input: Input;
  readonly stage: StageSet;
  private ui!: Ui;
  private readonly fx: Fx;
  private readonly warga: Warga;
  private readonly rig: Rig;
  private readonly cam: ChaseCam;
  private readonly items: ItemField;
  private readonly trash: TrashField;
  private readonly swirls = swirlMesh(MAX_SWIRLS);
  private readonly riders = new Map<string, Rider>();
  private readonly predictor = new Predictor();
  private readonly journal = new Journal();
  private readonly muted = new Set<string>();
  private sitting: Sitting | null = null;

  private phase: Phase | "" = "";
  private link: HudModel["link"] = "tersambung";
  /** Selisih jam server dan jam layar ini, NaN sebelum patch pertama. */
  private clock = NaN;
  private patchAt = 0;
  private lobbyKey = "";
  /** Adegan ruang ini sudah siap digambar. */
  private ready = false;
  private won = false;
  /** Babak terakhir yang kartunya sudah tampil. */
  private sector = 0;

  private seq = 0;
  private lag = 0;
  private scenery: RideWorld = { elapsedMs: 0, holes: [], trash: [], others: [] };
  private myMode: RideMode = "jalan";
  /** Kapan tiap kejadian terakhir dirayakan, dalam detik permainan. */
  private readonly told = new Map<string, number>();

  private last = 0;
  private time = 0;
  private hornIn = QUEUE_HORN.gap;

  constructor(canvas: HTMLCanvasElement, private readonly settings: SettingsStore, private readonly audio: AudioEngine, private readonly parts: GameParts) {
    const { quality } = settings.get();
    this.world = new World(canvas, quality);
    const { scene, camera } = this.world;
    this.fx = parts.createFx(scene, quality);
    this.warga = createWarga(scene, this.world.porches, quality);
    this.items = new ItemField(scene);
    this.trash = new TrashField(scene);
    this.rig = new Rig(camera);
    this.cam = new ChaseCam(camera);
    this.stage = new StageSet(parts.makeAvatar, () => this.rig.move());
    scene.add(this.swirls, this.stage.root);
    this.input = new Input(canvas, settings, {
      assist: () => this.send("bantu"),
      helping: () => {
        const s = this.state;
        const me = this.me;
        return !!s && !!me && (this.predictor.body.mode === "mogok" || stalledNear(s, me) !== null);
      },
      wheel: (open, pick) => {
        if (!this.sitting) return;
        const i = this.ui.wheel(open);
        if (!open && pick && i >= 0) this.phrase(i);
      },
      wheelMove: (dx, dy) => this.ui.wheelMove(dx, dy),
      phrase: (i) => this.phrase(i),
      talk: (on) => { if (on || settings.get().voiceMode === "tekan") this.talk(on); },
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
    this.seq = this.me?.seq ?? 0;
    this.link = "tersambung";
    this.bindEvents(session, off);
    off.push(session.onPatch(() => this.onPatch()));
    off.push(session.onLink((link) => {
      this.link = link;
      this.clock = NaN;
    }));
    this.ui.loading(60);
    session.send("loaded", { pct: 60 });
    this.onPatch();
    // Shader dikompilasi sebelum pemain dianggap siap, supaya gerakan pertama tidak tersendat.
    const compiled = this.world.renderer.compileAsync(this.world.scene, this.world.camera).then(() => undefined, () => undefined);
    await Promise.race([compiled, new Promise((r) => setTimeout(r, 4000))]);
    if (this.sitting?.session !== session) return;
    this.ui.loading(100);
    this.ready = true;
    session.send("loaded", { pct: 100 });
  }

  exit(): void {
    const s = this.sitting;
    if (!s) return;
    this.sitting = null;
    for (const off of s.off) off();
    s.voice?.close();
    this.audio.duck(false);
    this.input.release();
    for (const r of this.riders.values()) r.dispose();
    this.riders.clear();
    this.muted.clear();
    this.clearRoad();
    this.phase = "";
    this.lobbyKey = "";
    this.clock = NaN;
    this.ready = false;
    this.world.setElapsed(0);
    this.rig.move();
  }

  private clearRoad(): void {
    this.journal.clear();
    this.told.clear();
    this.sector = 0;
    this.won = false;
    this.myMode = "jalan";
  }

  private get state(): ArmadaView | null { return this.sitting?.session.state ?? null; }
  private get me(): PlayerView | null {
    const s = this.sitting?.session;
    return s?.state.players.get(s.id) ?? null;
  }
  private get calm(): boolean { return this.settings.get().reducedShake || stillness.matches; }
  /** Waktu banjir sekarang, bukan waktu patch terakhir. */
  private elapsed(): number {
    const s = this.state;
    if (!s) return 0;
    return s.phase === "playing" ? s.elapsedMs + Math.min(250, performance.now() - this.patchAt) : s.elapsedMs;
  }

  // ---------- Permintaan pemain ----------

  private send(type: string, payload?: object): void {
    this.sitting?.session.send(type, payload);
  }
  phrase(index: number): void {
    if (PHRASES[index]) this.send("phrase", { index });
  }
  /** Pada mode terbuka, tiap tekanan membalik keadaan mikrofon yang sebenarnya, supaya tekanan setelah izin ditolak tetap meminta lagi. */
  talk(on: boolean): void {
    const voice = this.sitting?.voice;
    voice?.talk(this.settings.get().voiceMode === "terbuka" ? voice.status !== "bicara" : on);
  }
  mute(id: string, muted: boolean): void {
    if (muted) this.muted.add(id);
    else this.muted.delete(id);
    this.sitting?.voice?.mute(id, muted);
    this.send("mute", { id, muted });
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
    s.players.forEach((p) => {
      let r = this.riders.get(p.id);
      if (!r) this.riders.set(p.id, (r = new Rider(this.world.scene, this.parts.makeAvatar)));
      r.dress(p);
      r.track.push(t, p);
    });
    for (const [id, r] of this.riders) {
      if (s.players.get(id)) continue;
      r.dispose();
      this.riders.delete(id);
    }
    this.reconcile(s);
    this.updateLobby(s, session);
  }

  private changePhase(phase: Phase): void {
    const from = this.phase;
    this.phase = phase;
    // Hitung mundur dan jalan memakai kamera yang sama. Selain itu kameranya pindah ke atau dari panggung.
    if (!(from === "countdown" && phase === "playing")) {
      this.rig.move();
      this.cam.reset();
    }
    if (phase === "lobby") {
      this.clearRoad();
      this.lobbyKey = "";
      this.ui.show("lobi");
    } else if (phase !== "results" && from !== "countdown") this.ui.show("main");
    if (phase === "countdown") {
      this.clearRoad();
      this.input.face();
      this.audio.play("berangkat");
    }
  }

  /** Lobi digambar ulang hanya saat isinya berubah, bukan pada tiap patch posisi. Saat bermain UI hanya butuh kode armada dan tuan rumahnya. */
  private updateLobby(s: ArmadaView, session: Session): void {
    const parts: (string | number | boolean)[] = [s.phase, s.hostId];
    if (s.phase !== "playing") {
      parts.push(s.name, s.code, Math.ceil(s.countdownMs / 1000));
      s.players.forEach((p) => parts.push(p.id, p.name, p.color, p.status, p.loadPct, p.pick, p.style, p.status === "putus" ? p.timer : Math.round(p.ping / 10)));
    }
    const key = parts.join("|");
    if (key === this.lobbyKey) return;
    this.lobbyKey = key;
    this.ui.lobby(s, session.id, session.inviteUrl);
  }

  // ---------- Tebakan ----------

  private reconcile(s: ArmadaView): void {
    const me = this.me;
    if (!me) return;
    if (s.phase !== "playing" || me.status !== "main") return this.predictor.hold(me);
    const holes: RideWorld["holes"][number][] = [];
    const trash: RideWorld["trash"][number][] = [];
    const others: RideWorld["others"][number][] = [];
    s.hazards?.forEach((h) => holes.push({ x: h.x, z: h.z }));
    s.debris.forEach((d) => trash.push({ x: d.x, z: d.z }));
    s.players.forEach((p) => { if (p.id !== me.id && p.status !== "memuat") others.push({ x: p.x, z: p.z, yaw: p.yaw, y: p.y, pick: p.pick }); });
    this.scenery = { elapsedMs: s.elapsedMs, holes, trash, others };
    this.predictor.reconcile(me, me.pick, this.scenery, TICK_MS, this.lag / DT);
    this.noticeMode(me);
  }

  /** Satu langkah 30 Hz: kirim input dan langsung jalankan di layar sendiri. */
  private step(): void {
    const s = this.state;
    const me = this.me;
    if (!s || !me || this.link !== "tersambung" || s.phase !== "playing" || me.status !== "main") return;
    const { input, predictor } = this;
    const round = (v: number): number => Math.round(v * 1000) / 1000;
    const m: InputMessage = { seq: ++this.seq, throttle: round(input.throttle), steer: round(input.steer), jump: input.takeJump() };
    this.send("input", m);
    this.scenery.elapsedMs = this.elapsed();
    predictor.step(m, me.pick, this.scenery, (e) => {
      // Mogok dan lubang dibaca dari perubahan mode, karena koreksi server juga bisa mengubahnya.
      if (e !== "mogok" && e !== "lubang" && e !== "lepas") this.rideEvent(me, e);
    });
    this.noticeMode(me);
    // Server juga mengumumkannya, tetapi bunyi dan letupannya tidak perlu menunggu.
    s.items.forEach((i) => {
      if (!i.taken && canTake(predictor.body, me.pick, i) && this.items.pop(i.id)) this.taken(me.id, i.kind);
    });
  }

  private noticeMode(me: PlayerView): void {
    const { mode } = this.predictor.body;
    const was = this.myMode;
    if (mode === was) return;
    this.myMode = mode;
    if (was === "nyangkut") this.rideEvent(me, "lepas");
    if (mode === "mogok") this.rideEvent(me, "mogok");
    else if (mode === "nyangkut") this.rideEvent(me, "lubang");
  }

  // ---------- Loop gambar ----------

  private frame(now: number): void {
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    this.time += dt;
    this.input.update(dt);
    this.world.moving.length = 0;
    setBubbleTime(this.time);
    const s = this.state;
    const me = this.me;
    const self = me && this.riders.get(me.id);
    const elapsed = this.elapsed();
    if (s) this.world.setElapsed(elapsed);
    const road = s && me && self && (s.phase === "countdown" || s.phase === "playing");
    for (const r of this.riders.values()) r.visible = !!road;
    if (road) this.drawRoad(s, me, self, elapsed, dt);
    else this.drawStage(s, me, elapsed, dt);
    this.rig.apply(dt, this.calm);
    if (s && me && self) {
      this.updateSound(s, me, self, elapsed, dt);
      if (s.phase !== "results") {
        this.ui.hud(hudModel({
          state: s, me, body: this.predictor.body, self, riders: this.riders, voice: this.sitting?.voice ?? null, muted: this.muted, link: this.link, elapsed,
          camera: this.world.camera, staged: !road
        }));
      }
    }
    this.fx.update(dt, this.world.camera);
    this.warga.update(dt, this.world.camera.position, road ? [...this.riders.values()].map((r) => r.at) : []);
    this.world.render(dt);
  }

  /** Beranda, lobi, dan hasil: satu tokoh besar di panggung yang sama. */
  private drawStage(s: ArmadaView | null, me: PlayerView | null, elapsed: number, dt: number): void {
    const { stage, world } = this;
    if (me) stage.color(colorHex(me.color));
    if (me && s?.phase === "results") stage.vehicle(me.pick, me.style);
    if (this.calm) stage.flair = 0;
    this.items.clear();
    this.trash.clear();
    this.swirls.count = 0;
    this.fx.speed(0);
    const act: AvatarAct = s?.phase !== "results" ? "diam" : this.won ? "senang" : "sedih";
    const base = poseOf(HOME);
    stage.show(base, this.rig.portrait(base, stage.area), act, elapsed, this.time, dt);
    const lamp = stage.headlight;
    if (lamp) world.moving.push({ x: lamp.x, y: lamp.y, z: lamp.z, color: 0xfff0c8, power: 1.2, flicker: 0 });
    world.focus.set(base.x, 0, base.z);
    const wakes = world.water.uniforms.uWakes.value as THREE.Vector4[];
    wakes.forEach((w, i) => (i ? w.set(0, 0, 0, 0) : w.set(base.x, base.z, 0.2, 0.16)));
  }

  private drawRoad(s: ArmadaView, me: PlayerView, self: Rider, elapsed: number, dt: number): void {
    this.stage.hide();
    this.lag += dt;
    while (this.lag >= DT) {
      this.lag -= DT;
      this.step();
    }
    const { predictor, world, fx, time, input, cam } = this;
    predictor.fade(dt);
    const past = performance.now() + (this.clock || 0) - INTERP_MS;
    const voice = this.sitting?.voice;
    s.players.forEach((p) => {
      const r = this.riders.get(p.id);
      if (!r) return;
      const mine = p.id === me.id;
      if (mine) predictor.shown(this.lag / DT, r.at);
      else r.track.at(past, r.at);
      r.draw(p, mine ? predictor.body : p, { world, fx, elapsed, time, dt, talking: voice?.speaking(p.id) ?? false });
    });
    const { at } = self;
    cam.update({ x: at.x, y: self.y, z: at.z, yaw: at.yaw, speed: at.speed, type: me.pick }, { x: input.lookX, y: input.lookY }, elapsed, time, dt, this.calm);
    cam.focus(world.focus);
    this.rig.take(cam.fov);
    const eye = world.camera.position;
    this.items.update(s.items, eye, elapsed, time, dt);
    this.trash.update(s.debris, eye, elapsed, time, dt);
    this.drawSwirls(s, elapsed);
    this.drawWakes(s, elapsed);
    const flying = at.y > 0.6 && Math.abs(at.vy) > 1;
    fx.speed(this.calm ? 0 : smoothstep(7.3, 9, Math.abs(at.speed)) * 0.6 + (flying ? 0.35 : 0));
    this.turnPage(self, s);
  }

  /** Kartu babak saat pemain sendiri masuk bagian rute yang baru. */
  private turnPage(self: Rider, s: ArmadaView): void {
    if (!this.ready || s.phase !== "playing") return;
    const { id, name } = sectorAt(toRoute(self.at.x, self.at.z).s);
    if (id <= this.sector) return;
    this.sector = id;
    this.audio.play("sektor");
    this.ui.chapter(id, name);
    if (id !== SECTORS[0].id) return;
    const session = this.sitting?.session;
    // Setelah kartu babaknya hilang, karena keduanya tampil di tempat yang sama.
    setTimeout(() => {
      if (this.phase === "playing" && this.sitting?.session === session) this.ui.toast("Ikuti nasi bungkus, di situ airnya dangkal", "kabar");
    }, 2100);
  }

  private drawSwirls(s: ArmadaView, elapsed: number): void {
    let n = 0;
    s.hazards?.forEach((h) => {
      if (n >= MAX_SWIRLS) return;
      const r = toRoute(h.x, h.z);
      matrix.makeTranslation(h.x, Math.max(waterRise(r.s, elapsed), groundY(r.s, r.d)) + 0.025, h.z);
      this.swirls.setMatrixAt(n++, matrix);
    });
    this.swirls.count = n;
    this.swirls.instanceMatrix.needsUpdate = true;
    (this.swirls.material as THREE.ShaderMaterial).uniforms.uTime.value = this.time;
  }

  private drawWakes(s: ArmadaView, elapsed: number): void {
    const wakes = this.world.water.uniforms.uWakes.value as THREE.Vector4[];
    let n = 0;
    s.players.forEach((p) => {
      const r = this.riders.get(p.id);
      if (!r || n >= MAX_WAKES || r.depth(elapsed) < 0.03) return;
      wakes[n++].set(r.at.x, r.at.z, VEHICLES[p.pick].halfW * 0.8, Math.min(1, 0.14 + Math.abs(r.at.speed) / 6));
    });
    for (; n < MAX_WAKES; n++) wakes[n].w = 0;
  }

  // ---------- Suara ----------

  private updateSound(s: ArmadaView, me: PlayerView, self: Rider, elapsed: number, dt: number): void {
    const eye = this.world.camera.position;
    const here = toRoute(self.at.x, self.at.z);
    const engines: AudioFrame["engines"][number][] = [];
    const swirls: AudioFrame["swirls"][number][] = [];
    const steps: AudioFrame["steps"][number][] = [];
    const peers: VoicePeer[] = [];
    const riding = s.phase === "playing" || s.phase === "countdown";
    s.players.forEach((p) => {
      const r = this.riders.get(p.id);
      if (!r) return;
      const mine = p.id === me.id;
      const { x, z, speed } = r.at;
      const { mode, wet } = mine ? this.predictor.body : p;
      if (!mine) peers.push({ id: p.id, x, z, roofed: roofedAt(toRoute(x, z).s), swimming: false });
      if (!riding || p.status === "putus") return;
      const { limit, fast } = VEHICLES[p.pick];
      const throttle = mine ? Math.max(0, this.input.throttle) : clamp(Math.abs(speed) / fast, 0, 1);
      if (limit !== null) engines.push({ id: p.id, x, z, status: mode === "mogok" ? "mogok" : wet > COUGH_AT ? "batuk" : "hidup", throttle, big: p.pick === "suv" });
      if (mode === "mogok") steps.push({ id: p.id, x, z, speed: Math.abs(speed), depth: r.depth(elapsed) });
    });
    if (riding) s.hazards?.forEach((h) => swirls.push({ id: h.id, x: h.x, z: h.z }));
    this.hornIn -= dt;
    if (this.hornIn <= 0 && s.phase === "playing" && !this.ui.blocking) this.honkQueue(self.at);
    const flow = currentAt(here.s, here.d, elapsed);
    const roofed = riding && roofedAt(here.s);
    const yaw = this.cam.yaw + this.input.lookX;
    this.audio.update({
      x: eye.x, y: eye.y, z: eye.z, yaw, rain: this.world.rainLevel, roofed: roofed ? 1 : 0, engines, swirls, steps, current: riding ? Math.hypot(flow.x, flow.z) : 0
    }, dt);
    const voice = this.sitting?.voice;
    if (!voice) return;
    voice.update({ x: self.at.x, z: self.at.z, yaw, roofed }, peers);
    this.audio.duck(peers.some((p) => voice.speaking(p.id)));
  }

  /** Pengemudi di antrean macet yang tidak sabar. */
  private honkQueue(at: { x: number; z: number }): void {
    this.hornIn = QUEUE_HORN.gap + Math.random() * QUEUE_HORN.spread;
    const queue = OBSTACLE_BOXES.filter((b, i) => {
      const away = Math.hypot(b.x - at.x, b.z - at.z);
      return OBSTACLES[i].macet && away > QUEUE_HORN.near && away < QUEUE_HORN.far;
    });
    const car = queue[Math.floor(Math.random() * queue.length)];
    if (car) this.audio.play("klakson", { x: car.x, y: 0.8, z: car.z });
  }

  // ---------- Kejadian ----------

  private isMe(id: string): boolean { return id === this.sitting?.session.id; }
  /** Bunyi di tempat pemain, dengan simbol di atas kepalanya. */
  private sound(id: string, cue: Cue, symbol?: Symbol3): Rider | undefined {
    const r = this.riders.get(id);
    this.audio.play(cue, r && { x: r.at.x, y: r.y, z: r.at.z });
    if (r && symbol) r.symbol(this.fx, symbol);
    return r;
  }
  /** true kalau kejadian ini belum dirayakan barusan. */
  private once(key: string, seconds: number): boolean {
    if (this.time - (this.told.get(key) ?? -99) < seconds) return false;
    this.told.set(key, this.time);
    return true;
  }
  private cut(p: PlayerView, kind: string, word: string, text: string, tone: CutIn["tone"]): void {
    this.ui.cutIn({ kind, word, text, color: colorHex(p.color), mood: tone === "kabar" ? "senang" : "panik", tone });
  }
  /** Mencatat kejadian untuk layar hasil. `what` menerima tempatnya, misalnya "di Underpass Mampang". */
  private note(kind: MomentKind, p: PlayerView, what: (place: string) => string): void {
    const at = this.riders.get(p.id)?.at ?? p;
    const s = clamp(toRoute(at.x, at.z).s, 0, FINISH_S);
    this.journal.add({ atMs: Math.round(this.elapsed()), s, kind, playerId: p.id, name: p.name, text: what(placeAt(s)) });
  }

  /** Kejadian di satu kendaraan: dari tebakan untuk diri sendiri, dari server untuk yang lain. */
  private rideEvent(p: PlayerView, e: RideEvent): void {
    const r = this.riders.get(p.id);
    if (!r || !this.once(`${p.id}:${e}`, e === "mogok" || e === "lubang" || e === "lepas" ? AGAIN_SECONDS : 0.2)) return;
    const { fx } = this;
    const elapsed = this.elapsed();
    const { label, halfL } = VEHICLES[p.pick];
    const bump = (v: number): void => { if (this.isMe(p.id)) this.cam.bump(v); };
    switch (e) {
      case "lompat":
        this.sound(p.id, "lompat");
        return r.splash(fx, p.pick, elapsed, 0.5);
      case "mendarat": {
        const wet = r.depth(elapsed) > 0.05;
        this.sound(p.id, wet ? "cebur" : "guncang");
        if (wet) for (const along of [-0.7, 0.7]) r.splash(fx, p.pick, elapsed, 1, along * halfL);
        return bump(0.09);
      }
      case "mogok":
        this.sound(p.id, "mogok", "kaget");
        this.cut(p, "mogok", "Mogok", `${label} ${p.name} kemasukan air`, "bahaya");
        return this.note("mogok", p, (place) => `${p.name} mogok ${place}`);
      case "lubang":
        this.sound(p.id, "terperosok", "kaget");
        r.splash(fx, p.pick, elapsed, 0.9);
        bump(0.16);
        this.cut(p, "lubang", "Bruk", `${label} ${p.name} masuk lubang`, "bahaya");
        return this.note("lubang", p, (place) => `${label} ${p.name} masuk lubang ${place}`);
      case "lepas":
        this.sound(p.id, "bebas");
        return r.splash(fx, p.pick, elapsed, 0.7);
      case "tabrak":
        this.sound(p.id, "guncang", "pusing");
        return bump(0.13);
      case "polisiTidur":
        this.sound(p.id, "guncang");
        return bump(0.06);
      case "sampah":
        this.sound(p.id, "guncang");
        return r.splash(fx, p.pick, elapsed, 0.4);
    }
  }

  /** Bunyi dan reaksi saat titipan terambil. */
  private taken(id: string, kind: ItemKind): void {
    const r = this.riders.get(id);
    const mine = this.isMe(id);
    // Ambilan sendiri tanpa posisi, supaya nada yang naik terdengar sama kerasnya.
    const at = r && !mine ? { x: r.at.x, y: r.y, z: r.at.z } : undefined;
    this.audio.play(kind === "nasi" ? "ambil" : kind === "kresek" ? "kresek" : kind === "kucing" ? "meong" : "ambilBesar", at);
    if (kind === "kresek" && mine) this.predictor.body.shield = Math.max(this.predictor.body.shield, SHIELD.kresek);
    if (!r || kind === "nasi" || kind === "kresek") return;
    r.happyFor = 2.5;
    r.symbol(this.fx, "hati");
  }

  private bindEvents(session: Session, off: (() => void)[]): void {
    const { audio, ui } = this;
    const on: Session["on"] = (type, cb) => {
      const stop = session.on(type, cb);
      off.push(stop);
      return stop;
    };
    const player = (id: string): PlayerView | undefined => session.state.players.get(id);

    // Selama permainan, kedatangannya sudah dikabarkan UI dari daftar regu.
    on("playerJoined", (e) => { if (this.phase !== "playing") ui.toast(`${e.name} bergabung`); });
    on("playerLeft", (e) => ui.toast(`${e.name} keluar`));
    on("playerReconnected", (e) => ui.toast(`${e.name} tersambung lagi`));
    on("notice", (e) => ui.toast(e.text));
    on("chat", (e) => {
      if (this.muted.has(e.id)) return;
      ui.chat(e.name, colorHex(player(e.id)?.color ?? ""), e.text);
      if (!this.isMe(e.id)) audio.play("pesan");
      this.speak(e.id, e.text.length > 48 ? `${e.text.slice(0, 47)}…` : e.text, 5);
    });
    on("phrase", (e) => {
      const r = this.riders.get(e.id);
      if (r) r.wave = 1.4;
      if (!this.muted.has(e.id)) audio.say(e.index, (hash(e.id) & 1) as 0 | 1, r && { x: r.at.x, y: r.y, z: r.at.z });
      this.speak(e.id, PHRASES[e.index] ?? "", 3.5);
      if (r && e.index === HELP && !this.isMe(e.id) && this.phase === "playing") this.fx.ping(r.at.x, r.y, r.at.z, 5);
    });
    on("horn", (e) => { this.sound(e.id, "klakson"); });
    on("ride", (e) => {
      const p = player(e.id);
      if (p && !this.isMe(e.id)) this.rideEvent(p, e.kind);
    });
    on("cranked", (e) => {
      const r = this.riders.get(e.id);
      if (r) r.jolt = 0.18;
      if (this.once(`starter:${e.id}`, CRANK_SOUND_SECONDS)) this.sound(e.id, "starterGagal");
      if (e.by !== e.id && this.once(`bantu:${e.by}`, 1)) this.riders.get(e.by)?.symbol(this.fx, "keringat");
    });
    on("started", (e) => {
      const p = player(e.id);
      const r = this.sound(e.id, "starter", "hati");
      if (r) r.happyFor = 3;
      const by = player(e.by);
      if (!p || !by || by.id === p.id) return;
      const helper = this.riders.get(by.id);
      if (helper) helper.happyFor = 3;
      helper?.symbol(this.fx, "hati");
      ui.toast(`${by.name} menghidupkan ${VEHICLES[p.pick].label.toLowerCase()} ${p.name}`, "kabar");
      this.note("bantu", by, (place) => `${by.name} menolong ${p.name} yang mogok ${place}`);
    });
    on("taken", (e) => {
      if (this.items.pop(e.itemId) || !this.isMe(e.id)) this.taken(e.id, e.kind);
      const p = player(e.id);
      if (e.kind !== "kucing" || !p) return;
      const cat = ITEMS.kucing.label.toLowerCase();
      this.cut(p, "kucing", "Meong", `${p.name} menyelamatkan ${cat}`, "kabar");
      this.note("kucing", p, (place) => `${p.name} menyelamatkan ${cat} ${place}`);
    });
    on("arrived", (e) => {
      const p = player(e.id);
      const r = this.sound(e.id, "sampai", "hati");
      if (r) r.happyFor = 6;
      if (!p) return;
      this.cut(p, "sampai", "Sampai", `${p.name} tiba di Flyover Kuningan`, "kabar");
      this.note("sampai", p, () => `${p.name} tiba di Flyover Kuningan`);
    });
    on("lastCall", (e) => ui.toast(`Yang lain ditunggu ${e.seconds} detik lagi`, "kabar"));
    on("matchEnded", (e) => {
      this.won = e.outcome === "menang";
      audio.play(this.won ? "menang" : "kalah");
      ui.show("hasil", { result: e, moments: this.journal.best() });
    });
  }

  private speak(id: string, text: string, seconds: number): void {
    const r = this.riders.get(id);
    if (!r) return;
    r.say = text;
    r.sayFor = seconds;
  }
}
