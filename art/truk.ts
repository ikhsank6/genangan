import { CHROME, type Model, type P2, Sketsa, STEEL } from "./sketsa.ts";

/** Truk jalanan dan bus sedang. Semua rupanya karangan, tanpa merek. Menghadap +z, panjang 6,2 m. */
const HITAM = "#16181b";
const RANGKA = "#26282b";
const KACA = "#1b2731";
const LAMPU = "#fff3cf";
const SEIN = "#ffa23a";
const REM = "#ff3a26";
const W = 2.2;

interface Rupa { kabin: string; bemper: string; bak: "terpal" | "boks" | "hias"; tinggi: number }
const RUPA: readonly Rupa[] = [
  { kabin: "#d8c878", bemper: "#e0bd2e", bak: "terpal", tinggi: 1.2 },
  { kabin: "#c42a26", bemper: "#33383c", bak: "boks", tinggi: 2.0 },
  { kabin: "#93b52c", bemper: "#33383c", bak: "boks", tinggi: 2.25 },
  { kabin: "#cf4a1c", bemper: "#cf4a1c", bak: "hias", tinggi: 1.7 }
];
/** Rupa terakhir adalah bus sedang. */
export const BUS_SEDANG = RUPA.length;
export const RUPA_TRUK = RUPA.length + 1;
const pelat = (b: Sketsa, y: number, z: number): void => { b.box(0, y, z, 0.48, 0.14, 0.014, "#f3bd2e"); };

function roda(b: Sketsa, sumbu: readonly number[], r: number, rim: string): void {
  for (const z of sumbu) for (const x of [-1, 1]) b.wheel([x * (W / 2 - 0.17), r, z], r, 0.3, rim, "mobil", 0);
}

/** Kabin bulat: kaca depan lebar melengkung, sudut membulat, spion bertangkai. */
function kabin(b: Sketsa, g: Sketsa, cat: string, bemper: string): void {
  b.profile([[1.5, 0.78], [2.98, 0.78], [3.08, 0.95], [3.07, 1.42], [2.98, 1.62], [2.8, 2.24], [2.6, 2.44], [1.66, 2.46], [1.5, 2.3]], 0, W - 0.08, cat, 0.16, 0.82, { kulit: true, rongga: [[2.1, 0.46, 0.56]], bulat: 0.22 });
  b.pane([[-0.95, 1.5, 3.05], [0.95, 1.5, 3.05], [0.86, 2.24, 2.83], [-0.86, 2.24, 2.83]], KACA, 0.035);
  for (const x of [-1, 1]) {
    const sisi: P2[] = [[2.86, 1.52], [2.66, 2.16], [1.78, 2.2], [1.74, 1.5]];
    b.profile(sisi, x * (W / 2 - 0.052), 0.05, KACA, 0.02, 0.6, { bulat: 0.09 });
    b.box(x * (W / 2 - 0.03), 1.36, 1.98, 0.03, 0.035, 0.2, HITAM);
    b.box(x * (W / 2 - 0.036), 1.2, 1.66, 0.012, 0.9, 0.014, HITAM);
    // Spion besar di tangkai lengkung.
    b.rod([x * 0.98, 2.2, 2.78], [x * 1.22, 2.24, 3.0], 0.018, 0.018, HITAM).rod([x * 1.22, 2.24, 3.0], [x * 1.23, 1.62, 3.02], 0.018, 0.018, HITAM);
    b.profile([[3.08, 1.62], [3.08, 2.06], [2.98, 2.06], [2.98, 1.62]], x * 1.24, 0.2, HITAM, 0.03, 0.5, { bulat: 0.05 });
    b.rod([x * 0.12, 1.5, 3.09], [x * 0.62, 1.58, 3.05], 0.012, 0.01, HITAM);
    // Lampu menyatu dengan bemper.
    b.profile([[2.9, 0.98], [3.1, 0.98], [3.1, 1.28], [2.92, 1.3]], x * 0.82, 0.42, "#c9ced2", 0.03, 0.8, { bulat: 0.06 });
    g.ball(x * 0.76, 1.13, 3.1, 0.12, 0.1, 0.035, LAMPU);
    g.ball(x * 0.96, 1.13, 3.06, 0.055, 0.08, 0.04, SEIN);
  }
  b.profile([[3.06, 1.04], [3.12, 1.06], [3.12, 1.3], [3.05, 1.34]], 0, 1.16, HITAM, 0.02, 0.9, { bulat: 0.03 });
  for (const y of [1.11, 1.18, 1.25]) b.box(0, y, 3.13, 1.06, 0.022, 0.012, STEEL);
  b.profile([[2.6, 0.56], [3.08, 0.54], [3.18, 0.62], [3.18, 0.84], [3.08, 0.92], [2.7, 0.9]], 0, W, bemper, 0.07, 0.86, { kulit: true, bulat: 0.08 });
  for (const x of [-0.62, 0.62]) g.cyl(x, 0.72, 3.2, 0.07, 0.07, 0.03, LAMPU, "z");
  pelat(b, 0.72, 3.2);
}

