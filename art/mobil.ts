import { CAR_STYLES } from "../shared/config.ts";
import { CHROME, RUBBER, STEEL, type Lekuk, type Model, type P2, type Rongga, type V3, Sketsa } from "./sketsa.ts";

const BLACK = "#16181b";
const DARK = "#24282c";
const TRIM = "#1b1d27";
const LAMP = "#fff3d6";
const TAIL = "#ff3b2e";
const PLATE = "#eceef0";

/** `tint` diisi untuk mobil mogok di jalan: kacanya gelap dan padat, tanpa interior. */
interface Sheet { b: Sketsa; g: Sketsa; glass: Sketsa; tint: string | null }
interface Car {
  draw(k: Sheet): void;
  /** Setengah lebar bodi, dipakai untuk meletakkan roda. */
  half: number;
  r: number;
  rim: string;
  spokes: number;
  /** Tengah lampu depan dan lampu belakang kiri. */
  head: V3;
  tail: V3;
  bend: Pick<Lekuk, "sempit" | "mundur" | "sisi">;
}

/** Kaca sampai atap. Titik ditulis [depan, atas]: pangkal dan ujung pilar depan, lalu ujung dan pangkal pilar belakang. */
function cabin(k: Sheet, o: { f0: P2; f1: P2; r1: P2; r0: P2; low: number; high: number; posts: readonly number[]; roof: string; front: string; back: string; seats: readonly number[]; post?: number; /** Tengah dasbor. Kaca depan yang jauh di moncong butuh dasbor yang menjorok ke sopir. */ dash?: number }): void {
  const { b } = k;
  const { f0, f1, r1, r0, low, high } = o;
  const along = (a: P2, c: P2, z: number): number => a[1] + ((c[1] - a[1]) * (z - a[0])) / (c[0] - a[0]);
  for (const x of [-1, 1]) {
    b.rod([x * low, f0[1], f0[0]], [x * high, f1[1], f1[0]], 0.045, 0.04, o.front);
    b.rod([x * low, r0[1], r0[0]], [x * high, r1[1], r1[0]], 0.06, 0.05, o.back);
    for (const z of o.posts) b.rod([x * low, along(f0, r0, z), z], [x * high, along(f1, r1, z), z - 0.03], o.post ?? 0.045, (o.post ?? 0.045) * 0.9, TRIM);
  }
  const mid = (f1[0] + r1[0]) / 2;
  b.profile([[f1[0] + 0.07, f1[1] - 0.03], [f1[0] - 0.1, f1[1] + 0.07], [mid, Math.max(f1[1], r1[1]) + 0.1], [r1[0] + 0.12, r1[1] + 0.07], [r1[0] - 0.07, r1[1] - 0.03]], 0, high * 2 + 0.12, o.roof, 0.05, 0.84, { kulit: true, bulat: 0.2 });
  const pane = (p: readonly V3[], bulge = 0): void => { k.glass.pane(p, k.tint ?? "#ffffff", bulge); };
  pane([[-low, f0[1], f0[0]], [low, f0[1], f0[0]], [high, f1[1], f1[0]], [-high, f1[1], f1[0]]], 0.05);
  pane([[low, r0[1], r0[0]], [-low, r0[1], r0[0]], [-high, r1[1], r1[0]], [high, r1[1], r1[0]]], 0.03);
  pane([[low, f0[1], f0[0]], [low, r0[1], r0[0]], [high, r1[1], r1[0]], [high, f1[1], f1[0]]]);
  pane([[-low, r0[1], r0[0]], [-low, f0[1], f0[0]], [-high, f1[1], f1[0]], [-high, r1[1], r1[0]]]);
  if (k.tint) return;
  const dash = o.dash ?? f0[0] - 0.42;
  b.box(0, f0[1] + 0.02, (dash - 0.15 + f0[0] - 0.27) / 2, low * 1.8, 0.12, f0[0] - 0.12 - dash, DARK);
  // Setir berada tepat di tangan sopir.
  const rim = (i: number): V3 => {
    const a = (i / 9) * Math.PI * 2;
    return [-0.4 + Math.cos(a) * 0.15, 1.12 + Math.sin(a) * 0.13, 0.55 + Math.sin(a) * 0.07];
  };
  for (let i = 0; i < 9; i++) b.rod(rim(i), rim(i + 1), 0.016, 0.016, BLACK);
  b.rod(rim(0), rim(4.5), 0.014, 0.014, BLACK);
  b.rod([-0.4, 1.12, 0.55], [-0.4, f0[1], dash], 0.022, 0.03, BLACK);
  for (const z of o.seats) for (const x of [-0.4, 0.4]) {
    b.box(x, 0.98, z + 0.2, 0.52, 0.14, 0.5, "#3f3f4a");
    b.box(x, 1.22, z - 0.06, 0.5, 0.44, 0.12, "#3f3f4a", { pitch: -0.12 });
  }
}

