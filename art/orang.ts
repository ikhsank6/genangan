import * as THREE from "three";
import { COLORS } from "../shared/config.ts";
import { Pahat, type Cincin, type Lapis, type Opsi, type Tebal } from "./pahat.ts";
import type { V3 } from "./sketsa.ts";

/**
 * Enam warga yang bisa dipilih. Tiap tokoh dipahat dari beberapa lapis (kulit, rambut, baju, sepatu) dengan lengan
 * terbuka 50 derajat, supaya ketiaknya tidak menyatu. orang.py yang menjadikannya jaring dan memasang bobot tulang.
 */

// Urutan tulang sama dengan `B` di avatar.ts.
const HIPS = 0, CHEST = 1, HEAD = 2, ARM_L = 3, FORE_L = 4, ARM_R = 5, FORE_R = 6, THIGH_L = 7, SHIN_L = 8, FOOT_L = 9, THIGH_R = 10, SHIN_R = 11, FOOT_R = 12;
const HAND_L = 13, HAND_R = 14, FINGER_L = 15, FINGER_R = 16, BROW_L = 17, BROW_R = 18, LID_L = 19, LID_R = 20, LOW_L = 21, LOW_R = 22, TAIL = 23;
const LENGAN = [ARM_L, FORE_L, ARM_R, FORE_R];
const KAKI = [THIGH_L, SHIN_L, THIGH_R, SHIN_R];

/** Sudut lengan dan tungkai dari garis tegak pada bentuk aslinya. */
const BUKA = 0.87;
const JEJAK = 0.1;

interface Tubuh {
  kepala: number;
  paha: number; betis: number;
  /** Tinggi mata kaki dari telapak. */
  mata: number;
  /** Jarak sendi paha dari tengah. */
  kx: number;
  /** Tinggi dada dari pinggul, leher dari dada, dan letak bahu dari dada. */
  dada: number; leher: number; bahu: Tebal;
  atas: number; bawah: number; tangan: number;
  /** Tebal badan untuk menghitung bobot tulang: pinggul, dada, lengan, paha. */
  tebal: readonly [number, number, number, number];
}
type R2 = readonly [number, number];
type Ekor = readonly [V3, V3];

const kali = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k];
const tambah = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Titik di batok kepala, di ruang kepala. Bujur 0 = depan, 90 = kiri tokoh; lintang 90 = ubun-ubun. */
const TENGAH: V3 = [0, 0.035, -0.012];
function batok(bujur: number, lintang: number, naik = 0): V3 {
  const a = (bujur * Math.PI) / 180, b = (lintang * Math.PI) / 180;
  const n: V3 = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
  return tambah(TENGAH, [n[0] * (0.118 + naik), n[1] * (0.122 + naik), n[2] * (0.128 + naik)]);
}
type Titik = readonly [bujur: number, lintang: number, naik: number];

class Tokoh {
  readonly lapis: Lapis[] = [];
  readonly p: number;
  readonly pusat: V3;
  private readonly sendi: V3[];
  ekor: Ekor;

  constructor(readonly t: Tubuh) {
    this.p = t.mata + (t.paha + t.betis) * Math.cos(JEJAK) + 0.02;
    const dada = this.p + t.dada;
    const leher = dada + t.leher;
    this.pusat = [0, leher + 0.125 * t.kepala, 0.012];
    const lengan = (l: number): V3 => [t.bahu[0] + Math.sin(BUKA) * l, dada + t.bahu[1] - Math.cos(BUKA) * l, 0];
    const kaki = (l: number): V3 => [t.kx + Math.sin(JEJAK) * l, this.p - 0.02 - Math.cos(JEJAK) * l, 0];
    const kanan = ([x, y, z]: V3): V3 => [-x, y, z];
    const s: V3[] = [];
    s[HIPS] = [0, this.p, 0]; s[CHEST] = [0, dada, 0]; s[HEAD] = [0, leher, 0];
    s[ARM_L] = lengan(0); s[FORE_L] = lengan(t.atas); s[HAND_L] = lengan(t.atas + t.bawah); s[FINGER_L] = lengan(t.atas + t.bawah + 0.082 * t.tangan);
    s[THIGH_L] = kaki(0); s[SHIN_L] = kaki(t.paha); s[FOOT_L] = kaki(t.paha + t.betis);
    s[BROW_L] = this.muka([0.052, 0.05, 0.1]); s[LID_L] = s[LOW_L] = this.muka(MATA);
    for (const [l, r] of [[ARM_L, ARM_R], [FORE_L, FORE_R], [HAND_L, HAND_R], [FINGER_L, FINGER_R], [THIGH_L, THIGH_R], [SHIN_L, SHIN_R], [FOOT_L, FOOT_R], [BROW_L, BROW_R], [LID_L, LID_R], [LOW_L, LOW_R]]) s[r] = kanan(s[l]);
    this.sendi = s;
    this.ekor = [this.muka([0, 0.1, -0.12]), this.muka([0, -0.05, -0.25])];
  }

  /** Ruang kepala ke ruang tokoh. */
  muka(v: V3): V3 {
    return tambah(this.pusat, kali(v, this.t.kepala));
  }
  tambah(n: string, w: string, b: number, t: readonly number[], isi: (k: Pahat) => void, o: Partial<Lapis> = {}): this {
    const k = new Pahat();
    isi(k);
    this.lapis.push({ n, w, h: 0.005, b, t, g: true, ...o, isi: k.isi });
    return this;
  }
  /** Lapis tipis di atas lapis lain, dibatasi bentuk di `isi`. */
  kulit(n: string, dari: string, geser: number, w: string, b: number, isi: (k: Pahat) => void, o: Partial<Lapis> = {}): this {
    const induk = this.lapis.find((l) => l.n === dari)!;
    return this.tambah(n, w, b, induk.t, isi, { dari, geser, g: false, h: induk.h, pangkat: induk.pangkat, ...o });
  }
  sapu(n: string, w: string, a: number, l: number, isi: (k: Pahat) => void): this {
    const k = new Pahat();
    isi(k);
    const lapis = this.lapis.find((q) => q.n === n)!;
    (lapis.sapu ??= []).push(...k.isi.map((b) => ({ b, w, l, a })));
    return this;
  }

