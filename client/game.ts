import { colorHex, DT, INTERP_MS, ITEMS, PHRASES, SHIELD, TICK_RATE, TRICKS, VEHICLES, type ItemKind } from "../shared/config.ts";
import { clamp, currentAt, FINISH_S, OBSTACLE_BOXES, OBSTACLES, pakaiRute, ruasAt, RUTE, sectorAt, SECTORS, toRoute } from "../shared/map.ts";
import { trucksAt } from "../shared/ombak.ts";
import { board, canTake, type RideWorld } from "../shared/ride.ts";
import type { ArmadaView, InputMessage, Phase, PlayerView, RideEvent, RideMode } from "../shared/state.ts";
import { ChaseCam, roofedAt } from "./camera.ts";
import type { AudioEngine, AudioFrame, Cue, HudModel, MomentKind, Session, SettingsStore, Ui, Voice, VoicePeer } from "./contracts.ts";
import { hudModel, stalledNear } from "./hud.ts";
import { Input } from "./input.ts";
import { Layar } from "./jalan/layar.ts";
import { Journal, placeAt } from "./journal.ts";
import { Pilot } from "./pilot.ts";
import { Predictor } from "./predict.ts";
import { COUGH_AT, Rider } from "./rider.ts";
import { StageSet, type StageAct } from "./stage.ts";

const TICK_MS = 1000 / TICK_RATE;
/** Klakson dari antrean hanya dari mobil yang agak jauh, supaya pelan. Jaraknya yang mengecilkan suaranya. */
const QUEUE_HORN = { near: 15, far: 45, gap: 6, spread: 8 };
/** Truk dari depan membunyikan klakson sekali pada jarak ini, meter. */
const TRUCK_HORN = 42;
/** Kejadian yang sama tidak dirayakan lagi secepat ini, supaya tebakan yang dikoreksi server tidak berbunyi dua kali. */
const AGAIN_SECONDS = 1.2;
/** Ombak sendiri bisa ditebak dan diumumkan server. Ombak berikutnya baru datang jauh setelah ini. */
const WAVE_SECONDS = 4;
const CRANK_SOUND_SECONDS = 0.45;

interface Sitting { session: Session; voice: Voice | null; off: (() => void)[] }

const stillness = matchMedia("(prefers-reduced-motion: reduce)");

