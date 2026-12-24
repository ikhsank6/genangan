import { holdContext, impulse, place } from "./audio.ts";
import type { AudioEngine, CreateVoice, Session, SettingsStore, Voice, VoicePeer } from "./contracts.ts";
import type { PlayerView } from "../shared/state.ts";

// Suara langsung antar browser. Server hanya meneruskan perkenalannya lewat "rtcSignal".

const CLEAR_RANGE = 6;
const QUIETEST = 0.05;
const CONNECT_MS = 12_000;
const NOTICE_GAP_MS = 60_000;
/** Server memutus klien di atas 60 pesan per detik, dan input sudah memakai 30. */
const SEND_GAP_MS = 100;
const ICE_BATCH_MS = 150;
const MAX_DATA = 12_000;
const SPEAK_ON = 0.015;
const SPEAK_OFF = 0.008;
const SPEAK_HOLD_MS = 250;

const newId = (): string => Math.random().toString(36).slice(2, 12);
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// ---------- Pesan perkenalan ----------

interface Candidate { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null; usernameFragment?: string }
type Signal =
  /** "Suara saya siap." n berubah tiap kali halaman dimuat, jadi sambungan lama bisa dikenali. */
  | { t: "halo"; n: string }
  /** s = sambungan pengirim, r = sambungan penerima yang dijawab. */
  | { t: "sdp"; s: string; r: string; d: { type: "offer" | "answer"; sdp: string } }
  | { t: "ice"; s: string; c: Candidate[] }
  | { t: "bye" };

const isId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{0,16}$/.test(v);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Isi dari pemain lain tidak dipercaya: bentuk, ukuran, dan jenis medianya diperiksa. */
export function parseSignal(data: unknown): Signal | null {
  if (typeof data !== "string" || data.length > MAX_DATA) return null;
  let m: unknown;
  try { m = JSON.parse(data); } catch { return null; }
  if (!isObject(m)) return null;
  if (m.t === "bye") return { t: "bye" };
  if (m.t === "halo") return isId(m.n) && m.n ? { t: "halo", n: m.n } : null;
  if (!isId(m.s) || !m.s) return null;
  if (m.t === "sdp") {
    const d = m.d;
    if (!isId(m.r) || !isObject(d) || (d.type !== "offer" && d.type !== "answer") || typeof d.sdp !== "string") return null;
    const media = d.sdp.match(/^m=.*$/gm) ?? [];
    if (!d.sdp.startsWith("v=0") || media.length < 1 || media.length > 4 || media.some((l) => !l.startsWith("m=audio "))) return null;
    return { t: "sdp", s: m.s, r: m.r, d: { type: d.type, sdp: d.sdp } };
  }
  if (m.t === "ice") {
    if (!Array.isArray(m.c) || m.c.length > 20) return null;
    const c: Candidate[] = [];
    for (const v of m.c as unknown[]) {
      if (!isObject(v) || typeof v.candidate !== "string" || v.candidate.length > 600) return null;
      const mid = v.sdpMid ?? null;
      const line = v.sdpMLineIndex ?? null;
      const frag = v.usernameFragment ?? undefined;
      if (mid !== null && (typeof mid !== "string" || mid.length > 16)) return null;
      if (line !== null && (typeof line !== "number" || !Number.isInteger(line) || line < 0 || line > 8)) return null;
      if (frag !== undefined && (typeof frag !== "string" || frag.length > 256)) return null;
      c.push({ candidate: v.candidate, sdpMid: mid, sdpMLineIndex: line, ...(frag === undefined ? {} : { usernameFragment: frag }) });
    }
    return { t: "ice", s: m.s, c };
  }
  return null;
}

// ---------- Pengukur suara ----------

class Meter {
  private readonly data: Float32Array<ArrayBuffer>;
  private until = 0;
  private on = false;
  constructor(readonly node: AnalyserNode) {
    node.fftSize = 1024;
    this.data = new Float32Array(node.fftSize);
  }
  sample(now: number): void {
    this.node.getFloatTimeDomainData(this.data);
    let sum = 0;
    for (const v of this.data) sum += v * v;
    const rms = Math.sqrt(sum / this.data.length);
    // Dua ambang dan jeda tahan supaya tandanya tidak berkedip di sela suku kata.
    if (rms > (this.on ? SPEAK_OFF : SPEAK_ON)) this.until = now + SPEAK_HOLD_MS;
    this.on = now < this.until;
  }
  get speaking(): boolean { return this.on; }
}

