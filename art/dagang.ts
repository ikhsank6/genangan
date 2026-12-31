import { sepedaModel } from "./sepeda.ts";
import { type Model, RUBBER, Sketsa, STEEL } from "./sketsa.ts";

/** Pedagang pinggir jalan. Muka dagangannya menghadap +z, penjualnya berdiri di belakangnya. Nama dagangannya karangan, tulisannya ditempel di foto.ts. */
export const DAGANG = ["bakso", "siomay", "tahu", "kopi", "jas"] as const;
export type Dagang = (typeof DAGANG)[number];
/** Papan tulisan tiap dagangan: teks, baris kedua, lebar, tinggi, letak y dan z, warna huruf, dan warna tepinya. */
export const TULISAN: Record<Dagang, readonly (readonly [string, string, number, number, number, number, string, string])[]> = {
  bakso: [["BAKSO", "Mas Yono", 1.5, 0.42, 0.74, 0.39, "#ffe14a", "#a3231c"], ["BAKSO", "", 1.3, 0.2, 1.98, 0.5, "#ffffff", "#a3231c"]],
  siomay: [["SIOMAY", "Kang Dadang", 1.5, 0.42, 0.74, 0.39, "#ffffff", "#14502f"], ["SIOMAY", "", 1.3, 0.2, 1.98, 0.5, "#ffe14a", "#14502f"]],
  tahu: [["TAHU BULAT", "digoreng dadakan", 1.5, 0.42, 0.74, 0.39, "#ffe14a", "#8a2a10"]],
  kopi: [],
  jas: [["JAS HUJAN", "payung juga ada", 1.5, 0.36, 0.5, 0.31, "#ffe14a", "#17357a"]]
};

const KAYU = "#8a5a36";

/** Roda gerobak menghadap samping, supaya gerobaknya bisa didorong ke arah x. */
function roda(b: Sketsa, x: number, z: number): void {
  b.cyl(x, 0.3, z, 0.3, 0.3, 0.05, RUBBER, "z").cyl(x, 0.3, z, 0.24, 0.24, 0.056, "#cfc8b8", "z").cyl(x, 0.3, z, 0.06, 0.06, 0.09, STEEL, "z");
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.rod([x, 0.3, z + Math.sign(z) * 0.03], [x + Math.cos(a) * 0.23, 0.3 + Math.sin(a) * 0.23, z + Math.sign(z) * 0.03], 0.012, 0.012, "#6b4a2f");
  }
}

function gerobak(cat: string, lis: string, atap: string, isi: (b: Sketsa, g: Sketsa) => void, payung = false): Model {
  const b = new Sketsa();
  const g = new Sketsa();
  b.box(0, 0.72, 0, 1.66, 0.5, 0.72, cat).box(0, 0.99, 0, 1.76, 0.05, 0.82, lis).box(0, 0.47, 0, 1.7, 0.05, 0.76, lis);
  for (const z of [-0.34, 0.34]) roda(b, 0.42, z);
  b.box(-0.68, 0.24, 0.26, 0.07, 0.46, 0.07, KAYU).box(-0.68, 0.24, -0.26, 0.07, 0.46, 0.07, KAYU);
  for (const z of [-0.26, 0.26]) b.rod([0.83, 0.92, z], [1.2, 0.98, z], 0.025, 0.022, KAYU);
  // Lemari kaca berlampu di kiri penjual, kompornya di kanan.
  g.box(-0.36, 1.28, -0.24, 0.84, 0.5, 0.02, "#ffe2a0").box(-0.36, 1.53, 0, 0.7, 0.03, 0.05, "#fff6dc");
  for (const x of [-0.8, 0.08]) for (const z of [-0.27, 0.27]) b.box(x, 1.28, z, 0.035, 0.54, 0.035, "#dfe3e4");
  b.box(-0.36, 1.57, 0, 0.94, 0.04, 0.6, lis).box(-0.36, 1.26, 0, 0.86, 0.02, 0.5, "#dfe3e4");
  isi(b, g);
  if (payung) {
    b.rod([0, 1.0, -0.2], [0, 2.3, -0.2], 0.025, 0.025, "#d8dcde").cyl(0, 2.2, -0.05, 1.25, 0.06, 0.42, atap).cyl(0, 1.96, -0.05, 1.27, 1.25, 0.07, "#f4f1e4");
  } else {
    for (const x of [-0.8, 0.8]) for (const z of [-0.3, 0.3]) b.box(x, 1.44, z, 0.045, 0.92, 0.045, KAYU);
    b.box(0, 1.98, 0.42, 1.8, 0.24, 0.05, atap).box(0, 1.98, -0.42, 1.8, 0.24, 0.05, atap).box(0, 2.09, 0, 1.86, 0.05, 0.98, lis);
  }
  return { bagian: { badan: b, lampu: g }, rinci: 1, data: {} };
}