  // Ruang kerja. Lengan dan tungkai menjulur ke -y dari sendinya, ditulis untuk sisi kiri lalu dicerminkan.
  diKepala(k: Pahat, isi: () => void): void { k.di(this.pusat, [0, 0, 0], this.t.kepala, isi); }
  diLengan(k: Pahat, isi: () => void): void { k.cermin(() => k.di(this.sendi[ARM_L], [0, 0, BUKA], 1, isi)); }
  diTungkai(k: Pahat, isi: () => void): void { k.cermin(() => k.di(this.sendi[THIGH_L], [0, 0, JEJAK], 1, isi)); }
  diKaki(k: Pahat, isi: () => void): void { k.cermin(() => k.di(this.sendi[FOOT_L], [0, 0, 0], 1, isi)); }

  jadi(warna: string): object {
    const { t, sendi: s } = this;
    s[TAIL] = this.ekor[0];
    const [rh, rc, ra, rt] = t.tebal;
    const ruas: { t: number; a: V3; b: V3; r: number }[] = [
      { t: HIPS, a: [-0.05, this.p, 0], b: [0.05, this.p, 0], r: rh },
      { t: CHEST, a: tambah(s[CHEST], [0, 0.05, 0]), b: tambah(s[HEAD], [0, -0.04, 0]), r: rc },
      { t: HEAD, a: tambah(s[HEAD], [0, 0.02, 0]), b: this.muka([0, 0.1, 0]), r: 0.1 },
      { t: TAIL, a: this.ekor[0], b: this.ekor[1], r: 0.06 }
    ];
    for (const m of [1, -1]) {
      const kiri = m > 0;
      const to = (v: V3): V3 => [v[0] * m, v[1], v[2]];
      const di = (l: number, r: number): V3 => s[kiri ? l : r];
      const tapak = di(FOOT_L, FOOT_R);
      const jari = di(FINGER_L, FINGER_R);
      const pergelangan = di(HAND_L, HAND_R);
      const arah: V3 = [Math.sin(BUKA) * m, -Math.cos(BUKA), 0];
      ruas.push(
        { t: CHEST, a: tambah(s[CHEST], [0, t.bahu[1] - 0.04, 0]), b: tambah(s[CHEST], [(t.bahu[0] - 0.05) * m, t.bahu[1] - 0.03, 0]), r: 0.07 },
        { t: kiri ? ARM_L : ARM_R, a: di(ARM_L, ARM_R), b: di(FORE_L, FORE_R), r: ra },
        { t: kiri ? FORE_L : FORE_R, a: di(FORE_L, FORE_R), b: pergelangan, r: ra * 0.9 },
        { t: kiri ? HAND_L : HAND_R, a: pergelangan, b: jari, r: 0.03 },
        // Ibu jari ikut telapak, bukan jari yang menggenggam.
        { t: kiri ? HAND_L : HAND_R, a: tambah(pergelangan, [0, 0, 0.03 * t.tangan]), b: tambah(tambah(pergelangan, kali(arah, 0.085 * t.tangan)), [0, 0, 0.066 * t.tangan]), r: 0.022 },
        { t: kiri ? FINGER_L : FINGER_R, a: tambah(jari, kali(arah, 0.012)), b: tambah(jari, kali(arah, 0.06 * t.tangan)), r: 0.03 },
        { t: kiri ? THIGH_L : THIGH_R, a: tambah(di(THIGH_L, THIGH_R), [0, -0.05, 0]), b: di(SHIN_L, SHIN_R), r: rt },
        { t: kiri ? SHIN_L : SHIN_R, a: di(SHIN_L, SHIN_R), b: tapak, r: rt * 0.8 },
        { t: kiri ? FOOT_L : FOOT_R, a: tambah(tapak, [0, -0.03, -0.03]), b: tambah(tapak, [0, -0.05, 0.14]), r: 0.05 }
      );
      for (const q of [BROW_L, LID_L, LOW_L]) ruas.push({ t: kiri ? q : q + 1, a: to(s[q]), b: to(tambah(s[q], [0, 0, 0.01])), r: 0.03 });
    }
    const bulat = (v: V3): number[] => v.map((x) => Math.round(x * 1e4) / 1e4);
    return {
      lapis: this.lapis, ruas,
      data: { warna, sendi: s.map(bulat), buka: BUKA, jejak: JEJAK, kepala: t.kepala, pusat: bulat(this.pusat), mata: bulat(this.muka(MATA)), bola: Math.round(BOLA * t.kepala * 1e4) / 1e4, tangan: t.tangan }
    };
  }
}

// ---------- Kepala ----------

/** Pusat dan jari-jari bola mata kiri di ruang kepala. */
const MATA: V3 = [0.0475, 0.002, 0.081];
const BOLA = 0.0245;

interface Muka {
  kulit: string; alis: string;
  /** Setengah lebar rahang, dagu, dan tonjolan pipi. */
  rahang: number; dagu: number; pipi: number;
  /** Panjang ke depan dan lebar hidung. */
  hidung: R2;
  telinga: number;
  /** Miring mata: positif = ujung luar naik. */
  miring?: number;
  /** Tinggi bukaan mata. */
  buka?: number;
  /** Setengah tebal alis dan kemiringannya. */
  tebalAlis: number; miringAlis?: number;
  bulu?: number;
  leher?: number;
}