interface Chain { element: HTMLAudioElement; source: MediaStreamAudioSourceNode; meter: Meter; tone: BiquadFilterNode; gain: GainNode; pan: PannerNode; echo: GainNode }

interface Peer {
  id: string;
  pc: RTCPeerConnection;
  /** Nomor sambungan ini dan sambungan lawannya. */
  self: string;
  other: string;
  offering: boolean;
  ignoring: boolean;
  sender: RTCRtpSender | null;
  stream: MediaStream | null;
  chain: Chain | null;
  tries: number;
  joined: boolean;
  deadline: ReturnType<typeof setTimeout> | undefined;
  ice: Candidate[];
  iceTimer: ReturnType<typeof setTimeout> | undefined;
}

class MeshVoice implements Voice {
  private readonly session: Session;
  private readonly audio: AudioEngine;
  private readonly settings: SettingsStore;
  private readonly onNotice: (text: string) => void;
  private readonly nonce = newId();
  private readonly nonces = new Map<string, string>();
  private readonly peers = new Map<string, Peer>();
  private readonly tasks = new Map<string, Promise<void>>();
  private readonly muted = new Set<string>();
  /** Pemain yang gagal disambungkan, dicoba lagi saat ada kabar baru dari mereka. */
  private readonly lost = new Set<string>();
  private readonly noticed = new Map<string, number>();
  private readonly offs: (() => void)[] = [];
  private outbox: { to: string; data: string }[] = [];
  private pump: ReturnType<typeof setTimeout> | undefined;
  private ice: RTCIceServer[] | null = null;
  private fallback: ReturnType<typeof setTimeout> | undefined;
  private greeted = false;
  private linked = true;
  private closed = false;

  private stream: MediaStream | null = null;
  private mic: "belum" | "minta" | "ada" | "ditolak" | "tidak-ada" = "belum";
  private open = false;
  private ownMeter: Meter | null = null;
  private ownSource: MediaStreamAudioSourceNode | null = null;

  private out: GainNode | null = null;
  private room: ConvolverNode | null = null;
  private release: (() => void) | null = null;
  private readonly ticker: ReturnType<typeof setInterval>;
  private lastUpdate = 0;

  constructor(session: Session, audio: AudioEngine, settings: SettingsStore, onNotice: (text: string) => void) {
    this.session = session;
    this.audio = audio;
    this.settings = settings;
    this.onNotice = onNotice;
    let mode = settings.get().voiceMode;
    this.offs.push(
      session.on("rtcConfig", (e) => this.configure(e.iceServers)),
      session.on("rtcSignal", (e) => this.receive(e.from, e.data)),
      session.on("playerLeft", (e) => this.forget(e.id)),
      session.on("playerReconnected", (e) => { this.lost.delete(e.id); this.recover(e.id); }),
      session.onPatch(() => this.reconcile()),
      session.onLink((link) => {
        this.linked = link === "tersambung";
        if (!this.linked) return;
        this.lost.clear();
        this.flush();
        for (const id of [...this.peers.keys()]) this.recover(id);
      }),
      session.onLeave(() => this.close()),
      settings.subscribe((s) => {
        this.out?.gain.setTargetAtTime(clamp(s.voiceVolume, 0, 1), this.audio.context!.currentTime, 0.05);
        // Pindah ke tekan-untuk-bicara tidak boleh meninggalkan mikrofon menyala.
        if (s.voiceMode !== mode && s.voiceMode === "tekan") this.setOpen(false);
        mode = s.voiceMode;
      })
    );
    // Lepas tombol tidak terkirim jika jendela kehilangan fokus. Mikrofon ditutup sendiri.
    const blur = (): void => { if (this.settings.get().voiceMode === "tekan") this.setOpen(false); };
    window.addEventListener("blur", blur);
    this.offs.push(() => window.removeEventListener("blur", blur));
    this.ticker = setInterval(() => this.tick(), 50);
    this.reconcile();
  }

