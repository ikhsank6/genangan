import type { AudioEngine, AudioFrame, Cue, CreateAudio, SettingsStore } from "./contracts.ts";

// Suara rekaman ada di ./sounds. Setiap suara juga punya sintesis dari osilator dan derau, yang dipakai
// selama rekamannya belum selesai diunduh atau gagal dimuat.

const SOUNDS = new Map(Object.entries(import.meta.glob<string>("./sounds/*.mp3", { eager: true, query: "?url", import: "default" }))
  .map(([path, url]) => [path.slice("./sounds/".length, -".mp3".length), url]));
/** Yang langsung terdengar begitu permainan dimulai diunduh lebih dulu. */
const FIRST = ["hujan", "motor", "mobil", "langkah", "pusaran", "arus"];

const MAX_ENGINES = 4;
const MAX_SWIRLS = 4;
const MAX_WALKERS = 4;
const MAX_CUES = 14;
const SWIRL_RANGE = 14;
/** Ucapan tetap mendapat tempat walau isyarat lain sedang penuh. */
const MAX_WITH_SPEECH = MAX_CUES + 4;
/** Jeda memperbarui parameter. Tiap frame terlalu rapat untuk antrean otomasi. */
const PARAM_STEP = 1 / 30;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// ---------- Bahan dasar ----------

type NoiseKind = "putih" | "merah";
const noiseCache = new WeakMap<BaseAudioContext, Record<NoiseKind, AudioBuffer>>();

function noiseOf(ctx: BaseAudioContext, kind: NoiseKind): AudioBuffer {
  let set = noiseCache.get(ctx);
  if (!set) {
    const n = Math.floor(ctx.sampleRate * 2.5);
    const white = ctx.createBuffer(1, n, ctx.sampleRate);
    const brown = ctx.createBuffer(1, n, ctx.sampleRate);
    const w = white.getChannelData(0);
    const b = brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      w[i] = Math.random() * 2 - 1;
      last = (last + 0.02 * w[i]) / 1.02;
      b[i] = last * 3.2;
    }
    // Ujung dan awal disatukan supaya pengulangannya tidak berbunyi klik.
    const seam = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < seam; i++) {
      const t = i / seam;
      b[n - seam + i] = b[n - seam + i] * (1 - t) + b[0] * t;
    }
    set = { putih: white, merah: brown };
    noiseCache.set(ctx, set);
  }
  return set[kind];
}

/** Gema ruangan beton. Dipakai underpass dan suara teman. */
export function impulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const out = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = out.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      low += ((Math.random() * 2 - 1) - low) * (0.75 - 0.55 * t);
      d[i] = low * (1 - t) ** 2.6;
    }
    // Pantulan awal dari dinding kiri dan kanan.
    for (const ms of c === 0 ? [23, 47, 79] : [31, 58, 91]) d[Math.floor((ms / 1000) * ctx.sampleRate)] += 0.6 - ms / 220;
  }
  return out;
}

/** Ikut memutar gelombang pendek ke dalam larik, untuk pola yang diulang. */
function stamp(d: Float32Array, at: number, length: number, f: (t: number, i: number) => number): void {
  for (let i = 0; i < length; i++) d[(at + i) % d.length] += f(i / length, i);
}

/** Satu putaran ledakan silinder. Laju putarnya mengatur putaran mesin. */
function engineLoop(ctx: BaseAudioContext, big: boolean): AudioBuffer {
  const rate = ctx.sampleRate;
  const fires = big ? 28 : 15;
  const b = ctx.createBuffer(1, rate, rate);
  const d = b.getChannelData(0);
  for (let k = 0; k < fires; k++) {
    const at = Math.floor(((k + (Math.random() - 0.5) * (big ? 0.05 : 0.09)) / fires + 1) * rate) % rate;
    const loud = 0.82 + Math.random() * 0.18;
    const f = big ? 62 : 104;
    let low = 0;
    stamp(d, at, Math.floor(rate * (big ? 0.075 : 0.055)), (t, i) => {
      low += ((Math.random() * 2 - 1) - low) * (big ? 0.12 : 0.3);
      const env = Math.min(1, i / (rate * 0.0012)) * Math.exp(-t * 5.5);
      return loud * env * (Math.sin((i / rate) * Math.PI * 2 * f * (1 - t * 0.25)) * 0.8 + low * (big ? 0.5 : 0.8));
    });
  }
  return normalize(b, 0.9);
}

/** Pusaran air: gelembung yang naik nadanya di atas desis berputar. */
function gurgleLoop(ctx: BaseAudioContext): AudioBuffer {
  const rate = ctx.sampleRate;
  const n = rate * 3;
  const b = ctx.createBuffer(1, n, rate);
  const d = b.getChannelData(0);
  let low = 0;
  for (let i = 0; i < n; i++) {
    low += ((Math.random() * 2 - 1) - low) * 0.09;
    d[i] = low * (0.35 + 0.35 * Math.sin((i / n) * Math.PI * 2 * 7) ** 2);
  }
  for (let k = 0; k < 26; k++) {
    const f0 = 240 + Math.random() * 380;
    const up = 1.5 + Math.random();
    let phase = 0;
    stamp(d, Math.floor(Math.random() * n), Math.floor(rate * (0.05 + Math.random() * 0.09)), (t) => {
      phase += (Math.PI * 2 * f0 * (1 + (up - 1) * t)) / rate;
      return Math.sin(phase) * Math.sin(t * Math.PI) ** 1.5 * 0.7;
    });
  }
  return normalize(b, 0.9);
}

/** Tetes dekat yang jatuh satu per satu, melapisi derau hujan. */
function patterLoop(ctx: BaseAudioContext): AudioBuffer {
  const rate = ctx.sampleRate;
  const n = rate * 3;
  const b = ctx.createBuffer(1, n, rate);
  const d = b.getChannelData(0);
  for (let k = 0; k < 420; k++) {
    const f = 1300 + Math.random() * 3600;
    const loud = 0.15 + Math.random() ** 3;
    stamp(d, Math.floor(Math.random() * n), Math.floor(rate * 0.012), (t, i) => loud * Math.exp(-t * 7) * Math.sin((i / rate) * Math.PI * 2 * f));
  }
  return normalize(b, 0.8);
}

function normalize(b: AudioBuffer, peak: number): AudioBuffer {
  let max = 0;
  for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) max = Math.max(max, Math.abs(v));
  if (max < 1e-6) return b;
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= peak / max;
  }
  return b;
}

// ---------- Mengolah rekaman ----------