function kepala(o: Tokoh, m: Muka): void {
  const miring = m.miring ?? 0.06;
  o.tambah("muka", m.kulit, 1050, [HEAD, CHEST], (k) => o.diKepala(k, () => {
    k.bola(TENGAH, [0.118, 0.122, 0.128]);
    k.bola([0, -0.058, 0.018], [m.rahang, 0.086, 0.09], { k: 0.05 });
    k.bola([0, -0.128, 0.07], [m.dagu, 0.026, 0.03], { k: 0.045 });
    k.cermin(() => k.bola([0.058, -0.047, 0.066], [m.pipi, m.pipi * 0.92, 0.038], { k: 0.035 }));
    k.bola([0, 0.045, 0.094], [0.078, 0.02, 0.024], { k: 0.03 });
    k.bola([0, -0.088, 0.09], [0.044, 0.028, 0.024], { k: 0.03 });
    k.cermin(() => k.bola([0.049, 0.001, 0.124], [0.031, m.buka ?? 0.0175, 0.034], { op: "-", k: 0.012, rot: [0, 0.3, miring] }));
    // Hidung: batang, ujung, cuping, lubang.
    const [hz, hx] = m.hidung;
    k.untai([[0, 0.026, 0.11], [0, -0.006, 0.12 + hz * 0.35], [0, -0.034, 0.124 + hz]], [[0.011, 0.012], [0.0125, 0.014], [hx, hx * 0.9]], { k: 0.016 });
    k.cermin(() => k.bola([hx * 0.95, -0.043, 0.116 + hz * 0.55], [hx * 0.72, hx * 0.62, hx * 0.85], { k: 0.008 }));
    k.cermin(() => k.bola([hx * 0.5, -0.056, 0.121 + hz * 0.75], [0.005, 0.006, 0.006], { op: "-", k: 0.005 }));
    // Bibir bawah dan lekuk di atas dagu.
    k.bola([0, -0.108, 0.108], [0.022, 0.008, 0.009], { k: 0.012 });
    // Telinga berdaun, dengan lekuk di dalamnya.
    const e = m.telinga;
    k.cermin(() => k.di([0.112, -0.012, -0.006], [0, -0.5, -0.12], e, () => {
      k.bola([0.008, 0, 0], [0.014, 0.036, 0.026], { k: 0.012 });
      k.bola([0.006, -0.03, 0.004], [0.011, 0.015, 0.014], { k: 0.01 });
      k.bola([0.024, 0.004, 0.002], [0.012, 0.024, 0.015], { op: "-", k: 0.008 });
    }));
    const l = (m.leher ?? 0.05);
    k.tabung([[-0.285, 0, -0.018, l * 1.25, l * 1.1], [-0.2, 0, -0.018, l, l], [-0.1, 0, -0.012, l * 1.02, l * 1.05]], { k: 0.03 });
  }), { h: 0.0038, j: 1, lihat: ["alis"] });
  const rona = new THREE.Color(m.kulit).lerp(new THREE.Color("#e0483a"), 0.42).getHexString();
  o.sapu("muka", `#${rona}`, 0.75, 0.03, (k) => o.diKepala(k, () => k.cermin(() => {
    k.bola([0.07, -0.042, 0.09], [0.022, 0.016, 0.022]);
    k.bola([0.125, -0.012, 0], [0.012, 0.03, 0.02]);
  }).bola([0, -0.036, 0.15], [0.012, 0.012, 0.014])));

  const s = o.t.kepala;
  const kelopak = new THREE.Color(m.kulit).multiplyScalar(0.93).getHexString();
  o.lapis.push(...mata(o, `#${kelopak}`, m.bulu ?? 1));
  for (const [n, sisi, tulang] of [["alis", 1, BROW_L], ["alis2", -1, BROW_R]] as const) {
    const a = m.miringAlis ?? 0;
    o.tambah(n, m.alis, 62, [tulang], (k) => k.di(o.pusat, [0, 0, 0], s, () => {
      const y = 0.04;
      k.untai([[0.019 * sisi, y - 0.004 - a, 0.123], [0.05 * sisi, y + 0.008, 0.118], [0.086 * sisi, y - 0.004 + a, 0.092]], [[m.tebalAlis, 0.009], [m.tebalAlis * 1.1, 0.01], [m.tebalAlis * 0.35, 0.004]], { n: [[0.1 * sisi, 0, 1], [0.35 * sisi, 0, 1], [0.8 * sisi, 0, 0.7]] });
    }), { g: false, h: 0.003, lihat: ["muka"] });
  }
}

/** Bola mata dan empat kelopak sebagai potongan kulit bola. Kelopaknya berputar pada pusat mata. */
function mata(o: Tokoh, kelopak: string, bulu: number): Lapis[] {
  const c = o.muka(MATA);
  const r = BOLA * o.t.kepala;
  const out: Lapis[] = [];
  /** Kisi di kulit bola: `naik` = sudut dari garis tengah mata, tiap baris punya jari-jari dan warna sendiri. */
  const kisi = (n: string, sisi: number, tulang: number, lebar: number, cols: number, rows: readonly (readonly [number, number, string])[], j = 0): void => {
    const g = { p: [] as number[], i: [] as number[], n: [] as number[], w: [] as string[] };
    for (const [naik, jari, warna] of rows) for (let i = 0; i <= cols; i++) {
      const l = lebar * ((i / cols) * 2 - 1);
      const v: V3 = [Math.sin(l), Math.cos(l) * Math.sin(naik), Math.cos(l) * Math.cos(naik)];
      g.p.push(sisi * c[0] + v[0] * r * jari, c[1] + v[1] * r * jari, c[2] + v[2] * r * jari);
      g.n.push(...v);
      g.w.push(warna);
    }
    const turun = rows[0][0] > rows[rows.length - 1][0];
    for (let y = 0; y < rows.length - 1; y++) for (let i = 0; i < cols; i++) {
      const a = y * (cols + 1) + i, b = a + cols + 1;
      g.i.push(...(turun ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, b, a + 1, b + 1]));
    }
    out.push({ n, w: kelopak, h: 0, b: 0, t: [tulang], g: false, j, jaring: g });
  };
  const tinta = "#2a1a2c";
  for (const sisi of [1, -1]) {
    const q = sisi > 0 ? 0 : 1;
    const nama = sisi > 0 ? "kiri" : "kanan";
    kisi(`bola-${nama}`, sisi, HEAD, 1.15, 7, [[-1, 1, "#ffffff"], [-0.55, 1, "#ffffff"], [0, 1, "#ffffff"], [0.55, 1, "#ffffff"], [1, 1, "#ffffff"]], 2);
    // Garis bulu mata adalah bibir kelopak yang gelap.
    const lash = 0.1 + 0.09 * bulu;
    kisi(`atas-${nama}`, sisi, LID_L + q, 1.3, 8, [[0, 1.01, tinta], [0.02, 1.09 + 0.05 * bulu, tinta], [lash, 1.09, tinta], [lash + 0.01, 1.075, kelopak], [0.75, 1.07, kelopak], [1.35, 1.05, kelopak]]);
    kisi(`bawah-${nama}`, sisi, LOW_L + q, 1.3, 7, [[0, 1.01, "#8a4a44"], [-0.05, 1.06, kelopak], [-0.6, 1.06, kelopak], [-1.2, 1.04, kelopak]]);
  }
  return out;
}