/** Deretan bulatan makanan di rak kaca. */
function rak(b: Sketsa, y: number, r: number, warna: readonly string[]): void {
  for (let i = 0; i < 7; i++) for (const z of [-0.08, 0.1]) b.ball(-0.72 + i * 0.12, y + r, z, r, r * 0.92, r, warna[(i + (z > 0 ? 1 : 0)) % warna.length]);
}
/** Panci di atas kompor. */
function panci(b: Sketsa, r: number, tinggi: number): void {
  b.cyl(0.48, 1.06, 0, r + 0.03, r + 0.03, 0.1, "#33363a").cyl(0.48, 1.1 + tinggi / 2, 0, r, r, tinggi, "#c4c9cd");
  for (const x of [-1, 1]) b.ball(0.48 + x * (r + 0.02), 1.06 + tinggi * 0.75, 0, 0.04, 0.03, 0.05, "#7c8287");
}

const MODEL: Record<Dagang, () => Model> = {
  bakso: () => gerobak("#2f74b5", "#e9ecee", "#c0392b", (b) => {
    rak(b, 1.27, 0.052, ["#a08673", "#957a67"]);
    rak(b, 1.02, 0.055, ["#e8c65a", "#7fa04a", "#e8dcc0"]);
    panci(b, 0.23, 0.36);
    b.cyl(0.48, 1.48, 0, 0.2, 0.06, 0.05, "#aab0b5").ball(0.48, 1.52, 0, 0.03, 0.03, 0.03, "#22252a");
    b.cyl(0.02, 1.08, 0.26, 0.035, 0.03, 0.17, "#b3221c").cyl(0.14, 1.08, 0.26, 0.035, 0.03, 0.17, "#3a2114");
  }),
  siomay: () => gerobak("#2e8b57", "#f0ead6", "#e2b93b", (b) => {
    rak(b, 1.27, 0.055, ["#eee3c8", "#e6d6b4", "#8fae58"]);
    rak(b, 1.02, 0.055, ["#f1e8d2", "#d9b98a"]);
    panci(b, 0.25, 0.16);
    for (let i = 0; i < 3; i++) b.cyl(0.48, 1.31 + i * 0.12, 0, 0.255, 0.255, 0.1, i % 2 ? "#b9bfc4" : "#cfd4d7");
    b.cyl(0.48, 1.64, 0, 0.24, 0.05, 0.08, "#b0b6bb");
  }),
  tahu: () => gerobak("#dd7a2c", "#f6e6c0", "#c0392b", (b, g) => {
    rak(b, 1.27, 0.06, ["#d99a3a", "#c98527", "#e0a848"]);
    rak(b, 1.02, 0.06, ["#d08c2e", "#dca044"]);
    b.cyl(0.48, 1.05, 0, 0.2, 0.2, 0.08, "#33363a").ball(0.48, 1.19, 0, 0.32, 0.13, 0.3, "#26282c").cyl(0.48, 1.255, 0, 0.29, 0.29, 0.03, "#c98a2a");
    for (let i = 0; i < 7; i++) b.ball(0.48 + Math.cos(i * 0.9) * 0.17, 1.29, Math.sin(i * 0.9) * 0.16, 0.055, 0.05, 0.055, "#e2ab4c");
    g.cyl(0.48, 1.03, 0, 0.15, 0.15, 0.03, "#7fb8ff");
  }, true),
  /** Sepeda penjual kopi: termos di boncengan, saset menggantung di stang. */
  kopi: () => {
    const m = sepedaModel(2);
    const { badan: b } = m.bagian;
    b.box(0, 0.82, -0.5, 0.62, 0.06, 0.44, KAYU).box(0, 1.0, -0.72, 0.62, 0.3, 0.03, "#2f74b5").box(0, 0.94, -0.29, 0.62, 0.18, 0.03, "#2f74b5");
    for (const x of [-0.3, 0.3]) b.box(x, 0.94, -0.5, 0.03, 0.18, 0.44, "#2f74b5");
    [["#c0392b", -0.2], ["#2e8b57", 0], ["#e2b93b", 0.2]].forEach(([w, x]) => {
      b.cyl(+x, 1.03, -0.42, 0.085, 0.085, 0.34, String(w)).cyl(+x, 1.23, -0.42, 0.06, 0.075, 0.08, "#e9ecee");
    });
    for (let i = 0; i < 12; i++) b.box(-0.27 + (i % 6) * 0.108, 0.9 - Math.floor(i / 6) * 0.15, 0.62, 0.085, 0.13, 0.015, ["#b3221c", "#e2b93b", "#3a2114", "#2e8b57", "#d9822b", "#e9ecee"][(i * 5) % 6]);
    b.cyl(0.24, 0.95, -0.62, 0.05, 0.04, 0.12, "#f4f1e4");
    return m;
  },
  jas: () => {
    const b = new Sketsa();
    const g = new Sketsa();
    b.box(0, 0.66, 0, 1.5, 0.05, 0.56, KAYU).box(0, 0.48, 0.27, 1.5, 0.36, 0.03, "#21539e");
    for (const x of [-0.7, 0.7]) for (const z of [-0.22, 0.22]) b.box(x, 0.32, z, 0.05, 0.64, 0.05, KAYU);
    ["#d2452f", "#e2b93b", "#3f8fd2", "#4caf6d", "#7a4f8a", "#e9ecee"].forEach((w, i) => b.box(-0.6 + (i % 3) * 0.58, 0.72 + Math.floor(i / 3) * 0.09, 0.02, 0.44, 0.08, 0.36, w));
    for (const x of [-0.95, 0.95]) b.rod([x, 0, -0.42], [x, 2.05, -0.42], 0.025, 0.025, "#9aa0a4");
    b.rod([-0.95, 2.0, -0.42], [0.95, 2.0, -0.42], 0.022, 0.022, "#9aa0a4");
    ["#e2b93b", "#3f6fb3", "#c9503f", "#58a06a"].forEach((w, i) => {
      const x = [-0.72, -0.4, 0.44, 0.74][i];
      b.rod([x, 2.0, -0.4], [x, 1.9, -0.36], 0.012, 0.012, "#33363a").ball(x, 1.84, -0.36, 0.09, 0.09, 0.05, w).box(x, 1.36, -0.36, 0.36, 0.9, 0.08, w, { taper: 0.62 });
      for (const y of [1.28, 1.5, 1.7]) b.ball(x, y, -0.315, 0.016, 0.016, 0.01, "#22252a");
    });
    g.box(0, 2.08, -0.36, 1.2, 0.04, 0.05, "#fff6dc");
    return { bagian: { badan: b, lampu: g }, rinci: 1, data: {} };
  }
};
export const dagangModel = (v: Dagang): Model => MODEL[v]();