const rmsOf = (d: Float32Array): number => Math.sqrt(d.reduce((a, v) => a + v * v, 0) / Math.max(1, d.length));

/** Menyalin potongan rekaman satu kanal, dengan ujung yang dihaluskan. */
function cut(ctx: BaseAudioContext, src: Float32Array, from: number, to: number, rate: number, fadeOut = 0.02): AudioBuffer {
  const a = Math.max(0, Math.floor(from));
  const n = Math.max(1, Math.min(src.length, Math.floor(to)) - a);
  const b = ctx.createBuffer(1, n, rate);
  const d = b.getChannelData(0);
  d.set(src.subarray(a, a + n));
  const up = Math.min(n, Math.floor(rate * 0.003));
  const down = Math.min(n, Math.floor(rate * fadeOut));
  for (let i = 0; i < up; i++) d[i] *= i / up;
  for (let i = 0; i < down; i++) d[n - 1 - i] *= i / down;
  return b;
}

/** Puncak tiap 10 ms. */
function envelope(d: Float32Array, rate: number): { env: Float32Array; hop: number; max: number } {
  const hop = Math.floor(rate / 100);
  const env = new Float32Array(Math.ceil(d.length / hop));
  let max = 0;
  for (let i = 0; i < d.length; i++) {
    const k = Math.floor(i / hop);
    env[k] = Math.max(env[k], Math.abs(d[i]));
    max = Math.max(max, env[k]);
  }
  return { env, hop, max };
}

/** Membuang hening di awal dan akhir. MP3 selalu menyisakan sedikit, dan itu terdengar sebagai jeda. */
function trim(ctx: BaseAudioContext, b: AudioBuffer): AudioBuffer {
  const d = b.getChannelData(0);
  const { env, hop, max } = envelope(d, b.sampleRate);
  const first = Math.max(0, env.findIndex((v) => v > max * 0.05));
  let last = env.length - 1;
  while (last > first && env[last] <= max * 0.012) last--;
  return cut(ctx, d, first * hop - b.sampleRate * 0.004, (last + 2) * hop, b.sampleRate);
}

/** Membuat rekaman bisa diulang: ekornya dilebur ke awalnya, di titik yang gelombangnya paling cocok. */
function seamless(ctx: BaseAudioContext, raw: AudioBuffer, fadeSec: number, rms: number): AudioBuffer {
  const rate = raw.sampleRate;
  const b = trim(ctx, raw);
  // Ujung yang sudah dihaluskan oleh cut() ikut dibuang.
  const all = b.getChannelData(0);
  const d = all.subarray(Math.floor(rate * 0.004), all.length - Math.floor(rate * 0.022));
  const fade = Math.floor(rate * fadeSec);
  const reach = Math.floor(rate * 0.075);
  let best = 0;
  let score = -Infinity;
  for (let lag = 0; lag < reach; lag += 4) {
    const at = d.length - fade - lag;
    let xy = 0;
    let yy = 1e-9;
    for (let i = 0; i < fade; i += 8) { xy += d[i] * d[at + i]; yy += d[at + i] ** 2; }
    if (xy / Math.sqrt(yy) > score) { score = xy / Math.sqrt(yy); best = lag; }
  }
  const n = d.length - fade - best;
  const out = ctx.createBuffer(1, n, rate);
  const o = out.getChannelData(0);
  o.set(d.subarray(0, n));
  for (let i = 0; i < fade; i++) {
    const t = (i / fade) * (Math.PI / 2);
    o[i] = d[i] * Math.sin(t) + d[n + i] * Math.cos(t);
  }
  const gain = rms / Math.max(1e-6, rmsOf(o));
  for (let i = 0; i < n; i++) o[i] *= gain;
  return out;
}

/** Memotong rekaman orang berjalan menjadi langkah satu per satu. */
function footsteps(ctx: BaseAudioContext, b: AudioBuffer): AudioBuffer[] {
  const d = b.getChannelData(0);
  const { env, hop, max } = envelope(d, b.sampleRate);
  const out: AudioBuffer[] = [];
  let from = 0;
  while (from < env.length) {
    // Puncak terkuat di jendela 0,35 detik berikutnya dianggap satu pijakan.
    let peak = from;
    for (let i = from; i < Math.min(env.length, from + 35); i++) if (env[i] > env[peak]) peak = i;
    if (env[peak] > max * 0.28 && peak + 12 < env.length) {
      let start = peak;
      while (start > 0 && peak - start < 8 && env[start - 1] > env[peak] * 0.2) start--;
      out.push(normalize(cut(ctx, d, start * hop, (start + 38) * hop, b.sampleRate, 0.12), 0.42));
      from = start + 38;
    } else from += 35;
  }
  return out;
}

// ---------- Isyarat ----------

interface ToneOptions { to?: number; type?: OscillatorType; attack?: number; hold?: number; vibrato?: [number, number]; filter?: number }
interface NoiseOptions { type?: BiquadFilterType; to?: number; q?: number; attack?: number; hold?: number; kind?: NoiseKind }

/** Pena untuk menulis satu isyarat ke konteks mana pun. */
class Kit {
  constructor(readonly ctx: BaseAudioContext, readonly out: AudioNode) {}

  private env(at: number, dur: number, gain: number, attack: number, hold: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.setValueAtTime(gain, at + attack + hold);
    g.gain.exponentialRampToValueAtTime(Math.max(1e-4, gain * 0.001), at + Math.max(dur, attack + hold + 0.01));
    g.connect(this.out);
    return g;
  }

  tone(freq: number, at: number, dur: number, gain: number, o: ToneOptions = {}): void {
    const osc = this.ctx.createOscillator();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(freq, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + dur);
    if (o.vibrato) {
      const lfo = this.ctx.createOscillator();
      const depth = this.ctx.createGain();
      lfo.frequency.value = o.vibrato[0];
      depth.gain.value = o.vibrato[1];
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(at);
      lfo.stop(at + dur + 0.05);
    }
    const env = this.env(at, dur, gain, o.attack ?? 0.004, o.hold ?? 0);
    if (o.filter) {
      const f = this.ctx.createBiquadFilter();
      f.frequency.value = o.filter;
      osc.connect(f).connect(env);
    } else osc.connect(env);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  noise(freq: number, at: number, dur: number, gain: number, o: NoiseOptions = {}): void {
    const src = this.ctx.createBufferSource();
    src.buffer = noiseOf(this.ctx, o.kind ?? "putih");
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = o.type ?? "bandpass";
    f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(freq, at);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, at + dur);
    src.connect(f).connect(this.env(at, dur, gain, o.attack ?? 0.003, o.hold ?? 0));
    src.start(at, Math.random() * 1.5);
    src.stop(at + dur + 0.05);
  }

