import { Builder } from "./builder.ts";

export const RUBBER = "#131416";
export const CHROME = "#c9ced2";
export const STEEL = "#8b9298";

type V3 = readonly [number, number, number];

/** Roda motor dan gerobak: terlihat tembus dari kedua sisi. */
export function openWheel(b: Builder, r: number, width: number, rim: string, style: "jari" | "palang", spokes = 5): void {
  const seg = 18;
  const hw = width / 2;
  const P = (t: number, q: number, x: number): V3 => [x, Math.sin(t) * q, Math.cos(t) * q];
  const ring = (r0: number, r1: number, w0: number, w1: number, color: string): void => {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = ((i + 1) / seg) * Math.PI * 2;
      b.quad([P(a, r0, w0), P(a, r1, w1), P(c, r1, w1), P(c, r0, w0)], color);
      b.quad([P(a, r1, -w1), P(a, r0, -w0), P(c, r0, -w0), P(c, r1, -w1)], color);
    }
  };
  ring(r * 0.74, r * 0.93, hw, hw, RUBBER);
  ring(r * 0.93, r, hw, hw * 0.45, RUBBER);
  ring(r * 0.66, r * 0.74, hw * 0.7, hw * 0.95, rim);
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const c = ((i + 1) / seg) * Math.PI * 2;
    b.quad([P(a, r, hw * 0.45), P(a, r, -hw * 0.45), P(c, r, -hw * 0.45), P(c, r, hw * 0.45)], "#1c1d20");
    b.quad([P(a, r * 0.66, -hw * 0.7), P(a, r * 0.66, hw * 0.7), P(c, r * 0.66, hw * 0.7), P(c, r * 0.66, -hw * 0.7)], rim);
  }
  b.cyl(0, 0, 0, r * 0.2, r * 0.2, width * 0.9, rim === CHROME ? STEEL : rim, 8, "x");
  const n = style === "jari" ? 14 : spokes;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = style === "jari" ? (i % 2 ? 0.012 : -0.012) : 0;
    const t = style === "jari" ? 0.004 : r * 0.06;
    b.rod(P(a, r * 0.14, x), P(a, r * 0.69, x), t, t * 0.8, style === "jari" ? "#dfe3e6" : rim, 4);
  }
}

/** Roda mobil: pelek tertutup, palangnya menempel di muka luar. */
export function carWheel(b: Builder, x: number, y: number, z: number, r: number, width: number, rim: string, spokes: number): void {
  const hw = width / 2;
  b.cyl(x, y, z, r, r, width * 0.8, RUBBER, 18, "x");
  b.cyl(x, y, z, r * 0.92, r * 0.92, width, RUBBER, 18, "x");
  b.cyl(x, y, z, r * 0.7, r * 0.7, width + 0.012, spokes ? "#2b2e38" : rim, 16, "x");
  for (const side of [-1, 1]) {
    const face = x + side * (hw + 0.01);
    b.cyl(face, y, z, r * 0.17, r * 0.17, 0.02, spokes ? rim : "#5d636e", 8, "x");
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      b.rod([face, y + Math.cos(a) * r * 0.12, z + Math.sin(a) * r * 0.12], [face, y + Math.cos(a) * r * 0.68, z + Math.sin(a) * r * 0.68], r * 0.075, r * 0.1, rim, 4);
    }
  }
}
