import { CHROME, type Model, Sketsa, STEEL } from "./sketsa.ts";

interface Rupa { rangka: string; r: number; keranjang: boolean; stang: number }
/** Sepeda kota, sepeda lipat beroda kecil, dan sepeda berkeranjang. */
const RUPA: readonly Rupa[] = [
  { rangka: "#d8dcde", r: 0.34, keranjang: false, stang: 0.98 },
  { rangka: "#d2452f", r: 0.24, keranjang: false, stang: 1.0 },
  { rangka: "#3f9aa8", r: 0.32, keranjang: true, stang: 1.02 }
];
export const RUPA_SEPEDA = RUPA.length;
/** Tengah engkol, dipakai juga untuk kaki pengendara di foto.ts. */
export const ENGKOL = { y: 0.32, z: -0.02, r: 0.16 } as const;

export function sepedaModel(v: number): Model {
  const { rangka, r, keranjang, stang } = RUPA[v];
  const b = new Sketsa();
  const g = new Sketsa();
  const [depan, belakang] = [0.54, -0.48];
  const kepala = [0, stang - 0.2, 0.36] as const;
  const engkol = [0, ENGKOL.y, ENGKOL.z] as const;
  const sadel = [0, 0.8, -0.2] as const;
  for (const z of [depan, belakang]) {
    b.wheel([0, r, z], r, 0.035, STEEL, "jari", 20);
    b.arc(z, r, r + 0.02, Math.PI * (z > 0 ? 0.3 : 0.1), Math.PI * (z > 0 ? 0.95 : 0.8), 0.05, 0.008, "#16181b");
  }
  b.rod(engkol, kepala, 0.02, 0.02, rangka).rod(engkol, sadel, 0.018, 0.016, rangka).rod([0, 0.72, -0.17], [0, stang - 0.24, 0.35], 0.016, 0.016, rangka);
  for (const x of [-0.04, 0.04]) b.rod([x, r, belakang], [x * 0.5, ENGKOL.y, ENGKOL.z], 0.01, 0.01, rangka).rod([x, r, belakang], [x * 0.5, 0.72, -0.17], 0.009, 0.009, rangka).rod([x, r, depan], [x, r * 2 + 0.05, 0.42], 0.013, 0.013, rangka);
  b.rod([0, r * 2 + 0.05, 0.42], [0, stang, 0.33], 0.018, 0.016, rangka);
  b.rod([-0.27, stang, 0.28], [0.27, stang, 0.28], 0.012, 0.012, "#16181b");
  for (const x of [-1, 1]) b.rod([x * 0.17, stang, 0.28], [x * 0.28, stang - 0.005, 0.24], 0.018, 0.018, "#16181b");
  b.profile([[0.02, 0.82], [-0.1, 0.85], [-0.3, 0.86], [-0.32, 0.81], [-0.08, 0.79]], 0, 0.15, "#1d1f22", 0.03);
  b.cyl(0.05, ENGKOL.y, ENGKOL.z, 0.09, 0.09, 0.012, CHROME, "x");
  if (keranjang) {
    b.profile([[0.42, 0.78], [0.72, 0.78], [0.76, 1.0], [0.4, 1.0]], 0, 0.32, "#e4a0a8", 0.03, 0.7, { bulat: 0.04 });
  }
  g.box(0, 0.68, -0.28, 0.06, 0.05, 0.03, "#ff3a26");
  g.cyl(0, stang - 0.08, 0.42, 0.035, 0.035, 0.05, "#fff3d6", "z");
  return { bagian: { badan: b, lampu: g }, rinci: 1, data: {} };
}
