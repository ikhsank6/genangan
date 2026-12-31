/** Titik di ruang model: x ke kiri, y ke atas, z ke depan. */
export type P2 = readonly [number, number];
export type V3 = readonly [number, number, number];
/** Rongga roda: tengah z, tengah y, jari-jari. */
export type Rongga = readonly [number, number, number];

export type Bentuk =
  | { t: "kotak"; c: V3; s: V3; r: V3; k: number; w: string }
  | { t: "silinder"; c: V3; r0: number; r1: number; l: number; a: "x" | "y" | "z"; w: string }
  | { t: "bola"; c: V3; r: V3; w: string }
  | { t: "batang"; a: V3; b: V3; r0: number; r1: number; w: string }
  | { t: "panel"; p: readonly P2[]; x: number; l: number; i: number; f: number; w: string; o: PanelOpsi }
  | { t: "lengkung"; x: number; z: number; y: number; r0: number; r1: number; ambang: number; l: number; w: string }
  | { t: "kaca"; p: readonly V3[]; cembung: number; w: string }
  | { t: "roda"; c: V3; r: number; l: number; w: string; jenis: "mobil" | "palang" | "jari"; n: number };

export interface PanelOpsi {
  /** Jari-jari terbesar untuk sudut siluet. */
  bulat?: number;
  /** Rongga roda yang dipotong dari panel. */
  rongga?: readonly Rongga[];
  /** Bodi besar: permukaannya dibagi supaya bisa dilengkungkan. */
  kulit?: boolean;
}
interface KotakOpsi { yaw?: number; pitch?: number; roll?: number; taper?: number }

/** Mencatat bentuk sebuah model. Blender yang membangun dan menghaluskannya (haluskan.py). */
export class Sketsa {
  readonly isi: Bentuk[] = [];

  box(x: number, y: number, z: number, w: number, h: number, l: number, color: string, o: KotakOpsi = {}): this {
    this.isi.push({ t: "kotak", c: [x, y, z], s: [w, h, l], r: [o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0], k: o.taper ?? 1, w: color });
    return this;
  }
  cyl(x: number, y: number, z: number, r0: number, r1: number, len: number, color: string, axis: "x" | "y" | "z" = "y"): this {
    this.isi.push({ t: "silinder", c: [x, y, z], r0, r1, l: len, a: axis, w: color });
    return this;
  }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: string): this {
    this.isi.push({ t: "bola", c: [x, y, z], r: [rx, ry, rz], w: color });
    return this;
  }
  rod(a: V3, b: V3, r0: number, r1: number, color: string): this {
    this.isi.push({ t: "batang", a, b, r0, r1, w: color });
    return this;
  }
  /** Panel dari siluet samping. Titik ditulis [depan, atas]; tepinya dibulatkan sedalam `inset`. */
  profile(p: readonly P2[], x: number, width: number, color: string, inset = 0.03, flat = 0.5, o: PanelOpsi = {}): this {
    this.isi.push({ t: "panel", p, x, l: width, i: inset, f: flat, w: color, o });
    return this;
  }
  /** Spatbor: pelat melengkung di bidang samping. Sudut 0 = depan, 90 derajat = atas. */
  arc(cz: number, cy: number, r: number, from: number, to: number, width: number, thick: number, color: string): this {
    const pts: P2[] = [];
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      pts.push([cz + Math.cos(a) * (r + thick), cy + Math.sin(a) * (r + thick)]);
    }
    for (let i = n; i >= 0; i--) {
      const a = from + ((to - from) * i) / n;
      pts.push([cz + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return this.profile(pts, 0, width, color, 0.007, 0.66, { bulat: 0 });
  }
  /** Bibir rongga roda, terbuka di bawah ambang. */
  arch(x: number, z: number, y: number, r0: number, r1: number, sill: number, width: number, color: string): this {
    this.isi.push({ t: "lengkung", x, z, y, r0, r1, ambang: sill, l: width, w: color });
    return this;
  }
  /** Kaca segi empat. `bulge` = seberapa jauh tengahnya mencembung keluar. */
  pane(p: readonly V3[], color: string, bulge = 0): this {
    this.isi.push({ t: "kaca", p, cembung: bulge, w: color });
    return this;
  }
  wheel(c: V3, r: number, width: number, rim: string, jenis: "mobil" | "palang" | "jari", spokes: number): this {
    this.isi.push({ t: "roda", c, r, l: width, w: rim, jenis, n: spokes });
    return this;
  }
}

export const RUBBER = "#131416";
export const CHROME = "#c9ced2";
export const STEEL = "#8b9298";

/** Lengkungan bodi: ujung depan dan belakang membulat dilihat dari atas, sisi dan atapnya sedikit cembung. */
export interface Lekuk {
  /** Setengah lebar dan setengah panjang bodi. */
  setengah: number;
  panjang: number;
  /** Mulai membulat di |z| ini, lalu seberapa menyempit dan seberapa mundur sudutnya. */
  mulai: number;
  sempit: number;
  mundur: number;
  /** Tinggi bagian terlebar, dan seberapa cembung sisinya per meter kuadrat. */
  pinggang: number;
  sisi: number;
  /** Cembung kap dan atap di tepi, dengan tinggi mulai atap. */
  kap: number;
  atap: number;
  tinggiAtap: number;
  /** Hanya melengkungkan yang di depan z ini. */
  dari?: number;
}
export interface Model {
  bagian: Record<string, Sketsa>;
  lekuk?: Lekuk;
  /** 1 = kendaraan pemain, 0 = rintangan di jalan. */
  rinci: 0 | 1;
  /** Jumlah segitiga terbanyak per bagian. Model hanya dipotret, jadi biasanya tidak perlu diisi. */
  batas?: Record<string, number>;
  /** Data yang dibaca klien. */
  data: Record<string, unknown>;
}