/** Rongga roda depan dan belakang, dipotong dari bodi. */
const wells = (r: number, gap: number): Rongga[] => [1.4, -1.4].map((z): Rongga => [z, r, r + gap]);
/** Bibir di tepi rongga roda. */
function arches(b: Sketsa, half: number, r: number, gap: number, color: string, sill = 0.3, lip = 0.05): void {
  for (const x of [-half, half]) for (const z of [1.4, -1.4]) b.arch(x, z, r, r + gap - 0.012, r + gap + lip, sill, 0.05, color);
}
/** Celah pintu dan gagang. */
function doors(b: Sketsa, half: number, seams: readonly number[], y0: number, y1: number, handle: string, handleY = y1 - 0.1): void {
  for (const x of [-half, half]) seams.forEach((z, i) => {
    b.box(x, (y0 + y1) / 2, z, 0.008, y1 - y0, 0.016, TRIM);
    if (i < seams.length - 1) b.box(x * 1.012, handleY, z - 0.86 * Math.min(1, Math.abs(seams[i + 1] - z)), 0.03, 0.035, 0.16, handle);
  });
}
function mirrors(b: Sketsa, half: number, y: number, z: number, color: string): void {
  for (const x of [-1, 1]) {
    b.rod([x * (half - 0.08), y - 0.05, z], [x * (half + 0.05), y, z - 0.02], 0.018, 0.018, BLACK);
    b.ball(x * (half + 0.09), y + 0.02, z - 0.02, 0.09, 0.075, 0.06, color);
  }
}
const plate = (b: Sketsa, y: number, z: number, color = PLATE): void => { b.box(0, y, z, 0.42, 0.12, 0.012, color); };

