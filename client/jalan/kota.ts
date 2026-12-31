import { CANAL, FINISH_S, groundY, inCanalStretch, OBSTACLES, S_MAX, SAFE_POSTS, TUNNEL, walkEdge } from "../../shared/map.ts";
import { Benda } from "./benda.ts";
import { gambarPohon, gambarTepi, type Papan } from "./gambar.ts";
import { rambuTepi } from "./rambu.ts";

/** Tinggi trotoar di atas air pada menit 0. */
const TROTOAR = 0.34;
export const LEBAR_TROTOAR = 2.6;
export const trotoar = (s: number): number => Math.max(TROTOAR, groundY(s, 0) + 0.24);

export function acak(benih: number): () => number {
  let a = benih >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pilih = <T>(r: () => number, a: readonly T[]): T => a[Math.floor(r() * a.length)];

const BESI = "#4a5058";
const BETON = "#7d7a78";
const WARUNG = [
  [3, "servis"], [4, "pulsa"], [5, null], [2, "kopi"],
  [4, null], [3, "servis"], [2, "mie"], [5, null]
] as const;
const BALIHO = [
  [23, -1, 0], [57, 1, 1], [114, -1, 1], [159, 1, 0], [225, -1, 0], [278, 1, 1], [326, -1, 0],
  [579, 1, 0], [626, -1, 1], [670, 1, 0], [722, -1, 0], [769, 1, 1], [822, -1, 1], [872, 1, 0], [918, -1, 1], [980, 1, 0]
] as const;

// ---------- Bangunan ----------

/** Dinding depan dan samping bertemu di sudut yang sama, termasuk di tikungan. */
function fasad(b: Benda, sisi: -1 | 1, a: number, z: number, d: number, y: number, h: number, id: number, dalam = 8): void {
  const ujung = d + sisi * dalam;
  const kiri = Math.min(d, ujung);
  const kanan = Math.max(d, ujung);
  b.muka(a, kiri, kanan, y, h, "#525059")
    .cetak(gambarTepi(id === 6 ? 6 : 7), a, kiri, a, kanan, y, h)
    .muka(a, kiri, kanan, y, h, "rgba(24,26,38,0.38)")
    .dinding(a, z, d, y, h, "#494650")
    .cetak(gambarTepi(id), sisi < 0 ? a : z, d, sisi < 0 ? z : a, d, y, h);
}

function rumah(s: number, side: -1 | 1, w: number, r: () => number): Benda {
  const [a, z] = [s - w / 2, s + w / 2];
  const b = new Benda(z);
  const d = side * (walkEdge(s, side) + LEBAR_TROTOAR + 0.5 + r() * 1.4);
  const h = TROTOAR + 6 + r() * 0.7;
  const id = r() < 0.5 ? 8 : 9;
  fasad(b, side, a, z, d, TROTOAR, h, id);
  b.balok(s, d + side * 3.6, w + 0.12, 8.5, h - 0.06, h + 0.14, "#594443");
  const pintu = s - side * w * (id === 8 ? 0.23 : 0.04);
  return b.sinar(pintu, d - side * 0.16, TROTOAR + 2.56, 1.45, "kuning");
}

function ruko(s: number, side: -1 | 1, w: number, [id, papan]: readonly [number, Papan | null], toko = false): Benda {
  const [a, z] = [s - w / 2, s + w / 2];
  const b = new Benda(z);
  const d = side * (walkEdge(s, side) + LEBAR_TROTOAR + (toko ? 1.2 : 0));
  const h = TROTOAR + (toko ? 7.4 : 6.5 + (id % 3) * 0.24);
  fasad(b, side, a, z, d, TROTOAR, h, id);
  b.dinding(a, z, d, h - 0.12, h + 0.04, "#4a4546")
    .dinding(a, z, d, TROTOAR, TROTOAR + 0.1, "#474447");
  // Bibir kanopi mengikuti sambungan antara papan nama dan kaca pada tiap gambar.
  const ambang = TROTOAR + (h - TROTOAR) * [0.4, 0.42, 0.43, 0.42][id - 2];
  const tepi = d - side * 0.68;
  b.bentuk([[a, d, ambang], [z, d, ambang], [z, tepi, ambang - 0.1], [a, tepi, ambang - 0.1]], "#39383a")
    .dinding(a, z, tepi, ambang - 0.18, ambang - 0.1, ["#673331", "#314560", "#315653", "#693a3e"][id - 2])
    .dinding(a + 0.5, z - 0.5, tepi, ambang - 0.2, ambang - 0.18, "#e6d4b8", 0, 34);
  for (const t of [-0.29, 0.29]) b.sinar(s + t * w, tepi, ambang - 0.24, 1.28, "etalase");
  if (papan && a > 15 && !BALIHO.some(([p, sisi]) => sisi === side && Math.abs(p - a) < 12)) {
    b.balok(a, d - side * 0.86, 0.18, 1.8, 4.35, 4.48, BESI);
    b.nama(papan, a - 0.1, d - side, 4.42, 2);
  }
  return b;
}

/** Satu lembar jendela memuat enam lantai. */
function menara(s: number, side: -1 | 1, w: number, mundur: number, tinggi: number): Benda {
  const b = new Benda(s + w / 2);
  const d = side * (walkEdge(s, side) + mundur);
  const bagian = Math.max(1, Math.round(tinggi / 22));
  for (let i = 0; i < bagian; i++) {
    fasad(b, side, s - w / 2, s + w / 2, d, tinggi * i / bagian, tinggi * (i + 1) / bagian, 6, 19);
  }
  const pagar = side * (walkEdge(s, side) + LEBAR_TROTOAR + 0.3);
  b.dinding(s - w / 2, s + w / 2, pagar, TROTOAR, 1.34, "#484950");
  b.dinding(s - w / 2, s + w / 2, pagar, 1.34, 1.4, "#83817c");
  return b;
}

function halte(s: number, id: Papan): Benda {
  const b = new Benda(s + 7);
  const e = walkEdge(s, -1);
  const y = trotoar(s);
  b.dinding(s - 7, s + 7, -e - 2.5, y, y + 2.7, "#5b7186", 1).dinding(s - 5, s - 1, -e - 2.45, y + 0.7, y + 2.3, "#b9d3e6", 0).dinding(s + 1, s + 5, -e - 2.45, y + 0.7, y + 2.3, "#b9d3e6", 0);
  b.balok(s, -e - 1.3, 14.6, 3, y + 2.75, y + 2.95, "#2d4f7c");
  for (const u of [-6.8, 0, 6.8]) b.tegak(s + u, -e - 0.2, y, y + 2.8, 0.13, BESI);
  return b.nama(id, s - 7.3, -e - 1.3, y + 3.38, 3.8).sinar(s - 3.5, -e - 1.2, y + 2.4, 4, "putih").sinar(s + 3.5, -e - 1.2, y + 2.4, 4, "putih");
}

/** Tiang menapak di trotoar, sisi pendek rangka menjorok ke arah jalan. */
function baliho(s: number, sisi: -1 | 1, id: number): Benda {
  const d = sisi * (walkEdge(s, sisi) + (s < 350 ? 0.85 : 1.45));
  const w = s < 350 ? 5.4 : 7.6;
  const y = s < 350 ? 4.55 : 5.1;
  const h = w / 2;
  const b = new Benda(s);
  b.balok(s, d, 0.8, 0.8, TROTOAR, 1.05, "#6b6866");
  b.balok(s, d, 0.38, 0.38, 1, y + h, "#3b3e44");
  b.balok(s, d, 0.48, w + 0.22, y - 0.13, y + h + 0.12, "#292c33");
  b.balok(s - 0.24, d, 0.65, w + 0.32, y - 0.19, y - 0.1, "#65686a");
  for (const i of [-1, 1]) {
    const x = d + i * w * 0.33;
    b.bentang([s, d, y - 1.2], [s, x, y - 0.15], 0);
    b.balok(s - 0.44, x, 0.26, 0.46, y - 0.1, y + 0.02, "#272933");
    b.sinar(s - 0.5, x, y + 0.05, 1.25, "kuning");
  }
  return b.cetak(gambarTepi(id), s - 0.25, d - w / 2, s - 0.25, d + w / 2, y, y + h);
}

/** Rambu petunjuk hanya ditopang dari bahu kiri. */
function rambu(s: number, id: Papan, lebar: number): Benda {
  const b = new Benda(s + 0.1);
  const d = -walkEdge(s, -1) - 0.45;
  const y = groundY(s, 0) + 5.6;
  const tengah = Math.min(-0.4, d + lebar * 0.78);
  b.balok(s, d, 0.22, 0.22, Math.min(0, groundY(s, 0)), y + 0.22, BESI);
  b.balok(s, (d + tengah) / 2, 0.16, tengah - d, y + 0.04, y + 0.22, BESI);
  return b.nama(id, s - 0.16, tengah, y + lebar / 8, lebar);
}

/** Jembatan penyeberangan. Orang berteduh di bawahnya. */
function jpo(s: number): Benda {
  const b = new Benda(s + 1.5);
  const [l, r] = [-(walkEdge(s, -1) + 2), walkEdge(s, 1) + 2];
  const y = TROTOAR;
  for (const d of [l, r]) b.balok(s, d, 2.2, 0.5, y, y + 5.6, "#8a8f96");
  b.balok(s, (l + r) / 2, 2.8, r - l + 3, y + 5.5, y + 6, "#9aa1a8");
  for (let d = l; d < r; d += 1.7) b.muka(s - 1.42, d, d + 0.12, y + 6, y + 7.3, "#c3482f");
  b.muka(s - 1.43, l - 1.5, r + 1.5, y + 7.2, y + 7.35, "#c3482f").balok(s, (l + r) / 2, 3, r - l + 3.4, y + 8.3, y + 8.5, "#4f6f8f");
  for (const d of [-6, 0, 6]) b.sinar(s, d, y + 5.3, 5, "putih");
  return b;
}

function terowongan(out: Benda[]): void {
  const atap = TUNNEL.height;
  const tembok = (s: number, side: -1 | 1): number => side * (walkEdge(s, side) + 0.5);
  // Dinding miring menuju mulutnya.
  for (let s = 348; s < 540; s += 4) {
    const dalam = s >= TUNNEL.from && s < TUNNEL.to;
    const naik = s < TUNNEL.from ? (s - 346) / 26 : (536 - s) / 28;
    const b = new Benda(s + 4);
    for (const side of [-1, 1] as const) {
      const [d0, d1] = [tembok(s, side), tembok(s + 4, side)];
      const y = dalam ? atap : Math.max(0.6, naik * (atap + 0.6));
      const terang = dalam ? (Math.floor(s / 4) % 2 ? "#5d5a58" : "#565351") : "#77736f";
      b.dinding(s, s + 4.05, d0, -0.9, y, terang, 0, 140, d1);
      b.dinding(s, s + 4.05, d0 - side * 0.03, 0.5, 0.82, Math.floor(s / 4) % 2 ? "#d9b23c" : "#2b2c30", 0, 70, d1 - side * 0.03);
    }
    if (dalam) {
      b.bentuk([[s, tembok(s, -1), atap], [s + 4.05, tembok(s + 4, -1), atap], [s + 4.05, tembok(s + 4, 1), atap], [s, tembok(s, 1), atap]], Math.floor(s / 4) % 2 ? "#3f3d3f" : "#393739");
      if (Math.floor(s / 4) % 2) for (const d of [-2.6, 2.6]) b.bentuk([[s + 0.6, d - 0.14, atap - 0.05], [s + 3.2, d - 0.14, atap - 0.05], [s + 3.2, d + 0.14, atap - 0.05], [s + 0.6, d + 0.14, atap - 0.05]], "#fff0c8").sinar(s + 1.6, d, atap - 0.2, 3.4, "kuning");
    }
    out.push(b);
  }
  const s = TUNNEL.from;
  const mulut = new Benda(s + 0.01);
  const [l, r] = [tembok(s, -1), tembok(s, 1)];
  mulut.muka(s, l - 40, l, -0.9, atap + 1.7, "#85807a").muka(s, r, r + 40, -0.9, atap + 1.7, "#85807a").muka(s, l - 40, r + 40, atap, atap + 1.7, "#928c85");
  for (let d = l; d < r; d += 1.2) mulut.muka(s - 0.05, d, d + 0.6, atap, atap + 0.3, "#d9b23c");
  mulut.nama("mampang", s - 0.2, 0, atap + 0.98, 4.6);
  out.push(mulut);
}

/** Semua yang diam di sepanjang rute, urut dari yang terdekat ke awal. */
export function susunKota(): Benda[] {
  const out = rambuTepi();
  const tajuk = gambarPohon();
  const tanam = (s: number, side: -1 | 1, mundur: number, r: () => number, besar = 5): void => {
    const pohon = new Benda(s).papan(pilih(r, tajuk), s, side * (walkEdge(s, side) + mundur), TROTOAR, besar * (0.85 + r() * 0.35), r() < 0.5);
    if (!BALIHO.some(([posisi, sisi]) => sisi === side && s > posisi - 10 && s < posisi + 2)) out.push(pohon);
  };
  const pos = (s: number, side: number): boolean => SAFE_POSTS.some((p) => p.side === side && s > p.from - 9 && s < p.to + 9);

  // Pondok Karya: rumah dan ruko rapat ke jalan.
  for (const side of [-1, 1] as const) {
    const r = acak(side + 40);
    let n = side < 0 ? 0 : 3;
    for (let s = -36; s < 346;) {
      const w = 7 + r() * 4;
      const mid = s + w / 2;
      s += w + 0.4;
      if (pos(mid, side) || (side === 1 && mid > 186 && mid < 206)) continue;
      if (r() < 0.42 || (mid > -4 && mid < 16)) out.push(ruko(mid, side, w, WARUNG[n++ % WARUNG.length]));
      else out.push(rumah(mid, side, w, r));
      if (r() < 0.3) tanam(mid + w / 2, side, 2.3, r, 4.4);
    }
  }
  // Rasuna Said: gedung kantor mundur dari jalan, warung dan ruko di sela-selanya.
  for (const side of [-1, 1] as const) {
    const r = acak(side + 70);
    let n = side < 0 ? 2 : 6;
    for (let s = 548; s < 1004;) {
      const besar = r() < 0.62;
      const w = besar ? 22 + r() * 12 : 9 + r() * 5;
      const mid = s + w / 2;
      s += w + (besar ? 5 : 1);
      if ((side === -1 && mid > 598 && mid < 628) || (side === 1 && mid > 828 && mid < 858)) continue;
      if (besar) out.push(menara(mid, side, w, 9 + r() * 6, 26 + r() * 34));
      else if (!pos(mid, side)) out.push(ruko(mid, side, w, WARUNG[n++ % WARUNG.length]));
    }
    for (let s = 552; s < 1008; s += 13 + r() * 7) if (!pos(s, side)) tanam(s, side, 2.2, r, 5.6);
  }
  for (const [s, sisi, id] of BALIHO) out.push(baliho(s, sisi, id));
  for (const [s, side] of [[196, 1], [612, -1], [842, 1]] as const) out.push(ruko(s, side, 12, [4, null], true));
  out.push(halte(690, "patra"), halte(885, "karet"), jpo(792));
  terowongan(out);

  // Pos ronda, tempat kering pertama.
  const ronda = new Benda(180);
  const e = walkEdge(175, -1);
  ronda.dinding(170, 180, -e - 3, TROTOAR, TROTOAR + 2.6, "#c9d4c8", 1).balok(175, -e - 1.6, 11, 3.4, TROTOAR + 2.6, TROTOAR + 2.8, "#5a4038");
  for (const s of [170, 175, 180]) ronda.tegak(s, -e - 0.2, TROTOAR, TROTOAR + 2.7, 0.14, "#d8d3c6");
  out.push(ronda.nama("ronda", 169.6, -e - 1.6, TROTOAR + 3.16, 3.2).sinar(175, -e - 1.4, TROTOAR + 2.2, 6, "kuning"));

  // Tiang listrik dan kabelnya di Pondok Karya.
  for (const side of [-1, 1] as const) for (let s = side < 0 ? 0 : 11; s < 340; s += 24) {
    const d = side * (walkEdge(s, side) + 0.7);
    const next = side * (walkEdge(s + 24, side) + 0.7);
    const b = new Benda(s).tegak(s, d, TROTOAR, 7.6, 0.18, "#5f5b56").tegak(s, d - side * 0.7, 5.5, 5.62, 1.5, "#5f5b56").sinar(s, d - side * 1.4, 5.4, 3.6, "kuning");
    if (s + 24 < 340) for (const o of [-0.5, 0, 0.5]) b.bentang([s, d + o, 7.4], [s + 24, next + o, 7.4], 0.8);
    out.push(b);
  }
  // Lampu jalan di Rasuna Said.
  for (const side of [-1, 1] as const) for (let s = side < 0 ? 560 : 574; s < 1010; s += 30) {
    const d = side * (walkEdge(s, side) + 0.6);
    if (BALIHO.some(([posisi, sisi]) => sisi === side && s > posisi - 10 && s <= posisi)) continue;
    out.push(new Benda(s).tegak(s, d, TROTOAR, 8.6, 0.16, "#555d66").tegak(s, d - side * 1, 8.5, 8.62, 2.1, "#555d66").sinar(s, d - side * 2, 8.4, 5, "kuning"));
  }
  // Pagar saluran di kanan.
  for (let s = CANAL.from + 1; s < CANAL.to; s += 4) {
    const b = new Benda(s + 2);
    const d = walkEdge(s, 1) - CANAL.width + 0.12;
    b.tegak(s, d, -0.3, 0.75, 0.12, "#a8a39a").dinding(s, s + 4, d, 0.55, 0.66, "#a8a39a", 0, 70);
    if (inCanalStretch(s)) out.push(b);
  }

  out.push(rambu(42, "arah", 5.1), rambu(253, "mampang", 5.4), rambu(342, "vms", 4.8), rambu(546, "rasuna", 5.6),
    rambu(650, "tujuan", 6.4), rambu(780, "dekat", 6), rambu(932, "flyover", 6), rambu(FINISH_S, "sampai", 6.4));
  // Digantung di langit-langit underpass.
  out.push(new Benda(428).tegak(428, -3.2, 4.3, TUNNEL.height, 0.1, BESI).tegak(428, 0.2, 4.3, TUNNEL.height, 0.1, BESI).nama("keluar", 427.9, -1.5, 3.86, 4.2));
  out.push(new Benda(360).balok(360, 5.3, 0.1, 0.1, 0, 3.4, BESI).nama("lampu", 359.9, 5.1, 3.4, 2));

  // Pembatas tepi flyover.
  for (let s = 1012; s < S_MAX - 3; s += 4) {
    const b = new Benda(s + 4);
    for (const side of [-1, 1] as const) {
      const [d0, d1] = [side * (walkEdge(s, side) + 0.2), side * (walkEdge(s + 4, side) + 0.2)];
      const [y0, y1] = [groundY(s, 0), groundY(s + 4, 0)];
      b.bentuk([[s, d0, y0 - 0.2], [s + 4.05, d1, y1 - 0.2], [s + 4.05, d1, y1 + 0.95], [s, d0, y0 + 0.95]], (s / 4) % 2 ? BETON : "#8b8785");
      b.bentuk([[s, d0 - side * 0.02, y0 + 0.6], [s + 4.05, d1 - side * 0.02, y1 + 0.6], [s + 4.05, d1 - side * 0.02, y1 + 0.75], [s, d0 - side * 0.02, y0 + 0.75]], (s / 4) % 2 ? "#d9b23c" : "#2b2c30", 60);
    }
    out.push(b);
  }

  // Rintangan yang bukan kendaraan.
  for (const o of OBSTACLES) {
    const y = groundY(o.s, o.d);
    if (o.kind === "beton") {
      // Dipotong per 2 m, supaya pemain di sampingnya tergambar di depan potongan yang jauh dan di belakang potongan yang dekat.
      for (let u = -o.halfL; u < o.halfL; u += 2) {
        const len = Math.min(2, o.halfL - u);
        const b = new Benda(o.s + u + len / 2).balok(o.s + u + len / 2, o.d, len, o.halfW * 2, y, y + o.h, "#a19d97", o.turn);
        b.balok(o.s + u + 0.5, o.d, Math.min(1, len), o.halfW * 2 + 0.04, y + o.h - 0.24, y + o.h + 0.02, "#d9b23c", 0, 60);
        out.push(u === -o.halfL ? b.sinar(o.s - o.halfL, o.d, y + o.h + 0.25, 1.1, "kuning") : b);
      }
    } else if (o.kind === "bak") out.push(new Benda(o.s).balok(o.s, o.d, o.halfL * 2, o.halfW * 2, y, y + o.h, "#3f7a55", o.turn).balok(o.s, o.d, o.halfL * 2 + 0.1, o.halfW * 2 + 0.1, y + o.h, y + o.h + 0.1, "#2c5a3e", o.turn));
  }
  return out.sort((a, b) => a.s - b.s);
}
