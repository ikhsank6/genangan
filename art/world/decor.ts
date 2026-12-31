import * as THREE from "three";
import { baseDepth, BUMPS, CANAL, FINISH_S, headingAt, LAWAN, OBSTACLES, roadEdge, SAFE_POSTS, S_MAX, S_MIN, toWorld, TUNNEL, walkEdge } from "../../shared/map.ts";
import { TRUK } from "../../shared/config.ts";
import { Builder, mulberry } from "./builder.ts";
import { electricBus, parkedCar } from "./cars.ts";
import { signAspect, signUv, type SignId } from "./signs.ts";
import { CHUNK, KERB, kerbTop, yardWidth } from "./terrain.ts";

export interface Lamp { x: number; y: number; z: number; color: number; power: number; flicker: number }
/** Tempat berdiri di teras rumah, menghadap jalan. `y` = lantainya. */
export interface Porch { x: number; y: number; z: number; yaw: number }
export interface ChunkParts { solid: Builder; glow: Builder; tower: Builder; sign: Builder; neon: Builder; halo: Builder; leaf: Builder }

const WALLS = ["#d8c9a4", "#9fc0ad", "#a9c2d2", "#d9ab84", "#dcd6c8", "#cf9f90", "#b9bc9c"];
/** Tenda ruko: dua warna bergantian. */
const AWNINGS = [["#c8452f", "#e8dcc2"], ["#2f7f86", "#dfe5da"], ["#d9912f", "#efe3c6"], ["#3f8a4d", "#e6e2c8"], ["#3a62a8", "#dfe4e8"]] as const;
const ROOFS = ["#a8573a", "#93482f", "#7a5a4a", "#b5674a"];
const LEAF = ["#6f9c3e", "#86ab48", "#5a8a40"];
const WOOD = "#6b4d35";
const STEEL = "#6d757c";
const WARM = "#ffd08a";

/** Mulut jalan samping tempat truk masuk dan keluar, di kanan Jalan Rasuna Said. */
const SIDE_STREETS = LAWAN ? [LAWAN.to, LAWAN.from] : [];
const SIDE_HALF = 5;
const inSideStreet = (from: number, to: number): number | undefined => SIDE_STREETS.find((s) => to > s - SIDE_HALF && from < s + SIDE_HALF);

const rngFor = (n: number): (() => number) => mulberry(7919 * (n + 3));
const pickOf = <T>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)];

export class Decor {
  readonly lamps: Lamp[] = [];
  readonly porches: Porch[] = [];
  readonly chunks: ChunkParts[] = [];

  constructor(count: number) {
    for (let i = 0; i < count; i++) this.chunks.push({ solid: new Builder(), glow: new Builder(), tower: new Builder(), sign: new Builder(), neon: new Builder(), halo: new Builder(), leaf: new Builder() });
    this.posSiaga();
    this.komplek();
    this.underpass();
    this.protokol();
    this.flyover();
    this.obstacles();
    this.trafficAbove();
    for (const s of BUMPS) this.bump(s);
    // Benda dari kejadian nyata di docs/gameplay.md. Orangnya ada di warga.ts.
    this.noodleCart(-20.4, -8.2, -Math.PI / 2 - 0.4);
    this.ferryCart(52, -(walkEdge(52, -1) + 1.15));
    this.porch(118, -1);
    this.streetSign(535, 1, "jalan");
  }

  private part(s: number): ChunkParts {
    return this.chunks[Math.min(this.chunks.length - 1, Math.max(0, Math.floor((s - S_MIN) / CHUNK)))];
  }
  private lamp(s: number, d: number, y: number, color: string, power: number, flicker = 0): void {
    const p = toWorld(s, d);
    this.lamps.push({ x: p.x, y, z: p.z, color: new THREE.Color(color).getHex(), power, flicker });
  }
  /** Papan nama menghadap z lokal. */
  private sign(b: Builder, id: SignId, x: number, y: number, z: number, h: number, back = true): void {
    const w = h * signAspect(id);
    b.quad([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], "#ffffff", signUv(id));
    if (back) b.quad([[x + w / 2, y, z - 0.05], [x - w / 2, y, z - 0.05], [x - w / 2, y + h, z - 0.05], [x + w / 2, y + h, z - 0.05]], "#ffffff", signUv(id));
  }

  /** Pendar di belakang lampu. Menghadap z lokal. */
  private halo(b: Builder, x: number, y: number, z: number, w: number, h: number, color: string): void {
    b.quad([[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]], color, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }

  /** Papan neon bertulisan, lengkap dengan pendar dan pantulan di air. */
  private neonSign(s: number, d: number, turn: number, id: SignId, x: number, y: number, z: number, h: number, color: string, power = 1.6): void {
    const c = this.part(s);
    c.neon.at(s, d, turn);
    this.sign(c.neon, id, x, y, z, h, false);
    c.halo.at(s, d, turn);
    this.halo(c.halo, x, y + h / 2, z + 0.1, h * signAspect(id) * 1.7, h * 4.2, color);
    const f = toWorld(s, d);
    const a = headingAt(s) + turn;
    this.lamps.push({ x: f.x + Math.cos(a) * x + Math.sin(a) * (z + 1), y: y + h / 2, z: f.z - Math.sin(a) * x + Math.cos(a) * (z + 1), color: new THREE.Color(color).getHex(), power, flicker: 0 });
  }

  /** Minimarket dengan etalase terang. Nama tokonya fiktif. */
  private minimart(s: number, side: -1 | 1, back: number): void {
    const { solid: b, glow, halo } = this.part(s);
    const d = side * (walkEdge(s, side) + back);
    const turn = (side * Math.PI) / 2;
    const y = KERB;
    b.at(s, d, turn);
    b.box(0, y + 2, -3.6, 12, 4, 7, "#c9c5bc");
    b.box(0, y + 3.95, 0.2, 12.4, 1.15, 0.7, "#ffffff");
    b.box(0, y + 3.32, 0.56, 12.4, 0.12, 0.05, "#a8322c");
    b.box(0, y + 0.1, 0.9, 12, 0.2, 2, "#a39d92");
    glow.at(s, d, turn);
    glow.box(0, y + 4.52, 0.55, 12.4, 0.1, 0.06, "#c4463c");
    glow.box(0, y + 3.2, 0.55, 12.4, 0.08, 0.06, "#d9d2c2");
    for (const x of [-4.2, 0, 4.2]) {
      glow.box(x, y + 1.6, -0.08, 3.8, 2.7, 0.06, "#dfe3e0");
      b.box(x + 2.05, y + 1.6, 0, 0.16, 2.8, 0.16, "#ffffff");
      for (let i = 0; i < 6; i++) for (const q of [0.75, 1.5, 2.2]) b.box(x - 1.5 + i * 0.6, y + q, -0.02, 0.46, 0.42, 0.04, ["#9c4a42", "#b08a48", "#5b7d5c", "#54698a", "#cfcac0"][(i + Math.round(q * 4) + Math.round(x)) % 5 < 0 ? 0 : (i + Math.round(q * 4) + Math.round(Math.abs(x))) % 5]);
    }
    for (const [x, c] of [[-4.6, "#a8322c"], [4.6, "#3f6a78"]] as const) {
      b.box(x, y + 0.85, 1.5, 0.05, 1.5, 0.05, STEEL);
      b.gable(x, y + 1.6, 1.5, 1.9, 0.35, 1.9, c);
      b.box(x, y + 0.72, 1.5, 0.7, 0.05, 0.7, "#ffffff");
    }
    halo.at(s, d, turn);
    this.halo(halo, 0, y + 1.8, 0.6, 17, 7, "#d5dcdc");
    this.neonSign(s, d, turn, "mart", 0, y + 3.5, 0.58, 0.88, "#e0564a", 1.5);
    this.lamp(s - 4, d - side * 1.4, y + 2.2, "#dfe6e4", 2);
    this.lamp(s + 4, d - side * 1.4, y + 2.2, "#dfe6e4", 2);
  }

  /** Batang bercabang dan mahkota dari lembar daun yang saling silang. */
  private tree(s: number, d: number, rng: () => number, size = 1): void {
    const { solid: b, leaf } = this.part(s);
    const yaw = rng() * 6;
    const h = (2.8 + rng() * 1.6) * size;
    b.at(s, d, yaw).rod([0, KERB - 0.1, 0], [0, KERB + h, 0], 0.17 * size, 0.1 * size, "#5b4d40", 7);
    // Batang bawah dicat kapur, seperti pohon di tepi jalan Jakarta.
    b.cyl(0, KERB + 0.55, 0, 0.175 * size, 0.165 * size, 1.1, "#c9c5bb", 7);
    const top = [0, KERB + h * 0.8, 0] as const;
    const tint = new THREE.Color(pickOf(rng, LEAF));
    const mid: [number, number, number] = [0, KERB + h + 0.55 * size, 0];
    leaf.at(s, d, yaw);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const up = (i / (n - 1)) * 1.7 - 0.55;
      const out = Math.sqrt(Math.max(0.1, 1 - ((up - 0.3) / 1.35) ** 2)) * 1.25 * size;
      const c: [number, number, number] = [Math.cos(a) * out, mid[1] + up * size, Math.sin(a) * out];
      if (i % 3 === 0) b.rod(top, [c[0] * 0.7, c[1] - 0.25 * size, c[2] * 0.7], 0.06 * size, 0.025 * size, "#5b4d40", 5);
      leaf.frond(c, (1.05 + rng() * 0.45) * size, a + rng(), mid, tint.clone().multiplyScalar(0.72 + (up + 0.55) * 0.3 + rng() * 0.15));
    }
  }