function lampuBelakang(b: Sketsa, g: Sketsa, palang: string): void {
  b.box(0, 0.6, -3.04, W - 0.2, 0.13, 0.1, palang);
  for (const x of [-1, 1]) {
    b.box(x * 0.84, 0.82, -3.04, 0.42, 0.2, 0.08, HITAM);
    g.cyl(x * 0.94, 0.82, -3.09, 0.075, 0.075, 0.03, REM, "z");
    g.cyl(x * 0.76, 0.82, -3.09, 0.06, 0.06, 0.03, SEIN, "z");
    // Lumpur roda belakang ditahan karet.
    b.box(x * 0.86, 0.42, -2.2, 0.4, 0.42, 0.02, HITAM);
  }
  pelat(b, 0.8, -3.09);
}

function truk(v: number): Model {
  const { kabin: cat, bemper, bak, tinggi } = RUPA[v];
  const b = new Sketsa();
  const g = new Sketsa();
  kabin(b, g, cat, bemper);
  b.box(-0.4, 0.66, -0.4, 0.16, 0.22, 5.2, RANGKA).box(0.4, 0.66, -0.4, 0.16, 0.22, 5.2, RANGKA);
  b.cyl(-0.82, 0.62, 0.5, 0.24, 0.24, 0.9, "#8b9298", "z").box(0.84, 0.62, 0.4, 0.4, 0.36, 0.7, RANGKA);
  b.cyl(0, 0.46, -1.6, 0.17, 0.17, 0.5, RANGKA, "x");
  roda(b, [2.1, -1.6], 0.46, "#b4babe");
  b.box(0, 0.9, -0.85, W, 0.13, 4.4, RANGKA);
  lampuBelakang(b, g, bak === "boks" ? "#b8362e" : "#e9e7df");
  const y0 = 0.97;
  const y1 = y0 + tinggi;
  const tengah = (y0 + y1) / 2;
  if (bak === "boks") {
    b.profile([[1.35, y0], [1.35, y1], [-3.03, y1], [-3.03, y0]], 0, W + 0.04, "#c3c8cc", 0.05, 0.96, { bulat: 0.05 });
    // Dinding seng bergelombang.
    for (let z = -2.88; z < 1.28; z += 0.15) for (const x of [-1, 1]) b.rod([x * (W / 2 + 0.016), y0 + 0.12, z], [x * (W / 2 + 0.016), y1 - 0.12, z], 0.022, 0.022, "#aeb4b9");
    for (const x of [-1, 1]) for (const y of [y0 + 0.06, y1 - 0.05]) b.box(x * (W / 2 + 0.02), y, -0.84, 0.05, 0.1, 4.4, "#dde0e2");
    // Pintu belakang dua daun dengan batang pengunci dan engsel.
    for (const x of [-0.53, 0.53]) b.profile([[-3.02, y0 + 0.06], [-3.02, y1 - 0.06], [-3.07, y1 - 0.06], [-3.07, y0 + 0.06]], x, 1.02, "#d3d7da", 0.02, 0.95, { bulat: 0.02 });
    for (const x of [-0.7, -0.24, 0.24, 0.7]) {
      b.rod([x, y0 + 0.08, -3.1], [x, y1 - 0.08, -3.1], 0.018, 0.018, STEEL);
      for (const y of [y0 + 0.2, tengah, y1 - 0.2]) b.box(x, y, -3.095, 0.09, 0.06, 0.03, CHROME);
    }
    for (const x of [-1, 1]) {
      b.box(x * 0.47, tengah - 0.3, -3.11, 0.24, 0.035, 0.03, CHROME);
      for (let y = y0 + 0.16; y < y1 - 0.1; y += 0.42) b.box(x * (W / 2 - 0.04), y, -3.085, 0.06, 0.2, 0.012, "#d23b2e");
      for (let z = -2.7; z < 1.2; z += 0.8) b.box(x * (W / 2 + 0.05), y0 + 0.02, z, 0.012, 0.06, 0.4, "#e2a02c");
    }
    // Pendingin di atas kabin.
    b.profile([[1.4, 2.42], [2.5, 2.42], [2.3, 2.76], [1.9, y1 - 0.04], [1.4, y1 - 0.02]], 0, W - 0.3, cat, 0.16, 0.7, { kulit: true, bulat: 0.18 });
  } else if (bak === "terpal") {
    const hijau = ["#4f9a3a", "#5cad44"];
    for (let i = 0; i < 4; i++) {
      const y = y0 + 0.16 + i * 0.29;
      for (const x of [-1, 1]) b.box(x * (W / 2), y, -0.85, 0.07, 0.25, 4.4, hijau[i % 2]);
      b.box(0, y, -3.04, W, 0.25, 0.07, hijau[i % 2]).box(0, y, 1.34, W, 0.25, 0.07, hijau[0]);
    }
    for (const x of [-1, -0.33, 0.33, 1]) b.box(x * (W / 2 - 0.06), y0 + 0.58, -3.09, 0.08, 1.2, 0.05, "#e9e7df");
    for (const z of [1.2, 0.1, -1.0, -2.0, -2.9]) for (const x of [-1, 1]) b.box(x * (W / 2 + 0.045), y0 + 0.58, z, 0.05, 1.2, 0.09, "#e9e7df");
    // Muatan menggunung di bawah terpal yang diikat tali.
    const terpal = "#c8502a";
    b.profile([[1.22, y0 + 0.9], [1.12, y0 + 1.5], [0.6, y0 + 1.86], [-0.1, y0 + 1.82], [-0.8, y0 + 2.02], [-1.6, y0 + 1.96], [-2.3, y0 + 1.72], [-2.85, y0 + 1.5], [-2.98, y0 + 0.9]], 0, W - 0.1, terpal, 0.62, 0.22, { kulit: true, bulat: 0.4 });
    for (const [x, z, r] of [[-0.5, -2.3, 0.5], [0.45, -1.9, 0.55], [-0.35, -0.6, 0.6], [0.4, 0.3, 0.5]] as const) b.ball(x, y0 + 1.42, z, r, 0.46, r, terpal);
    for (const z of [0.7, -0.5, -1.7, -2.6]) for (const x of [-1, 1]) b.rod([x * 1.1, y0 + 1.1, z], [x * 0.72, y0 + 1.72, z - 0.05], 0.012, 0.012, "#e8d9a0");
  } else {
    for (let i = 0; i < 6; i++) for (const x of [-1, 1]) b.box(x * (W / 2), y0 + 0.14 + i * 0.28, -0.85, 0.07, 0.24, 4.4, i % 2 ? "#c8431a" : "#e0602c");
    for (const x of [-1, 1]) for (const z of [1.2, 0.2, -0.8, -1.8, -2.85]) b.box(x * (W / 2 + 0.04), tengah, z, 0.05, tinggi, 0.09, "#f1e9d6");
    b.profile([[-3.0, y0], [-3.0, y1], [-3.09, y1], [-3.09, y0]], 0, W + 0.02, "#d24d1d", 0.02, 0.95, { bulat: 0.02 });
    b.box(0, tengah, 1.35, W, tinggi, 0.08, "#b63d16");
    // Terpal rata menutup bak.
    b.profile([[1.4, y1 - 0.04], [1.36, y1 + 0.12], [-0.8, y1 + 0.2], [-3.08, y1 + 0.12], [-3.14, y1 - 0.04]], 0, W + 0.12, "#a83512", 0.12, 0.8, { kulit: true, bulat: 0.1 });
    for (const y of [y0 + 0.08, y1 - 0.06]) b.box(0, y, -3.11, W - 0.04, 0.07, 0.03, "#f1e9d6");
    // Mahkota dan lampu hias di atas kabin.
    b.profile([[1.62, 2.4], [2.72, 2.4], [2.66, 2.58], [1.7, 2.66]], 0, W - 0.12, cat, 0.08, 0.8, { kulit: true, bulat: 0.08 });
    for (let i = -4; i <= 4; i++) g.ball(i * 0.22, 2.62, 2.66, 0.045, 0.045, 0.045, i % 2 ? "#54e08a" : "#5aa8ff");
    for (const x of [-1, 1]) {
      g.rod([x * (W / 2 + 0.05), 0.84, 1.3], [x * (W / 2 + 0.05), 0.84, -3.0], 0.018, 0.018, "#3f7dff");
      g.rod([x * 0.15, 0.48, -3.1], [x * 1.0, 0.48, -3.1], 0.018, 0.018, "#3f7dff").rod([x * 0.2, 0.5, 3.16], [x * 0.95, 0.5, 3.08], 0.018, 0.018, "#3f7dff");
    }
  }
  return { bagian: { badan: b, lampu: g }, lekuk: { setengah: W / 2, panjang: 3.12, mulai: 2.35, sempit: 0.07, mundur: 0.17, pinggang: 1.2, sisi: 0.18, kap: 0.0, atap: 0.05, tinggiAtap: 2.0, dari: 1.45 }, rinci: 1, data: {} };
}