/** Gumpalan rambut yang menempel di batok kepala. */
function gumpal(k: Pahat, titik: readonly Titik[], j: readonly Tebal[], o: Opsi & { per?: number } = {}): void {
  const p = titik.map(([a, b, c]) => batok(a, b, c));
  k.untai(p, j, { k: 0.006, per: 3, ...o, n: p.map((v) => tambah(v, kali(TENGAH, -1))) });
}
/** Gumpalan bebas; sisi pipihnya menghadap keluar dari kepala. */
function juntai(k: Pahat, p: readonly V3[], j: readonly Tebal[], o: Opsi & { per?: number; dari?: V3 } = {}): void {
  const pusat = o.dari ?? TENGAH;
  k.untai(p, j, { k: 0.006, per: 3, ...o, n: p.map((v) => tambah(v, kali(pusat, -1))) });
}

// ---------- Badan ----------

/** Tangan besar: telapak, empat jari yang agak menekuk, ibu jari. Titik nol = pergelangan, jari ke -y, ibu jari ke +z. */
function tangan(k: Pahat, s: number): void {
  k.di([0, 0, 0], [0, 0, 0], s, () => {
    k.kotak([0, -0.046, 0.001], [0.036, 0.084, 0.078], 0.017, { k: 0.02 });
    k.bola([-0.008, -0.03, 0.022], [0.02, 0.032, 0.022], { k: 0.012 });
    for (const [z, l, r] of [[0.031, 0.92, 0.0125], [0.0105, 1, 0.013], [-0.0105, 0.95, 0.0125], [-0.0305, 0.78, 0.0112]]) {
      k.untai([[0, -0.078, z], [-0.001, -0.082 - 0.032 * l, z * 1.06], [-0.014, -0.082 - 0.062 * l, z * 1.05], [-0.03, -0.082 - 0.074 * l, z * 1.02]], [[r, r], [r, r], [r * 0.95, r * 0.95], [r * 0.82, r * 0.82]], { k: 0.0035, per: 2 });
    }
    k.untai([[-0.006, -0.022, 0.026], [-0.014, -0.05, 0.054], [-0.02, -0.082, 0.064], [-0.025, -0.104, 0.064]], [[0.017, 0.017], [0.0155, 0.0155], [0.0145, 0.0145], [0.011, 0.011]], { k: 0.012, per: 2 });
  });
}
/** Lengan bawah sampai jari. `dari` = mulai terlihat, dihitung dari bahu. */
function lenganKulit(o: Tokoh, kulit: string, tebal: number, dari = 0.05, b = 620): void {
  const { atas, bawah, tangan: s } = o.t;
  o.tambah("lengan", kulit, b, [...LENGAN, HAND_L, HAND_R, FINGER_L, FINGER_R], (k) => o.diLengan(k, () => {
    const w = atas + bawah;
    k.tabung([[-dari, 0, 0, tebal, tebal], [-atas * 0.6, 0, 0.004, tebal * 1.02, tebal * 1.05], [-atas, 0, -0.002, tebal * 0.86, tebal * 0.88], [-atas - bawah * 0.3, 0, 0, tebal * 0.98, tebal * 0.96], [-w + 0.03, 0, 0, tebal * 0.64, tebal * 0.72], [-w - 0.012, 0, 0, tebal * 0.62, tebal * 0.74]]);
    k.di([0, -w, 0], [0, 0, 0], 1, () => tangan(k, s));
  }), { h: 0.0038, pangkat: 7 });
  const rona = new THREE.Color(kulit).lerp(new THREE.Color("#d8483a"), 0.3).getHexString();
  o.sapu("lengan", `#${rona}`, 0.6, 0.02, (k) => o.diLengan(k, () => k.di([0, -atas - bawah, 0], [0, 0, 0], s, () => k.kotak([-0.02, -0.16, 0], [0.08, 0.05, 0.12], 0.01).kotak([0.018, -0.08, 0], [0.012, 0.016, 0.08], 0.004).bola([0.0, atas / s + bawah / s - atas / s, -0.05], [0.03, 0.03, 0.02]))));
}

/** Celana: pinggul dan dua kaki. `sampai` = panjang dari sendi paha. */
function celana(o: Tokoh, warna: string, b: number, sampai: number, c: { pinggul: V3; paha: R2; lutut: R2; bawah: R2; naik?: number }): void {
  o.tambah("celana", warna, b, [HIPS, ...KAKI], (k) => {
    k.bola([0, o.p - 0.005 + (c.naik ?? 0), -0.006], c.pinggul);
    o.diTungkai(k, () => {
      k.tabung([[0.03, 0, -0.004, c.paha[0], c.paha[1]], [-0.1, 0, 0.002, c.paha[0], c.paha[1]], [-o.t.paha, 0, 0.006, c.lutut[0], c.lutut[1]], [-(o.t.paha + sampai) / 2, 0, 0, (c.lutut[0] + c.bawah[0]) / 2 + 0.003, (c.lutut[1] + c.bawah[1]) / 2 + 0.004], [-sampai, 0, 0, c.bawah[0], c.bawah[1]]], { k: 0.035, b: [0.012, 0.03] });
      // Lipatan kain di belakang lutut dan di atas ujung celana.
      k.bola([0, -o.t.paha - 0.02, -c.lutut[1] - 0.004], [0.06, 0.007, 0.022], { op: "-", k: 0.012, rot: [0.3, 0, 0] });
      k.gelang([0, -sampai + 0.045, 0], [c.bawah[0] - 0.002, c.bawah[1] - 0.002], [0.007, 0.012], { k: 0.016, rot: [0.16, 0, 0.1] });
      k.tabung([[-sampai - 0.02, 0, 0, c.bawah[0] - 0.011, c.bawah[1] - 0.011], [-sampai + 0.03, 0, 0, c.bawah[0] - 0.013, c.bawah[1] - 0.013]], { op: "-", k: 0.004 });
    });
  }, { h: 0.0055 });
}