  private palm(s: number, d: number, rng: () => number, size = 1): void {
    const { solid: b, leaf } = this.part(s);
    const h = (6.2 + rng() * 2.4) * size;
    const lean = (rng() - 0.5) * 0.9;
    b.at(s, d, rng() * 6).rod([0, KERB - 0.1, 0], [lean * 0.4, KERB + h * 0.5, 0], 0.21 * size, 0.15 * size, "#8a7a66", 7);
    b.rod([lean * 0.4, KERB + h * 0.5, 0], [lean, KERB + h, 0], 0.15 * size, 0.12 * size, "#8f806b", 7);
    b.ball(lean, KERB + h, 0, 0.24 * size, 0.3 * size, 0.24 * size, "#6f7a3c", 6, 4);
    const root = toWorld(s, d);
    leaf.frame(root.x + Math.cos(b.yaw) * lean, root.z - Math.sin(b.yaw) * lean, 0);
    const tint = new THREE.Color(pickOf(rng, LEAF));
    for (let i = 0; i < 13; i++) {
      const up = i < 5 ? 0.95 : i < 9 ? 0.45 : -0.1;
      leaf.palm([0, KERB + h + 0.15, 0], (2.9 + rng() * 0.8) * size, i * 2.4 + rng() * 0.4, up, tint.clone().multiplyScalar(0.78 + up * 0.25 + rng() * 0.12));
    }
  }

  /** Tiang listrik dengan kabel melendut ke tiang berikutnya. */
  private poles(from: number, to: number, side: -1 | 1): void {
    const gap = 24;
    const at = (s: number, dx: number, y: number): [number, number, number] => {
      const p = toWorld(s, side * (walkEdge(s, side) + 1.3 + dx));
      return [p.x, y, p.z];
    };
    for (let s = from; s <= to; s += gap) {
      const { solid, glow } = this.part(s);
      const d = side * (walkEdge(s, side) + 1.3);
      solid.at(s, d).cyl(0, 3.8 + KERB, 0, 0.12, 0.08, 7.6, "#77736b", 6);
      solid.box(0, 7.4 + KERB, 0, 1.5, 0.1, 0.1, WOOD);
      solid.box(side * 0.75, 5.6 + KERB, 0, 1.5, 0.06, 0.06, STEEL);
      glow.at(s, d).box(side * 1.45, 5.54 + KERB, 0, 0.45, 0.08, 0.2, "#ffdca6");
      this.lamp(s, d - side * 1.45, 5.3 + KERB, "#ffcf8e", 1);
      if (s + gap > to) continue;
      for (const off of [-0.6, 0, 0.6]) for (let i = 0; i < 4; i++) {
        const sag = (t: number): number => 7.45 + KERB - Math.sin(t * Math.PI) * 0.7;
        solid.beam(at(s + (gap * i) / 4, off, sag(i / 4)), at(s + (gap * (i + 1)) / 4, off, sag((i + 1) / 4)), 0.03, 0.03, "#22262a");
      }
    }
  }

  // ---------- Pos Siaga ----------

  private posSiaga(): void {
    const rng = rngFor(1);
    const { solid, glow, sign } = this.part(-20);
    // Warung tenda di kiri: terpal biru di atas rangka bambu, spanduk melingkar di tiga sisi.
    const s = -16;
    const d = -(walkEdge(s, -1) + 3.1);
    const y = KERB;
    solid.at(s, d, -Math.PI / 2);
    for (const x of [-2.7, 2.7]) for (const z of [-1.8, 1.8]) solid.cyl(x, y + 1.25, z, 0.05, 0.05, 2.5, "#9a7b4a", 6);
    solid.gable(0, y + 2.5, 0, 6.2, 0.75, 4.4, "#3a5a80");
    solid.quad([[-3.1, y + 2.49, -2.2], [3.1, y + 2.49, -2.2], [3.1, y + 2.49, 2.2], [-3.1, y + 2.49, 2.2]], "#2a405c");
    solid.quad([[-3.1, y, -2.15], [-3.1, y + 2.5, -2.15], [3.1, y + 2.5, -2.15], [3.1, y, -2.15]], "#3a4a63");
    solid.quad([[-3.1, y, -2.1], [3.1, y, -2.1], [3.1, y + 2.5, -2.1], [-3.1, y + 2.5, -2.1]], "#5c6f8f");
    solid.box(0, y + 0.74, 0.55, 4.4, 0.06, 0.8, "#b98a58");
    for (const x of [-2, 2]) solid.box(x, y + 0.36, 0.55, 0.08, 0.72, 0.6, WOOD);
    solid.box(0, y + 0.42, 1.5, 4.2, 0.06, 0.3, "#b98a58");
    for (const x of [-1.8, 1.8]) solid.box(x, y + 0.2, 1.5, 0.08, 0.4, 0.26, WOOD);
    solid.box(-1.4, y + 0.55, -1.2, 1.5, 1.1, 0.7, "#8d9499");
    solid.cyl(-1.7, y + 1.2, -1.2, 0.28, 0.34, 0.2, "#30353a", 10);
    solid.cyl(1.2, y + 0.9, 0.5, 0.1, 0.12, 0.28, "#c84a3a", 8);
    solid.cyl(0.6, y + 0.86, 0.6, 0.06, 0.07, 0.18, "#e9e3d2", 8);
    solid.cyl(-0.6, y + 0.84, 0.55, 0.16, 0.18, 0.12, "#4b8f63", 8);
    sign.at(s, d, -Math.PI / 2);
    const uv = signUv("warung");
    sign.quad([[-3.0, y + 1.72, 2.24], [3.0, y + 1.72, 2.24], [3.0, y + 2.47, 2.24], [-3.0, y + 2.47, 2.24]], "#ffffff", uv);
    sign.quad([[3.0, y + 1.72, 2.2], [-3.0, y + 1.72, 2.2], [-3.0, y + 2.47, 2.2], [3.0, y + 2.47, 2.2]], "#d8dbd2", uv);
    glow.at(s, d, -Math.PI / 2);
    const { halo } = this.part(s);
    halo.at(s, d, -Math.PI / 2);
    this.halo(halo, 0, y + 2.1, 0.75, 3.6, 3.2, "#ffb347");
    glow.ball(0, y + 2.1, 0.4, 0.13, 0.17, 0.13, WARM, 8, 6);
    glow.ball(2.2, y + 2.15, 1.7, 0.08, 0.1, 0.08, WARM, 6, 4);
    this.lamp(s, d + 0.8, y + 1.95, "#ffb45e", 2.4);

    // Pos ronda di kanan.
    const rd = walkEdge(-20, 1) + 2.4;
    solid.at(-20, rd, Math.PI / 2);
    solid.box(0, y + 0.25, 0, 3.4, 0.5, 2.6, "#a7a08f");
    for (const x of [-1.5, 1.5]) for (const z of [-1.1, 1.1]) solid.box(x, y + 1.5, z, 0.12, 2.1, 0.12, "#e4dfd2");
    solid.box(0, y + 1.0, -1.15, 3.2, 1.0, 0.1, "#b9cbbf");
    solid.box(-1.55, y + 0.85, 0, 0.1, 0.7, 2.3, "#b9cbbf");
    solid.gable(0, y + 2.5, 0, 4.2, 0.95, 3.6, ROOFS[0]);
    solid.cyl(1.2, y + 1.9, 1.05, 0.12, 0.12, 0.7, "#8a6a42", 8);
    sign.at(-20, rd, Math.PI / 2);
    this.sign(sign, "siaga", 0, y + 2.02, 1.32, 0.46, false);
    glow.at(-20, rd, Math.PI / 2).box(0, y + 2.4, 0, 0.7, 0.06, 0.12, "#e6f0ff");
    this.lamp(-20, rd - 0.6, y + 2.2, "#dbe8ff", 1.3);

    for (let i = 0; i < 5; i++) this.tree(-38 + i * 7.5, 13.5 + rng() * 4, rng, 1.1);
    for (let i = 0; i < 4; i++) this.tree(-36 + i * 10.5, -14.5 - rng() * 3, rng, 1.2);
    // Kursi plastik, benda wajib di setiap pos.
    for (const [cs, cd, c] of [[-23.4, 6, "#c8403a"], [-24.6, 5.4, "#3d6288"], [-13.4, -6.1, "#c8403a"]] as const) this.chair(cs, cd, c, rng() * 6);
    solid.wall(S_MIN, -28, (q) => walkEdge(q, 1) + 0.6, 1, () => KERB, () => KERB + 1.6, 0.18, "#b9b2a2");
    solid.wall(S_MIN, -28, (q) => -walkEdge(q, -1) - 0.6, -1, () => KERB, () => KERB + 1.6, 0.18, "#b9b2a2");
    // Ujung jalan ditutup barikade.
    solid.at(S_MIN + 0.6, 0);
    solid.box(0, 1.2, 0, 14, 1.2, 0.3, "#b9b2a2");
  }

