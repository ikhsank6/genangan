import { asCabang, CABANG, CANAL, FINISH_S, groundY, inCanalStretch, lebarCabang, mulut, OBSTACLES, roadEdge, RUTE, S_MAX, SAFE_POSTS, TUNNEL, walkEdge, type SafePost } from "../../shared/map.ts";
import { Benda } from "./benda.ts";
import { gambarPohon, gambarTepi, type Papan, type Tulisan } from "./gambar.ts";
import { rambuTepi } from "./rambu.ts";
import { adaTrotoar, bisaDiTepi, diPetak, gayaDi, naikFlyover, rupa } from "./rupa.ts";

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
// ---------- Bangunan ----------

/** Sebidang tanah di tepi jalan. `d` = garis depannya, `dalam` = ke belakang sejauh mana. */
interface Petak {
  s: number; w: number; side: -1 | 1; d: number; dalam: number; ruas: number;
  /** Berdiri di antara dua jalan, jadi punggungnya juga berupa muka bangunan. */
  dua?: boolean;
  /** Paling depan di persimpangan, jadi muka sampingnya juga toko. */
  sudut?: boolean;
}
const gedung = (t: Petak): Benda => {
  const b = new Benda(t.s + t.w / 2, t.ruas);
  b.gedung = true;
  return b;
};

/** Dinding depan dan samping bertemu di sudut yang sama, termasuk di tikungan. */
function fasad(b: Benda, { s, w, side, d, dalam, dua, sudut }: Petak, y: number, h: number, id: number, punggung = id): void {
  const [a, z] = [s - w / 2, s + w / 2];
  const ujung = d + side * dalam;
  const kiri = Math.min(d, ujung);
  const kanan = Math.max(d, ujung);
  b.muka(a, kiri, kanan, y, h, "#525059")
    .cetak(gambarTepi(id === 6 ? 6 : sudut ? id : 7), a, kiri, a, kanan, y, h);
  if (!sudut) b.muka(a, kiri, kanan, y, h, "rgba(24,26,38,0.38)");
  if (dua) b.dinding(a, z, ujung, y, h, "#494650", side).cetak(gambarTepi(punggung), side < 0 ? z : a, ujung, side < 0 ? a : z, ujung, y, h);
  b.dinding(a, z, d, y, h, "#494650", side < 0 ? 1 : -1)
    .cetak(gambarTepi(id), side < 0 ? a : z, d, side < 0 ? z : a, d, y, h);
}

function rumah(t: Petak, r: () => number): Benda {
  const { s, w, side, d, dalam } = t;
  const b = gedung(t);
  const h = TROTOAR + 6 + r() * 0.7;
  const id = r() < 0.5 ? 8 : 9;
  fasad(b, t, TROTOAR, h, id, 17 - id);
  b.balok(s, d + side * (dalam / 2 - 0.2), w + 0.12, dalam + 0.5, h - 0.06, h + 0.14, "#594443");
  return b.sinar(s - side * w * (id === 8 ? 0.23 : 0.04), d - side * 0.16, TROTOAR + 2.56, 1.45, "kuning");
}

function ruko(t: Petak, [id, papan]: readonly [number, Papan | null], toko = false): Benda {
  const { s, w, side, d } = t;
  const [a, z] = [s - w / 2, s + w / 2];
  const b = gedung(t);
  const h = TROTOAR + (toko ? 7.4 : 6.5 + (id % 3) * 0.24);
  fasad(b, t, TROTOAR, h, id, id % 2 ? 8 : 9);
  b.dinding(a, z, d, h - 0.12, h + 0.04, "#4a4546")
    .dinding(a, z, d, TROTOAR, TROTOAR + 0.1, "#474447");
  // Bibir kanopi mengikuti sambungan antara papan nama dan kaca pada tiap gambar.
  const ambang = TROTOAR + (h - TROTOAR) * [0.4, 0.42, 0.43, 0.42][id - 2];
  const tepi = d - side * 0.68;
  b.bentuk([[a, d, ambang], [z, d, ambang], [z, tepi, ambang - 0.1], [a, tepi, ambang - 0.1]], "#39383a")
    .dinding(a, z, tepi, ambang - 0.18, ambang - 0.1, ["#673331", "#314560", "#315653", "#693a3e"][id - 2])
    .dinding(a + 0.5, z - 0.5, tepi, ambang - 0.2, ambang - 0.18, "#e6d4b8", 0, 34);
  for (const u of [-0.29, 0.29]) b.sinar(s + u * w, tepi, ambang - 0.24, 1.28, "etalase");
  if (papan && a > 15 && !dekatBaliho(a, side, 12, 12)) {
    b.balok(a, d - side * 0.86, 0.18, 1.8, 4.35, 4.48, BESI);
    b.nama(papan, a - 0.1, d - side, 4.42, 2);
  }
  return b;
}
const dekatBaliho = (s: number, side: -1 | 1, sebelum: number, sesudah: number): boolean =>
  rupa().baliho.some(([p, sisi]) => sisi === side && s > p - sebelum && s < p + sesudah);