function suvKotak(k: Sheet): void {
  const { b, g } = k;
  const coat = "#c9ccc8";
  const low = "#33383c";
  b.profile([[2.2, 0.42], [2.22, 0.72], [2.12, 0.98], [1.0, 1.08], [-2.12, 1.08], [-2.2, 0.9], [-2.2, 0.42], [-1.86, 0.36], [1.9, 0.36]], 0, 1.86, coat, 0.08, 0.86, { kulit: true, rongga: wells(0.38, 0.09), bulat: 0.1 });
  b.profile([[2.24, 0.36], [2.25, 0.6], [-2.24, 0.6], [-2.24, 0.36], [-1.9, 0.3], [1.9, 0.3]], 0, 1.885, low, 0.03, 0.96, { kulit: true, rongga: wells(0.38, 0.09), bulat: 0.08 });
  arches(b, 0.935, 0.38, 0.09, low, 0.34, 0.07);
  cabin(k, { f0: [0.98, 1.06], f1: [0.36, 1.68], r1: [-1.86, 1.68], r0: [-2.08, 1.06], low: 0.77, high: 0.7, posts: [-0.3, -1.3], roof: coat, front: coat, back: coat, seats: [0.1, -0.88] });
  for (const x of [-0.65, 0.65]) b.box(x, 1.84, -0.75, 0.04, 0.04, 2.0, BLACK);
  for (const z of [0.1, -0.75, -1.6]) b.box(0, 1.84, z, 1.32, 0.03, 0.05, BLACK);
  b.box(0, 0.8, 2.2, 1.1, 0.24, 0.05, BLACK);
  for (const y of [0.74, 0.8, 0.86]) b.box(0, y, 2.23, 1.04, 0.025, 0.02, CHROME);
  b.box(0, 0.48, 2.25, 1.4, 0.14, 0.06, "#8c9296");
  mirrors(b, 0.88, 1.14, 0.84, coat);
  b.cyl(0, 0.98, -2.28, 0.33, 0.33, 0.18, RUBBER, "z");
  b.cyl(0, 0.98, -2.38, 0.2, 0.2, 0.03, STEEL, "z");
  b.rod([-0.62, 0.45, -1.8], [-0.62, 0.45, -2.3], 0.035, 0.035, CHROME);
  b.box(0, 0.45, -2.3, 0.1, 0.1, 0.14, "#8c9296");
  doors(b, 0.932, [0.92, -0.3, -1.24], 0.62, 1.04, BLACK);
  for (const x of [-0.72, 0.72]) {
    g.box(x, 0.84, 2.2, 0.3, 0.16, 0.04, LAMP);
    g.box(x * 1.08, 0.86, -2.2, 0.16, 0.34, 0.04, TAIL);
  }
}

/** MPV putih: kap pendek, atap tinggi, moncong hitam bergaris perunggu. */
function mpvPutih(k: Sheet): void {
  const { b, g } = k;
  const coat = "#f1f2f7";
  const bronze = "#8d6c49";
  b.profile([[2.0, 0.3], [2.13, 0.42], [2.14, 0.66], [2.02, 0.88], [1.4, 1.03], [-1.98, 1.05], [-2.12, 0.88], [-2.12, 0.42], [-2.02, 0.3]], 0, 1.76, coat, 0.1, 0.8, { kulit: true, rongga: wells(0.33, 0.06), bulat: 0.2 });
  for (const x of [-0.882, 0.882]) {
    b.box(x, 0.35, 0, 0.02, 0.1, 2.1, TRIM);
    b.profile([[1.0, 0.82], [-1.95, 0.9], [-1.95, 0.875], [1.0, 0.79]], x, 0.014, "#c9ccd8", 0.002);
  }
  arches(b, 0.882, 0.33, 0.06, TRIM);
  cabin(k, { f0: [1.34, 1.01], f1: [0.5, 1.62], r1: [-1.74, 1.6], r0: [-2.04, 1.04], low: 0.8, high: 0.68, posts: [0.36, -0.42, -1.3], roof: coat, front: coat, back: coat, seats: [0.1, -0.88] });
  b.box(0, 1.68, -1.84, 1.24, 0.04, 0.26, coat, { pitch: 0.12 });
  b.box(0, 0.5, 2.13, 1.02, 0.34, 0.05, TRIM, { taper: 1.2 });
  b.box(0, 0.73, 2.12, 1.24, 0.11, 0.05, TRIM);
  b.box(0, 0.795, 2.1, 1.2, 0.03, 0.06, bronze);
  for (const y of [0.44, 0.52, 0.6]) for (let x = -0.4; x < 0.45; x += 0.16) b.box(x, y, 2.162, 0.1, 0.02, 0.01, "#8f95a3");
  for (const x of [-1, 1]) {
    b.box(x * 0.68, 0.76, 2.03, 0.34, 0.17, 0.12, TRIM, { yaw: x * 0.45 });
    g.box(x * 0.69, 0.775, 2.075, 0.26, 0.08, 0.06, LAMP, { yaw: x * 0.45 });
    b.box(x * 0.7, 0.5, 2.06, 0.18, 0.26, 0.07, TRIM, { yaw: x * 0.4 });
    b.box(x * 0.62, 0.5, 2.12, 0.025, 0.28, 0.03, bronze);
    g.box(x * 0.71, 0.46, 2.1, 0.08, 0.06, 0.03, LAMP, { yaw: x * 0.4 });
    g.box(x * 0.72, 0.9, -2.08, 0.2, 0.26, 0.06, TAIL);
  }
  plate(b, 0.36, 2.17);
  plate(b, 0.68, -2.13);
  b.box(0, 0.4, -2.12, 1.3, 0.12, 0.04, TRIM);
  mirrors(b, 0.86, 1.1, 0.98, TRIM);
  doors(b, 0.884, [0.92, -0.42, -1.12], 0.42, 1.0, TRIM, 0.9);
}