  private chair(s: number, d: number, color: string, yaw: number): void {
    const b = this.part(s).solid.at(s, d, yaw);
    const y = Math.max(KERB, -baseDepth(s, d));
    b.box(0, y + 0.42, 0, 0.42, 0.05, 0.42, color);
    b.box(0, y + 0.68, -0.2, 0.42, 0.46, 0.04, color, { pitch: -0.12 });
    for (const x of [-0.17, 0.17]) for (const z of [-0.17, 0.17]) b.box(x, y + 0.2, z, 0.04, 0.42, 0.04, color);
  }

  // ---------- Benda dari cerita warga ----------

  /** Gerobak mie ayam: lemari kaca, dandang, dan mangkuk. Pembeli di sisi z positif. */
  private noodleCart(s: number, d: number, turn: number): void {
    const { solid: b, glow } = this.part(s);
    const y = KERB;
    b.at(s, d, turn);
    for (const z of [-0.36, 0.36]) {
      b.cyl(0.3, y + 0.3, z, 0.3, 0.3, 0.06, "#1f2023", 12, "z");
      b.cyl(0.3, y + 0.3, z, 0.2, 0.2, 0.07, "#c9ced1", 10, "z");
    }
    b.box(-0.68, y + 0.2, 0, 0.07, 0.4, 0.5, WOOD);
    b.box(0, y + 0.72, 0, 1.6, 0.66, 0.64, "#3f6b8f");
    b.box(0, y + 0.6, 0, 1.62, 0.09, 0.66, "#f1f4ee");
    b.box(0, y + 1.07, 0, 1.74, 0.05, 0.76, "#b98a58");
    for (const x of [-0.8, 0.8]) for (const z of [-0.31, 0.31]) b.box(x, y + 1.6, z, 0.05, 1.04, 0.05, "#f1f4ee");
    b.box(0, y + 2.14, 0.05, 1.98, 0.07, 1.1, "#9c3028", { pitch: 0.1 });
    // Lemari: mie kuning, sawi, dan ayam di belakang bingkainya.
    b.box(-0.4, y + 1.36, 0, 0.72, 0.04, 0.5, "#e9e3d2");
    b.box(-0.4, y + 1.66, 0, 0.76, 0.05, 0.54, "#3f6b8f");
    for (const [x, c] of [[-0.6, "#ffd45e"], [-0.38, "#ffd45e"], [-0.17, "#76944c"]] as const) b.ball(x, y + 1.16, 0.08, 0.11, 0.08, 0.16, c, 7, 4);
    for (const x of [-0.58, -0.36, -0.16]) b.ball(x, y + 1.43, 0.06, 0.09, 0.06, 0.14, "#d98a4a", 6, 4);
    b.cyl(0.42, y + 1.24, -0.06, 0.24, 0.24, 0.3, "#c9ced1", 12);
    b.cyl(0.42, y + 1.41, -0.06, 0.25, 0.08, 0.07, "#eef1f5", 12);
    for (let i = 0; i < 4; i++) b.cyl(0.06, y + 1.12 + i * 0.045, 0.2, 0.06, 0.1, 0.045, i % 2 ? "#f1f4ee" : "#bfe3f2", 9);
    for (const [x, c] of [[0.24, "#e23c2e"], [0.34, "#3a2320"]] as const) b.cyl(x, y + 1.2, 0.29, 0.035, 0.025, 0.2, c, 7);
    for (const z of [-0.24, 0.24]) b.rod([-0.86, y + 1.0, z], [-1.22, y + 1.06, z], 0.025, 0.025, WOOD);
    b.rod([-1.22, y + 1.06, -0.28], [-1.22, y + 1.06, 0.28], 0.025, 0.025, STEEL);
    glow.at(s, d, turn).ball(0, y + 1.94, 0.1, 0.08, 0.1, 0.08, WARM, 7, 5);
  }

  /** Ojek gerobak yang menunggu di tepi jalan. Papan ongkosnya menghadap yang datang. */
  private ferryCart(s: number, d: number): void {
    const { solid: b, sign } = this.part(s);
    const y = KERB;
    b.at(s, d, 0.08);
    const wood = ["#8a6340", "#7b5636", "#936c48"];
    for (let i = 0; i < 6; i++) b.box(-0.5 + i * 0.2, y + 0.62, 0, 0.18, 0.05, 2.1, wood[i % 3]);
    for (const x of [-0.58, 0.58]) {
      b.box(x, y + 0.7, 0, 0.07, 0.3, 2.2, "#3d6288");
      b.cyl(x * 1.14, y + 0.34, 0, 0.34, 0.34, 0.07, "#1f2023", 12, "x");
      b.cyl(x * 1.14, y + 0.34, 0, 0.24, 0.24, 0.08, "#c9ced1", 10, "x");
      b.rod([x * 0.8, y + 0.62, -1.0], [x * 0.8, y + 0.96, -1.45], 0.028, 0.028, "#5d4028");
    }
    b.rod([-0.5, y + 0.96, -1.45], [0.5, y + 0.96, -1.45], 0.028, 0.028, "#3f464b");
    // Batu pengganjal roda dan tambang.
    b.ball(-0.66, y + 0.08, -0.4, 0.13, 0.1, 0.12, "#a7a08f", 6, 4);
    b.ball(0.2, y + 0.72, 0.6, 0.22, 0.1, 0.22, "#c9a24b", 8, 4);
    for (const x of [-0.6, 0.6]) b.rod([x, y + 0.6, 0.94], [x, y + 2.0, 0.94], 0.03, 0.026, "#9a7b4a");
    b.at(s, d, 0.08 + Math.PI);
    b.box(0, y + 1.76, -0.94, 1.74, 0.42, 0.03, WOOD);
    this.sign(sign.at(s, d, 0.08 + Math.PI), "gerobak", 0, y + 1.59, -0.915, 0.34);
  }