/** Sepatu bot karet, tapaknya lapis sendiri. */
function bot(o: Tokoh, warna: string, tapak: string, tinggi: number, s = 1.1, b = 380): void {
  const y0 = -o.t.mata;
  o.tambah("sepatu", warna, b, [SHIN_L, FOOT_L, SHIN_R, FOOT_R], (k) => o.diKaki(k, () => {
    k.tabung([[-0.04, 0, -0.012, 0.052 * s, 0.06 * s], [0.04, 0, -0.012, 0.055 * s, 0.06 * s], [tinggi, 0.004, -0.01, 0.07 * s, 0.078 * s]], { b: [0.02, 0.008] });
    k.bola([0, y0 + 0.05, -0.03 * s], [0.052 * s, 0.055, 0.06 * s], { k: 0.03 });
    k.untai([[0, y0 + 0.062, 0.01], [0.002, y0 + 0.055, 0.075 * s], [0.004, y0 + 0.045, 0.13 * s]], [[0.052 * s, 0.055], [0.06 * s, 0.05], [0.058 * s, 0.045]], { n: [0, 1, 0], k: 0.045 });
    k.bola([0.004, y0 + 0.04, 0.145 * s], [0.06 * s, 0.046, 0.052 * s], { k: 0.025 });
    k.gelang([0.004, tinggi - 0.012, -0.01], [0.07 * s, 0.078 * s], [0.008, 0.012], { k: 0.006 });
    k.tabung([[tinggi - 0.045, 0.004, -0.01, 0.06 * s, 0.068 * s], [tinggi + 0.03, 0.004, -0.01, 0.062 * s, 0.07 * s]], { op: "-", k: 0.004 });
    k.buang([0, y0 + 0.012, 0], [0, -1, 0], 0.006);
  }));
  o.kulit("tapak", "sepatu", 0.007, tapak, 150, (k) => o.diKaki(k, () => k.kotak([0, y0 + 0.017, 0.04], [0.3, 0.034, 0.5], 0.004, { op: "x", k: 0.006 })));
}

/** Badan baju dari pinggul ke leher. Tinggi cincin dihitung dari pinggul. */
const badan = (o: Tokoh, k: Pahat, c: readonly Cincin[], q: Opsi & { b?: Tebal; e?: number } = {}): void => { k.tabung(c.map(([y, x, z, a, b]): Cincin => [o.p + y, x, z, a, b]), { b: [0.012, 0.03], e: 2.4, ...q }); };
/** Lengan baju yang berongga di ujungnya. `r` = tebal di bahu, siku, dan ujung. */
function lenganBaju(o: Tokoh, k: Pahat, sampai: number, r: readonly [number, number, number], pundak = 0.05): void {
  o.diLengan(k, () => {
    const { atas } = o.t;
    const cincin: Cincin[] = [[0.03, 0, 0, r[0] * 0.86, r[0] * 0.95], [-0.04, 0, 0, r[0], r[0] * 1.06]];
    if (sampai > atas + 0.04) cincin.push([-atas, 0, 0, r[1], r[1] * 1.05], [-(atas + sampai) / 2 - 0.01, 0, 0, (r[1] + r[2]) / 2 + 0.003, (r[1] + r[2]) / 2 + 0.004]);
    cincin.push([-sampai, 0, 0, r[2], r[2] * 1.08]);
    k.tabung(cincin, { k: pundak, b: [0.008, 0.03] });
    k.tabung([[-sampai - 0.02, 0, 0, r[2] - 0.009, r[2] * 1.08 - 0.009], [-sampai + 0.03, 0, 0, r[2] - 0.011, r[2] * 1.08 - 0.011]], { op: "-", k: 0.004 });
    if (sampai > atas + 0.04) {
      // Kerut di lipatan siku.
      k.bola([0, -atas + 0.012, r[1] + 0.004], [0.05, 0.006, 0.018], { op: "-", k: 0.012, rot: [0.35, 0, 0.2] });
      k.bola([0, -atas - 0.02, r[1] + 0.005], [0.05, 0.006, 0.018], { op: "-", k: 0.012, rot: [-0.3, 0, -0.2] });
    }
  });
}

/** Rambut pendek: menutup batok, garis dahi rapi, dan beberapa jambul kecil supaya permukaannya tidak licin. */
function rambutPendek(o: Tokoh, warna: string, c: { tebal?: number; dahi?: number; samping?: number; jambul?: number; panjang?: number } = {}): void {
  const { tebal = 0.01, dahi = 0.02, samping = 0.0, jambul = 0.012, panjang = 0 } = c;
  o.tambah("rambut", warna, 620, [HEAD], (k) => o.diKepala(k, () => {
    k.bola([0, 0.04, -0.018], [0.121 + tebal, 0.121 + tebal, 0.127 + tebal]);
    if (panjang) k.bola([0, -0.05, -0.075], [0.105, 0.075 + panjang, 0.062], { k: 0.04 });
    k.bola([0, -0.06 + dahi, 0.115], [0.1, 0.13, 0.085], { op: "-", k: 0.018 });
    k.bola([0, -0.155 + samping - panjang, 0.03], [0.17, 0.12, 0.13], { op: "-", k: 0.02 });
    k.cermin(() => k.bola([0.13, -0.045, 0.05], [0.05, 0.075, 0.07], { op: "-", k: 0.015 }));
    k.buang([0, -0.115 - panjang, 0], [0, -1, 0.2], 0.02);
    for (const [a, e] of [[-60, 62], [-25, 60], [10, 62], [45, 60], [80, 58], [-100, 55], [120, 50], [160, 48], [-150, 50], [0, 82]] as const) {
      gumpal(k, [[a, e, tebal * 0.4], [a + 14, e - 12, tebal + jambul * 0.6], [a + 26, e - 26, tebal * 0.6]], [[0.018, 0.008], [0.026, jambul], [0.008, 0.004]], { k: 0.012 });
    }
  }), { h: 0.0045 });
}

