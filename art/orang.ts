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
const MATA: V3 = [0.0485, 0.002, 0.066];
const BOLA = 0.0385;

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
    k.cermin(() => k.bola([0.05, 0.001, 0.122], [0.0405, m.buka ?? 0.0265, 0.038], { op: "-", k: 0.012, rot: [0, 0.3, miring] }));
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
      const y = 0.047;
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

// ---------- Enam warga ----------

/** Kurir malam: kuncir kuda tinggi, jaket kurir, sarung tangan, bot karet. */
function sari(w: string): object {
  const o = new Tokoh({ kepala: 1.08, paha: 0.365, betis: 0.36, mata: 0.09, kx: 0.082, dada: 0.12, leher: 0.325, bahu: [0.148, 0.24], atas: 0.225, bawah: 0.215, tangan: 1.14, tebal: [0.13, 0.12, 0.055, 0.08] });
  const kulit = "#c98a5e", rambut = "#3a2230";
  kepala(o, { kulit, alis: rambut, rahang: 0.083, dagu: 0.026, pipi: 0.038, hidung: [0.018, 0.0155], telinga: 0.9, miring: 0.14, tebalAlis: 0.0095, miringAlis: 0.006, bulu: 2.2, leher: 0.043 });
  const ikat: V3 = [0, 0.142, -0.118];
  o.tambah("rambut", rambut, 900, [HEAD], (k) => o.diKepala(k, () => {
    k.bola([0, 0.045, -0.03], [0.12, 0.122, 0.12]);
    k.bola([0, -0.01, 0.1], [0.088, 0.088, 0.062], { op: "-", k: 0.02 });
    k.bola([0, -0.125, -0.02], [0.15, 0.07, 0.15], { op: "-", k: 0.02 });
    // Helai yang ditarik ke ikatan.
    for (const [a, e, w0] of [[8, 52, 0.022], [34, 46, 0.024], [62, 30, 0.026], [88, 8, 0.026], [112, -14, 0.026], [140, -26, 0.026], [168, -30, 0.024]] as const) for (const s of [1, -1]) {
      const p0 = batok(a * s, e, 0.004), p1 = batok(a * s * (a > 100 ? 1.02 : 1.25), (e + 74) / 2 + 4, 0.016);
      juntai(k, [p0, p1, tambah(ikat, [0.022 * s * Math.min(1, a / 60), 0, 0.004])], [[w0 * 0.55, 0.008], [w0, 0.014], [0.014, 0.012]]);
    }
    // Poni disibak ke kiri tokoh, lalu dua anak rambut di pelipis.
    gumpal(k, [[-14, 62, 0.012], [18, 58, 0.024], [52, 34, 0.02], [74, 6, 0.012]], [[0.014, 0.01], [0.027, 0.015], [0.024, 0.013], [0.004, 0.004]]);
    gumpal(k, [[-20, 66, 0.012], [2, 50, 0.022], [30, 33, 0.022], [50, 18, 0.018]], [[0.012, 0.009], [0.022, 0.013], [0.017, 0.011], [0.003, 0.003]]);
    gumpal(k, [[-16, 64, 0.012], [-44, 48, 0.02], [-68, 22, 0.014], [-78, -12, 0.012]], [[0.012, 0.009], [0.023, 0.013], [0.018, 0.011], [0.003, 0.003]]);
    juntai(k, [batok(80, 4, 0.004), batok(80, -22, 0.008), [0.112, -0.09, 0.034], [0.1, -0.13, 0.05]], [[0.01, 0.008], [0.012, 0.008], [0.009, 0.007], [0.002, 0.002]]);
    juntai(k, [batok(-80, 4, 0.004), batok(-80, -20, 0.008), [-0.112, -0.075, 0.034], [-0.104, -0.105, 0.05]], [[0.01, 0.008], [0.011, 0.008], [0.008, 0.006], [0.002, 0.002]]);
  }), { h: 0.0038 });
  o.ekor = [o.muka(ikat), o.muka([0, 0.0, -0.3])];
  o.tambah("kuncir", rambut, 460, [TAIL], (k) => o.diKepala(k, () => {
    const dari: V3 = [0, 0.05, -0.16];
    for (const [x, naik, ujung, tebal] of [[0, 0.075, -0.17, 0.032], [0.034, 0.055, -0.13, 0.027], [-0.034, 0.055, -0.15, 0.027], [0.02, 0.03, -0.08, 0.024], [-0.022, 0.028, -0.06, 0.024]] as const) {
      juntai(k, [tambah(ikat, [x * 0.3, 0, -0.004]), [x * 1.1, 0.142 + naik, -0.185], [x * 1.7, 0.1 + naik * 0.6, -0.262], [x * 1.6, -0.02 + naik * 0.2, -0.285], [x * 0.9, ujung, -0.255], [x * 0.3, ujung - 0.05, -0.225]], [[0.016, 0.014], [tebal, 0.021], [tebal * 1.12, 0.022], [tebal * 1.05, 0.02], [tebal * 0.7, 0.014], [0.003, 0.003]], { dari });
    }
  }), { h: 0.0042 });
  o.tambah("ikat", "#ffd34d", 90, [HEAD, TAIL], (k) => o.diKepala(k, () => k.gelang(tambah(ikat, [0, 0.004, -0.012]), [0.021, 0.021], [0.013, 0.014], { rot: [-0.95, 0, 0] })), { g: false, h: 0.003 });

  o.tambah("jaket", w, 900, [HIPS, CHEST, ...LENGAN], (k) => {
    badan(o, k, [[-0.05, 0, 0, 0.135, 0.108], [0.03, 0, 0, 0.14, 0.106], [0.1, 0, 0, 0.122, 0.094], [0.2, 0, 0.004, 0.135, 0.108], [0.3, 0, 0, 0.14, 0.1], [0.36, 0, -0.004, 0.105, 0.078], [0.4, 0, -0.008, 0.066, 0.062]]);
    lenganBaju(o, k, 0.415, [0.059, 0.053, 0.052]);
    k.gelang([0, o.p - 0.03, 0], [0.126, 0.099], [0.015, 0.022], { k: 0.008 });
    k.tabung([[o.p - 0.09, 0, 0, 0.122, 0.094], [o.p - 0.02, 0, 0, 0.12, 0.092]], { op: "-", k: 0.005, e: 2.4 });
    // Kerah tegak yang terbuka di depan.
    k.di([0, o.p + 0.395, -0.006], [-0.16, 0, 0], 1, () => {
      k.tabung([[-0.02, 0, 0, 0.078, 0.074], [0.055, 0, 0, 0.084, 0.082]], { k: 0.02, b: [0.01, 0.007] });
      k.tabung([[-0.05, 0, 0, 0.062, 0.058], [0.08, 0, 0, 0.074, 0.072]], { op: "-", k: 0.005 });
      k.kotak([0, 0.05, 0.09], [0.07, 0.12, 0.08], 0.01, { op: "-", k: 0.01, rot: [0, 0, 0.785] });
    });
    // Ritsleting berupa parit.
    k.untai([[0, o.p + 0.38, 0.085], [0, o.p + 0.2, 0.116], [0, o.p + 0.08, 0.1], [0, o.p - 0.02, 0.112]], [[0.004, 0.006], [0.004, 0.006], [0.004, 0.006], [0.004, 0.006]], { op: "-", k: 0.004 });
  }, { lihat: ["lengan"] });
  o.kulit("pita", "jaket", 0.0035, "#f4efe2", 200, (k) => {
    k.grup({ op: "x", k: 0.003 }, () => {
      k.tabung([[o.p + 0.168, 0, 0, 0.175, 0.2], [o.p + 0.2, 0, 0, 0.175, 0.2]], { b: [0.003, 0.003] });
      o.diLengan(k, () => k.tabung([[-0.15, 0, 0, 0.1, 0.1], [-0.12, 0, 0, 0.1, 0.1]], { b: [0.003, 0.003] }));
    });
  });
  lenganKulit(o, kulit, 0.042, 0.3, 560);
  o.kulit("sarung", "lengan", 0.0045, "#2d2b45", 230, (k) => o.diLengan(k, () => k.di([0, -o.t.atas - o.t.bawah, 0], [0, 0, 0], o.t.tangan, () => k.kotak([0, -0.043, 0.02], [0.12, 0.118, 0.2], 0.004, { op: "x", k: 0.004 }))));
  celana(o, "#34406e", 470, o.t.paha + o.t.betis - 0.14, { pinggul: [0.134, 0.098, 0.106], paha: [0.079, 0.087], lutut: [0.06, 0.066], bawah: [0.053, 0.058] });
  bot(o, "#f0a93c", "#4a3a4a", 0.155, 1.12);
  // Tali tas menyilang di dada, tasnya di punggung bawah.
  o.kulit("tali", "jaket", 0.006, "#2d2b45", 130, (k) => k.di([0, o.p + 0.2, 0], [0, 0, 0.72], 1, () => k.kotak([0, 0, 0], [0.62, 0.03, 0.5], 0.004, { op: "x", k: 0.004 })));
  o.tambah("tas", "#454066", 150, [CHEST, HIPS], (k) => k.kotak([-0.03, o.p + 0.14, -0.135], [0.2, 0.17, 0.085], 0.026, { rot: [0.06, 0, 0.12] }).kotak([-0.03, o.p + 0.185, -0.172], [0.212, 0.086, 0.03], 0.012, { k: 0.002, rot: [0.06, 0, 0.12] }));
  return o.jadi(w);
}

const SEMUA = [sari];

/** Dibaca orang.py, satu tokoh per warna. */
export function orangModels(): Record<string, object> {
  return Object.fromEntries(SEMUA.map((buat, i) => [COLORS[i].id, buat(COLORS[i].hex)]));
}