function hash(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

export class Game {
  readonly input: Input;
  readonly stage = new StageSet();
  private ui!: Ui;
  private readonly layar: Layar;
  private readonly cam: ChaseCam;
  private readonly riders = new Map<string, Rider>();
  private readonly predictor = new Predictor();
  private readonly pilot = new Pilot();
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
  /** Gas yang terakhir dikirim, untuk bunyi mesin. */
  private gas = 0;
  private lag = 0;
  private scenery: RideWorld = { elapsedMs: 0, holes: [], trash: [], others: [] };
  private myMode: RideMode = "jalan";
  /** Kapan tiap kejadian terakhir dirayakan, dalam detik permainan. */
  private readonly told = new Map<string, number>();

  private last = 0;
  private time = 0;
  private hornIn = QUEUE_HORN.gap;
  /** Truk terakhir yang klaksonnya sudah berbunyi. */
  private honked = -1;

  constructor(canvas: HTMLCanvasElement, private readonly settings: SettingsStore, private readonly audio: AudioEngine) {
    this.layar = new Layar(canvas);
    this.cam = new ChaseCam(this.layar.kamera);
    this.input = new Input(canvas, {
      assist: () => {
        this.send("bantu");
        if (this.predictor.body.mode !== "mogok") this.pilot.helped();
      },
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
    window.addEventListener("resize", () => this.layar.ukur());
    // Loop gambar berhenti di tab tersembunyi. Tanpa ini server memakai gas terakhir sampai pemain kembali.
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) return;
      this.input.release();
      this.input.away = true;
      this.input.update();
      this.step();
    });
  }

  start(ui: Ui): void {
    this.ui = ui;
    this.last = performance.now();
    const loop = (now: number): void => {
      requestAnimationFrame(loop);
      this.frame(now);
    };
    requestAnimationFrame(loop);
  }

  // ---------- Masuk dan keluar ruang ----------

  /** Pemanggil membuat `voice` lebih dulu supaya konfigurasi suara dari server tidak terlewat. */
  enter(session: Session, voice: Voice | null): void {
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
    this.onPatch();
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
    this.riders.clear();
    this.muted.clear();
    this.clearRoad();
    this.phase = "";
    this.lobbyKey = "";
    this.clock = NaN;
    this.ready = false;
  }

  private clearRoad(): void {
    this.journal.clear();
    this.told.clear();
    this.sector = 0;
    this.won = false;
    this.myMode = "jalan";
    this.honked = -1;
    this.layar.titipan.bersih();
    this.layar.sampah.bersih();
    this.layar.efek.bersih();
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
    if (s.misi !== RUTE.id) this.changeRoute(s.misi);
    const now = performance.now();
    const t = s.tick * TICK_MS;
    const offset = t - now;
    this.clock = Number.isNaN(this.clock) || Math.abs(offset - this.clock) > 250 ? offset : this.clock + (offset - this.clock) * 0.08;
    this.patchAt = now;

    if (s.phase !== this.phase) this.changePhase(s.phase);
    s.players.forEach((p) => {
      let r = this.riders.get(p.id);
      if (!r) this.riders.set(p.id, (r = new Rider()));
      r.dress(p);
      r.track.push(t, p);
    });
    for (const id of this.riders.keys()) if (!s.players.get(id)) this.riders.delete(id);
    this.reconcile(s);
    this.updateLobby(s, session);
  }

  /** Tuan rumah memilih misi lain, atau ruang yang dimasuki memakai rute lain. */
  private changeRoute(misi: ArmadaView["misi"]): void {
    pakaiRute(misi);
    this.clearRoad();
    this.cam.reset();
  }

  private changePhase(phase: Phase): void {
    const from = this.phase;
    this.phase = phase;
    // Hitung mundur dan jalan memakai kamera yang sama.
    if (!(from === "countdown" && phase === "playing")) this.cam.reset();
    if (phase === "lobby") {
      this.clearRoad();
      this.lobbyKey = "";
      this.ui.show("lobi");
    } else if (phase !== "results" && from !== "countdown") this.ui.show("main");
    if (phase === "countdown") {
      this.clearRoad();
      this.pilot.reset();
      this.audio.play("berangkat");
    }
  }

  /** Lobi digambar ulang hanya saat isinya berubah, bukan pada tiap patch posisi. Saat bermain UI hanya butuh kode armada dan tuan rumahnya. */
  private updateLobby(s: ArmadaView, session: Session): void {
    const parts: (string | number | boolean)[] = [s.phase, s.hostId, s.misi];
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
    s.players.forEach((p) => { if (p.id !== me.id && p.status !== "memuat") others.push({ x: p.x, z: p.z, yaw: p.yaw, pick: p.pick }); });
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
    const { x, z, mode } = predictor.body;
    const { throttle, steer } = this.pilot.drive({ x, z, mode, brake: input.brake, steer: input.steer, free: input.free }, DT);
    this.gas = throttle;
    const m: InputMessage = { seq: ++this.seq, throttle, steer: Math.round(steer * 1000) / 1000 };
    this.send("input", m);
    this.scenery.elapsedMs = this.elapsed();
    predictor.step(m, me.pick, this.scenery, (e) => {
      // Mogok dan lubang dibaca dari perubahan mode, karena koreksi server juga bisa mengubahnya.
      if (e !== "mogok" && e !== "lubang" && e !== "lepas") this.rideEvent(me, e);
    });
    this.noticeMode(me);
    // Server juga mengumumkannya, tetapi bunyi dan letupannya tidak perlu menunggu.
    s.items.forEach((i) => {
      if (!i.taken && canTake(predictor.body, me.pick, i) && this.layar.titipan.pop(i.id)) this.taken(me.id, i.kind);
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
    this.input.update();
    const s = this.state;
    const me = this.me;
    const self = me && this.riders.get(me.id);
    const elapsed = this.elapsed();
    const road = s && me && self && (s.phase === "countdown" || s.phase === "playing");
    if (road) this.drawRoad(s, me, self, elapsed, dt);
    else this.drawStage(s, me, elapsed, dt);
    if (s && me && self) {
      this.updateSound(s, me, self, elapsed, dt);
      if (s.phase !== "results") {
        this.ui.hud(hudModel({
          state: s, me, body: this.predictor.body, self, riders: this.riders, voice: this.sitting?.voice ?? null, muted: this.muted, link: this.link, elapsed,
          layar: this.layar, staged: !road
        }));
      }
    }
  }

  /** Layar depan dan hasil: kendaraan dan pengendaranya di depan jalan yang macet. */
  private drawStage(s: ArmadaView | null, me: PlayerView | null, elapsed: number, dt: number): void {
    const { stage, layar, calm } = this;
    if (me) stage.color(colorHex(me.color));
    if (me && s?.phase === "results") stage.vehicle({ type: me.pick, style: me.style });
    const act: StageAct = s?.phase !== "results" ? "naik" : this.won ? "senang" : "sedih";
    stage.aim(layar.kamera);
    layar.lukis({
      elapsed, waktu: this.time, dt, tenang: stillness.matches, truk: false, pengendara: [], saya: null,
      depan: (g, k) => stage.lukis(g, k, act, dt, calm)
    });
  }

  private drawRoad(s: ArmadaView, me: PlayerView, self: Rider, elapsed: number, dt: number): void {
    this.lag += dt;
    while (this.lag >= DT) {
      this.lag -= DT;
      this.step();
    }
    const { predictor, layar, time, cam } = this;
    predictor.fade(dt);
    const past = performance.now() + (this.clock || 0) - INTERP_MS;
    s.players.forEach((p) => {
      const r = this.riders.get(p.id);
      if (!r) return;
      const mine = p.id === me.id;
      if (mine) predictor.shown(this.lag / DT, r.at);
      else r.track.at(past, r.at);
      r.update(mine ? predictor.body : p, { fx: layar.efek, elapsed, time, dt });
    });
    const { at } = self;
    cam.update({ x: at.x, y: self.y, z: at.z, yaw: at.yaw, speed: at.speed, type: me.pick, hauled: predictor.body.haul > 0 }, elapsed, time, dt, this.calm);
    layar.lukis({
      elapsed, waktu: time, dt, tenang: stillness.matches, truk: true, pengendara: [...this.riders.values()], saya: at,
      items: s.items, debris: s.debris, hazards: s.hazards ?? undefined
    });
    this.honkTrucks(at, elapsed);
    this.turnPage(self, s);
  }

  /** Kartu babak saat pemain sendiri masuk bagian rute yang baru. */
  private turnPage(self: Rider, s: ArmadaView): void {
    if (!this.ready || s.phase !== "playing") return;
    const at = toRoute(self.at.x, self.at.z);
    const { id, name } = sectorAt(at.s);
    // Dari jalan kecil, kartunya menunggu sampai pemain kembali ke jalan besar yang disebutnya.
    if (id <= this.sector || ruasAt(at.s, at.d) > 0) return;
    this.sector = id;
    this.audio.play("sektor");
    this.ui.chapter(id, name);
  }

  // ---------- Suara ----------

  private updateSound(s: ArmadaView, me: PlayerView, self: Rider, elapsed: number, dt: number): void {
    const eye = this.layar.kamera;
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
      const where = toRoute(x, z);
      if (!mine) peers.push({ id: p.id, x, z, roofed: roofedAt(where.s, where.d), swimming: false });
      if (!riding || p.status === "putus") return;
      const { limit, fast } = VEHICLES[p.pick];
      const throttle = mine ? Math.max(0, this.gas) : clamp(Math.abs(speed) / fast, 0, 1);
      if (limit !== null) engines.push({ id: p.id, x, z, status: mode === "mogok" ? "mogok" : wet > COUGH_AT ? "batuk" : "hidup", throttle, big: p.pick === "suv" });
      if (mode === "mogok") steps.push({ id: p.id, x, z, speed: Math.abs(speed), depth: r.depth(elapsed) });
    });
    if (riding) s.hazards?.forEach((h) => swirls.push({ id: h.id, x: h.x, z: h.z }));
    this.hornIn -= dt;
    if (this.hornIn <= 0 && s.phase === "playing" && !this.ui.blocking) this.honkQueue(self.at);
    const flow = currentAt(here.s, here.d, elapsed);
    const roofed = riding && roofedAt(here.s, here.d);
    const { yaw } = this.cam;
    this.audio.update({
      x: eye.x, y: eye.y, z: eye.z, yaw, rain: this.layar.hujan, roofed: roofed ? 1 : 0, engines, swirls, steps, current: riding ? Math.hypot(flow.x, flow.z) : 0
    }, dt);
    const voice = this.sitting?.voice;
    if (!voice) return;
    voice.update({ x: self.at.x, z: self.at.z, yaw, roofed }, peers);
    this.audio.duck(peers.some((p) => voice.speaking(p.id)));
  }

  /** Truk dari depan memberi tahu sebelum ombaknya sampai. */
  private honkTrucks(at: { x: number; z: number }, elapsed: number): void {
    for (const t of trucksAt(elapsed)) {
      if (t.n <= this.honked || !t.onRoad || Math.hypot(t.x - at.x, t.z - at.z) > TRUCK_HORN) continue;
      this.honked = t.n;
      this.audio.play("klakson", { x: t.x, y: 1.4, z: t.z });
    }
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
  /** Bunyi di tempat pemain. */
  private sound(id: string, cue: Cue): Rider | undefined {
    const r = this.riders.get(id);
    this.audio.play(cue, r && { x: r.at.x, y: r.y, z: r.at.z });
    return r;
  }
  /** true kalau kejadian ini belum dirayakan barusan. */
  private once(key: string, seconds: number): boolean {
    if (this.time - (this.told.get(key) ?? -99) < seconds) return false;
    this.told.set(key, this.time);
    return true;
  }
  /** Mencatat kejadian untuk layar hasil. `what` menerima tempatnya, misalnya "di Underpass Mampang". */
  private note(kind: MomentKind, p: PlayerView, what: (place: string) => string): void {
    const at = this.riders.get(p.id)?.at ?? p;
    const here = toRoute(at.x, at.z);
    const s = clamp(here.s, 0, FINISH_S);
    this.journal.add({ atMs: Math.round(this.elapsed()), s, kind, playerId: p.id, name: p.name, text: what(placeAt(s, here.d)) });
  }

  /** Kejadian di satu kendaraan: dari tebakan untuk diri sendiri, dari server untuk yang lain. */
  private rideEvent(p: PlayerView, e: RideEvent): void {
    const r = this.riders.get(p.id);
    if (!r || !this.once(`${p.id}:${e}`, e === "ombak" ? WAVE_SECONDS : e === "mogok" || e === "lubang" || e === "lepas" ? AGAIN_SECONDS : 0.2)) return;
    const fx = this.layar.efek;
    const elapsed = this.elapsed();
    const { label, halfL } = VEHICLES[p.pick];
    const bump = (v: number): void => { if (this.isMe(p.id)) this.cam.bump(v); };
    switch (e) {
      case "mogok":
        this.sound(p.id, "mogok");
        if (!this.isMe(p.id)) this.ui.toast(`${label} ${p.name} mogok kemasukan air`);
        return this.note("mogok", p, (place) => `${p.name} mogok ${place}`);
      case "lubang":
        this.sound(p.id, "terperosok");
        r.splash(fx, p.pick, elapsed, 0.9);
        bump(0.16);
        this.ui.toast(this.isMe(p.id) ? "Kamu masuk lubang" : `${p.name} masuk lubang`);
        return this.note("lubang", p, (place) => `${label} ${p.name} masuk lubang ${place}`);
      case "lepas":
        this.sound(p.id, "bebas");
        return r.splash(fx, p.pick, elapsed, 0.7);
      case "tabrak":
        this.sound(p.id, "guncang");
        return bump(0.13);
      case "polisiTidur":
        this.sound(p.id, "guncang");
        return bump(0.06);
      case "sampah":
        this.sound(p.id, "guncang");
        return r.splash(fx, p.pick, elapsed, 0.4);
      case "ombak":
        this.sound(p.id, "ombak");
        for (const along of [-0.8, 0, 0.8]) r.splash(fx, p.pick, elapsed, 1, along * halfL);
        if (this.isMe(p.id)) this.ui.toast("Kena ombak truk");
        return bump(0.22);
      case "lolos":
        // Dirayakan lewat pesan "trick", karena poinnya dari server.
        return;
    }
  }

  /** Bunyi dan reaksi saat titipan terambil. */
  private taken(id: string, kind: ItemKind): void {
    const r = this.riders.get(id);
    const mine = this.isMe(id);
    // Ambilan sendiri tanpa posisi, supaya nada yang naik terdengar sama kerasnya.
    const at = r && !mine ? { x: r.at.x, y: r.y, z: r.at.z } : undefined;
    this.audio.play(kind === "nasi" ? "ambil" : kind === "kresek" || kind === "angkut" ? "kresek" : kind === "kucing" ? "meong" : "ambilBesar", at);
    if (kind === "kresek" && mine) this.predictor.body.shield = Math.max(this.predictor.body.shield, SHIELD.kresek);
    if (kind === "angkut" && mine) {
      board(this.predictor.body);
      this.ui.toast("Motormu naik gerobak. Rem kalau mau turun", "kabar");
    }
    if (!r || kind === "nasi" || kind === "kresek") return;
    r.happyFor = 2.5;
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
      if (!this.muted.has(e.id)) audio.say(e.index, (hash(e.id) & 1) as 0 | 1, r && { x: r.at.x, y: r.y, z: r.at.z });
      this.speak(e.id, PHRASES[e.index] ?? "", 3.5);
    });
    on("horn", (e) => { this.sound(e.id, "klakson"); });
    on("ride", (e) => {
      const p = player(e.id);
      // Ombak sendiri juga diterima dari server, karena tebakannya bisa meleset satu langkah.
      if (p && (!this.isMe(e.id) || e.kind === "ombak")) this.rideEvent(p, e.kind);
    });
    on("cranked", (e) => {
      const r = this.riders.get(e.id);
      if (r) r.jolt = 0.18;
      if (this.once(`starter:${e.id}`, CRANK_SOUND_SECONDS)) this.sound(e.id, "starterGagal");
    });
    on("started", (e) => {
      const p = player(e.id);
      const r = this.sound(e.id, "starter");
      if (r) r.happyFor = 3;
      const by = player(e.by);
      if (!p || !by || by.id === p.id) return;
      const helper = this.riders.get(by.id);
      if (helper) helper.happyFor = 3;
      ui.toast(`${by.name} menghidupkan ${VEHICLES[p.pick].label.toLowerCase()} ${p.name}`, "kabar");
      this.note("bantu", by, (place) => `${by.name} menolong ${p.name} yang mogok ${place}`);
    });
    on("trick", (e) => {
      const r = this.riders.get(e.id);
      if (r) r.happyFor = Math.max(r.happyFor, 1.2);
      if (!this.isMe(e.id)) return;
      audio.play("aksi");
      ui.scored(TRICKS[e.kind].label, e.points, e.combo);
    });
    on("taken", (e) => {
      // Nasi bungkus terlalu sering untuk diumumkan satu per satu. Angkanya tetap naik.
      if (this.isMe(e.id) && e.points > 0 && e.kind !== "nasi") ui.scored(ITEMS[e.kind].label, e.points, 1);
      if (this.layar.titipan.pop(e.itemId) || !this.isMe(e.id)) this.taken(e.id, e.kind);
      const p = player(e.id);
      if (e.kind !== "kucing" || !p) return;
      const cat = ITEMS.kucing.label.toLowerCase();
      ui.toast(`${p.name} menyelamatkan ${cat}`, "kabar");
      this.note("kucing", p, (place) => `${p.name} menyelamatkan ${cat} ${place}`);
    });
    on("arrived", (e) => {
      const p = player(e.id);
      const r = this.sound(e.id, "sampai");
      if (r) r.happyFor = 6;
      if (!p) return;
      ui.toast(`${p.name} tiba di ${RUTE.tujuan}`, "kabar");
      this.note("sampai", p, () => `${p.name} tiba di ${RUTE.tujuan}`);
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