interface Potongan { sampai: number; r: readonly [number, number, number]; lebar?: number; perut?: number; panjang?: number; kerah?: number; tudung?: boolean; belah?: boolean; b?: number }
/** Kemeja, kaus, jaket, atau hoodie. `lebar` mengalikan lingkar badan. */
function atasan(o: Tokoh, w: string, c: Potongan): void {
  const l = c.lebar ?? 1, perut = c.perut ?? 0, turun = c.panjang ?? 0.07;
  o.tambah("baju", w, c.b ?? 760, [HIPS, CHEST, ...LENGAN], (k) => {
    badan(o, k, [[-turun, 0, 0, 0.158 * l, 0.118 + perut * 0.4], [0.03, 0, perut * 0.4, 0.152 * l, 0.112 + perut], [0.12, 0, perut * 0.4, 0.146 * l, 0.106 + perut], [0.25, 0, 0.004, 0.163 * l, 0.118], [0.36, 0, 0, 0.166 * l, 0.108], [0.43, 0, -0.004, 0.12, 0.08], [0.475, 0, -0.008, 0.066, 0.06]]);
    lenganBaju(o, k, c.sampai, c.r);
    k.tabung([[o.p - turun - 0.05, 0, 0, 0.145 * l, 0.104 + perut * 0.4], [o.p - turun + 0.05, 0, 0, 0.143 * l, 0.102 + perut * 0.4]], { op: "-", k: 0.005, e: 2.4 });
    // Kerut di pinggang dan punggung.
    for (const [y, x, m] of [[0.06, 0.09, 0.25], [0.1, -0.1, -0.3], [0.03, -0.05, 0.2]] as const) k.bola([x, o.p + y, -0.125 - perut * 0.2], [0.07, 0.006, 0.02], { op: "-", k: 0.014, rot: [0, 0, m] });
    if (c.kerah) k.di([0, o.p + 0.465, -0.006], [-0.12, 0, 0], 1, () => {
      k.tabung([[-0.02, 0, 0, 0.07, 0.066], [c.kerah!, 0, 0, 0.073, 0.07]], { k: 0.018, b: [0.01, 0.007] });
      k.tabung([[-0.05, 0, 0, 0.056, 0.052], [c.kerah! + 0.03, 0, 0, 0.064, 0.061]], { op: "-", k: 0.005 });
      k.kotak([0, c.kerah!, 0.08], [0.05, 0.09, 0.08], 0.01, { op: "-", k: 0.01, rot: [0, 0, 0.785] });
    });
    if (c.tudung) k.untai([[-0.085, o.p + 0.44, 0.02], [-0.075, o.p + 0.45, -0.075], [0, o.p + 0.43, -0.125], [0.075, o.p + 0.45, -0.075], [0.085, o.p + 0.44, 0.02]], [[0.03, 0.03], [0.042, 0.045], [0.05, 0.055], [0.042, 0.045], [0.03, 0.03]], { k: 0.03 });
    if (c.belah) k.untai([[0, o.p + 0.43, 0.085], [0, o.p + 0.25, 0.124], [0, o.p + 0.1, 0.112 + perut * 1.4], [0, o.p - turun, 0.122 + perut]], [[0.003, 0.006], [0.003, 0.006], [0.003, 0.006], [0.003, 0.006]], { op: "-", k: 0.004 });
  }, { lihat: ["lengan"] });
}
/** Rompi di atas baju, dengan dua pita terang. */
function rompi(o: Tokoh, w: string, pita: string): void {
  o.kulit("rompi", "baju", 0.009, w, 420, (k) => {
    k.grup({ op: "x", k: 0.004 }, () => k.tabung([[o.p - 0.06, 0, 0, 0.19, 0.24], [o.p + 0.3, 0, 0, 0.172, 0.24], [o.p + 0.46, 0, 0, 0.112, 0.2]], { b: [0.004, 0.02] }));
    k.kotak([0, o.p + 0.2, 0.16], [0.035, 0.7, 0.14], 0.004, { op: "-", k: 0.006 });
  });
  o.kulit("pita", "baju", 0.0125, pita, 200, (k) => {
    k.grup({ op: "x", k: 0.002 }, () => { for (const y of [0.08, 0.19]) k.tabung([[o.p + y, 0, 0, 0.19, 0.24], [o.p + y + 0.035, 0, 0, 0.19, 0.24]], { b: [0.003, 0.003] }); });
    k.kotak([0, o.p + 0.2, 0.16], [0.035, 0.7, 0.14], 0.004, { op: "-", k: 0.004 });
  });
}
/** Sandal jepit atau sepatu kets, kaki sampai tumit. */
function kets(o: Tokoh, warna: string, tapak: string, s = 1): void { bot(o, warna, tapak, 0.05, s, 260); }

// ---------- Enam warga ----------

/** Warna pilihan pemain diredam sedikit supaya terbaca sebagai kain. */
const kain = (w: string, k = 0.2): string => `#${new THREE.Color(w).lerp(new THREE.Color("#2b2a2c"), k).getHexString()}`;
const laki = (o: Partial<Tubuh> = {}): Tubuh => ({ kepala: 0.8, paha: 0.43, betis: 0.425, mata: 0.085, kx: 0.09, dada: 0.14, leher: 0.355, bahu: [0.17, 0.27], atas: 0.275, bawah: 0.25, tangan: 0.98, tebal: [0.15, 0.14, 0.055, 0.085], ...o });
const CELANA = { pinggul: [0.146, 0.1, 0.112] as V3, paha: [0.085, 0.092] as R2, lutut: [0.064, 0.07] as R2, bawah: [0.058, 0.064] as R2 };