/** Crossover merah: atap hitam landai, lampu sipit menarik ke samping, lengkung roda hitam. */
function crossoverMerah(k: Sheet): void {
  const { b, g } = k;
  const coat = "#cf2431";
  const roof = "#1f202b";
  b.profile([[1.96, 0.34], [2.13, 0.46], [2.16, 0.66], [2.04, 0.86], [1.1, 1.01], [-0.7, 1.04], [-1.5, 1.13], [-2.02, 1.12], [-2.13, 0.92], [-2.05, 0.5], [-1.92, 0.34]], 0, 1.78, coat, 0.12, 0.76, { kulit: true, rongga: wells(0.37, 0.11), bulat: 0.24 });
  for (const x of [-0.895, 0.895]) {
    b.profile([[1.0, 0.3], [1.0, 0.42], [-1.0, 0.46], [-1.0, 0.3]], x, 0.03, TRIM, 0.006);
    // Garis pinggang yang naik ke belakang.
    b.profile([[1.6, 0.8], [0.2, 0.66], [-0.9, 0.72], [-1.6, 0.98], [-0.9, 0.76], [0.2, 0.7]], x * 0.996, 0.014, "#8e1424", 0.002);
  }
  arches(b, 0.892, 0.37, 0.11, TRIM);
  cabin(k, { f0: [1.04, 0.99], f1: [0.16, 1.54], r1: [-1.28, 1.47], r0: [-1.98, 1.12], low: 0.78, high: 0.62, posts: [-0.48], roof, front: roof, back: roof, seats: [0.1, -0.8] });
  for (const x of [-1, 1]) b.profile([[-0.98, 1.06], [-1.96, 1.12], [-1.36, 1.44]], x * 0.72, 0.1, coat, 0.012);
  b.box(0, 1.52, -1.46, 1.24, 0.04, 0.36, roof, { pitch: -0.14 });
  b.box(0, 0.5, 2.13, 1.16, 0.22, 0.06, TRIM, { taper: 1.2 });
  for (const y of [0.44, 0.5, 0.56]) b.box(0, y, 2.17, 1.1, 0.016, 0.01, "#4c4f5e");
  b.box(0, 0.8, 2.09, 0.9, 0.05, 0.08, TRIM);
  b.box(0, 0.36, 2.06, 1.3, 0.05, 0.12, "#a6abb8");
  for (const x of [-1, 1]) {
    b.rod([x * 0.36, 0.8, 2.1], [x * 0.86, 0.9, 1.56], 0.075, 0.035, TRIM);
    g.rod([x * 0.42, 0.81, 2.13], [x * 0.88, 0.905, 1.62], 0.042, 0.018, LAMP);
    b.cyl(x * 0.72, 0.52, 2.06, 0.1, 0.1, 0.08, TRIM, "z");
    g.cyl(x * 0.72, 0.52, 2.105, 0.055, 0.055, 0.02, "#ffd9a0", "z");
    g.rod([x * 0.34, 1.0, -2.12], [x * 0.88, 0.97, -1.72], 0.045, 0.03, TAIL);
  }
  plate(b, 0.52, 2.175);
  plate(b, 0.72, -2.13);
  b.box(0, 0.44, -2.06, 1.4, 0.2, 0.08, TRIM);
  mirrors(b, 0.85, 1.06, 0.72, roof);
  doors(b, 0.893, [0.86, -0.48, -1.0], 0.46, 1.0, roof, 0.88);
}