  // Bahan yang dipakai beberapa isyarat.
  /** Ketukan kentongan bambu. */
  wood(at: number, freq: number, gain = 1): void {
    this.tone(freq * 1.12, at, 0.16, gain, { to: freq });
    this.tone(freq * 2.7, at, 0.05, gain * 0.35);
    this.noise(freq * 2.2, at, 0.03, gain * 0.5, { q: 2 });
  }
  /** Bilah logam seperti gamelan. */
  metal(at: number, freq: number, dur: number, gain = 1): void {
    this.tone(freq, at, dur, gain);
    this.tone(freq * 2.76, at, dur * 0.5, gain * 0.32);
    this.tone(freq * 5.4, at, dur * 0.22, gain * 0.14);
  }
  splash(at: number, size: number, gain = 1): void {
    this.noise(1500 / size + 500, at, 0.34 * size, gain, { to: 420, q: 0.7, attack: 0.008 });
    this.noise(4200, at + 0.03, 0.22 * size, gain * 0.35, { type: "highpass" });
    for (let i = 0; i < 4; i++) this.tone(320 + i * 90, at + 0.1 + i * 0.06 * size, 0.08, gain * 0.28, { to: 800 + i * 120 });
  }
  thump(at: number, freq: number, gain = 1): void {
    this.tone(freq, at, 0.22, gain, { to: freq * 0.45 });
    this.noise(freq * 5, at, 0.06, gain * 0.5, { q: 0.8 });
  }
  /** Dinamo starter: dengung yang dipotong-potong. */
  crank(at: number, dur: number, gain = 1, sag = 0.8): void {
    const beats = Math.floor(dur * 11);
    for (let i = 0; i < beats; i++) {
      const f = 190 * (1 - (1 - sag) * (i / beats));
      this.tone(f, at + i / 11, 0.085, gain * 0.7, { type: "sawtooth", filter: 1400, to: f * 0.86 });
      this.noise(900, at + i / 11, 0.05, gain * 0.35, { q: 1.4 });
    }
  }
  /** Ledakan silinder tunggal. */
  fire(at: number, gain = 1, freq = 110): void {
    this.tone(freq, at, 0.08, gain, { to: freq * 0.6 });
    this.noise(420, at, 0.06, gain * 0.7, { q: 0.7 });
  }
  coin(at: number, gain = 1): void {
    for (const [f, k] of [[2093, 1], [3136, 0.8], [5274, 0.4]] as const) this.tone(f, at, 0.32, gain * k);
  }
}

interface CueSpec { length: number; peak: number; wander?: number; draw: (k: Kit) => void }