/** Kurir malam: kuncir kuda, jaket kurir, celana kerja, bot karet. */
function sari(w: string): object {
  const o = new Tokoh(laki({ kepala: 0.79, paha: 0.41, betis: 0.4, kx: 0.085, leher: 0.34, bahu: [0.152, 0.255], atas: 0.255, bawah: 0.235, tangan: 0.88, tebal: [0.14, 0.125, 0.05, 0.08] }));
  const kulit = "#b57c56", rambut = "#1f1715";
  kepala(o, { kulit, alis: rambut, rahang: 0.082, dagu: 0.026, pipi: 0.037, hidung: [0.016, 0.015], telinga: 0.9, miring: 0.1, tebalAlis: 0.0065, bulu: 1.3, leher: 0.052 });
  const ikat: V3 = [0, 0.09, -0.135];
  o.tambah("rambut", rambut, 620, [HEAD], (k) => o.diKepala(k, () => {
    k.bola([0, 0.043, -0.02], [0.128, 0.128, 0.132]);
    k.bola([0, -0.045, 0.115], [0.098, 0.135, 0.085], { op: "-", k: 0.02 });
    k.bola([0, -0.155, 0.02], [0.17, 0.12, 0.13], { op: "-", k: 0.02 });
    for (const a of [-70, -35, 0, 35, 70, 110, -110]) juntai(k, [batok(a, 56, 0.006), batok(a * 1.25, 40, 0.014), tambah(ikat, [0.012 * Math.sign(a), 0, 0])], [[0.016, 0.006], [0.02, 0.01], [0.012, 0.01]], { k: 0.012 });
  }), { h: 0.0045 });
  o.ekor = [o.muka(ikat), o.muka([0, -0.1, -0.2])];
  o.tambah("kuncir", rambut, 260, [TAIL], (k) => o.diKepala(k, () => {
    for (const [x, ujung, tebal] of [[0, -0.3, 0.032], [0.022, -0.25, 0.024], [-0.022, -0.27, 0.024]] as const) juntai(k, [tambah(ikat, [x * 0.3, 0, 0]), [x, 0.07, -0.19], [x * 1.4, -0.05, -0.205], [x, ujung * 0.7, -0.19], [x * 0.3, ujung, -0.175]], [[0.014, 0.014], [tebal, 0.022], [tebal, 0.022], [tebal * 0.8, 0.016], [0.004, 0.004]], { dari: [0, 0.05, -0.1] });
  }), { h: 0.0045 });
  atasan(o, kain(w), { sampai: 0.475, r: [0.06, 0.053, 0.05], lebar: 0.93, kerah: 0.05, belah: true });
  lenganKulit(o, kulit, 0.04, 0.42, 380);
  celana(o, "#2c313c", 420, o.t.paha + o.t.betis - 0.12, CELANA);
  bot(o, "#22252a", "#15161a", 0.15, 1);
  o.kulit("tali", "baju", 0.006, "#1c1d22", 120, (k) => k.di([0, o.p + 0.22, 0], [0, 0, 0.72], 1, () => k.kotak([0, 0, 0], [0.7, 0.032, 0.5], 0.004, { op: "x", k: 0.004 })));
  o.tambah("tas", "#33363d", 130, [CHEST, HIPS], (k) => k.kotak([-0.03, o.p + 0.16, -0.155], [0.24, 0.2, 0.095], 0.022, { rot: [0.06, 0, 0.1] }).kotak([-0.03, o.p + 0.21, -0.2], [0.25, 0.1, 0.03], 0.01, { k: 0.002, rot: [0.06, 0, 0.1] }));
  return o.jadi(w);
}

/** Tukang parkir: kaus abu, rompi terang, celana jin, sepatu kets. */
function jaja(w: string): object {
  const o = new Tokoh(laki({ paha: 0.44, betis: 0.43, bahu: [0.165, 0.27] }));
  const kulit = "#8f5b3b", rambut = "#17130f";
  kepala(o, { kulit, alis: rambut, rahang: 0.088, dagu: 0.031, pipi: 0.034, hidung: [0.02, 0.018], telinga: 1, tebalAlis: 0.0085, bulu: 0.5, leher: 0.06 });
  rambutPendek(o, rambut, { tebal: 0.007, jambul: 0.008 });
  atasan(o, "#55585d", { sampai: 0.19, r: [0.066, 0.06, 0.066], lebar: 0.98 });
  lenganKulit(o, kulit, 0.045, 0.12, 460);
  rompi(o, kain(w, 0.06), "#d9dad4");
  celana(o, "#3a4a63", 420, o.t.paha + o.t.betis - 0.03, CELANA);
  kets(o, "#3a3b3f", "#c9c6bd");
  return o.jadi(w);
}

/** Ojek pangkalan: jaket motor tebal, kumis tipis, celana bahan. */
function rojak(w: string): object {
  const o = new Tokoh(laki({ bahu: [0.176, 0.272], tebal: [0.16, 0.15, 0.06, 0.09] }));
  const kulit = "#9c6542", rambut = "#1a1512";
  kepala(o, { kulit, alis: rambut, rahang: 0.094, dagu: 0.034, pipi: 0.038, hidung: [0.021, 0.0195], telinga: 1.05, tebalAlis: 0.0095, bulu: 0.4, leher: 0.064 });
  rambutPendek(o, rambut, { tebal: 0.009, dahi: 0.03, jambul: 0.009 });
  o.tambah("kumis", rambut, 60, [HEAD], (k) => o.diKepala(k, () => k.cermin(() => k.untai([[0.003, -0.066, 0.128], [0.022, -0.068, 0.123], [0.042, -0.077, 0.106]], [[0.006, 0.005], [0.007, 0.005], [0.002, 0.002]], { n: [0, 0, 1], k: 0.003 }))), { g: false, h: 0.003, lihat: ["muka"] });
  atasan(o, kain(w, 0.3), { sampai: 0.51, r: [0.069, 0.06, 0.052], lebar: 1.04, perut: 0.012, kerah: 0.055, belah: true });
  o.kulit("bahu", "baju", 0.004, "#25272c", 220, (k) => k.grup({ op: "x", k: 0.004 }, () => k.tabung([[o.p + 0.31, 0, 0, 0.32, 0.24], [o.p + 0.44, 0, 0, 0.32, 0.24]], { b: [0.004, 0.004] })));
  lenganKulit(o, kulit, 0.045, 0.46, 380);
  celana(o, "#35322f", 420, o.t.paha + o.t.betis - 0.03, { ...CELANA, bawah: [0.062, 0.068] });
  kets(o, "#2a2522", "#1b1816", 1.04);
  return o.jadi(w);
}