/** Van hitam: badan kotak besar, muka penuh kisi krom, garis krom di jendela. */
function vanHitam(k: Sheet): void {
  const { b, g } = k;
  const coat = "#383c54";
  b.profile([[2.08, 0.3], [2.2, 0.42], [2.22, 0.94], [2.08, 1.06], [1.5, 1.13], [-2.14, 1.13], [-2.2, 0.92], [-2.2, 0.42], [-2.1, 0.3]], 0, 1.8, coat, 0.08, 0.88, { kulit: true, rongga: wells(0.36, 0.05), bulat: 0.13 });
  arches(b, 0.902, 0.36, 0.05, TRIM);
  cabin(k, { f0: [1.46, 1.11], f1: [0.74, 1.78], r1: [-1.94, 1.78], r0: [-2.14, 1.13], low: 0.84, high: 0.74, posts: [0.5, -1.36], roof: coat, front: coat, back: coat, seats: [0.1, -0.88] });
  for (const x of [-1, 1]) {
    b.box(x * 0.862, 1.135, -0.35, 0.02, 0.028, 3.5, CHROME);
    b.box(x * 0.772, 1.76, -0.6, 0.02, 0.024, 2.6, CHROME);
    b.rod([x * 0.85, 1.13, -0.22], [x * 0.752, 1.77, -0.52], 0.05, 0.04, CHROME);
    b.box(x * 0.906, 0.34, 0, 0.012, 0.03, 2.0, CHROME);
    b.box(x * 0.906, 0.98, -1.2, 0.01, 0.02, 1.5, TRIM);
  }
  b.box(0, 0.68, 2.215, 1.36, 0.6, 0.04, "#14151f", { taper: 1.04 });
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6 + (r % 2); c++) {
    const n = 6 + (r % 2);
    b.box((c - (n - 1) / 2) * 0.205, 0.43 + r * 0.1, 2.243, 0.17, 0.05, 0.022, r % 2 ? "#aeb3c4" : CHROME, { pitch: -0.25 });
  }
  for (const x of [-1, 1]) {
    b.box(x * 0.76, 0.93, 2.13, 0.22, 0.12, 0.16, TRIM, { yaw: x * 0.4 });
    g.box(x * 0.77, 0.95, 2.18, 0.24, 0.045, 0.1, "#f2f8ff", { yaw: x * 0.4 });
    g.box(x * 0.8, 0.6, 2.17, 0.03, 0.3, 0.06, LAMP);
    g.box(x * 0.76, 1.0, -2.19, 0.26, 0.12, 0.05, TAIL);
  }
  b.box(0, 1.0, -2.2, 1.24, 0.05, 0.04, CHROME);
  b.box(0, 1.86, -1.98, 1.3, 0.04, 0.26, coat);
  plate(b, 0.36, 2.235);
  plate(b, 0.72, -2.21);
  mirrors(b, 0.88, 1.2, 1.06, CHROME);
  doors(b, 0.903, [1.0, -0.1, -1.98], 0.4, 1.08, CHROME, 0.92);
}