  /** Teras semen di tepi jalan. Lantainya kering, jadi orang bisa duduk di balainya. */
  private porch(s: number, side: -1 | 1): void {
    const { solid: b, glow } = this.part(s);
    const d = side * (walkEdge(s, side) + 1.15);
    const turn = (side * Math.PI) / 2;
    const y = KERB;
    b.at(s, d, turn);
    b.box(0, y + 0.15, 0, 3.6, 0.3, 1.9, "#d8c3a8");
    b.box(0, y + 0.31, 0, 3.4, 0.02, 1.7, "#c97a5a");
    for (const x of [-1.65, 1.65]) for (const z of [-0.8, 0.8]) b.box(x, y + (z > 0 ? 1.4 : 1.55), z, 0.09, z > 0 ? 2.2 : 2.5, 0.09, "#2f8f6b");
    b.box(0, y + 2.66, 0.05, 4.1, 0.06, 2.4, "#4d6a88", { pitch: 0.17 });
    for (let x = -1.8; x <= 1.8; x += 0.4) b.box(x, y + 2.7, 0.05, 0.06, 0.05, 2.4, "#7d93ad", { pitch: 0.17 });
    b.box(-0.55, y + 0.72, -0.45, 2.0, 0.06, 0.66, "#d2ab6a");
    for (const x of [-1.4, 0.3]) for (const z of [-0.7, -0.2]) b.box(x, y + 0.5, z, 0.07, 0.4, 0.07, "#9a7b4a");
    b.cyl(1.05, y + 0.46, 0.45, 0.13, 0.17, 0.28, "#b5563a", 10);
    b.cyl(1.05, y + 0.585, 0.45, 0.155, 0.155, 0.01, "#6f8a94", 10);
    this.pot(b, 1.35, y + 0.32, -0.5, rngFor(118));
    glow.at(s, d, turn).ball(0.4, y + 2.34, 0.1, 0.08, 0.1, 0.08, WARM, 7, 5);
    this.lamp(s, d - side * 0.4, y + 2.2, "#ffcf8e", 1.3);
  }

  /** Papan nama jalan bertiang, menghadap yang datang dari Pos Siaga. */
  private streetSign(s: number, side: -1 | 1, id: SignId): void {
    const { solid: b, sign } = this.part(s);
    const d = side * (walkEdge(s, side) + 1.3);
    const y = kerbTop(s);
    const h = 0.6;
    b.at(s, d, Math.PI);
    b.cyl(0, y + 1.6, -0.06, 0.055, 0.045, 3.2, STEEL, 7);
    b.box(0, y + 2.55 + h / 2, -0.025, h * signAspect(id) + 0.1, h + 0.1, 0.03, "#f1f4ee");
    this.sign(sign.at(s, d, Math.PI), id, 0, y + 2.55, 0, h);
  }

  // ---------- Komplek ----------

  private komplek(): void {
    const free = (s: number, side: number): boolean => !(side === 1 && s > 183 && s < 209) && !SAFE_POSTS.some((p) => p.side === side && s > p.from - 8 && s < p.to + 8);
    for (const side of [-1, 1] as const) {
      const rng = rngFor(side + 10);
      let s = 9;
      while (s < 344) {
        const w = 10 + rng() * 3.5;
        const mid = s + w / 2;
        const room = yardWidth(mid, side);
        if (!free(mid, side)) { s += w; continue; }
        if (room > 15 && rng() < 0.62) {
          this.shop(mid - w / 4, side, w / 2, rng);
          this.shop(mid + w / 4, side, w / 2, rng);
        } else if (room > 15) this.house(mid, side, w - 0.6, rng);
        else {
          this.part(mid).solid.wall(s, s + w, (q) => side * (walkEdge(q, side) + 2.3), side, () => KERB, () => KERB + 1.9, 0.16, pickOf(rng, WALLS));
          if (room > 5) this.tree(mid, side * (walkEdge(mid, side) + 4), rng, 0.9);
        }
        s += w;
      }
    }
    this.poles(14, 338, 1);
    this.kampung();
    this.minimart(196, 1, 4.6);

    // Gapura.
    const { solid, sign } = this.part(4);
    solid.at(4, 0);
    const e = walkEdge(4, 1) + 0.7;
    for (const x of [-e, e]) solid.box(x, 2.6, 0, 0.7, 5.2, 0.7, "#cfc6b2");
    solid.box(0, 5.2, 0, e * 2 + 1.6, 0.9, 0.5, "#2f5d45");
    sign.at(4, 0, Math.PI);
    this.sign(sign, "komplek", 0, 4.82, 0.27, 0.76, false);

    // Teras pos ronda, tempat aman pertama.
    const p = SAFE_POSTS[1];
    const d = -(walkEdge(p.s, -1) + 1.6);
    const part = this.part(p.s);
    const b = part.solid.at(p.s, d, -Math.PI / 2);
    for (const x of [-3.2, 0, 3.2]) b.box(x, KERB + 1.25, 1, 0.14, 2.5, 0.14, "#e4dfd2");
    b.box(0, KERB + 1.3, -1.3, 7, 2.6, 0.16, "#c9d4c8");
    b.gable(0, KERB + 2.55, 0, 8, 1.1, 4, ROOFS[1]);
    b.box(0, KERB + 0.35, -0.5, 5, 0.12, 1.1, "#b98a58");
    part.sign.at(p.s, d, -Math.PI / 2);
    this.sign(part.sign, "ronda", 0, KERB + 2.05, 1.12, 0.5, false);
    part.glow.at(p.s, d, -Math.PI / 2).box(0, KERB + 2.45, 0.2, 0.9, 0.06, 0.12, "#fff0d2");
    this.lamp(p.s, d + 1.4, KERB + 2.2, "#ffe0ab", 1.6);
    this.chair(p.s + 3, d + 2.4, "#3d6288", 1);
  }

  /** Deretan rumah di belakang, bentuknya lebih sederhana karena hanya terlihat dari jauh. */
  private kampung(): void {
    const rng = rngFor(90);
    for (const side of [-1, 1] as const) for (let s = -34; s < 350; s += 11) {
      const e = walkEdge(s, side);
      const room = yardWidth(s, side);
      if (side === 1 && s > 184 && s < 208) continue;
      for (let out = s < 6 ? 19 : 22; out < Math.min(66, room - 6); out += 12 + rng() * 4) {
        const at = s + (rng() - 0.5) * 3;
        const w = 7 + rng() * 3;
        const h = rng() < 0.35 ? 5.6 : 3.1;
        const { solid: b, glow } = this.part(at);
        const turn = (side * Math.PI) / 2 + (rng() - 0.5) * 0.2;
        b.at(at, side * (e + out), turn);
        b.box(0, KERB + h / 2, 0, w, h, 7, pickOf(rng, WALLS));
        b.gable(0, KERB + h, 0, w + 1, 1.6, 8, pickOf(rng, ROOFS));
        if (rng() < 0.7) glow.at(at, side * (e + out), turn).box((rng() - 0.5) * w * 0.6, KERB + h - 1.4, 3.52, 0.9, 0.8, 0.04, WARM);
        if (rng() < 0.4) this.tree(at + 5, side * (e + out + 4), rng, 1.2);
      }
    }
  }