/** Bus sedang jingga putih: kaca depan tinggi melengkung, pinggang kaca hitam, garis miring kuning merah. */
function busSedang(): Model {
  const b = new Sketsa();
  const g = new Sketsa();
  const jingga = "#e0522a";
  const putih = "#f1f3f5";
  const w = 2.16;
  const luar: P2[] = [[2.9, 0.42], [3.06, 0.62], [3.08, 1.1], [2.98, 1.9], [2.78, 2.6], [2.5, 2.8], [-2.8, 2.82], [-3.02, 2.66], [-3.08, 1.6], [-3.06, 0.6], [-2.94, 0.42]];
  const gua = [[1.95, 0.42, 0.5], [-1.75, 0.42, 0.5]] as const;
  b.profile(luar, 0, w, putih, 0.17, 0.84, { kulit: true, rongga: gua, bulat: 0.24 });
  // Muka dan buritan jingga, dipotong miring.
  const lapis = (p: readonly P2[], warna: string, tebal = 0.012): void => { b.profile(p, 0, w + tebal, warna, 0.17, 0.84, { kulit: true, rongga: gua, bulat: 0.24 }); };
  lapis([[1.45, 0.42], [2.9, 0.42], [3.07, 0.62], [3.09, 1.1], [3.0, 1.75], [1.85, 1.42]], jingga);
  lapis([[-1.9, 0.41], [-2.94, 0.41], [-3.07, 0.6], [-3.09, 1.6], [-3.03, 2.0], [-2.75, 1.42]], jingga);
  b.profile([[2.6, 2.62], [2.44, 2.81], [-2.8, 2.83], [-3.03, 2.66], [-2.9, 2.58]], 0, w + 0.012, jingga, 0.17, 0.84, { kulit: true, bulat: 0.16 });
  for (const x of [-1, 1]) {
    // Pinggang kaca hitam menyambung dari depan ke belakang.
    b.profile([[2.6, 1.5], [2.42, 2.5], [-2.84, 2.52], [-2.9, 1.5]], x * (w / 2 - 0.018), 0.06, KACA, 0.02, 0.7, { kulit: true, bulat: 0.12 });
    for (const z of [1.5, 0.35, -0.8, -1.95]) b.box(x * (w / 2 + 0.014), 2.0, z, 0.01, 0.98, 0.03, HITAM);
    for (const [k, c] of [["#c8332a", 0], ["#e8a62c", 0.2], ["#c8332a", 0.4]] as const) b.profile([[-1.0 - c, 0.52], [-1.09 - c, 0.52], [-1.9 - c, 2.4], [-1.81 - c, 2.4]], x * (w / 2 + 0.018), 0.012, k, 0.002);
    // Spion menggantung di depan kaca.
    b.rod([x * 0.9, 2.62, 2.7], [x * 1.18, 2.5, 3.1], 0.03, 0.026, HITAM).rod([x * 1.18, 2.5, 3.1], [x * 1.2, 2.3, 3.12], 0.026, 0.022, HITAM);
    b.profile([[3.17, 1.86], [3.17, 2.32], [3.06, 2.32], [3.06, 1.86]], x * 1.2, 0.2, HITAM, 0.04, 0.5, { bulat: 0.06 });
    // Lampu depan sipit.
    b.profile([[2.86, 0.9], [3.1, 0.86], [3.1, 1.04], [2.88, 1.16]], x * 0.78, 0.5, HITAM, 0.04, 0.8, { bulat: 0.07 });
    for (const [q, r] of [[0.66, 0.065], [0.84, 0.065]] as const) g.ball(x * q, 0.98, 3.1, r, r, 0.03, "#f6f9ff");
    g.ball(x * 0.98, 1.02, 3.04, 0.04, 0.06, 0.03, SEIN);
    b.profile([[-3.05, 0.86], [-3.05, 1.46], [-3.11, 1.44], [-3.11, 0.88]], x * 0.86, 0.26, HITAM, 0.03, 0.8, { bulat: 0.05 });
    g.cyl(x * 0.86, 1.3, -3.12, 0.085, 0.085, 0.03, REM, "z").cyl(x * 0.86, 1.08, -3.12, 0.075, 0.075, 0.03, SEIN, "z");
    b.rod([x * 0.1, 1.3, 3.1], [x * 0.68, 1.42, 3.06], 0.012, 0.01, HITAM);
  }
  // Pintu lipat di sisi trotoar.
  b.profile([[1.35, 0.5], [1.33, 2.42], [0.5, 2.42], [0.5, 0.5]], w / 2 + 0.012, 0.03, KACA, 0.01, 0.8, { bulat: 0.05 });
  for (const z of [1.34, 0.92, 0.5]) b.box(w / 2 + 0.03, 1.46, z, 0.02, 1.9, 0.045, HITAM);
  b.pane([[-0.98, 1.26, 3.095], [0.98, 1.26, 3.095], [0.86, 2.62, 2.79], [-0.86, 2.62, 2.79]], KACA, 0.045);
  b.pane([[0.84, 1.62, -3.1], [-0.84, 1.62, -3.1], [-0.8, 2.5, -3.07], [0.8, 2.5, -3.07]], KACA, 0.03);
  b.profile([[3.05, 0.54], [3.12, 0.56], [3.12, 0.78], [3.07, 0.82]], 0, 1.1, HITAM, 0.02, 0.9, { bulat: 0.03 });
  b.profile([[-3.02, 0.44], [-3.13, 0.46], [-3.13, 0.66], [-3.04, 0.7]], 0, w - 0.06, HITAM, 0.03, 0.9, { bulat: 0.04 });
  for (const y of [0.86, 0.94, 1.02, 1.1]) b.box(0, y, -3.1, 1.1, 0.03, 0.02, "#a83a1c");
  b.profile([[1.4, 2.78], [1.3, 2.98], [-1.0, 3.0], [-1.1, 2.78]], 0, 1.5, "#e6e9ec", 0.1, 0.7, { kulit: true, bulat: 0.12 });
  pelat(b, 0.68, 3.135);
  pelat(b, 0.76, -3.11);
  roda(b, [1.95, -1.75], 0.42, "#c3c8cc");
  return { bagian: { badan: b, lampu: g }, lekuk: { setengah: w / 2, panjang: 3.12, mulai: 2.3, sempit: 0.08, mundur: 0.2, pinggang: 1.1, sisi: 0.14, kap: 0, atap: 0.06, tinggiAtap: 2.1 }, rinci: 1, data: {} };
}

export const trukModel = (v: number): Model => (v === BUS_SEDANG ? busSedang() : truk(v));