/** Angkot biru: kabin di depan, sisi belakang biru dengan garis kota, kotak pendingin di atap. */
function angkotBiru(k: Sheet): void {
  const { b, g } = k;
  const coat = "#f3f5fb";
  const blue = "#3a45c9";
  const teal = "#4fd0d8";
  b.profile([[1.96, 0.34], [2.08, 0.46], [2.1, 0.74], [1.98, 1.0], [-2.02, 1.01], [-2.08, 0.9], [-2.08, 0.44], [-1.98, 0.34]], 0, 1.7, coat, 0.07, 0.9, { kulit: true, rongga: wells(0.32, 0.06), bulat: 0.13 });
  b.box(0, 0.7, -2.08, 1.52, 0.56, 0.03, blue);
  for (const x of [-1, 1]) {
    b.profile([[-0.02, 0.99], [-2.0, 0.99], [-2.06, 0.9], [-2.06, 0.46], [-1.98, 0.35], [0.62, 0.35]], x * 0.855, 0.016, blue, 0.002, 0.5, { kulit: true, rongga: wells(0.32, 0.06) });
    b.cyl(x * 0.863, 0.76, 0.06, 0.1, 0.1, 0.012, "#7cc4ff", "x");
    b.cyl(x * 0.863, 0.58, 0.2, 0.06, 0.06, 0.012, "#ffe07a", "x");
    const line: P2[] = [[-0.95, 0.45], [-0.95, 0.6], [-0.83, 0.6], [-0.83, 0.8], [-0.77, 0.91], [-0.71, 0.8], [-0.71, 0.45], [-0.5, 0.45], [-0.5, 0.66], [-0.36, 0.66], [-0.36, 0.45], [0.0, 0.45]];
    for (let i = 1; i < line.length; i++) b.rod([x * 0.866, line[i - 1][1], line[i - 1][0]], [x * 0.866, line[i][1], line[i][0]], 0.012, 0.012, teal);
    b.rod([x * 0.62, 1.84, 0.5], [x * 0.62, 1.84, -1.8], 0.016, 0.016, STEEL);
    for (const z of [0.4, -0.7, -1.7]) b.rod([x * 0.62, 1.76, z], [x * 0.62, 1.84, z], 0.014, 0.014, STEEL);
  }
  arches(b, 0.862, 0.32, 0.06, TRIM, 0.34);
  cabin(k, { f0: [1.92, 0.99], f1: [1.24, 1.7], r1: [-1.94, 1.72], r0: [-2.04, 1.01], low: 0.8, high: 0.72, posts: [0.7, -0.2, -1.12], roof: coat, front: coat, back: blue, seats: [0.1, -0.88], post: 0.06, dash: 0.95 });
  b.box(0, 1.9, 0.5, 0.9, 0.14, 0.62, coat, { taper: 0.9 });
  b.box(0, 1.9, 0.815, 0.7, 0.07, 0.02, TRIM);
  b.box(0, 0.94, 2.03, 1.4, 0.05, 0.1, blue);
  b.box(0, 0.74, 2.1, 0.76, 0.12, 0.03, TRIM);
  b.box(0, 0.46, 2.11, 1.62, 0.17, 0.12, "#c9cede");
  for (const x of [-1, 1]) {
    b.box(x * 0.58, 0.74, 2.09, 0.36, 0.2, 0.05, "#9aa0ae");
    g.box(x * 0.55, 0.74, 2.12, 0.26, 0.14, 0.03, LAMP);
    g.box(x * 0.72, 0.74, 2.115, 0.06, 0.14, 0.03, "#ff9a3c");
    g.box(x * 0.7, 0.8, -2.1, 0.14, 0.26, 0.04, TAIL);
  }
  plate(b, 0.46, 2.18, "#f3bd2e");
  plate(b, 0.5, -2.1, "#f3bd2e");
  mirrors(b, 0.82, 1.14, 1.72, "#2b56b8");
  doors(b, 0.853, [1.5, 0.66, -0.24], 0.42, 0.97, TRIM, 0.86);
}