  private house(s: number, side: -1 | 1, w: number, rng: () => number): void {
    const { solid: b, glow } = this.part(s);
    const front = side * (walkEdge(s, side) + 2.3);
    const turn = (side * Math.PI) / 2;
    b.at(s, front, turn);
    glow.at(s, front, turn);
    const y = KERB;
    const wall = pickOf(rng, WALLS);
    const trim = pickOf(rng, ["#f0ede4", "#7c6a58", "#4d5a55"]);
    const two = rng() < 0.4;
    const h = two ? 5.8 : 3.1;
    const bw = w - 1.4;
    const depth = 7;
    const z = -4 - depth / 2;

    // Pagar: dinding pendek, jeruji, dan gerbang di salah satu sisi.
    const gate = rng() < 0.5 ? -1 : 1;
    const gw = 2.8;
    const fx = (-gate * gw) / 2;
    b.box(fx, y + 0.4, 0, w - gw, 0.8, 0.16, trim);
    for (let x = fx - (w - gw) / 2 + 0.2; x < fx + (w - gw) / 2; x += 0.42) b.box(x, y + 1.15, 0, 0.05, 0.75, 0.05, "#33393d");
    b.box(fx, y + 1.5, 0, w - gw, 0.06, 0.07, "#33393d");
    b.box(gate * (w / 2 - gw / 2), y + 0.85, 0, gw - 0.2, 1.5, 0.06, pickOf(rng, ["#39464d", "#5d4a3a", "#2d5a4a"]));
    for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) b.box(x, y + 0.9, 0, 0.3, 1.8, 0.3, wall);

    b.box(0, y + h / 2, z, bw, h, depth, wall);
    b.gable(0, y + h, z, bw + 1.2, 1.7, depth + 1.4, pickOf(rng, ROOFS));
    b.box(0, y + 0.12, -3, bw, 0.24, 2.2, "#a59d8d");
    b.box(0, y + 2.65, -2.9, bw * 0.8, 0.12, 2.4, trim);
    for (const x of [-bw * 0.38, bw * 0.38]) b.box(x, y + 1.35, -1.9, 0.16, 2.6, 0.16, trim);

    const face = -3.98;
    b.box(gate * bw * 0.2, y + 1.2, face, 0.95, 2.1, 0.08, "#5b402d");
    const rows = two ? [1.6, 4.4] : [1.6];
    for (const wy of rows) for (const x of [-bw * 0.32, wy > 3 ? bw * 0.05 : -gate * bw * 0.08, bw * 0.34]) {
      const lit = rng() < 0.62;
      b.box(x, y + wy, face + 0.01, 1.3, 1.15, 0.08, trim);
      (lit ? glow : b).box(x, y + wy, face + 0.05, 1.08, 0.93, 0.05, lit ? pickOf(rng, [WARM, "#ffe3b0", "#d6e4ff"]) : "#1b242d");
      b.box(x, y + wy, face + 0.09, 0.05, 0.95, 0.03, trim);
    }
    glow.box(gate * bw * 0.2, y + 2.52, -2.6, 0.22, 0.08, 0.22, "#fff0cf");