/** Lama, puncak akhir, dan bentuk tiap isyarat. Puncak menentukan keras relatifnya. */
export const CUES: Record<Cue, CueSpec> = {
  klik: { length: 0.08, peak: 0.25, draw: (k) => { k.tone(1500, 0, 0.04, 0.6, { to: 900 }); k.noise(3200, 0, 0.015, 0.4); } },
  berangkat: {
    length: 1.5, peak: 0.6, draw: (k) => {
      for (const [t, f, g] of [[0, 520, 0.8], [0.16, 520, 0.7], [0.32, 520, 0.8], [0.56, 700, 1], [0.68, 700, 0.9], [0.8, 700, 1], [1.04, 520, 1], [1.16, 700, 1]] as const) k.wood(t, f, g);
    }
  },
  mogok: {
    length: 1.6, peak: 0.8, draw: (k) => {
      let t = 0;
      for (let i = 0; i < 7; i++) { k.fire(t, 1 - i * 0.09, 118 - i * 9); t += 0.055 + i * 0.022; }
      k.tone(150, t, 0.3, 0.5, { to: 42, type: "triangle" });
      k.noise(3800, t + 0.08, 0.85, 0.42, { type: "highpass", attack: 0.05 });
    }
  },
  starterGagal: { length: 1.15, peak: 0.6, draw: (k) => { k.crank(0, 0.95, 1, 0.55); k.tone(120, 0.92, 0.18, 0.7, { to: 55, type: "sawtooth", filter: 700 }); } },
  starter: {
    length: 1.35, peak: 0.7, draw: (k) => {
      k.crank(0, 0.5, 0.8, 0.96);
      let t = 0.5;
      for (let i = 0; i < 16; i++) { k.fire(t, 0.55 + Math.min(0.45, i * 0.05), 100 + i * 4); t += 0.085 - i * 0.0035; }
    }
  },
  mati: { length: 1.7, peak: 0.8, draw: (k) => { k.thump(0, 130); k.tone(233, 0, 0.9, 0.5, { type: "square", filter: 900, to: 196 }); k.tone(311, 0.02, 0.7, 0.3, { type: "square", filter: 1200 }); k.tone(98, 0.35, 1.2, 0.8, { to: 36, type: "sawtooth", filter: 380 }); } },
  terperosok: { length: 0.95, peak: 0.9, draw: (k) => { k.tone(340, 0, 0.3, 0.8, { to: 70, type: "triangle", hold: 0.08 }); k.thump(0.2, 88, 0.8); k.splash(0.22, 1.6, 1.3); } },
  bebas: { length: 0.9, peak: 0.6, draw: (k) => { k.tone(130, 0, 0.16, 1, { to: 560 }); k.splash(0.14, 0.9, 0.7); k.metal(0.3, 587, 0.3, 0.5); k.metal(0.42, 784, 0.4, 0.5); } },
  bocor: { length: 1.4, peak: 0.55, draw: (k) => { k.noise(5200, 0, 1.25, 0.7, { to: 1900, q: 3, attack: 0.01, hold: 0.3 }); for (let i = 0; i < 6; i++) k.tone(300 + i * 40, 0.3 + i * 0.15, 0.09, 0.4, { to: 760 }); } },
  guncang: { length: 0.45, peak: 0.6, draw: (k) => { k.thump(0, 150, 0.6); k.thump(0.13, 125, 0.5); for (const [t, f] of [[0.015, 1450], [0.07, 1900], [0.145, 1300], [0.2, 1750]] as const) { k.noise(f, t, 0.05, 1.2, { q: 5 }); k.tone(f, t, 0.05, 0.35, { type: "triangle" }); } } },
  klakson: {
    length: 0.62, peak: 0.6, draw: (k) => {
      for (const [t, d] of [[0, 0.16], [0.24, 0.34]] as const) for (const f of [415, 523]) k.tone(f, t, d, 0.6, { type: "sawtooth", filter: 2600, attack: 0.008, hold: d - 0.05 });
    }
  },
  cebur: { length: 0.8, peak: 0.65, wander: 0.08, draw: (k) => { k.thump(0, 140, 0.4); k.splash(0, 1.4); } },
  hanyut: { length: 2.1, peak: 0.7, draw: (k) => { k.noise(300, 0, 1.9, 1, { to: 1300, q: 0.6, attack: 0.35, hold: 0.7 }); k.tone(620, 0.1, 1.7, 0.4, { to: 170, vibrato: [7, 26], attack: 0.05, hold: 0.8 }); } },
  tertolong: { length: 1.05, peak: 0.5, draw: (k) => { [523, 659, 784, 1047].forEach((f, i) => k.metal(i * 0.11, f, 0.55, 0.7)); } },
  lubang: { length: 0.8, peak: 0.65, draw: (k) => { for (let i = 0; i < 3; i++) { k.wood(i * 0.17, 940, 1); k.wood(i * 0.17 + 0.08, 700, 0.8); } } },
  tusuk: { length: 0.3, peak: 0.35, wander: 0.12, draw: (k) => { k.tone(260, 0, 0.09, 0.9, { to: 720 }); k.noise(1500, 0.01, 0.12, 0.5, { q: 0.9 }); } },
  ambil: { length: 0.3, peak: 0.42, wander: 0.05, draw: (k) => { k.tone(420, 0, 0.12, 1, { to: 980, type: "triangle" }); k.tone(1240, 0.09, 0.14, 0.5); } },
  antar: { length: 1.1, peak: 0.6, draw: (k) => { k.noise(2600, 0, 0.05, 0.6, { q: 2 }); k.thump(0.02, 210, 0.4); k.coin(0.1); k.coin(0.2, 0.9); k.coin(0.27, 0.8); k.metal(0.42, 1568, 0.6, 0.6); } },
  terbalik: { length: 1.7, peak: 0.85, draw: (k) => { k.tone(210, 0, 0.42, 0.6, { type: "sawtooth", filter: 800, to: 380, vibrato: [13, 30], attack: 0.05 }); k.thump(0.4, 95); k.splash(0.42, 2.4); k.splash(0.72, 1.4, 0.5); } },
  tergelincir: { length: 0.95, peak: 0.6, draw: (k) => { k.noise(1250, 0, 0.55, 1, { to: 760, q: 11, attack: 0.02, hold: 0.25 }); k.tone(1120, 0, 0.5, 0.16, { to: 720, type: "sawtooth", vibrato: [31, 60], hold: 0.2 }); k.splash(0.4, 0.9, 0.7); } },
  // Tiang listrik diketuk batu tiga kali, tanda bahaya banjir di kampung: pipa berongga yang nadanya sedikit beradu.
  sektor: {
    length: 2.4, peak: 0.6, draw: (k) => {
      for (const [t, g] of [[0, 0.85], [0.42, 0.9], [0.84, 1]] as const) {
        k.noise(5200, t, 0.018, 0.9, { q: 0.7 });
        k.thump(t, 240, 0.35);
        k.metal(t, 698, 1.1, g);
        k.tone(709, t, 0.9, g * 0.55);
        k.tone(3080, t, 0.3, g * 0.22);
      }
    }
  },
  menang: { length: 2.7, peak: 0.6, draw: (k) => { [392, 440, 523, 587, 659, 784].forEach((f, i) => { k.metal(i * 0.15, f, 0.6, 0.8); k.metal(i * 0.15 + 0.045, f * 1.004, 0.5, 0.4); }); for (const f of [523, 659, 784, 1047]) k.metal(1.0, f, 1.6, 0.6); } },
  kalah: { length: 2.5, peak: 0.55, draw: (k) => { [523, 466, 392, 349].forEach((f, i) => k.metal(i * 0.3, f, 0.8, 0.8)); k.tone(131, 1.2, 1.25, 0.7, { type: "triangle", to: 87, attack: 0.06, hold: 0.3 }); } },
  frasa: { length: 0.32, peak: 0.4, draw: (k) => { k.tone(2350, 0, 0.2, 1, { vibrato: [34, 210], hold: 0.12, attack: 0.012 }); k.noise(2500, 0, 0.19, 0.3, { q: 5, hold: 0.1, attack: 0.012 }); } },
  pesan: { length: 0.32, peak: 0.32, draw: (k) => { k.tone(740, 0, 0.1, 1); k.tone(988, 0.08, 0.2, 0.9); } },
  beli: { length: 1.15, peak: 0.55, draw: (k) => { for (let i = 0; i < 7; i++) k.noise(2900 + (i % 2) * 500, i * 0.055, 0.025, 0.9, { q: 4 }); k.metal(0.42, 988, 0.3, 0.6); k.coin(0.52, 0.8); } },
  meong: {
    length: 0.9, peak: 0.55, wander: 0.06, draw: (k) => {
      // Dua forman bergeser dari "mi" ke "ong" di atas satu nada yang naik lalu turun.
      const { ctx } = k;
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(520, 0);
      osc.frequency.linearRampToValueAtTime(760, 0.22);
      osc.frequency.linearRampToValueAtTime(690, 0.45);
      osc.frequency.linearRampToValueAtTime(410, 0.8);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, 0);
      env.gain.linearRampToValueAtTime(1, 0.09);
      env.gain.setValueAtTime(1, 0.42);
      env.gain.linearRampToValueAtTime(0, 0.82);
      for (const [from, mid, to, q, gain] of [[420, 900, 480, 5, 1], [2500, 1500, 850, 8, 0.7], [3400, 3000, 2600, 9, 0.2]] as const) {
        const f = ctx.createBiquadFilter();
        const g = ctx.createGain();
        f.type = "bandpass";
        f.Q.value = q;
        g.gain.value = gain;
        f.frequency.setValueAtTime(from, 0);
        f.frequency.linearRampToValueAtTime(mid, 0.3);
        f.frequency.linearRampToValueAtTime(to, 0.8);
        osc.connect(f).connect(g).connect(env);
      }
      env.connect(k.out);
      osc.start(0);
      osc.stop(0.85);
    }
  }
};