const CARS: readonly Car[] = [
  { draw: suvKotak, half: 0.94, r: 0.38, rim: STEEL, spokes: 6, head: [0, 0.9, 2.3], tail: [0.78, 0.86, -2.24], bend: { sempit: 0.05, mundur: 0.09, sisi: 0.18 } },
  { draw: mpvPutih, half: 0.882, r: 0.33, rim: "#b9beca", spokes: 5, head: [0, 0.78, 2.2], tail: [0.72, 0.9, -2.14], bend: { sempit: 0.1, mundur: 0.2, sisi: 0.3 } },
  { draw: crossoverMerah, half: 0.892, r: 0.37, rim: "#c4c8d2", spokes: 5, head: [0, 0.84, 2.2], tail: [0.6, 0.98, -2.1], bend: { sempit: 0.13, mundur: 0.26, sisi: 0.38 } },
  { draw: vanHitam, half: 0.902, r: 0.36, rim: CHROME, spokes: 7, head: [0, 0.95, 2.28], tail: [0.76, 1.0, -2.24], bend: { sempit: 0.07, mundur: 0.13, sisi: 0.2 } },
  { draw: angkotBiru, half: 0.862, r: 0.32, rim: "#a9aebb", spokes: 0, head: [0, 0.74, 2.2], tail: [0.7, 0.8, -2.14], bend: { sempit: 0.06, mundur: 0.12, sisi: 0.16 } }
];
if (CARS.length !== CAR_STYLES.length) throw new Error("Jumlah model mobil tidak cocok dengan CAR_STYLES");

const TYRE = 0.22;
/** Jarak tengah roda dari as mobil, supaya muka roda sedikit keluar dari bodi. */
const wheelX = (c: Car): number => c.half + 0.02 - TYRE / 2;
const bendOf = (c: Car): Lekuk => ({ setengah: c.half, panjang: 2.22, mulai: 1.15, ...c.bend, pinggang: 0.72, kap: 0.035, atap: 0.055, tinggiAtap: 1.4 });
const dataOf = (c: Car): Record<string, unknown> => ({ r: c.r, x: wheelX(c), head: c.head, tail: c.tail });

/** Kendaraan pemain: roda dan kaca terpisah, interiornya terlihat. */
export function carModel(style: number): Model {
  const c = CARS[style];
  const k: Sheet = { b: new Sketsa(), g: new Sketsa(), glass: new Sketsa(), tint: null };
  c.draw(k);
  const wheel = new Sketsa().wheel([0, 0, 0], c.r, TYRE, c.rim, "mobil", c.spokes);
  return { bagian: { badan: k.b, lampu: k.g, kaca: k.glass, roda: wheel }, lekuk: bendOf(c), rinci: 1, batas: { badan: 3200, roda: 460 }, data: dataOf(c) };
}
/** Mobil mogok di jalan: satu benda utuh berkaca gelap. */
export function stalledModel(style: number, limit = 2600): Model {
  const c = CARS[style];
  const b = new Sketsa();
  const g = new Sketsa();
  c.draw({ b, g, glass: b, tint: "#2b3556" });
  for (const x of [-1, 1]) for (const z of [1.4, -1.4]) b.wheel([x * wheelX(c), c.r, z], c.r, TYRE, c.rim, "mobil", c.spokes);
  return { bagian: { badan: b, lampu: g }, lekuk: bendOf(c), rinci: 0, batas: { badan: limit }, data: dataOf(c) };
}