    const extra = rng();
    if (extra < 0.3) this.laundry(b, -gate * bw * 0.22, y, -1.6, rng);
    else if (extra < 0.6) for (let i = 0; i < 3; i++) this.pot(b, -w / 2 + 1 + i * 0.8, y, -0.7, rng);
    if (rng() < 0.35) {
      const at = toWorld(s, front);
      const yaw = headingAt(s) + turn;
      const x = gate * bw * 0.05 + 0.9;
      this.porches.push({ x: at.x + Math.cos(yaw) * x - Math.sin(yaw) * 2.5, y: y + 0.24, z: at.z - Math.sin(yaw) * x - Math.cos(yaw) * 2.5, yaw });
    }
    if (rng() < 0.4) this.tree(s - side * w * 0.36 * gate, front + side * 1.6, rng, 0.62);
  }

  /** Ruko dua lantai rapat ke trotoar: pintu gulung, tenda, papan nama polos. */
  private shop(s: number, side: -1 | 1, w: number, rng: () => number): void {
    const { solid: b, glow } = this.part(s);
    const front = side * (walkEdge(s, side) + 2.5);
    const turn = (side * Math.PI) / 2;
    b.at(s, front, turn);
    glow.at(s, front, turn);
    const y = KERB;
    const depth = 9;
    const wall = pickOf(rng, WALLS);
    const trim = pickOf(rng, ["#efe8d8", "#8b6f56", "#5f6f6a"]);
    const h = 5.7 + rng() * 0.8;
    const open = rng() < 0.6;
    b.box(0, y + h / 2, -depth / 2 - 0.35, w, h, depth, wall);
    b.box(0, y + 3.1, -0.16, w, 0.22, 0.42, trim);
    for (const x of [-w / 2 + 0.14, w / 2 - 0.14]) b.box(x, y + 1.55, -0.2, 0.28, 3.1, 0.34, trim);
    // Lantai bawah: toko buka yang terang, atau pintu gulung tertutup.
    if (open) {
      b.box(0, y + 1.4, -0.34, w - 0.7, 2.6, 0.04, "#4a3d31");
      glow.box(0, y + 2.45, -0.3, w * 0.4, 0.07, 0.05, "#ffe7b8");
      // Rak di dalam dan meja dagangan di depan.
      for (const q of [1.15, 1.75]) {
        b.box(0, y + q, -0.26, w - 0.9, 0.05, 0.16, "#8a6d4c");
        for (let i = 0; i < 7; i++) b.box((i - 3) * (w - 1.2) * 0.15, y + q + 0.17, -0.25, 0.34, 0.22 + rng() * 0.14, 0.12, pickOf(rng, ["#b8553a", "#d6ab4f", "#5f8a62", "#7c90a8", "#dcd6c4"]));
      }
      b.box(0, y + 0.42, 0.12, w * 0.7, 0.84, 0.6, "#8d6f4e");
      for (let i = 0; i < 6; i++) b.box((i - 2.5) * w * 0.112, y + 0.93, 0.12, w * 0.095, 0.16, 0.46, pickOf(rng, ["#c8562f", "#d8b04a", "#6c9a4a", "#a8433a", "#d9cfae"]));
    } else {
      const door = pickOf(rng, ["#7d4a34", "#5f7480", "#8a8578", "#4f6a58"]);
      b.box(0, y + 1.4, -0.3, w - 0.7, 2.6, 0.06, door);
      for (let i = 0; i < 7; i++) b.box(0, y + 0.35 + i * 0.36, -0.26, w - 0.7, 0.05, 0.03, "#3c3a37");
    }
    const [one, two] = pickOf(rng, AWNINGS);
    if (rng() < 0.78) {
      const n = Math.round(w / 0.62);
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 - n / 2) * (w / n);
        const c = i % 2 ? one : two;
        const a = w / n / 2;
        b.quad([[x - a, y + 2.42, 1.55], [x + a, y + 2.42, 1.55], [x + a, y + 2.98, -0.05], [x - a, y + 2.98, -0.05]], c);
        b.quad([[x - a, y + 2.2, 1.56], [x + a, y + 2.2, 1.56], [x + a, y + 2.42, 1.55], [x - a, y + 2.42, 1.55]], c);
        b.quad([[x + a, y + 2.4, 1.55], [x - a, y + 2.4, 1.55], [x - a, y + 2.96, -0.05], [x + a, y + 2.96, -0.05]], "#6d655a");
      }
    }
    if (rng() < 0.6) b.box(0, y + 3.62, -0.2, w * 0.8, 0.72, 0.12, pickOf(rng, [one, "#e8e0cc", "#3f6b6e", "#d1a13c"]));
    for (const x of [-w * 0.24, w * 0.24]) {
      b.box(x, y + 4.75, -0.34, 1.25, 1.2, 0.1, trim);
      (rng() < 0.3 ? glow : b).polish(0.7).box(x, y + 4.75, -0.29, 1.05, 1, 0.05, rng() < 0.5 ? "#46545c" : "#5c6a6c").polish(0);
      b.box(x, y + 4.75, -0.25, 0.05, 1, 0.03, trim);
      b.quad([[x - 0.8, y + 5.4, 0.35], [x + 0.8, y + 5.4, 0.35], [x + 0.8, y + 5.72, -0.32], [x - 0.8, y + 5.72, -0.32]], pickOf(rng, ROOFS));
    }
    if (rng() < 0.5) b.box(w * 0.36, y + 3.75, -0.05, 0.75, 0.5, 0.34, "#d3d0c6");
    if (rng() < 0.55) {
      // Atap genting pelana, noknya sejajar jalan.
      const [a, z0, z1, ym] = [w / 2 + 0.05, 0.35, -depth - 0.6, y + h + 1.7];
      const mid = (z0 + z1) / 2;
      const roof = pickOf(rng, ROOFS);
      b.quad([[-a, y + h - 0.1, z0], [a, y + h - 0.1, z0], [a, ym, mid], [-a, ym, mid]], roof);
      b.quad([[a, y + h - 0.1, z1], [-a, y + h - 0.1, z1], [-a, ym, mid], [a, ym, mid]], roof);
      for (const x of [-1, 1]) b.quad(x > 0 ? [[a, y + h - 0.1, z0], [a, y + h - 0.1, z1], [a, ym, mid], [a, ym, mid]] : [[-a, y + h - 0.1, z1], [-a, y + h - 0.1, z0], [-a, ym, mid], [-a, ym, mid]], wall);
    } else b.box(0, y + h + 0.25, -0.5, w, 0.6, 0.24, trim);
    if (rng() < 0.4) this.pot(b, -w / 2 + 0.5, y, 0.25, rng);
  }

  private laundry(b: Builder, x: number, y: number, z: number, rng: () => number): void {
    for (const q of [-1.3, 1.3]) b.box(x + q, y + 0.95, z, 0.05, 1.9, 0.05, STEEL);
    b.box(x, y + 1.85, z, 2.6, 0.02, 0.02, "#dfe3e4");
    for (let i = 0; i < 4; i++) b.box(x - 0.95 + i * 0.62, y + 1.5, z, 0.42, 0.62 + rng() * 0.2, 0.03, pickOf(rng, ["#c8403a", "#e6e3da", "#3f77b0", "#d9a441", "#6a8f6d"]));
  }
  private pot(b: Builder, x: number, y: number, z: number, rng: () => number): void {
    b.cyl(x, y + 0.18, z, 0.14, 0.2, 0.36, "#9c5a3c", 7);
    b.ball(x, y + 0.58, z, 0.28, 0.32, 0.28, pickOf(rng, LEAF), 6, 4);
  }

  // ---------- Underpass ----------

  private underpass(): void {
    const H = TUNNEL.height;
    const from = TUNNEL.from;
    const to = TUNNEL.to;
    const edge = (side: -1 | 1) => (s: number): number => side * (walkEdge(s, side) + 0.35);
    for (let s = from; s < to; s += 17) {
      const { solid, glow } = this.part(s + 1);
      const end = Math.min(to, s + 17);
      for (const side of [-1, 1] as const) {
        solid.wall(s, end, edge(side), side, () => -0.6, () => H, 0.6, "#8f8a7f");
        solid.wall(s, end, (q) => edge(side)(q) - side * 0.02, side, () => 1.45, () => 1.75, 0.01, "#c9a13a");
        solid.wall(s, end, (q) => edge(side)(q) - side * 0.03, side, () => 2.9, () => 3.0, 0.02, "#5d5a54");
        for (let q = s; q < end; q += 8.5) solid.at(q, edge(side)(q) - side * 0.16).box(0, H / 2 - 0.2, 0, 0.36, H + 0.4, 0.5, "#7b766c");
      }
      this.slab(solid, s, end, H, "#6f6b63");
      for (let q = s + 4; q < end; q += 8.5) {
        solid.at(q, 0).box(0, H - 0.14, 0, walkEdge(q, 1) * 2, 0.28, 0.4, "#625e57");
        const bad = Math.floor(q) % 5 === 0;
        glow.at(q, -2.6).box(0, H - 0.32, 0, 0.16, 0.07, 1.5, bad ? "#5b554a" : "#ffe9bf");
        this.lamp(q, -2.6, H - 0.55, "#ffdca0", 1.25, bad ? 1 : 0);
      }
    }
    for (const [s, turn] of [[from, Math.PI], [to, 0]] as const) {
      const { solid, sign } = this.part(s);
      const e = walkEdge(s, 1) + 0.9;
      solid.at(s, 0, turn);
      for (const x of [-1, 1]) solid.box(x * (e + 14), 3.6, -0.6, 28, 7.6, 1.2, "#9a9488");
      solid.box(0, H + 1.45, -0.6, e * 2, 2.9, 1.2, "#9a9488");
      solid.box(0, 7.5, -0.4, e * 2 + 56, 0.35, 1.7, "#7f7a70");
      for (let x = -e; x <= e; x += 0.9) solid.box(x, H + 0.16, 0.05, 0.45, 0.32, 0.06, "#d6a72c");
      sign.at(s, 0, turn);
      this.sign(sign, "underpass", 0, H + 1.15, 0.06, 1.1, false);
      this.sign(sign, "tinggi", 0, H + 0.42, 0.07, 0.55, false);
    }
    for (const side of [-1, 1] as const) {
      const ramp = (a: number, b: number, up: boolean): void => {
        const y = (s: number): number => KERB + 0.4 + ((up ? s - a : b - s) / (b - a)) * 5.4;
        this.part((a + b) / 2).solid.wall(a, b, (s) => side * (walkEdge(s, side) + 0.4), side, () => 0.2, y, 0.5, "#a19b8f", 3);
      };
      if (side === -1) ramp(351, from, true);
      else ramp(353, from, true);
      ramp(to, 531, false);
    }
    const rng = rngFor(40);
    for (let i = 0; i < 5; i++) for (const side of [-1, 1]) this.tree(352 + i * 4, side * (16 + rng() * 6), rng, 1.3);
  }

  private slab(b: Builder, from: number, to: number, y: number, color: string): void {
    b.frame(0, 0, 0);
    for (let s = from; s < to; s += 4.25) {
      const e = Math.min(to, s + 4.25);
      const P = (q: number, side: -1 | 1): [number, number, number] => {
        const p = toWorld(q, side * (walkEdge(q, side) + 0.6));
        return [p.x, y, p.z];
      };
      b.quad([P(s, -1), P(e, -1), P(e, 1), P(s, 1)], color);
    }
  }

  // ---------- Jalan Protokol ----------

  private protokol(): void {
    for (const side of [-1, 1] as const) {
      const rng = rngFor(side + 60);
      for (let s = 540; s < 1062; ) {
        const w = 15 + rng() * 13;
        const street = side === 1 ? inSideStreet(s, s + w) : undefined;
        if (street !== undefined) {
          s = street + SIDE_HALF;
          continue;
        }
        const mid = s + w / 2;
        const near = walkEdge(mid, side) + 9 + rng() * 5;
        const depth = 14 + rng() * 6;
        const h = 14 + rng() * rng() * 52;
        const d = side * (near + depth / 2);
        const { solid, tower } = this.part(mid);
        const tone = pickOf(rng, ["#b9c3c8", "#a4b4c0", "#c4c0b4", "#9fb3bd"]);
        tower.at(mid, d, (side * Math.PI) / 2).box(0, h / 2 + 4, 0, w - 2.4, h, depth, tone, { uv: 1 / 12 });
        solid.at(mid, d, (side * Math.PI) / 2).box(0, 2.2, 0.3, w - 1.6, 4.4, depth, "#6f6b66");
        solid.box(0, h + 4.5, 0, w - 2, 0.9, depth + 0.4, "#474c52");
        const { glow } = this.part(mid);
        glow.at(mid, d, (side * Math.PI) / 2).box(0, 2, depth / 2 + 0.32, w - 5, 2.2, 0.06, pickOf(rng, ["#76858c", "#b88a4a", "#94805c"]));
        // Kusen etalase, supaya cahayanya terbaca sebagai toko.
        for (let x = -(w - 5) / 2; x <= (w - 5) / 2 + 0.1; x += (w - 5) / 5) solid.box(x, 2, depth / 2 + 0.38, 0.16, 2.3, 0.06, "#2b2d30");
        s += w + 1.5 + rng() * 4;
      }
      for (let s = 552; s < 1018; s += 14) {
        const post = SAFE_POSTS.some((p) => p.side === side && s > p.from - 5 && s < p.to + 5) || (side === 1 && inSideStreet(s - 1, s + 5) !== undefined);
        if (!post && Math.round((s - 552) / 14) % 2) this.palm(s + rng() * 3, side * (walkEdge(s, side) + 3 + rng()), rng);
        else if (!post) this.tree(s + rng() * 3, side * (walkEdge(s, side) + 3.6 + rng() * 1.5), rng, 1.25);
      }
      for (let s = 545 + (side === 1 ? 15 : 0); s < 1022; s += 30) if (side === -1 || inSideStreet(s - 1, s + 1) === undefined) this.streetLamp(s, side);
    }
    for (const s of SIDE_STREETS) this.sideStreet(s);
    this.minimart(612, -1, 5);
    this.minimart(842, 1, 5);
    const neon: readonly (readonly [number, -1 | 1, SignId, string, number])[] = [
      [568, 1, "servis", "#8fb4c4", 6], [648, 1, "karaoke", "#d0605c", 9], [668, 1, "kopi", "#e0ab52", 6.4], [720, -1, "apotek", "#6fb08a", 6.6],
      [742, 1, "martabak", "#d97a45", 6], [768, -1, "kos", "#a9b0c4", 8], [870, 1, "karaoke", "#d0605c", 7.4], [912, -1, "kopi", "#e0ab52", 6.2],
      [955, 1, "apotek", "#6fb08a", 7], [978, -1, "servis", "#8fb4c4", 6.4]
    ];
    for (const [s, side, id, color, y] of neon) {
      const d = side * (walkEdge(s, side) + 7.6);
      const { solid } = this.part(s);
      solid.at(s, d, (side * Math.PI) / 2).box(0, y + 0.8, -0.2, 7, 1.9, 0.3, "#2a2b2e");
      solid.box(0, y / 2, -0.9, 0.3, y + 2, 0.3, "#44464a");
      this.neonSign(s, d, (side * Math.PI) / 2, id, 0, y, 0, 1.6, color, 2.1);
    }
    // Pagar saluran: patok pendek supaya bibirnya terbaca di atas air.
    for (let s = CANAL.from; s <= CANAL.to; s += 5) {
      const b = this.part(s).solid.at(s, roadEdge(s, 1) + 0.15);
      b.box(0, 0.35, 0, 0.18, 1.7, 0.18, "#d8d3c6");
      b.box(0, 0.95, 0, 0.2, 0.22, 0.2, "#bf3a30");
    }
    this.halte(SAFE_POSTS[4].s, "halte1");
    this.halte(SAFE_POSTS[5].s, "halte2");
    this.gantry(585, "vms");
    this.gantry(930, "flyover");
    this.footbridge(792);

    const p = SAFE_POSTS[3];
    const { solid } = this.part(p.s);
    solid.wall(p.from, p.to, (s) => -(walkEdge(s, -1) + 0.5), -1, () => KERB, () => KERB + 0.9, 0.2, "#c8c2b4");
    this.chair(p.s, p.d, "#c8403a", 1.4);
  }

  /** Aspalnya naik melewati kanstin, lalu masuk di antara gedung. */
  private sideStreet(s: number): void {
    const { solid } = this.part(s);
    const e = walkEdge(s, 1);
    const deep = Math.min(TRUK.side + 14, yardWidth(s, 1));
    const low = -baseDepth(s, e - 2.5) + 0.02;
    const at = (out: number): number => -(e + out);
    solid.at(s, 0);
    const slab = (a: number, ya: number, b: number, yb: number, half: number, color: string): void => {
      solid.quad([[at(a), ya, -half], [at(b), yb, -half], [at(b), yb, half], [at(a), ya, half]], color);
    };
    slab(-2.5, low, -0.1, KERB + 0.03, SIDE_HALF, "#57575a");
    slab(-0.1, KERB + 0.03, deep, KERB + 0.03, SIDE_HALF, "#57575a");
    for (let out = 4; out < deep - 2; out += 4.5) slab(out, KERB + 0.045, out + 2.2, KERB + 0.045, 0.08, "#d8d3c6");
  }

  private streetLamp(s: number, side: -1 | 1): void {
    const { solid, glow } = this.part(s);
    const d = side * (walkEdge(s, side) + 0.8);
    solid.at(s, d).cyl(0, 4.4, 0, 0.13, 0.08, 7.8, "#59626a", 7);
    solid.box(side * 1.1, 8.2, 0, 2.4, 0.09, 0.12, "#59626a");
    solid.box(side * 2.2, 8.18, 0, 0.8, 0.13, 0.32, "#454d54");
    glow.at(s, d).box(side * 2.2, 8.08, 0, 0.66, 0.05, 0.24, "#ffe2ae");
    this.lamp(s, d - side * 2.2, 7.7, "#ffd296", 2);
  }

  private halte(s: number, id: SignId): void {
    const d = -(walkEdge(s, -1) + 1.4);
    const { solid, glow, sign } = this.part(s);
    const y = kerbTop(s);
    solid.at(s, d, -Math.PI / 2);
    solid.box(0, y + 0.1, 0, 14, 0.2, 2.6, "#a6a295");
    for (const x of [-6.4, -2.1, 2.1, 6.4]) solid.box(x, y + 1.4, -1, 0.14, 2.6, 0.14, STEEL);
    solid.box(0, y + 2.75, 0.2, 14.6, 0.16, 3.3, "#2d4f7c");
    solid.box(0, y + 0.62, -0.7, 10, 0.08, 0.5, "#9da5aa");
    for (const x of [-4.5, 0, 4.5]) solid.box(x, y + 0.36, -0.7, 0.1, 0.5, 0.4, STEEL);
    sign.at(s, d, -Math.PI / 2);
    this.sign(sign, id, 0, y + 2.85, 1.86, 0.8, false);
    glow.at(s, d, -Math.PI / 2);
    for (const x of [-4.2, 4.2]) glow.box(x, y + 2.64, 0.3, 2.4, 0.05, 0.14, "#eaf2ff");
    glow.box(-6.3, y + 1.35, -0.2, 0.08, 1.7, 1.1, "#a9c7e6");
    this.lamp(s - 4, d + 1, y + 2.4, "#e3edff", 1.7);
    this.lamp(s + 4, d + 1, y + 2.4, "#e3edff", 1.7);
  }

  private gantry(s: number, id: SignId): void {
    const { solid, sign } = this.part(s);
    const l = walkEdge(s, -1) + 0.7;
    const r = walkEdge(s, 1) + 0.7;
    solid.at(s, 0);
    solid.box(l, 3.3, 0, 0.3, 7, 0.3, STEEL);
    solid.box(-r, 3.3, 0, 0.3, 7, 0.3, STEEL);
    solid.box((l - r) / 2, 6.7, 0, l + r, 0.3, 0.3, STEEL);
    solid.box(0, 6.6, 0.12, 9, 1.4, 0.12, "#22282d");
    sign.at(s, 0, Math.PI);
    this.sign(sign, id, 0, 6.05, 0.05, 1.08, false);
    // Rangka baja dan lampu lalu lintas di kedua sisi papan.
    for (let x = -r; x < l; x += 1.5) solid.rod([x, 6.7, 0], [x + 0.75, 7.35, 0], 0.045, 0.045, STEEL, 4).rod([x + 0.75, 7.35, 0], [x + 1.5, 6.7, 0], 0.045, 0.045, STEEL, 4);
    solid.box((l - r) / 2, 7.4, 0, l + r, 0.16, 0.16, STEEL);
    const { glow } = this.part(s);
    glow.at(s, 0);
    for (const x of [-5.6, 5.6]) {
      solid.box(x, 5.75, -0.1, 0.46, 1.3, 0.34, "#1d2023");
      for (const [i, c] of ["#3a1512", "#3d2f12", "#43e07a"].entries()) (i === 2 ? glow : solid).cyl(x, 6.15 - i * 0.4, -0.28, 0.14, 0.14, 0.04, c, 10, "z");
    }
  }

  private footbridge(s: number): void {
    const { solid, glow } = this.part(s);
    const l = walkEdge(s, -1) + 2.6;
    const r = walkEdge(s, 1) + 2.6;
    solid.at(s, 0);
    solid.box((l - r) / 2, 5.6, 0, l + r + 3, 0.35, 2.4, "#7b7f80");
    solid.box((l - r) / 2, 8.1, 0, l + r + 3, 0.12, 2.8, "#8a4a36");
    for (const z of [-1.15, 1.15]) {
      solid.box((l - r) / 2, 6.7, z, l + r + 3, 0.07, 0.07, STEEL);
      for (let x = -r; x <= l; x += 1.4) solid.box(x, 6.9, z, 0.06, 2.4, 0.06, STEEL);
    }
    for (const x of [l, -r]) solid.box(x, 2.8, 0, 0.8, 5.6, 1.4, "#8d8a82");
    glow.at(s, 0).box((l - r) / 2, 8, 0, l + r, 0.05, 0.1, "#d6e2f2");
  }

  // ---------- Flyover ----------

  private flyover(): void {
    const { solid, glow, sign } = this.part(1045);
    for (const side of [-1, 1] as const) {
      solid.wall(1012, S_MAX, (s) => side * (walkEdge(s, side) + 0.05), side, () => -0.5, (s) => -baseDepth(s, 0) + 0.95, 0.35, "#c9c5ba", 3);
      solid.wall(1012, S_MAX, (s) => side * (walkEdge(s, side) + 0.02), side, (s) => -baseDepth(s, 0) + 0.7, (s) => -baseDepth(s, 0) + 0.8, 0.02, "#d0a02f", 3);
    }
    // Garis finis dan posko.
    solid.at(FINISH_S, 0);
    const e = walkEdge(FINISH_S, 1) + 0.4;
    const y = -baseDepth(FINISH_S, 0);
    for (const x of [-e, e]) solid.box(x, y + 2.4, 0, 0.25, 4.8, 0.25, "#b55a32");
    solid.box(0, y + 4.8, 0, e * 2 + 0.4, 0.3, 0.25, "#b55a32");
    sign.at(FINISH_S, 0, Math.PI);
    this.sign(sign, "posko", 0, y + 3.6, 0.06, 1.05);
    const ty = -baseDepth(1058, 3);
    solid.at(1058, 3.2, Math.PI);
    for (const x of [-1.6, 1.6]) for (const z of [-1.8, 1.8]) solid.box(x, ty + 1.2, z, 0.07, 2.4, 0.07, STEEL);
    solid.gable(0, ty + 2.4, 0, 3.8, 0.9, 4.2, "#b55a32");
    solid.box(0, ty + 0.75, 0.4, 2, 0.06, 0.8, "#c9ced1");
    for (const x of [-0.8, 0.8]) solid.box(x, ty + 0.37, 0.4, 0.06, 0.74, 0.6, STEEL);
    glow.at(1058, 3.2, Math.PI).ball(0, ty + 2.2, 0, 0.14, 0.16, 0.14, WARM, 8, 5);
    this.lamp(1058, 2.2, ty + 2.2, "#ffc47a", 2.4);
    this.lamp(1036, 0, y + 4.4, "#ffe0b0", 1.8);
    solid.at(S_MAX - 1, 0).box(0, 4.2, 0, 13, 1.1, 0.4, "#c9c5ba");
  }

  // ---------- Rintangan ----------

  private obstacles(): void {
    OBSTACLES.forEach((o) => {
      const { solid: b, glow, halo, sign } = this.part(o.s);
      const y = -baseDepth(o.s, o.d);
      const model = o.kind === "mobil" || o.kind === "bus";
      b.at(o.s, o.d, o.turn, model ? y : 0);
      if (o.kind === "mobil") {
        const [x, up, z] = parkedCar(b, glow.at(o.s, o.d, o.turn, y), o.gaya ?? 0, o.macet ? "macet" : "mogok").tail;
        halo.at(o.s, o.d, o.turn + Math.PI, y);
        for (const side of [-x, x]) this.halo(halo, side, up, -z + 0.08, 1.7, 1.4, "#ff3a26");
        // Di antrean cukup mobil paling belakang yang menyinari jalan, supaya lampu jalan tetap kebagian.
        const behind = OBSTACLES.some((q) => q.macet && q.s < o.s && o.s - q.s < 7 && Math.abs(q.d - o.d) < 1);
        if (!o.macet || !behind) this.lamp(o.s - 2.4, o.d, y + 0.7, "#ff3a26", 1.5);
      } else if (o.kind === "bus") {
        electricBus(b, glow.at(o.s, o.d, o.turn, y));
        this.sign(sign.at(o.s, o.d, o.turn, y), "rute", 0, 2.42, 5.36, 0.4, false);
        this.sign(sign.at(o.s, o.d, o.turn + Math.PI, y), "listrik", 0, 1.32, 5.38, 0.36, false);
        for (const side of [-1, 1]) this.sign(sign.at(o.s, o.d, o.turn + (side * Math.PI) / 2, y), "listrik", side * 3.9, 2.52, 1.25, 0.34, false);
        halo.at(o.s, o.d, o.turn + Math.PI, y);
        for (const x of [-1.02, 1.02]) this.halo(halo, x, 1.0, 5.5, 2.4, 2, "#ff3a26");
        this.lamp(o.s - 5.8, o.d, y + 0.8, "#ff3a26", 1.8);
      } else if (o.kind === "beton") {
        b.box(0, y + 0.12, 0, 0.62, 0.24, o.halfL * 2, "#b7b2a6");
        b.box(0, y + 0.58, 0, 0.4, 0.75, o.halfL * 2, "#c4bfb2", { taper: 0.94 });
        for (let z = -o.halfL + 0.6; z < o.halfL; z += 1.6) for (const x of [-0.21, 0.21]) b.box(x, y + 0.78, z, 0.03, 0.2, 0.7, "#d0a02f");
      } else {
        b.box(0, y + 0.45, 0, 0.96, 0.9, 1.56, "#3f6b4f", { taper: 1.05 });
        b.box(0, y + 0.95, 0, 1.06, 0.08, 1.66, "#2c4a38", { roll: 0.08 });
        b.ball(0.5, y + 0.3, 1.1, 0.32, 0.28, 0.32, "#2a2d30", 6, 4);
      }
    });
  }

  /** Jalan di atas mulut underpass ikut macet. Hanya pemandangan: pemain lewat di bawahnya. */
  private trafficAbove(): void {
    const { solid, glow, halo } = this.part(TUNNEL.from);
    [[-15.5, 4], [-9.2, 1], [-3.4, 3], [3.1, 2], [9.3, 4], [15.8, 1]].forEach(([d, style]) => {
      const at = [TUNNEL.from + 2.6, d, Math.PI / 2, 7.05] as const;
      const [x, up, z] = parkedCar(solid.at(...at), glow.at(...at), style, "macet").tail;
      halo.at(at[0], at[1], at[2] + Math.PI, at[3]);
      for (const side of [-x, x]) this.halo(halo, side, up, -z + 0.08, 1.7, 1.4, "#ff3a26");
    });
  }

  private bump(s: number): void {
    const { solid: b } = this.part(s);
    const e = walkEdge(s, 1);
    b.at(s, 0);
    for (let x = -e + 0.4; x < e; x += 0.8) {
      const y = -baseDepth(s, -x);
      b.box(x, y + 0.05, 0, 0.8, 0.12, 0.7, Math.round((x + e) / 0.8) % 2 ? "#d3a62e" : "#23282c", { taper: 0.92 });
    }
    for (const x of [-e - 0.5, e + 0.5]) {
      b.box(x, KERB + 0.6, 0, 0.08, 1.4, 0.08, STEEL);
      b.box(x, KERB + 1.3, 0, 0.5, 0.5, 0.05, "#d3a62e", { roll: Math.PI / 4 });
    }
  }
}