/** Menggambar isyarat sekali ke buffer, dengan puncak yang sudah pasti. */
export async function renderCue(cue: Cue, rate: number): Promise<AudioBuffer> {
  const spec = CUES[cue];
  const ctx = new OfflineAudioContext(1, Math.ceil(spec.length * rate), rate);
  const out = ctx.createGain();
  out.connect(ctx.destination);
  spec.draw(new Kit(ctx, out));
  const buffer = await ctx.startRendering();
  const d = buffer.getChannelData(0);
  const tail = Math.min(d.length, Math.floor(rate * 0.012));
  for (let i = 0; i < tail; i++) d[d.length - 1 - i] *= i / tail;
  return normalize(buffer, spec.peak);
}

type StepKind = "kering" | "ciprat" | "arung";
async function renderStep(kind: StepKind, rate: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(0.42 * rate), rate);
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const k = new Kit(ctx, out);
  if (kind === "kering") { k.tone(120, 0, 0.07, 0.7, { to: 70 }); k.noise(1100, 0, 0.05, 0.6, { q: 0.8 }); k.noise(2400, 0.035, 0.03, 0.35); }
  else if (kind === "ciprat") { k.noise(1900, 0, 0.16, 1, { to: 900, q: 0.8 }); k.noise(5000, 0.02, 0.1, 0.35, { type: "highpass" }); k.tone(420, 0.05, 0.07, 0.3, { to: 900 }); }
  else { k.noise(620, 0, 0.36, 1, { to: 320, q: 0.8, attack: 0.05 }); k.tone(210, 0.12, 0.12, 0.45, { to: 430 }); k.tone(280, 0.2, 0.1, 0.35, { to: 560 }); }
  return normalize(await ctx.startRendering(), kind === "arung" ? 0.5 : 0.42);
}

// ---------- Penahan tab tersembunyi ----------

const holds = new WeakMap<AudioContext, { count: number; wake: () => void }>();
/** Selama ditahan, konteks tetap hidup saat tab disembunyikan. Obrolan suara memakainya. */
export function holdContext(ctx: AudioContext): () => void {
  const h = holds.get(ctx);
  if (!h) return () => undefined;
  h.count++;
  h.wake();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    h.count--;
  };
}

// ---------- Mesin suara ----------

interface Point { x: number; y?: number; z: number }
/** Putaran mesin yang diulang. Rekaman lebih kaya nada, jadi tapisnya dibuka lebih lebar dan nadanya digeser lebih sedikit. */
interface EngineLoop { buffer: AudioBuffer; idle: number; span: number; dull: number; bright: number }
interface Engine { loop: EngineLoop; src: AudioBufferSourceNode; filter: BiquadFilterNode; gate: GainNode; gain: GainNode; pan: PannerNode; rpm: number; skipAt: number; quietSince: number; seen: boolean }
interface Swirl { src: AudioBufferSourceNode; gain: GainNode; pan: PannerNode; leaving: boolean }
interface Walker { gain: GainNode; pan: PannerNode; phase: number; idle: number; depth: number }

class WebAudioEngine implements AudioEngine {
  context: AudioContext | null = null;
  private readonly settings: SettingsStore;
  private master!: GainNode;
  private ducked!: GainNode;
  private world!: GainNode;
  private wet!: GainNode;
  private rainGain!: GainNode;
  private rainTone!: BiquadFilterNode;
  private rainBed!: GainNode;
  private patter!: GainNode;
  private flow!: GainNode;
  private flowBed!: GainNode;
  /** Isyarat hasil sintesis, digambar sekali lalu disimpan. */
  private readonly cues = new Map<Cue, Promise<AudioBuffer>>();
  /** Rekaman sekali putar yang sudah siap: isyarat, frasa, dan petir. */
  private readonly samples = new Map<string, AudioBuffer>();
  private readonly steps = new Map<StepKind, { takes: AudioBuffer[]; rate: number }>();
  private loops: { motor: EngineLoop; suv: EngineLoop; gurgle: AudioBuffer } | null = null;
  private thunder = 12 + Math.random() * 18;
  private readonly engines = new Map<string, Engine>();
  private readonly swirls = new Map<string, Swirl>();
  private readonly walkers = new Map<string, Walker>();
  private active = 0;
  private wait = 0;
  private hidden = false;
  private retrying = false;
  private ducking = false;
  private time = 0;

  constructor(settings: SettingsStore) {
    this.settings = settings;
    settings.subscribe(() => this.applyVolume());
    document.addEventListener("visibilitychange", () => this.onVisibility());
  }