/** Satu lembar jendela memuat enam lantai. */
function menara(t: Petak, tinggi: number): Benda {
  const { s, w, side, d } = t;
  const b = gedung(t);
  const bagian = Math.max(1, Math.round(tinggi / 22));
  for (let i = 0; i < bagian; i++) fasad(b, t, tinggi * i / bagian, tinggi * (i + 1) / bagian, 6);
  const pagar = side * (walkEdge(s, side) + LEBAR_TROTOAR + 0.3);
  if (Math.abs(d) < Math.abs(pagar) + 1) return b;
  b.dinding(s - w / 2, s + w / 2, pagar, TROTOAR, 1.34, "#484950");
  b.dinding(s - w / 2, s + w / 2, pagar, 1.34, 1.4, "#83817c");
  return b;
}

// ---------- Petak tanah ----------

const cabangDi = (s: number, side: -1 | 1): number => CABANG.findIndex((c) => c.sisi === side && s > c.from && s < c.to);
const dalamCabang = (i: number, s: number): number => Math.abs(asCabang(CABANG[i], s)) - lebarCabang(CABANG[i], s);
const luarCabang = (i: number, s: number): number => Math.abs(asCabang(CABANG[i], s)) + lebarCabang(CABANG[i], s);
/** Jarak dari as jalan ke garis bangunan terluar: di belakang trotoar, atau di seberang cabang. */
function garisLuar(s: number, side: -1 | 1): number {
  const i = cabangDi(s, side);
  const utama = walkEdge(s, side) + LEBAR_TROTOAR;
  return i < 0 ? utama : Math.max(utama, luarCabang(i, s) + 1);
}
const diSampingTerowongan = (s: number): boolean => s > TUNNEL.from - 26 && s < TUNNEL.to + 40;
/** Titik-titik contoh sepanjang petak. */
const contoh = (a: number, z: number): number[] => [a, (a * 3 + z) / 4, (a + z) / 2, (a + z * 3) / 4, z];

