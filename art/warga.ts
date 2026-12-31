import { RUBBER, type Model, Sketsa, STEEL } from "./sketsa.ts";

const KAYU = "#8a5a36";

/** Gerobak pengangkut motor: bak rendah toska, terbuka di atas. Panjangnya searah z. */
export function angkutModel(): Model {
  const b = new Sketsa();
  const cat = "#2f8f97";
  b.box(0, 0.46, 0, 1.06, 0.07, 2.3, KAYU);
  for (const x of [-0.54, 0.54]) b.box(x, 0.6, 0, 0.06, 0.34, 2.34, cat);
  b.box(0, 0.6, 1.15, 1.1, 0.34, 0.06, cat).box(0, 0.6, -1.15, 1.14, 0.34, 0.06, cat).box(0, 0.78, -1.15, 1.18, 0.05, 0.09, "#e8e2d0");
  for (const x of [-0.54, 0.54]) b.box(x, 0.78, 0, 0.09, 0.05, 2.36, "#e8e2d0");
  for (const x of [-0.62, 0.62]) b.wheel([x, 0.32, -0.1], 0.32, 0.08, STEEL, "jari", 14);
  for (const x of [-0.42, 0.42]) b.rod([x, 0.62, 1.15], [x, 0.86, 2.0], 0.03, 0.028, KAYU);
  b.rod([-0.42, 0.86, 1.98], [0.42, 0.86, 1.98], 0.028, 0.028, KAYU);
  return { bagian: { badan: b }, rinci: 1, data: {} };
}

/** Becak: bangku penumpang bertudung di depan, sadel pengayuh di belakang. */
export function becakModel(): Model {
  const b = new Sketsa();
  const merah = "#c0392b";
  const biru = "#2f6fb3";
  for (const x of [-0.52, 0.52]) {
    b.wheel([x, 0.36, 0.55], 0.36, 0.045, STEEL, "jari", 20);
    b.arc(0.55, 0.36, 0.38, 0.2, Math.PI - 0.2, 0.05, 0.012, biru);
  }
  b.wheel([0, 0.36, -0.95], 0.36, 0.045, STEEL, "jari", 20);
  b.box(0, 0.5, 0.55, 0.88, 0.08, 0.86, biru).box(0, 0.62, 0.42, 0.84, 0.16, 0.52, merah).box(0, 0.92, 0.12, 0.84, 0.56, 0.1, merah, { pitch: -0.12 });
  for (const x of [-0.46, 0.46]) b.profile([[0.98, 0.44], [0.94, 0.72], [0.3, 0.92], [0.02, 0.92], [0.02, 0.44]], x, 0.05, biru, 0.02);
  b.box(0, 0.42, 1.05, 0.84, 0.05, 0.26, KAYU);
  b.profile([[-0.02, 1.14], [0.04, 1.6], [0.36, 1.78], [0.86, 1.68], [0.84, 1.64], [0.36, 1.73], [0.08, 1.57], [0.03, 1.14]], 0, 0.98, "#2b3a55", 0.012, 0.8, { bulat: 0.05 });
  b.rod([0, 0.42, 0.1], [0, 0.4, -0.95], 0.03, 0.03, biru).rod([0, 0.42, -0.45], [0, 0.94, -0.6], 0.022, 0.02, biru);
  b.profile([[-0.42, 0.96], [-0.56, 0.99], [-0.76, 1.0], [-0.78, 0.95], [-0.54, 0.93]], 0, 0.17, "#1d1f22", 0.03);
  b.rod([-0.42, 1.12, -0.02], [0.42, 1.12, -0.02], 0.018, 0.018, STEEL).cyl(0.06, 0.36, -0.4, 0.09, 0.09, 0.014, STEEL, "x").cyl(0, 0.36, -0.95, 0.04, 0.04, 0.12, RUBBER, "x");
  return { bagian: { badan: b }, rinci: 1, data: {} };
}