  unlock(): void {
    if (!this.context) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.context = new Ctor({ latencyHint: "interactive" });
      this.build(this.context);
    }
    const ctx = this.context;
    if (ctx.state === "running") return;
    // Di layar sentuh, izin baru diberikan saat jari diangkat. Dicoba terus sampai konteksnya jalan.
    if (!this.retrying) {
      this.retrying = true;
      const retry = (): void => this.unlock();
      const types = ["pointerup", "touchend", "click", "keydown"] as const;
      for (const type of types) window.addEventListener(type, retry, true);
      const done = (): void => {
        if (ctx.state !== "running") return;
        this.retrying = false;
        ctx.removeEventListener("statechange", done);
        for (const type of types) window.removeEventListener(type, retry, true);
      };
      ctx.addEventListener("statechange", done);
    }
    // Safari iOS baru membuka keluaran setelah ada sumber yang diputar di dalam ketukan.
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    src.connect(ctx.destination);
    src.start(0);
    void ctx.resume().catch(() => undefined);
  }

  private build(ctx: AudioContext): void {
    // iOS menghentikan suara saat ada telepon. Ketukan berikutnya menyalakannya lagi.
    ctx.addEventListener("statechange", () => { if (!this.hidden && ctx.state !== "running" && ctx.state !== "closed") this.unlock(); });
    holds.set(ctx, { count: 0, wake: () => { if (ctx.state !== "running") void ctx.resume().catch(() => undefined); } });
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.18;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(limiter).connect(ctx.destination);

    this.ducked = ctx.createGain();
    this.ducked.connect(this.master);
    this.world = ctx.createGain();
    this.world.connect(this.master);
    const echo = ctx.createConvolver();
    echo.buffer = impulse(ctx, 1.9);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0;
    this.wet.connect(echo).connect(this.ducked);
    this.world.connect(this.wet);

    this.rainTone = ctx.createBiquadFilter();
    this.rainTone.frequency.value = 7500;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    const thin = ctx.createBiquadFilter();
    thin.type = "highpass";
    thin.frequency.value = 260;
    const rumble = ctx.createGain();
    rumble.gain.value = 1.1;
    this.rainBed = ctx.createGain();
    this.loop(noiseOf(ctx, "putih"), 0.83).connect(thin).connect(this.rainBed);
    this.loop(noiseOf(ctx, "merah"), 1).connect(rumble).connect(this.rainBed);
    this.rainBed.connect(this.rainTone);
    this.rainTone.connect(this.rainGain).connect(this.ducked);
    this.rainGain.connect(this.wet);
    this.patter = ctx.createGain();
    this.patter.gain.value = 0;
    this.loop(patterLoop(ctx), 1).connect(this.patter).connect(this.ducked);

    this.flow = ctx.createGain();
    this.flow.gain.value = 0;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 340;
    band.Q.value = 0.6;
    this.flowBed = ctx.createGain();
    this.loop(noiseOf(ctx, "merah"), 1.7).connect(band).connect(this.flowBed).connect(this.flow).connect(this.ducked);

    this.loops = {
      motor: { buffer: engineLoop(ctx, false), idle: 1, span: 2.6, dull: 800, bright: 2600 },
      suv: { buffer: engineLoop(ctx, true), idle: 0.95, span: 1.9, dull: 420, bright: 1200 },
      gurgle: gurgleLoop(ctx)
    };
    for (const kind of ["kering", "ciprat", "arung"] as const) {
      void renderStep(kind, ctx.sampleRate).then((b) => { if (!this.steps.has(kind)) this.steps.set(kind, { takes: [b], rate: 1 }); });
    }
    void this.prepare();
    void this.load(ctx);
    this.applyVolume();
  }

  /** Isyarat digambar bergantian supaya tidak menahan frame. Yang punya rekaman digambar hanya jika diperlukan. */
  private async prepare(): Promise<void> {
    for (const cue of Object.keys(CUES) as Cue[]) if (!SOUNDS.has(cue)) await this.cue(cue).catch(() => undefined);
  }

  // ---------- Rekaman ----------

  private async load(ctx: AudioContext): Promise<void> {
    const queue = [...FIRST.filter((n) => SOUNDS.has(n)), ...[...SOUNDS.keys()].filter((n) => !FIRST.includes(n))];
    const worker = async (): Promise<void> => {
      for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
        try {
          const r = await fetch(SOUNDS.get(name)!);
          if (r.ok) this.accept(ctx, name, await ctx.decodeAudioData(await r.arrayBuffer()));
        } catch { /* sintesisnya tetap dipakai */ }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }

  private accept(ctx: AudioContext, name: string, b: AudioBuffer): void {
    const loops = this.loops!;
    if (name === "hujan") {
      this.swapBed(this.rainBed, this.rainTone, seamless(ctx, b, 0.5, 0.4));
      // Rekamannya sudah berisi tetes dekat.
      this.patter.disconnect();
    } else if (name === "arus") this.swapBed(this.flowBed, this.flow, seamless(ctx, b, 0.5, 0.13));
    else if (name === "motor" || name === "mobil") {
      const old = name === "motor" ? loops.motor : loops.suv;
      const buffer = seamless(ctx, b, 0.12, rmsOf(old.buffer.getChannelData(0)));
      if (name === "motor") loops.motor = { buffer, idle: 1, span: 1.6, dull: 2400, bright: 5200 };
      else loops.suv = { buffer, idle: 0.95, span: 1.1, dull: 1300, bright: 3200 };
      // Mesin yang sedang berbunyi dibuat ulang dengan rekaman pada pembaruan berikutnya.
      for (const [id, e] of this.engines) if (e.loop === old) this.dropEngine(id, e);
    } else if (name === "pusaran") loops.gurgle = seamless(ctx, b, 0.3, rmsOf(loops.gurgle.getChannelData(0)));
    else if (name === "langkah") {
      const takes = footsteps(ctx, b);
      if (takes.length < 2) return;
      this.steps.set("ciprat", { takes, rate: 1 });
      this.steps.set("arung", { takes, rate: 0.72 });
    } else {
      const peak = name in CUES ? CUES[name as Cue].peak : name.startsWith("frasa") ? 0.85 : 0.7;
      this.samples.set(name, normalize(trim(ctx, b), peak));
    }
  }

  /** Mengganti sumber sintesis dengan rekaman tanpa jeda. */
  private swapBed(old: GainNode, into: AudioNode, buffer: AudioBuffer): void {
    const ctx = this.context!;
    const t = ctx.currentTime;
    const fresh = ctx.createGain();
    fresh.gain.setValueAtTime(0, t);
    fresh.gain.linearRampToValueAtTime(1, t + 1);
    this.loop(buffer, 1).connect(fresh).connect(into);
    old.gain.setValueAtTime(1, t);
    old.gain.linearRampToValueAtTime(0, t + 1);
    setTimeout(() => old.disconnect(), 1300);
  }

  private cue(cue: Cue): Promise<AudioBuffer> {
    let b = this.cues.get(cue);
    if (!b) this.cues.set(cue, (b = renderCue(cue, this.context!.sampleRate)));
    return b;
  }

  private loop(buffer: AudioBuffer, rate: number): AudioBufferSourceNode {
    const src = this.context!.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = rate;
    src.start(0, Math.random() * buffer.duration);
    return src;
  }
  private panner(ref: number, rolloff: number, x: number, y: number, z: number): PannerNode {
    const p = this.context!.createPanner();
    p.panningModel = "HRTF";
    p.distanceModel = "inverse";
    p.refDistance = ref;
    p.rolloffFactor = rolloff;
    p.maxDistance = 120;
    place(p, x, y, z, 0);
    return p;
  }

  private applyVolume(): void {
    const ctx = this.context;
    if (!ctx) return;
    this.master.gain.setTargetAtTime(this.hidden ? 0 : clamp(this.settings.get().volume, 0, 1), ctx.currentTime, 0.06);
  }

  private onVisibility(): void {
    const ctx = this.context;
    this.hidden = document.hidden;
    if (!ctx) return;
    this.applyVolume();
    if (!this.hidden) {
      void ctx.resume().catch(() => undefined);
      return;
    }
    // Ditunggu sebentar supaya suaranya sempat mengecil. Saat ada obrolan suara, konteks tetap jalan.
    setTimeout(() => {
      if (this.hidden && ctx.state === "running" && !holds.get(ctx)?.count) void ctx.suspend().catch(() => undefined);
    }, 400);
  }

  duck(on: boolean): void {
    if (on === this.ducking) return;
    this.ducking = on;
    if (this.context) this.ducked.gain.setTargetAtTime(on ? 0.42 : 1, this.context.currentTime, on ? 0.08 : 0.35);
  }

  play(cue: Cue, at?: Point): void {
    const wander = CUES[cue].wander ?? 0;
    const sample = this.samples.get(cue);
    if (sample) return this.emit(sample, at, wander, MAX_CUES);
    if (!this.audible()) return;
    const asked = this.context!.currentTime;
    void this.cue(cue).then((buffer) => {
      // Isyarat yang belum sempat digambar tidak diputar terlambat.
      if (this.context!.currentTime - asked < 0.4) this.emit(buffer, at, wander, MAX_CUES);
    }, () => undefined);
  }

  say(phrase: number, voice: 0 | 1, at?: Point): void {
    const sample = this.samples.get(`frasa${phrase}-${voice}`);
    if (sample) this.emit(sample, at, 0, MAX_WITH_SPEECH);
    else this.play("frasa", at);
  }

  private audible(): boolean {
    return this.context?.state === "running" && !this.hidden;
  }

  private emit(buffer: AudioBuffer, at: Point | undefined, wander: number, max: number): void {
    if (!this.audible() || this.active >= max) return;
    this.active++;
    const src = this.context!.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * wander;
    const pan = at ? this.panner(5, 0.9, at.x, at.y ?? 0.8, at.z) : null;
    if (pan) src.connect(pan).connect(this.world);
    else src.connect(this.master);
    src.onended = () => {
      this.active--;
      src.disconnect();
      pan?.disconnect();
    };
    src.start();
  }

  /** Petir sesekali saat hujan lebat. Di underpass hanya gemuruhnya yang sampai. */
  private rumble(f: AudioFrame, dt: number): void {
    if (f.rain < 0.65) return;
    this.thunder -= dt;
    if (this.thunder > 0) return;
    this.thunder = 25 + Math.random() * 45;
    const buffer = this.samples.get("petir");
    if (!buffer || !this.audible()) return;
    const ctx = this.context!;
    const src = ctx.createBufferSource();
    const tone = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = 0.82 + Math.random() * 0.25;
    tone.frequency.value = f.roofed > 0.5 ? 380 : 1600 + Math.random() * 5000;
    gain.gain.value = 0.35 + Math.random() * 0.4;
    src.connect(tone).connect(gain).connect(this.ducked);
    src.onended = () => { src.disconnect(); tone.disconnect(); gain.disconnect(); };
    src.start();
  }

  update(f: AudioFrame, dt: number): void {
    const ctx = this.context;
    if (!ctx || ctx.state !== "running") return;
    this.time += dt;
    this.wait -= dt;
    this.stepWalkers(f, dt);
    this.rumble(f, dt);
    this.misfire();
    if (this.wait > 0) return;
    this.wait = PARAM_STEP;
    const t = ctx.currentTime;
    listen(ctx.listener, f, t);

    const roof = clamp(f.roofed, 0, 1);
    const rain = clamp(f.rain, 0, 1);
    this.rainGain.gain.setTargetAtTime((0.05 + rain * 0.17) * (1 - roof * 0.62), t, 0.25);
    this.rainTone.frequency.setTargetAtTime((2800 + rain * 5200) * (1 - roof) + 520 * roof, t, 0.2);
    this.patter.gain.setTargetAtTime(rain * 0.13 * (1 - roof), t, 0.2);
    this.wet.gain.setTargetAtTime(roof * 0.5, t, 0.2);
    this.flow.gain.setTargetAtTime(clamp(f.current, 0, 1) * 0.55, t, 0.3);
    this.updateEngines(f, t);
    this.updateSwirls(f, t);
  }

  // ---------- Mesin kendaraan ----------

  private updateEngines(f: AudioFrame, t: number): void {
    const near = nearest(f.engines, f, MAX_ENGINES);
    for (const e of this.engines.values()) e.seen = false;
    for (const v of near) {
      let e = this.engines.get(v.id);
      if (!e) {
        if (v.status === "mogok") continue;
        this.engines.set(v.id, (e = this.makeEngine(v.big, v.x, v.z)));
      }
      e.seen = true;
      place(e.pan, v.x, 0.5, v.z, t);
      const gas = clamp(v.throttle, 0, 1);
      const rough = v.status === "batuk";
      const goal = (e.loop.idle + gas * e.loop.span) * (rough ? 0.86 + Math.random() * 0.16 : 1);
      e.rpm += (goal - e.rpm) * 0.16;
      e.src.playbackRate.setTargetAtTime(e.rpm, t, 0.04);
      e.filter.frequency.setTargetAtTime(e.loop.dull + gas * e.loop.bright, t, 0.06);
      const on = v.status !== "mogok";
      e.gain.gain.setTargetAtTime(on ? (v.big ? 0.5 : 0.36) * (0.62 + gas * 0.38) : 0, t, on ? 0.08 : 0.03);
      e.skipAt = rough ? (e.skipAt > 0 ? e.skipAt : this.time + 0.1) : 0;
      if (!rough) e.gate.gain.setTargetAtTime(1, t, 0.02);
      e.quietSince = on ? 0 : e.quietSince || this.time;
      if (e.quietSince && this.time - e.quietSince > 1) this.dropEngine(v.id, e);
    }
    for (const [id, e] of this.engines) if (!e.seen) this.dropEngine(id, e);
  }
  private makeEngine(big: boolean, x: number, z: number): Engine {
    const ctx = this.context!;
    const loop = big ? this.loops!.suv : this.loops!.motor;
    const src = this.loop(loop.buffer, loop.idle);
    const filter = ctx.createBiquadFilter();
    const gate = ctx.createGain();
    const gain = ctx.createGain();
    const pan = this.panner(big ? 5 : 4, 1.25, x, 0.5, z);
    gain.gain.value = 0;
    src.connect(filter).connect(gate).connect(gain).connect(pan).connect(this.ducked);
    pan.connect(this.wet);
    return { loop, src, filter, gate, gain, pan, rpm: loop.idle, skipAt: 0, quietSince: 0, seen: true };
  }
  private dropEngine(id: string, e: Engine): void {
    this.engines.delete(id);
    this.fadeOut(e.src, e.gain, [e.filter, e.gate, e.gain, e.pan]);
  }
  /** Batuk: silinder hilang tidak beraturan, kadang disusul letupan. */
  private misfire(): void {
    const t = this.context!.currentTime;
    for (const e of this.engines.values()) {
      if (!e.skipAt || this.time < e.skipAt) continue;
      const gap = 0.05 + Math.random() * 0.14;
      e.gate.gain.setTargetAtTime(0.04, t, 0.006);
      e.gate.gain.setTargetAtTime(Math.random() < 0.35 ? 1.7 : 1, t + gap, 0.006);
      e.gate.gain.setTargetAtTime(1, t + gap + 0.06, 0.03);
      e.skipAt = this.time + gap + 0.08 + Math.random() * 0.42;
    }
  }

  // ---------- Pusaran lubang ----------

  private updateSwirls(f: AudioFrame, t: number): void {
    const near = nearest(f.swirls, f, MAX_SWIRLS).filter((s) => Math.hypot(s.x - f.x, s.z - f.z) < SWIRL_RANGE);
    const keep = new Set(near.map((s) => s.id));
    for (const s of near) {
      let v = this.swirls.get(s.id);
      if (!v) {
        const gain = this.context!.createGain();
        gain.gain.value = 0;
        // Rolloff curam: dua langkah lebih dekat harus jelas terdengar bedanya.
        const pan = this.panner(1.6, 1.7, s.x, 0, s.z);
        const src = this.loop(this.loops!.gurgle, 0.9 + Math.random() * 0.2);
        src.connect(gain).connect(pan).connect(this.world);
        this.swirls.set(s.id, (v = { src, gain, pan, leaving: false }));
      }
      place(v.pan, s.x, 0, s.z, t);
      v.gain.gain.setTargetAtTime(0.85 * clamp((SWIRL_RANGE - Math.hypot(s.x - f.x, s.z - f.z)) / 4, 0, 1), t, 0.12);
    }
    for (const [id, v] of this.swirls) {
      if (keep.has(id)) continue;
      this.swirls.delete(id);
      this.fadeOut(v.src, v.gain, [v.gain, v.pan]);
    }
  }

  // ---------- Langkah ----------

  private stepWalkers(f: AudioFrame, dt: number): void {
    const ctx = this.context!;
    for (const w of this.walkers.values()) w.idle += dt;
    for (const s of nearest(f.steps, f, MAX_WALKERS)) {
      let w = this.walkers.get(s.id);
      if (!w) {
        if (s.speed < 0.3) continue;
        const gain = ctx.createGain();
        const pan = this.panner(3, 1.3, s.x, 0.1, s.z);
        gain.connect(pan).connect(this.world);
        this.walkers.set(s.id, (w = { gain, pan, phase: 0.6, idle: 0, depth: s.depth }));
      }
      w.idle = 0;
      if (w.depth <= 0.05 && s.depth > 0.35) this.play("cebur", s);
      w.depth = s.depth;
      if (s.speed < 0.3) { w.phase = 0.6; continue; }
      // Langkah memendek di air: kaki diseret, bukan diangkat.
      const stride = s.depth > 0.3 ? 0.62 : 0.55 + s.speed * 0.16;
      w.phase += (s.speed * dt) / stride;
      if (w.phase < 1) continue;
      w.phase %= 1;
      const set = this.steps.get(s.depth < 0.03 ? "kering" : s.depth < 0.35 ? "ciprat" : "arung");
      if (!set) continue;
      place(w.pan, s.x, 0.1, s.z, ctx.currentTime);
      const src = ctx.createBufferSource();
      src.buffer = set.takes[Math.floor(Math.random() * set.takes.length)];
      src.playbackRate.value = set.rate * (0.88 + Math.random() * 0.26);
      const loud = ctx.createGain();
      loud.gain.value = clamp(0.45 + s.speed * 0.14, 0.4, 1) * (0.85 + Math.random() * 0.15);
      src.connect(loud).connect(w.gain);
      src.onended = () => { src.disconnect(); loud.disconnect(); };
      src.start();
    }
    for (const [id, w] of this.walkers) {
      if (w.idle < 2) continue;
      this.walkers.delete(id);
      w.gain.disconnect();
      w.pan.disconnect();
    }
  }

  private fadeOut(src: AudioBufferSourceNode, gain: GainNode, nodes: readonly AudioNode[]): void {
    const t = this.context!.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(0, t, 0.05);
    src.onended = () => { src.disconnect(); for (const n of nodes) n.disconnect(); };
    src.stop(t + 0.4);
  }

  /** Untuk halaman uji: jumlah sumber yang sedang hidup. */
  get counts(): { engines: number; swirls: number; walkers: number; cues: number } {
    return { engines: this.engines.size, swirls: this.swirls.size, walkers: this.walkers.size, cues: this.active };
  }
  /** Untuk halaman uji: rekaman yang sudah siap dan jumlah potongan langkahnya. */
  get recorded(): { files: string[]; steps: number } {
    return { files: [...this.samples.keys()], steps: this.steps.get("ciprat")?.takes.length ?? 0 };
  }
  /** Untuk halaman uji: keluaran sebelum pembatas. */
  get output(): AudioNode | null {
    return this.context ? this.master : null;
  }
}