function bangunan(out: Benda[], tanam: (s: number, side: -1 | 1, mundur: number, r: () => number, besar?: number) => void): void {
  const { toko, bagian } = rupa();
  const akhir = bagian[bagian.length - 1].to;
  const kosong = (a: number, z: number, side: -1 | 1): boolean =>
    [a, z].some((q) => diPetak(q, side, 5)) || toko.some(([s, sisi]) => sisi === side && a < s + 6.5 && z > s - 6.5) || !bagian.some((q) => (a + z) / 2 >= q.from && (a + z) / 2 < q.to);

  for (const side of [-1, 1] as const) {
    const r = acak(side + 40);
    let n = side < 0 ? 0 : 3;
    // Baris terluar, di seberang cabang kalau ada.
    for (let s = -36; s < akhir;) {
      const i = cabangDi(s + 5, side);
      const gaya = gayaDi(s + 5);
      const besar = i < 0 && gaya === "besar" && r() < 0.62;
      const w = besar ? 20 + r() * 11 : 7 + r() * 4;
      const [a, z] = [s, s + w];
      const mid = s + w / 2;
      s += w + (besar ? 5 : 0.4);
      const titik = contoh(a, z);
      if (i < 0 && (titik.some(diSampingTerowongan) || kosong(a, z, side))) continue;
      if (besar && titik.some((q) => cabangDi(q, side) >= 0)) {
        s = a + 8;
        continue;
      }
      const garis = Math.max(...titik.map((q) => garisLuar(q, side)));
      const terpisah = i >= 0 && dalamCabang(i, mid) > walkEdge(mid, side) + 1;
      const petak: Petak = { s: mid, w, side, d: side * garis, dalam: 8, ruas: i < 0 ? 0 : terpisah ? i + 1 : -1 };
      if (besar) out.push(menara({ ...petak, d: side * (garis + 6.4 + r() * 6), dalam: 19 }, 26 + r() * 34));
      else if (r() < (i >= 0 ? 0.2 : gaya === "kampung" ? 0.42 : 0.9) || (mid > -4 && mid < 16)) out.push(ruko(petak, i >= 0 ? [WARUNG[n++ % WARUNG.length][0], null] : WARUNG[n++ % WARUNG.length]));
      else out.push(rumah({ ...petak, d: petak.d + side * (0.5 + r() * 1.4) }, r));
      if (i < 0 && gaya !== "besar" && r() < 0.3) tanam(mid + w / 2, side, 2.3, r, 4.4);
    }
  }
  // Blok di antara jalan utama dan cabang. Mukanya dua.
  CABANG.forEach((c, i) => {
    const r = acak(70 + i);
    let n = i;
    let sudut = true;
    for (let s = c.from; s < c.to;) {
      const w = 7 + r() * 4;
      const [a, z] = [s, s + w];
      const mid = s + w / 2;
      const titik = contoh(a, z);
      const bawah = titik.some(diSampingTerowongan);
      const depan = Math.max(...titik.map((q) => walkEdge(q, c.sisi))) + (bawah ? 1.6 : LEBAR_TROTOAR);
      const belakang = Math.min(...titik.map((q) => dalamCabang(i, q))) - 1;
      if (belakang - depan < 3.4 || (!bawah && titik.some((q) => mulut(q, c.sisi))) || diPetak(mid, c.sisi, 5)) {
        s += 1;
        continue;
      }
      s += w + 0.4;
      const petak: Petak = { s: mid, w, side: c.sisi, d: c.sisi * depan, dalam: Math.min(9, belakang - depan), ruas: bawah ? i + 1 : -1, dua: true, sudut };
      const pertama = sudut;
      sudut = false;
      const gaya = gayaDi(mid);
      if (!bawah && !pertama && gaya === "besar" && r() < 0.3) out.push(menara(petak, 16 + r() * 18));
      else if (pertama || (!bawah && r() < (gaya === "kampung" ? 0.42 : 0.85))) out.push(ruko(petak, WARUNG[n++ % WARUNG.length]));
      else out.push(rumah(petak, r));
    }
  });
  for (const [s, side] of toko) out.push(ruko({ s, w: 12, side, d: side * (walkEdge(s, side) + LEBAR_TROTOAR + 1.2), dalam: 8, ruas: 0 }, [4, null], true));
}

// ---------- Cabang ----------

/** Papan pilihan di depan persimpangan, ujung pulau pemisahnya, lalu tiang dan lampu di sepanjang gang. */
function perlengkapanCabang(out: Benda[]): void {
  CABANG.forEach((c, i) => {
    const { sisi } = c;
    const s = c.from - 4;
    const d = sisi * (walkEdge(s, sisi) + 1.5);
    out.push(new Benda(s, -1).balok(s, d, 0.14, 0.14, TROTOAR, 4.1, BESI).balok(s + 0.06, d, 0.08, 3.5, 3.08, 4.02, "#3b3f45")
      .nama({ teks: c.nama, bawah: c.kata, arah: sisi < 0 ? "kiri" : "kanan" }, s - 0.02, d, 3.55, 3.4).sinar(s - 0.3, d, 4.25, 1.8, "putih"));
    let ujung = c.from;
    while (ujung < c.to && dalamCabang(i, ujung) - roadEdge(ujung, sisi) < 1) ujung++;
    const tengah = sisi * (roadEdge(ujung, sisi) + dalamCabang(i, ujung)) / 2;
    const beton = new Benda(ujung + 0.6, -1).balok(ujung + 0.6, tengah, 1.2, 0.8, 0, 0.95, "#a19d97");
    for (let k = 0; k < 4; k++) beton.muka(ujung - 0.01, tengah - 0.4 + k * 0.2, tengah - 0.2 + k * 0.2, 0.5, 0.95, k % 2 ? "#2b2c30" : "#d9b23c");
    out.push(beton.sinar(ujung, tengah, 1.15, 1.3, "kuning"));

    const tiang: [number, number][] = [];
    for (let q = c.from + c.landai * 0.7; q < c.to - c.landai * 0.6; q += 25) tiang.push([q, sisi * (luarCabang(i, q) + 0.35)]);
    tiang.forEach(([q, x], n) => {
      const b = new Benda(q, i + 1).tegak(q, x, TROTOAR, 6.8, 0.16, "#5f5b56").tegak(q, x - sisi * 0.6, 5, 5.12, 1.3, "#5f5b56").sinar(q, x - sisi * 1.2, 4.9, 3.4, "kuning");
      const lanjut = tiang[n + 1];
      if (lanjut) for (const o of [-0.35, 0.1]) b.bentang([q, x + o, 6.6], [lanjut[0], lanjut[1] + o, 6.6], 0.8);
      out.push(b);
    });
  });
}

