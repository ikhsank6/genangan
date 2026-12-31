import { CHROME, type Model, RUBBER, Sketsa, STEEL } from "./sketsa.ts";

/** Warna badan, terpal, dan lis: yang biru berbahan bakar gas, dan yang oranye model lama. */
const RUPA = [["#1f62b8", "#e9ecee", "#f0c22e"], ["#d8532b", "#22252a", "#e9e2cf"]] as const;
export const RUPA_BAJAJ = RUPA.length;
export const BAJAJ = { setengah: 0.64, panjang: 1.32 } as const;

/** Bajaj roda tiga: moncong membulat, terpal di atas, samping terbuka. */
export function bajajModel(v: number): Model {
  const [cat, terpal, lis] = RUPA[v];
  const b = new Sketsa();
  const g = new Sketsa();
  const w = BAJAJ.setengah * 2;
  b.profile([[1.1, 0.32], [1.27, 0.46], [1.3, 0.72], [1.2, 0.95], [1.0, 1.04], [-1.18, 1.04], [-1.3, 0.94], [-1.32, 0.42], [-1.2, 0.3]], 0, w, cat, 0.1, 0.72, { kulit: true, rongga: [[-0.86, 0.25, 0.31]], bulat: 0.18 });
  b.profile([[1.0, 1.0], [0.74, 1.56], [0.5, 1.7], [-1.06, 1.74], [-1.26, 1.62], [-1.31, 1.0]], 0, w - 0.06, terpal, 0.09, 0.8, { kulit: true, bulat: 0.16 });
  b.box(0, 1.04, -0.1, w + 0.02, 0.05, 2.3, lis);
  // Kaca depan, bukaan samping, dan jendela belakang.
  b.pane([[-0.52, 1.07, 1.02], [0.52, 1.07, 1.02], [0.46, 1.53, 0.815], [-0.46, 1.53, 0.815]], "#141b22", 0.03);
  for (const x of [-1, 1]) {
    b.box(x * (w / 2 - 0.022), 1.32, 0.42, 0.02, 0.46, 0.5, "#11151a").box(x * (w / 2 - 0.022), 1.32, -0.34, 0.02, 0.46, 0.78, "#11151a");
    b.box(x * (w / 2 - 0.004), 0.72, 0.42, 0.02, 0.56, 0.52, "#11151a").box(x * (w / 2 + 0.002), 0.66, -0.2, 0.014, 0.06, 0.6, lis);
    b.wheel([x * (w / 2 - 0.1), 0.25, -0.86], 0.25, 0.13, STEEL, "mobil", 0);
    b.rod([x * 0.5, 1.1, 0.96], [x * 0.74, 1.2, 0.98], 0.012, 0.012, RUBBER).ball(x * 0.76, 1.22, 0.98, 0.03, 0.08, 0.055, RUBBER);
    g.cyl(x * 0.42, 0.78, 1.25, 0.095, 0.095, 0.06, "#fff3cf", "z").box(x * 0.5, 0.7, -1.3, 0.13, 0.16, 0.05, "#ff3a26");
    g.box(x * 0.5, 0.57, -1.3, 0.13, 0.07, 0.05, "#ff9a2e");
    b.cyl(x * 0.42, 0.78, 1.22, 0.115, 0.115, 0.06, CHROME, "z");
  }
  b.box(0, 1.4, -1.265, 0.66, 0.24, 0.03, "#11151a", { pitch: -0.05 });
  b.box(0, 0.9, -1.315, 0.86, 0.05, 0.02, lis).box(0, 0.78, -1.325, 0.4, 0.12, 0.014, "#f0c22e").box(0, 0.62, 1.3, 0.36, 0.11, 0.014, "#f0c22e");
  for (let i = 0; i < 4; i++) b.box(0, 0.5 + i * 0.05, -1.325, 0.5, 0.018, 0.012, "#11151a");
  b.box(0, 0.34, -1.31, 1.1, 0.09, 0.07, "#1b1e22").box(0, 0.36, 1.24, 0.9, 0.08, 0.08, "#1b1e22");
  b.wheel([0, 0.25, 0.98], 0.25, 0.12, STEEL, "mobil", 0);
  b.arc(0.98, 0.25, 0.28, 0.15, Math.PI - 0.15, 0.16, 0.02, cat);
  return {
    bagian: { badan: b, lampu: g }, rinci: 1, data: {},
    lekuk: { setengah: w / 2, panjang: BAJAJ.panjang, mulai: 0.7, sempit: 0.14, mundur: 0.16, sisi: 0.14, pinggang: 0.7, kap: 0.03, atap: 0.07, tinggiAtap: 1.45 }
  };
}