function nearest<T extends { x: number; z: number }>(list: readonly T[], at: { x: number; z: number }, max: number): readonly T[] {
  if (list.length <= max) return list;
  const d = (q: T): number => (q.x - at.x) ** 2 + (q.z - at.z) ** 2;
  return [...list].sort((a, b) => d(a) - d(b)).slice(0, max);
}

/** Memindahkan panner. Waktu 0 berarti langsung, selain itu diluncurkan supaya tidak berderak. */
export function place(p: PannerNode, x: number, y: number, z: number, t: number): void {
  if (!p.positionX) return p.setPosition(x, y, z);
  if (t === 0) {
    p.positionX.value = x;
    p.positionY.value = y;
    p.positionZ.value = z;
    return;
  }
  p.positionX.setTargetAtTime(x, t, 0.04);
  p.positionY.setTargetAtTime(y, t, 0.04);
  p.positionZ.setTargetAtTime(z, t, 0.04);
}

function listen(l: AudioListener, f: AudioFrame, t: number): void {
  const fx = Math.sin(f.yaw);
  const fz = Math.cos(f.yaw);
  if (!l.positionX) {
    l.setPosition(f.x, f.y, f.z);
    l.setOrientation(fx, 0, fz, 0, 1, 0);
    return;
  }
  l.positionX.setTargetAtTime(f.x, t, 0.03);
  l.positionY.setTargetAtTime(f.y, t, 0.03);
  l.positionZ.setTargetAtTime(f.z, t, 0.03);
  l.forwardX.setTargetAtTime(fx, t, 0.03);
  l.forwardZ.setTargetAtTime(fz, t, 0.03);
}

export const createAudio: CreateAudio = (settings) => new WebAudioEngine(settings);