/** Tukang sayur: kerudung, tunik lengan panjang, celana longgar, bot karet. */
function tini(w: string): object {
  const o = new Tokoh(laki({ kepala: 0.79, paha: 0.39, betis: 0.385, kx: 0.088, leher: 0.335, bahu: [0.155, 0.255], atas: 0.25, bawah: 0.23, tangan: 0.88, tebal: [0.16, 0.14, 0.055, 0.09] }));
  const kulit = "#a8714c";
  kepala(o, { kulit, alis: "#2a201b", rahang: 0.092, dagu: 0.03, pipi: 0.043, hidung: [0.016, 0.0175], telinga: 0.8, tebalAlis: 0.006, bulu: 0.9, leher: 0.05 });
  o.tambah("kerudung", kain(w, 0.25), 760, [HEAD, CHEST], (k) => {
    o.diKepala(k, () => {
      k.bola([0, 0.03, -0.022], [0.14, 0.142, 0.146]);
      k.bola([0, -0.11, -0.02], [0.128, 0.115, 0.13], { k: 0.05 });
      k.bola([0, -0.018, 0.135], [0.084, 0.114, 0.09], { op: "-", k: 0.014 });
    });
    k.tabung([[o.p + 0.26, 0, 0.004, 0.175, 0.142], [o.p + 0.36, 0, 0, 0.178, 0.135], [o.p + 0.45, 0, -0.004, 0.12, 0.1], [o.p + 0.52, 0, -0.006, 0.09, 0.09]], { k: 0.05, b: [0.02, 0.03] });
    for (const x of [-0.06, 0.02, 0.09]) k.untai([[x * 0.5, o.p + 0.46, 0.105], [x, o.p + 0.36, 0.152], [x * 1.3, o.p + 0.26, 0.155]], [[0.004, 0.006], [0.006, 0.01], [0.003, 0.005]], { op: "-", k: 0.014 });
  });
  atasan(o, "#6b6257", { sampai: 0.45, r: [0.064, 0.06, 0.058], lebar: 1, perut: 0.02, panjang: 0.2 });
  lenganKulit(o, kulit, 0.042, 0.4, 360);
  celana(o, "#34353a", 400, o.t.paha + o.t.betis - 0.1, { pinggul: [0.15, 0.1, 0.12], paha: [0.092, 0.1], lutut: [0.075, 0.08], bawah: [0.07, 0.075] });
  bot(o, "#3c4a3a", "#1d211c", 0.15, 1);
  return o.jadi(w);
}

/** Anak band: rambut gondrong sebahu, hoodie, jin sempit. */
function dewa(w: string): object {
  const o = new Tokoh(laki({ paha: 0.45, betis: 0.445, bahu: [0.162, 0.272], tebal: [0.14, 0.13, 0.05, 0.075] }));
  const kulit = "#b98560", rambut = "#1c1716";
  kepala(o, { kulit, alis: rambut, rahang: 0.082, dagu: 0.027, pipi: 0.032, hidung: [0.02, 0.0155], telinga: 0.9, tebalAlis: 0.0075, bulu: 0.7, leher: 0.055 });
  rambutPendek(o, rambut, { tebal: 0.014, dahi: 0.005, jambul: 0.016, panjang: 0.06 });
  atasan(o, kain(w, 0.42), { sampai: 0.51, r: [0.064, 0.058, 0.054], lebar: 0.98, tudung: true });
  lenganKulit(o, kulit, 0.041, 0.46, 380);
  celana(o, "#23252b", 400, o.t.paha + o.t.betis - 0.03, { pinggul: [0.14, 0.095, 0.105], paha: [0.077, 0.084], lutut: [0.056, 0.061], bawah: [0.046, 0.052] });
  kets(o, "#a9a59b", "#d6d3ca");
  return o.jadi(w);
}

/** Relawan RT: rambut dan kumis beruban, kemeja lapangan, rompi relawan, bot karet. */
function gino(w: string): object {
  const o = new Tokoh(laki({ paha: 0.415, betis: 0.41, bahu: [0.17, 0.265], tebal: [0.17, 0.15, 0.058, 0.09] }));
  const kulit = "#97633f", uban = "#a5a29c";
  kepala(o, { kulit, alis: "#77736c", rahang: 0.094, dagu: 0.033, pipi: 0.04, hidung: [0.022, 0.02], telinga: 1.12, tebalAlis: 0.0095, bulu: 0.3, buka: 0.0155, leher: 0.06 });
  rambutPendek(o, uban, { tebal: 0.005, dahi: 0.045, jambul: 0.006 });
  o.tambah("kumis", uban, 70, [HEAD], (k) => o.diKepala(k, () => k.cermin(() => k.untai([[0.002, -0.066, 0.13], [0.024, -0.069, 0.124], [0.046, -0.082, 0.104]], [[0.009, 0.007], [0.01, 0.007], [0.003, 0.003]], { n: [0, 0, 1], k: 0.004 }))), { g: false, h: 0.003, lihat: ["muka"] });
  atasan(o, "#6d6a58", { sampai: 0.5, r: [0.066, 0.058, 0.052], lebar: 1.03, perut: 0.028, kerah: 0.04 });
  lenganKulit(o, kulit, 0.044, 0.45, 380);
  rompi(o, kain(w, 0.08), "#d9dad4");
  celana(o, "#3b3a34", 420, o.t.paha + o.t.betis - 0.12, { ...CELANA, pinggul: [0.152, 0.1, 0.122] });
  bot(o, "#2a2d2b", "#161817", 0.16, 1.03);
  return o.jadi(w);
}

const SEMUA = [sari, jaja, rojak, tini, dewa, gino];

/** Dibaca orang.py, satu tokoh per warna. */
export function orangModels(): Record<string, object> {
  return Object.fromEntries(SEMUA.map((buat, i) => [COLORS[i].id, buat(COLORS[i].hex)]));
}
