import * as THREE from "three";
import type { V3 } from "./sketsa.ts";

/** Cara bentuk digabung: tambah, kurangi, atau sisakan irisannya. */
type Op = "+" | "-" | "x";
/** Lebar dan tebal penampang lonjong. */
export type Tebal = readonly [number, number];
/** Satu cincin tabung: tinggi, geser x, geser z, jari-jari x, jari-jari z. */
export type Cincin = readonly [number, number, number, number, number];
export interface Opsi {
  op?: Op;
  /** Selebar apa pertemuannya dengan bentuk sebelumnya melebur, meter. */
  k?: number;
  rot?: V3;
}
interface Dasar { t: string; op: Op; k: number; dua: boolean; m?: number[]; isi?: Dasar[]; [ciri: string]: unknown }

export interface Lapis {
  n: string;
  /** Warna, sisi voxel, dan segitiga terbanyak. */
  w: string; h: number; b: number;
  /** Tulang yang boleh menggerakkannya. */
  t: readonly number[];
  /** Mendapat garis tepi. */
  g: boolean;
  /** 1 = kulit muka, 2 = bola mata, 3 = baju, 4 = ponco plastik. Dipakai bahan di avatar.ts. */
  j?: number;
  pangkat?: number;
  lunak?: number;
  isi?: Dasar[];
  /** Lapis tipis: mulai dari lapis lain yang digembungkan `geser` meter. */
  dari?: string; geser?: number;
  /** Lapis yang tidak dianggap menutupi lapis ini. */
  lihat?: readonly string[];
  /** Bergerak sendiri di atas kulit, jadi bayangannya tidak ikut dilukis ke kulit. */
  gerak?: boolean;
  /** Sapuan warna lembut: bentuk, warna, lebar pudar, kekuatan. */
  sapu?: { b: Dasar; w: string; l: number; a: number }[];
  jaring?: { p: number[]; i: number[]; n: number[]; w: string[] };
}

/** Kurva halus lewat titik-titik, untuk rambut dan tabung. */
function lunak(rows: readonly (readonly number[])[], per: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const [a, b, c, d] = [rows[Math.max(0, i - 1)], rows[i], rows[i + 1], rows[Math.min(rows.length - 1, i + 2)]];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      out.push(b.map((v, k) => v + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k])))));
    }
  }
  out.push([...rows[rows.length - 1]]);
  return out;
}

const ATAS = new THREE.Vector3(0, 1, 0);

/** Mencatat bentuk satu lapis. Semua ukuran meter, kecuali di dalam `di` yang diskala. */
export class Pahat {
  readonly isi: Dasar[] = [];
  private ke = this.isi;
  private m = new THREE.Matrix4();
  private dua = false;

  private catat(t: string, o: Opsi, c: V3, rot: V3 | undefined, ciri: Record<string, unknown>): this {
    const e = this.m.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))).setPosition(...c)).elements;
    this.ke.push({ t, op: o.op ?? "+", k: o.k ?? 0, dua: this.dua, m: [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], ...ciri });
    return this;
  }
  /** Ruang lokal: letak, putaran, skala. */
  di(c: V3, rot: V3, skala: number, isi: () => void): this {
    const old = this.m;
    this.m = old.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(skala, skala, skala)));
    isi();
    this.m = old;
    return this;
  }
  /** Bentuk di sisi kiri (+x) ditiru di sisi kanan. */
  cermin(isi: () => void): this {
    const old = this.dua;
    this.dua = true;
    isi();
    this.dua = old;
    return this;
  }
  /** Bentuk di dalamnya disatukan dulu, baru digabung ke lapis. */
  grup(o: Opsi, isi: () => void): this {
    const [ke, dua] = [this.ke, this.dua];
    const anak: Dasar[] = [];
    this.ke = anak;
    this.dua = false;
    isi();
    this.ke = ke;
    this.dua = dua;
    ke.push({ t: "grup", op: o.op ?? "+", k: o.k ?? 0, dua, isi: anak });
    return this;
  }

  bola(c: V3, r: V3, o: Opsi = {}): this {
    return this.catat("bola", o, c, o.rot, { r });
  }
  batang(a: V3, b: V3, r0: number, r1: number, o: Opsi = {}): this {
    return this.catat("untai", o, [0, 0, 0], undefined, { p: [a, b], j: [[r0, r0], [r1, r1]] });
  }
  /** Pita tebal yang meliuk. `n` = arah sisi pipihnya, satu untuk semua atau satu per titik. */
  untai(p: readonly V3[], j: readonly Tebal[], o: Opsi & { n?: V3 | readonly V3[]; per?: number } = {}): this {
    const per = o.per ?? 4;
    const n = o.n && (typeof o.n[0] === "number" ? p.map(() => o.n as V3) : (o.n as readonly V3[]));
    return this.catat("untai", o, [0, 0, 0], undefined, { p: lunak(p, per), j: lunak(j, per).map((r) => r.map((v) => Math.max(0.0015, v))), ...(n ? { n: lunak(n, per) } : {}) });
  }
  /** Tabung lonjong tegak. `b` = kebulatan ujung bawah dan atas. */
  tabung(c: readonly Cincin[], o: Opsi & { b?: Tebal; e?: number; at?: V3 } = {}): this {
    const naik = [...c].sort((x, y) => x[0] - y[0]);
    return this.catat("tabung", o, o.at ?? [0, 0, 0], o.rot, { c: lunak(naik, 5), b: o.b ?? [0.01, 0.01], e: o.e ?? 2 });
  }
  kotak(c: V3, s: V3, bulat: number, o: Opsi & { taper?: number } = {}): this {
    return this.catat("kotak", o, c, o.rot, { s, b: bulat, l: o.taper ?? 1 });
  }
  gelang(c: V3, r: Tebal, j: Tebal, o: Opsi = {}): this {
    return this.catat("gelang", o, c, o.rot, { r, j });
  }
  /** Membuang semua yang berada di arah `n` dari titik `c`. */
  buang(c: V3, n: V3, k = 0): this {
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(ATAS, new THREE.Vector3(...n).normalize()));
    return this.catat("bidang", { op: "x", k }, c, [e.x, e.y, e.z], {});
  }
}