  // ---------- Mikrofon ----------

  get status(): Voice["status"] {
    if (!this.session.state.isPrivate || !canCapture() || this.mic === "tidak-ada") return "tidak-ada";
    if (this.mic === "ditolak") return "gagal";
    if (this.mic !== "ada") return "mati";
    return this.open ? "bicara" : "siap";
  }

  /** Menyalakan atau mematikan mikrofon. Pemanggil yang menerjemahkan tahan atau sakelar menurut setelan. */
  talk(on: boolean): void {
    if (this.closed) return;
    if (!on) return this.setOpen(false);
    if (!this.session.state.isPrivate) return this.notice("publik", "Obrolan suara hanya ada di ruang privat.");
    if (!canCapture()) return this.notice("https", "Mikrofon butuh alamat HTTPS. Obrolan teks dan roda perintah tetap bisa dipakai.");
    this.audio.unlock();
    this.setOpen(true);
    if (!this.stream) void this.capture();
    if (this.lost.size > 0 && this.due("ulang")) {
      this.lost.clear();
      this.reconcile();
    }
  }

  private setOpen(on: boolean): void {
    this.open = on;
    for (const t of this.stream?.getAudioTracks() ?? []) t.enabled = on;
  }

  private async capture(): Promise<void> {
    if (this.mic === "minta") return;
    this.mic = "minta";
    const asked = performance.now();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
      });
      if (this.closed) return stopAll(stream);
      this.stream = stream;
      this.mic = "ada";
      this.setOpen(this.open);
      stream.getAudioTracks()[0].addEventListener("ended", () => this.micLost());
      // Tekanan pertama habis untuk menjawab izin, jadi pemain perlu tahu kapan bisa mulai.
      if (!this.open && performance.now() - asked > 600) this.notice("siap", "Mikrofon siap. Tahan tombol bicara, lalu ngomong.");
      for (const p of this.peers.values()) this.attach(p);
      this.reconcile();
    } catch (e) {
      this.open = false;
      const name = e instanceof DOMException ? e.name : "";
      this.mic = name === "NotFoundError" ? "tidak-ada" : "ditolak";
      if (name === "NotFoundError") this.notice("mik", "Mikrofon tidak ditemukan. Obrolan teks dan roda perintah tetap bisa dipakai.");
      else if (name === "NotAllowedError" || name === "SecurityError") this.notice("mik", "Izin mikrofon ditolak. Buka izin situs di browser, lalu tekan tombol bicara lagi.");
      else this.notice("mik", "Mikrofon tidak bisa dibuka. Tutup aplikasi lain yang memakainya, lalu tekan tombol bicara lagi.");
    }
  }

  private micLost(): void {
    if (this.closed) return;
    this.dropMic();
    this.mic = "belum";
    this.notice("mik", "Mikrofon terputus. Tekan tombol bicara untuk menyambungkannya lagi.");
  }
  private dropMic(): void {
    this.open = false;
    if (this.stream) stopAll(this.stream);
    this.stream = null;
    this.ownSource?.disconnect();
    this.ownSource = null;
    this.ownMeter = null;
    for (const p of this.peers.values()) void p.sender?.replaceTrack(null).catch(() => undefined);
  }

  // ---------- Sambungan ----------

  private configure(servers: RTCIceServer[]): void {
    this.ice = servers;
    for (const p of this.peers.values()) {
      try { p.pc.setConfiguration({ iceServers: servers }); } catch { /* sambungan lama tetap memakai server lamanya */ }
    }
    this.reconcile();
  }

  private player(id: string): PlayerView | undefined {
    return id === this.session.id ? undefined : this.session.state.players.get(id);
  }
  private ready(id: string): boolean {
    const p = this.player(id);
    return p !== undefined && (p.status === "lobi" || p.status === "main");
  }

  /** Menyamakan sambungan dengan daftar pemain. Dipanggil tiap patch, jadi harus murah. */
  private reconcile(): void {
    if (this.closed || !this.session.state.isPrivate) return;
    const own = this.session.state.players.get(this.session.id);
    // rtcConfig bisa sudah lewat sebelum modul ini dibuat. Tanpa TURN pun sambungan masih mungkin.
    if (!this.ice && own && own.status !== "memuat") this.fallback ??= setTimeout(() => { if (!this.ice) this.configure([]); }, 3000);
    for (const id of [...this.peers.keys()]) if (!this.player(id)) this.forget(id);
    if (!this.greeted && this.ice) {
      this.greeted = true;
      this.session.state.players.forEach((_p, id) => { if (this.player(id)) this.send(id, { t: "halo", n: this.nonce }); });
    }
    // Hanya pemilik mikrofon yang memulai. Yang diam tidak membagikan alamat jaringannya tanpa alasan.
    if (!this.stream || !this.ice) return;
    this.session.state.players.forEach((_p, id) => {
      if (!this.peers.has(id) && !this.lost.has(id) && this.ready(id)) this.connect(id);
    });
  }

  private connect(id: string): Peer {
    const pc = new RTCPeerConnection({ iceServers: this.ice ?? [] });
    const p: Peer = {
      id, pc, self: newId(), other: "", offering: false, ignoring: false, sender: null, stream: null, chain: null,
      tries: 0, joined: false, deadline: undefined, ice: [], iceTimer: undefined
    };
    this.peers.set(id, p);
    pc.onnegotiationneeded = () => void this.offer(p);
    pc.onicecandidate = (e) => {
      if (!e.candidate?.candidate) return;
      const { candidate, sdpMid, sdpMLineIndex, usernameFragment } = e.candidate;
      p.ice.push({ candidate, sdpMid, sdpMLineIndex, ...(usernameFragment ? { usernameFragment } : {}) });
      p.iceTimer ??= setTimeout(() => {
        p.iceTimer = undefined;
        while (p.ice.length > 0) this.send(id, { t: "ice", s: p.self, c: p.ice.splice(0, 20) });
      }, ICE_BATCH_MS);
    };
    pc.ontrack = (e) => {
      if (e.track.kind !== "audio") return;
      this.unwire(p);
      p.stream = new MediaStream([e.track]);
      this.wire(p);
    };
    pc.onconnectionstatechange = () => {
      if (this.peers.get(id) !== p) return;
      if (pc.connectionState === "connected") {
        clearTimeout(p.deadline);
        p.deadline = undefined;
        p.joined = true;
        p.tries = 0;
        this.lost.delete(id);
        void this.limitRate(p);
      } else if (pc.connectionState === "failed") this.failed(p);
    };
    this.attach(p);
    this.arm(p);
    return p;
  }

  private attach(p: Peer): void {
    const track = this.stream?.getAudioTracks()[0];
    if (!track) return;
    if (p.sender) void p.sender.replaceTrack(track).catch(() => undefined);
    else p.sender = p.pc.addTrack(track, this.stream!);
  }

  private async limitRate(p: Peer): Promise<void> {
    if (!p.sender) return;
    const params = p.sender.getParameters();
    if (!params.encodings?.length) return;
    params.encodings[0].maxBitrate = 32_000;
    await p.sender.setParameters(params).catch(() => undefined);
  }

  /** Batas waktu tersambung. Yang mengalah menunggu sedikit lebih lama supaya tidak bertabrakan. */
  private arm(p: Peer): void {
    clearTimeout(p.deadline);
    p.deadline = setTimeout(() => {
      if (this.peers.get(p.id) === p && p.pc.connectionState !== "connected") this.failed(p);
    }, CONNECT_MS + (this.polite(p.id) ? 2500 : 0));
  }
  private polite(id: string): boolean {
    return this.session.id > id;
  }

  private failed(p: Peer): void {
    // Lawan atau server sedang terputus: tunggu kabarnya, jangan dihitung gagal.
    if (!this.linked || !this.ready(p.id)) return;
    if (p.tries === 0) {
      if (p.joined) {
        p.tries = 1;
        p.pc.restartIce();
        this.arm(p);
      } else if (p.sender) {
        this.drop(p);
        this.connect(p.id).tries = 1;
      } else {
        p.tries = 1;
        this.arm(p);
      }
      return;
    }
    const name = this.player(p.id)?.name ?? "teman";
    this.drop(p);
    this.lost.add(p.id);
    this.notice(`putus:${p.id}`, `Suara dengan ${name} tidak tersambung. Obrolan teks dan roda perintah tetap bisa dipakai.`);
  }

  /** Setelah salah satu pihak menyambung ulang ke server. */
  private recover(id: string): void {
    const p = this.peers.get(id);
    if (!p) return this.reconcile();
    if (p.pc.connectionState === "connected") return;
    p.tries = 0;
    if (p.joined) p.pc.restartIce();
    this.arm(p);
  }

  private drop(p: Peer): void {
    clearTimeout(p.deadline);
    clearTimeout(p.iceTimer);
    this.unwire(p);
    p.pc.onnegotiationneeded = p.pc.onicecandidate = p.pc.ontrack = p.pc.onconnectionstatechange = null;
    p.pc.close();
    if (this.peers.get(p.id) === p) this.peers.delete(p.id);
    if (this.peers.size === 0) this.letGo();
  }
  private forget(id: string): void {
    const p = this.peers.get(id);
    if (p) this.drop(p);
    this.nonces.delete(id);
    this.lost.delete(id);
    this.outbox = this.outbox.filter((m) => m.to !== id);
  }

  // ---------- Perkenalan ----------

  private async offer(p: Peer): Promise<void> {
    try {
      p.offering = true;
      await p.pc.setLocalDescription();
      this.describe(p);
    } catch { /* sambungan ditutup di tengah jalan */ } finally {
      p.offering = false;
    }
  }
  private describe(p: Peer): void {
    const d = p.pc.localDescription;
    if (!d || this.peers.get(p.id) !== p || (d.type !== "offer" && d.type !== "answer")) return;
    this.send(p.id, { t: "sdp", s: p.self, r: p.other, d: { type: d.type, sdp: d.sdp } });
  }

  private send(to: string, signal: Signal): void {
    const data = JSON.stringify(signal);
    if (data.length > MAX_DATA) return;
    this.outbox.push({ to, data });
    this.flush();
  }
  private flush(): void {
    if (this.pump !== undefined || !this.linked || this.closed) return;
    const next = this.outbox.shift();
    if (!next) return;
    this.session.send("rtcSignal", next);
    this.pump = setTimeout(() => { this.pump = undefined; this.flush(); }, SEND_GAP_MS);
  }

  /** Pesan dari satu pemain diproses berurutan, karena langkah WebRTC tidak boleh saling mendahului. */
  private receive(from: string, data: string): void {
    if (this.closed || !this.session.state.isPrivate || !this.player(from)) return;
    const signal = parseSignal(data);
    if (!signal) return;
    const run = (this.tasks.get(from) ?? Promise.resolve()).then(() => this.handle(from, signal)).catch(() => undefined);
    this.tasks.set(from, run);
    void run.then(() => { if (this.tasks.get(from) === run) this.tasks.delete(from); });
  }

  private async handle(id: string, m: Signal): Promise<void> {
    if (this.closed || !this.player(id)) return;
    let p = this.peers.get(id);
    if (m.t === "bye") {
      if (p) this.drop(p);
      return;
    }
    if (m.t === "halo") {
      if (this.nonces.get(id) === m.n) return;
      this.nonces.set(id, m.n);
      this.lost.delete(id);
      // Halaman lawan baru dimuat, jadi sambungan ke halaman lamanya tidak berguna lagi.
      if (p) this.drop(p);
      if (this.stream && this.ice) this.connect(id);
      return;
    }
    if (m.t === "ice") {
      if (!p || p.other !== m.s) return;
      for (const c of m.c) {
        try { await p.pc.addIceCandidate(c); } catch { /* kandidat dari tawaran yang diabaikan, atau rusak */ }
      }
      return;
    }
    if (m.d.type === "answer") {
      if (!p || m.r !== p.self || p.pc.signalingState !== "have-local-offer") return;
      p.other = m.s;
      await p.pc.setRemoteDescription(m.d);
      return;
    }
    // Tawaran dari sambungan yang berbeda berarti lawan memulai dari awal.
    if (p && p.other && p.other !== m.s) {
      const tries = p.tries;
      this.drop(p);
      p = undefined;
      if (tries) (p = this.connect(id)).tries = tries;
    }
    p ??= this.connect(id);
    const collision = p.offering || p.pc.signalingState !== "stable";
    p.ignoring = collision && !this.polite(id);
    if (p.ignoring) return;
    p.other = m.s;
    this.lost.delete(id);
    await p.pc.setRemoteDescription(m.d);
    await p.pc.setLocalDescription();
    this.describe(p);
  }

  // ---------- Suara yang diterima ----------

  private wire(p: Peer): void {
    const ctx = this.audio.context;
    if (!ctx || !p.stream || p.chain) return;
    this.release ??= holdContext(ctx);
    if (!this.out) {
      this.out = ctx.createGain();
      this.out.gain.value = clamp(this.settings.get().voiceVolume, 0, 1);
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 10;
      this.out.connect(limiter).connect(ctx.destination);
      this.room = ctx.createConvolver();
      this.room.buffer = impulse(ctx, 1.6);
      this.room.connect(this.out);
    }
    // Chrome baru mengalirkan suara jarak jauh ke WebAudio jika ada elemen audio yang memutarnya.
    const element = new Audio();
    element.muted = true;
    element.srcObject = p.stream;
    void element.play().catch(() => undefined);
    const source = ctx.createMediaStreamSource(p.stream);
    const meter = new Meter(ctx.createAnalyser());
    const tone = ctx.createBiquadFilter();
    tone.frequency.value = 12_000;
    const gain = ctx.createGain();
    gain.gain.value = this.muted.has(p.id) ? 0 : 1;
    // Jarak dihitung sendiri di update(). Panner hanya memberi arah.
    const pan = ctx.createPanner();
    pan.panningModel = "HRTF";
    pan.rolloffFactor = 0;
    const echo = ctx.createGain();
    echo.gain.value = 0;
    source.connect(meter.node);
    source.connect(tone).connect(gain).connect(pan).connect(this.out);
    gain.connect(echo).connect(this.room!);
    p.chain = { element, source, meter, tone, gain, pan, echo };
  }
  private unwire(p: Peer): void {
    const c = p.chain;
    if (!c) return;
    p.chain = null;
    c.element.pause();
    c.element.srcObject = null;
    for (const n of [c.source, c.meter.node, c.tone, c.gain, c.pan, c.echo]) n.disconnect();
  }
  private letGo(): void {
    this.release?.();
    this.release = null;
  }

  update(me: { x: number; z: number; yaw: number; roofed: boolean }, peers: readonly VoicePeer[]): void {
    this.lastUpdate = performance.now();
    const ctx = this.audio.context;
    if (!ctx) return;
    for (const p of this.peers.values()) {
      if (!p.chain) continue;
      const at = peers.find((v) => v.id === p.id);
      if (at) this.shape(p, ctx, me, at);
      else this.flat(p, ctx, me);
    }
  }
  private shape(p: Peer, ctx: AudioContext, me: { x: number; z: number; roofed: boolean }, at: VoicePeer): void {
    const c = p.chain!;
    const t = ctx.currentTime;
    const d = Math.hypot(at.x - me.x, at.z - me.z);
    const far = clamp((d - CLEAR_RANGE) / (35 - CLEAR_RANGE), 0, 1);
    let loud = d <= CLEAR_RANGE ? 1 : Math.max(QUIETEST, (CLEAR_RANGE / d) ** 1.2);
    // Turun secara perbandingan, karena telinga mendengar frekuensi dalam oktaf.
    let tone = 12_000 * (1200 / 12_000) ** far;
    if (d > 35) tone = Math.max(800, 1200 - (d - 35) * 12);
    if (at.swimming) { tone = Math.min(tone, 420); loud *= 0.8; }
    else if (at.roofed !== me.roofed) tone = Math.min(tone, 2200);
    c.gain.gain.setTargetAtTime(this.muted.has(p.id) ? 0 : loud, t, 0.08);
    c.tone.frequency.setTargetAtTime(tone, t, 0.08);
    c.echo.gain.setTargetAtTime(at.roofed ? (me.roofed ? 0.5 : 0.75) : me.roofed ? 0.3 : 0, t, 0.15);
    // Terlalu dekat dengan telinga membuat arahnya melompat-lompat.
    if (d > 0.6) place(c.pan, at.x, 1.5, at.z, t);
  }
  /** Di lobi tidak ada jarak: semua terdengar jelas dari depan. */
  private flat(p: Peer, ctx: AudioContext, me: { x: number; z: number } | null): void {
    const c = p.chain!;
    const t = ctx.currentTime;
    c.gain.gain.setTargetAtTime(this.muted.has(p.id) ? 0 : 1, t, 0.08);
    c.tone.frequency.setTargetAtTime(12_000, t, 0.08);
    c.echo.gain.setTargetAtTime(0, t, 0.08);
    if (me) place(c.pan, me.x, 1.5, me.z, t);
  }

  private tick(): void {
    const ctx = this.audio.context;
    if (!ctx || (this.peers.size === 0 && !this.stream)) return;
    const now = performance.now();
    if (this.stream && !this.ownMeter) {
      this.ownMeter = new Meter(ctx.createAnalyser());
      // Firefox menolak mikrofon yang laju cupliknya beda dari keluaran. Hanya tanda bicara sendiri yang hilang.
      try {
        this.ownSource = ctx.createMediaStreamSource(this.stream);
        this.ownSource.connect(this.ownMeter.node);
      } catch { this.ownSource = null; }
    }
    if (this.open) this.ownMeter?.sample(now);
    const idle = now - this.lastUpdate > 1000;
    for (const p of this.peers.values()) {
      if (p.stream && !p.chain) this.wire(p);
      p.chain?.meter.sample(now);
      if (idle && p.chain) this.flat(p, ctx, null);
    }
  }

  speaking(id: string): boolean {
    if (id === this.session.id) return this.open && (this.ownMeter?.speaking ?? false);
    return !this.muted.has(id) && (this.peers.get(id)?.chain?.meter.speaking ?? false);
  }

  mute(id: string, muted: boolean): void {
    if (muted) this.muted.add(id);
    else this.muted.delete(id);
    const c = this.peers.get(id)?.chain;
    if (c && muted) c.gain.gain.setTargetAtTime(0, this.audio.context!.currentTime, 0.02);
  }

  // ---------- Lain-lain ----------

  private due(key: string): boolean {
    const now = performance.now();
    if (now - (this.noticed.get(key) ?? -NOTICE_GAP_MS) < NOTICE_GAP_MS) return false;
    this.noticed.set(key, now);
    return true;
  }
  private notice(key: string, text: string): void {
    // Penolakan mikrofon selalu dijawab, karena pemain baru saja menekan tombolnya.
    if (key === "mik" || this.due(key)) this.onNotice(text);
  }

  /** Untuk halaman uji. */
  get links(): Record<string, string> {
    return Object.fromEntries([...this.peers].map(([id, p]) => [id, p.pc.connectionState]));
  }

  close(): void {
    if (this.closed) return;
    if (this.linked) for (const id of this.peers.keys()) this.session.send("rtcSignal", { to: id, data: JSON.stringify({ t: "bye" }) });
    this.closed = true;
    clearInterval(this.ticker);
    clearTimeout(this.pump);
    clearTimeout(this.fallback);
    for (const off of this.offs) off();
    for (const p of [...this.peers.values()]) this.drop(p);
    this.dropMic();
    this.letGo();
    this.out?.disconnect();
    this.room?.disconnect();
  }
}

function canCapture(): boolean {
  // mediaDevices tidak ada di alamat http selain localhost.
  return typeof RTCPeerConnection !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia as unknown);
}
function stopAll(stream: MediaStream): void {
  for (const t of stream.getTracks()) t.stop();
}

export const createVoice: CreateVoice = (session, audio, settings, onNotice) => new MeshVoice(session, audio, settings, onNotice);