/** Bus listrik kota, 10,7 m. Pintunya di kiri, menghadap trotoar. */
export function busModel(): Model {
  const b = new Sketsa();
  const g = new Sketsa();
  const blue = "#2560d6";
  const navy = "#1c2450";
  const sky = "#69c3f2";
  const white = "#f1f5fc";
  b.profile([[5.2, 0.36], [5.34, 0.6], [5.34, 2.3], [5.1, 3.0], [-5.2, 3.0], [-5.34, 2.8], [-5.34, 0.6], [-5.24, 0.36]], 0, 2.44, white, 0.1, 0.9, { bulat: 0.25 });
  b.profile([[2.7, 0.37], [5.21, 0.37], [5.36, 0.6], [5.36, 2.3], [5.12, 3.02], [4.1, 3.02]], 0, 2.47, blue, 0.1, 0.9, { bulat: 0.25 });
  b.profile([[-2.2, 0.37], [-3.6, 3.02], [-5.21, 3.02], [-5.36, 2.8], [-5.36, 0.6], [-5.25, 0.37]], 0, 2.47, blue, 0.1, 0.9, { bulat: 0.25 });
  for (const x of [-1, 1]) {
    for (const [z, c] of [[-1.5, sky], [-1.86, navy]] as const) b.profile([[z, 0.4], [z - 0.24, 0.4], [z - 0.24 - 0.52, 1.36], [z - 0.52, 1.36]], x * 1.238, 0.014, c, 0.002);
    b.box(x * 1.225, 1.92, -0.1, 0.05, 1.08, 8.6, navy);
    for (let z = -4.2; z < 4.2; z += 1.4) b.box(x * 1.245, 1.92, z, 0.03, 1.08, 0.05, BLACK);
    b.box(x * 1.24, 0.42, 0, 0.02, 0.1, 9.6, navy);
  }
  // Dua pintu di sisi trotoar.
  for (const z of [4.2, 0.4]) {
    b.box(1.24, 1.46, z, 0.04, 2.0, 1.16, navy);
    b.box(1.262, 1.46, z, 0.02, 1.96, 0.04, STEEL);
    for (const s of [-0.12, 0.12]) b.rod([1.28, 1.0, z + s], [1.28, 1.75, z + s * 2.6], 0.018, 0.018, "#f3bd2e");
  }
  // Muka: kaca besar, papan rute, lampu.
  b.box(0, 1.72, 5.35, 2.12, 1.3, 0.05, navy);
  b.box(0, 2.62, 5.25, 1.9, 0.44, 0.08, BLACK, { pitch: -0.33 });
  b.box(0, 0.62, 5.36, 2.2, 0.3, 0.05, navy);
  for (const x of [-1, 1]) {
    g.box(x * 0.86, 0.84, 5.37, 0.36, 0.14, 0.04, "#f2f8ff");
    b.rod([x * 1.1, 2.6, 5.2], [x * 1.3, 2.34, 5.5], 0.025, 0.025, BLACK);
    b.box(x * 1.3, 2.12, 5.5, 0.2, 0.36, 0.1, BLACK);
    g.box(x * 1.02, 1.0, -5.38, 0.16, 0.5, 0.05, TAIL);
    g.box(x * 0.9, 2.86, -5.34, 0.24, 0.07, 0.05, TAIL);
  }
  plate(b, 0.5, 5.4, "#f3bd2e");
  // Buritan: kaca, kisi mesin, bemper.
  b.box(0, 2.18, -5.36, 1.8, 0.8, 0.05, navy);
  b.box(0, 0.92, -5.36, 1.6, 0.44, 0.05, navy);
  for (const y of [0.78, 0.88, 0.98, 1.08]) b.box(0, y, -5.39, 1.5, 0.025, 0.02, "#5a69a8");
  b.box(0, 0.48, -5.37, 2.2, 0.18, 0.08, BLACK);
  plate(b, 0.5, -5.42, "#f3bd2e");
  // Kotak baterai dan pendingin di atap.
  b.box(0, 3.12, 1.9, 1.9, 0.26, 2.6, "#dde5f3", { taper: 0.94 });
  b.box(0, 3.1, -2.3, 1.9, 0.22, 3.4, "#dde5f3", { taper: 0.94 });
  for (const x of [-1, 1]) for (const z of [3.3, -3.4]) {
    b.cyl(x * 1.2, 0.52, z, 0.6, 0.6, 0.1, BLACK, "x");
    b.wheel([x * 1.14, 0.48, z], 0.48, 0.28, "#b9beca", "mobil", 0);
  }
  return { bagian: { badan: b, lampu: g }, rinci: 0, batas: { badan: 1900 }, data: {} };
}