// ---------- Perabot jalan ----------

function halte(s: number, teks: string): Benda {
  const b = new Benda(s + 7);
  const e = walkEdge(s, -1);
  const y = trotoar(s);
  b.dinding(s - 7, s + 7, -e - 2.5, y, y + 2.7, "#5b7186", 1).dinding(s - 5, s - 1, -e - 2.45, y + 0.7, y + 2.3, "#b9d3e6", 0).dinding(s + 1, s + 5, -e - 2.45, y + 0.7, y + 2.3, "#b9d3e6", 0);
  b.balok(s, -e - 1.3, 14.6, 3, y + 2.75, y + 2.95, "#2d4f7c");
  for (const u of [-6.8, 0, 6.8]) b.tegak(s + u, -e - 0.2, y, y + 2.8, 0.13, BESI);
  return b.nama({ teks, halte: true }, s - 7.3, -e - 1.3, y + 3.38, 3.8).sinar(s - 3.5, -e - 1.2, y + 2.4, 4, "putih").sinar(s + 3.5, -e - 1.2, y + 2.4, 4, "putih");
}

/** Tiang menapak di trotoar, sisi pendek rangka menjorok ke arah jalan. */
function baliho(s: number, sisi: -1 | 1, id: number): Benda {
  const besar = gayaDi(s) === "besar";
  const d = sisi * (walkEdge(s, sisi) + (besar ? 1.45 : 0.85));
  const w = besar ? 7.6 : 5.4;
  const y = besar ? 5.1 : 4.55;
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
function rambu(s: number, id: Papan | Tulisan, lebar: number): Benda {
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
  const { from, to, height: atap } = TUNNEL;
  if (from > S_MAX) return;
  const tembok = (s: number, side: -1 | 1): number => side * (walkEdge(s, side) + 0.5);
  // Dinding miring menuju mulutnya. Tidak ada di mulut cabang.
  for (let s = from - 24; s < to + 32; s += 4) {
    const dalam = s >= from && s < to;
    const naik = s < from ? (s - from + 26) / 26 : (to + 28 - s) / 28;
    const b = new Benda(s + 4);
    for (const side of [-1, 1] as const) {
      if (!dalam && (mulut(s, side) || mulut(s + 4, side))) continue;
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
  const s = from;
  const muka = new Benda(s + 0.01, -1);
  const [l, r] = [tembok(s, -1), tembok(s, 1)];
  // Temboknya berhenti di tepi cabang, supaya jalan di sampingnya tetap terbuka.
  const lebar = (side: -1 | 1): number => {
    const i = cabangDi(s, side);
    return i < 0 ? 40 : Math.min(40, dalamCabang(i, s) - 0.8 - Math.abs(side < 0 ? l : r));
  };
  const [kiri, kanan] = [l - lebar(-1), r + lebar(1)];
  muka.muka(s, kiri, l, -0.9, atap + 1.7, "#85807a").muka(s, r, kanan, -0.9, atap + 1.7, "#85807a").muka(s, kiri, kanan, atap, atap + 1.7, "#928c85");
  for (let d = l; d < r; d += 1.2) muka.muka(s - 0.05, d, d + 0.6, atap, atap + 0.3, "#d9b23c");
  muka.nama("mampang", s - 0.2, 0, atap + 0.98, 4.6);
  out.push(muka);
  // Digantung di langit-langit, dan rambu lampu di depan mulutnya.
  out.push(new Benda(from + 56).tegak(from + 56, -3.2, 4.3, atap, 0.1, BESI).tegak(from + 56, 0.2, 4.3, atap, 0.1, BESI).nama("keluar", from + 55.9, -1.5, 3.86, 4.2));
  out.push(new Benda(from - 12).balok(from - 12, 5.3, 0.1, 0.1, 0, 3.4, BESI).nama("lampu", from - 12.1, 5.1, 3.4, 2));
}

/** Teras beratap di tepi jalan. Kering, dan orang berteduh di sana. */
function teras(p: SafePost): Benda {
  const [a, z] = [p.s - 5, p.s + 5];
  const e = roadEdge(p.s, p.side as -1 | 1);
  const k = p.side;
  const b = new Benda(z);
  b.dinding(a, z, k * (e + 3), TROTOAR, TROTOAR + 2.6, "#c9d4c8", k < 0 ? 1 : -1).balok(p.s, k * (e + 1.6), 11, 3.4, TROTOAR + 2.6, TROTOAR + 2.8, "#5a4038");
  for (const s of [a, p.s, z]) b.tegak(s, k * (e + 0.2), TROTOAR, TROTOAR + 2.7, 0.14, "#d8d3c6");
  return b.nama(p.name.includes("ronda") ? "ronda" : { teks: p.name.replace("Teras m", "M") }, a - 0.4, k * (e + 1.6), TROTOAR + 3.16, 3.2).sinar(p.s, k * (e + 1.4), TROTOAR + 2.2, 6, "kuning");
}

/** Ujung jalan: tanjakan flyover, atau deretan gedung di seberang pertigaan. */
function ujung(out: Benda[]): void {
  if (!naikFlyover()) {
    const s = S_MAX - 1.5;
    const y = groundY(s, 0);
    const b = new Benda(s + 1);
    [8, 3, 6, 9, 5, 6, 2, 8].forEach((id, i) => {
      const d = -44 + i * 11;
      b.cetak(gambarTepi(id), s, d, s, d + 10.8, y, y + (id === 6 ? 22 : 7));
    });
    out.push(b);
    if (RUTE.tujuan.startsWith("Halte")) out.push(halte(FINISH_S + 14, RUTE.tujuan));
    return;
  }
  for (let s = FINISH_S - 18; s < S_MAX - 3; s += 4) {
    const b = new Benda(s + 4);
    for (const side of [-1, 1] as const) {
      const [d0, d1] = [side * (walkEdge(s, side) + 0.2), side * (walkEdge(s + 4, side) + 0.2)];
      const [y0, y1] = [groundY(s, 0), groundY(s + 4, 0)];
      b.bentuk([[s, d0, y0 - 0.2], [s + 4.05, d1, y1 - 0.2], [s + 4.05, d1, y1 + 0.95], [s, d0, y0 + 0.95]], (s / 4) % 2 ? BETON : "#8b8785");
      b.bentuk([[s, d0 - side * 0.02, y0 + 0.6], [s + 4.05, d1 - side * 0.02, y1 + 0.6], [s + 4.05, d1 - side * 0.02, y1 + 0.75], [s, d0 - side * 0.02, y0 + 0.75]], (s / 4) % 2 ? "#d9b23c" : "#2b2c30", 60);
    }
    out.push(b);
  }
}

/** Semua yang diam di sepanjang rute yang sedang dipasang, urut dari yang terdekat ke awal. */
export function susunKota(): Benda[] {
  const out = rambuTepi();
  const r0 = rupa();
  const tajuk = gambarPohon();
  const tanam = (s: number, side: -1 | 1, mundur: number, r: () => number, besar = 5): void => {
    const pohon = new Benda(s).papan(pilih(r, tajuk), s, side * (walkEdge(s, side) + mundur), TROTOAR, besar * (0.85 + r() * 0.35), r() < 0.5);
    if (!dekatBaliho(s, side, 10, 2) && bisaDiTepi(s, side, 3)) out.push(pohon);
  };
  bangunan(out, tanam);
  perlengkapanCabang(out);
  for (const side of [-1, 1] as const) {
    const r = acak(side + 70);
    for (let s = -20; s < S_MAX; s += 13 + r() * 7) if (gayaDi(s) === "besar" && !diPetak(s, side, 9)) tanam(s, side, 2.2, r, 5.6);
  }
  for (const [s, sisi, id] of r0.baliho) if (bisaDiTepi(s, sisi, 4) && !diPetak(s, sisi, 4)) out.push(baliho(s, sisi, id));
  for (const s of r0.jpo) out.push(jpo(s));
  for (const p of SAFE_POSTS) {
    if (p.side === 0) continue;
    if (p.name.startsWith("Halte")) out.push(halte(p.s, p.name));
    else if (p.name.startsWith("Teras")) out.push(teras(p));
  }
  terowongan(out);

  // Tiang listrik dan kabelnya di jalan sempit, lampu jalan di jalan lebar.
  const boleh = (s: number, side: -1 | 1, gaya: boolean): boolean => (gayaDi(s) === "besar") === gaya && s < S_MAX && bisaDiTepi(s, side, 1);
  for (const side of [-1, 1] as const) {
    for (let s = side < 0 ? 0 : 11; s < S_MAX; s += 24) {
      if (!boleh(s, side, false)) continue;
      const d = side * (walkEdge(s, side) + 0.7);
      const b = new Benda(s).tegak(s, d, TROTOAR, 7.6, 0.18, "#5f5b56").tegak(s, d - side * 0.7, 5.5, 5.62, 1.5, "#5f5b56").sinar(s, d - side * 1.4, 5.4, 3.6, "kuning");
      if (boleh(s + 24, side, false)) {
        const next = side * (walkEdge(s + 24, side) + 0.7);
        for (const o of [-0.5, 0, 0.5]) b.bentang([s, d + o, 7.4], [s + 24, next + o, 7.4], 0.8);
      }
      out.push(b);
    }
    for (let s = side < 0 ? 20 : 34; s < S_MAX; s += 30) {
      if (!boleh(s, side, true) || dekatBaliho(s, side, 10, 0)) continue;
      const d = side * (walkEdge(s, side) + 0.6);
      out.push(new Benda(s).tegak(s, d, TROTOAR, 8.6, 0.16, "#555d66").tegak(s, d - side * 1, 8.5, 8.62, 2.1, "#555d66").sinar(s, d - side * 2, 8.4, 5, "kuning"));
    }
  }
  // Pagar saluran di kanan.
  for (let s = CANAL.from + 1; s < CANAL.to && s < S_MAX; s += 4) {
    if (!inCanalStretch(s) || !inCanalStretch(s + 4)) continue;
    const d = roadEdge(s, 1) + 0.12;
    out.push(new Benda(s + 2).tegak(s, d, -0.3, 0.75, 0.12, "#a8a39a").dinding(s, s + 4, d, 0.55, 0.66, "#a8a39a", 0, 70));
  }
  for (const [s, id, lebar] of r0.petunjuk) if (s >= FINISH_S || s < 0 || adaTrotoar(s, -1) || diSampingTerowongan(s)) out.push(rambu(s, id, lebar));
  ujung(out);

  // Rintangan yang bukan kendaraan.
  for (const o of OBSTACLES) {
    const y = groundY(o.s, o.d);
    if (o.kind === "beton") {
      // Dipotong per 2 m, supaya pemain di sampingnya tergambar di depan potongan yang jauh dan di belakang potongan yang dekat.
      for (let u = -o.halfL; u < o.halfL; u += 2) {
        const len = Math.min(2, o.halfL - u);
        const b = new Benda(o.s + u + len / 2, o.ruas).balok(o.s + u + len / 2, o.d, len, o.halfW * 2, y, y + o.h, "#a19d97", o.turn);
        b.balok(o.s + u + 0.5, o.d, Math.min(1, len), o.halfW * 2 + 0.04, y + o.h - 0.24, y + o.h + 0.02, "#d9b23c", 0, 60);
        out.push(u === -o.halfL ? b.sinar(o.s - o.halfL, o.d, y + o.h + 0.25, 1.1, "kuning") : b);
      }
    } else if (o.kind === "bak") out.push(new Benda(o.s, o.ruas).balok(o.s, o.d, o.halfL * 2, o.halfW * 2, y, y + o.h, "#3f7a55", o.turn).balok(o.s, o.d, o.halfL * 2 + 0.1, o.halfW * 2 + 0.1, y + o.h, y + o.h + 0.1, "#2c5a3e", o.turn));
  }
  return out.sort((a, b) => a.s - b.s);
}
