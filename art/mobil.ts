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
  bend: Pick<Lekuk, "sempit" | "mundur" | "sisi"> & Partial<Pick<Lekuk, "panjang" | "mulai">>;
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
  // Sapu depan dan bingkai samping mengikuti kemiringan kaca.
  for (const side of [-1, 1]) {
    b.rod([side * low, f0[1], f0[0]], [side * low, r0[1], r0[0]], 0.021, 0.021, TRIM);
    b.rod([side * high, f1[1], f1[0]], [side * high, r1[1], r1[0]], 0.025, 0.024, TRIM);
    const x = side * low * 0.46;
    const y = f0[1] + 0.042;
    const z = f0[0] + 0.02;
    b.rod([x - 0.23, f0[1], z], [x, y, z], 0.014, 0.012, BLACK);
    b.rod([x - 0.24, y, z], [x + 0.25, y + 0.016, z], 0.012, 0.01, BLACK);
  }
  // Karet kaca, sapu belakang, serta lampu rem di bawah bibir atap.
  b.box(0, r0[1], r0[0] - 0.025, low * 2, 0.042, 0.06, BLACK);
  b.box(0, r1[1] - 0.025, r1[0] - 0.04, high * 2, 0.065, 0.075, BLACK);
  k.g.box(0, r1[1] - 0.028, r1[0] - 0.083, 0.31, 0.022, 0.018, TAIL);
  const sapu = (x: number, t: number): V3 => [
    x, r0[1] + (r1[1] - r0[1]) * t, r0[0] + (r1[0] - r0[0]) * t - 0.054
  ];
  b.rod(sapu(0, 0.035), sapu(0.3, 0.13), 0.021, 0.012, BLACK);
  b.rod(sapu(0.08, 0.12), sapu(0.55, 0.14), 0.014, 0.009, BLACK);
  for (const x of [-0.48, -0.24, 0.24, 0.48]) {
    b.rod([x, r1[1] + 0.073, r1[0] + 0.22], [x, Math.max(f1[1], r1[1]) + 0.1, mid], 0.016, 0.012, o.roof);
  }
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
    b.box(x, 1.14, z - 0.06, 0.48, 0.34, 0.13, "#26282b", { pitch: -0.12 });
    b.box(x, 1.37, z - 0.095, 0.25, 0.18, 0.14, "#26282b");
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
    b.box(x, (y0 + y1) / 2, z, 0.008, y1 - y0, 0.008, "#464754");
    if (i >= seams.length - 1) return;
    const at = z - 0.82 * Math.min(1, Math.abs(seams[i + 1] - z));
    b.ball(x, handleY, at, 0.013, 0.029, 0.088, TRIM);
    b.box(x * 1.016, handleY + 0.006, at, 0.029, 0.024, 0.158, handle);
    b.box(x * 1.027, handleY + 0.014, at, 0.008, 0.006, 0.13, STEEL);
  });
}
function mirrors(b: Sketsa, half: number, y: number, z: number, color: string): void {
  for (const x of [-1, 1]) {
    b.rod([x * (half - 0.08), y - 0.05, z], [x * (half + 0.05), y, z - 0.02], 0.018, 0.018, BLACK);
    b.ball(x * (half + 0.09), y + 0.02, z - 0.02, 0.112, 0.063, 0.064, color);
    b.ball(x * (half + 0.09), y + 0.02, z - 0.062, 0.089, 0.052, 0.023, "#84939d");
    b.ball(x * (half + 0.11), y + 0.01, z + 0.033, 0.077, 0.008, 0.012, "#d4d1c9");
  }
}
/** Pelat kendaraan umum. */
const KUNING = "#f0c22e";
const plate = (b: Sketsa, y: number, z: number, color = PLATE): void => { b.box(0, y, z, 0.42, 0.12, 0.012, color); };

/** SUV toska: kotak, atap hitam, lampu tegak, ban serep di belakang. */
function suvKotak(k: Sheet): void {
  const { b, g } = k;
  const coat = "#1f6a70";
  const roof = "#1b1f22";
  const low = "#33383c";
  b.profile([[2.2, 0.42], [2.22, 0.72], [2.12, 0.98], [1.0, 1.08], [-2.12, 1.08], [-2.2, 0.9], [-2.2, 0.42], [-1.86, 0.36], [1.9, 0.36]], 0, 1.86, coat, 0.08, 0.86, { kulit: true, rongga: wells(0.38, 0.09), bulat: 0.1 });
  b.profile([[2.24, 0.36], [2.25, 0.6], [-2.24, 0.6], [-2.24, 0.36], [-1.9, 0.3], [1.9, 0.3]], 0, 1.885, low, 0.03, 0.96, { kulit: true, rongga: wells(0.38, 0.09), bulat: 0.08 });
  arches(b, 0.935, 0.38, 0.09, low, 0.34, 0.07);
  cabin(k, { f0: [0.98, 1.06], f1: [0.36, 1.68], r1: [-1.86, 1.68], r0: [-2.08, 1.06], low: 0.77, high: 0.7, posts: [-0.3, -1.3], roof, front: roof, back: roof, seats: [0.1, -0.88] });
  for (const x of [-0.65, 0.65]) b.box(x, 1.84, -0.75, 0.04, 0.04, 2.0, BLACK);
  for (const z of [0.1, -0.75, -1.6]) b.box(0, 1.84, z, 1.32, 0.03, 0.05, BLACK);
  b.box(0, 0.8, 2.2, 1.1, 0.24, 0.05, BLACK);
  for (let x = -0.5; x < 0.52; x += 0.05) b.box(x, 0.86, 2.23, 0.02, 0.1, 0.02, "#3b4146");
  b.box(0, 0.76, 2.235, 0.05, 0.2, 0.02, CHROME);
  b.box(0, 0.48, 2.25, 1.4, 0.14, 0.06, "#8c9296");
  mirrors(b, 0.88, 1.14, 0.84, roof);
  b.cyl(0, 0.98, -2.28, 0.33, 0.33, 0.18, RUBBER, "z");
  b.cyl(0, 0.98, -2.38, 0.226, 0.226, 0.026, STEEL, "z");
  b.cyl(0, 0.98, -2.395, 0.208, 0.208, 0.01, DARK, "z");
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const x = Math.sin(a), y = Math.cos(a);
    for (const delta of [-0.09, 0.09]) {
      const u = Math.sin(a + delta), v = Math.cos(a + delta);
      b.rod([0.04 * x, 0.98 + 0.04 * y, -2.412], [0.211 * u, 0.98 + 0.211 * v, -2.406], 0.016, 0.012, STEEL);
    }
    b.cyl(x * 0.049, 0.98 + y * 0.049, -2.441, 0.009, 0.009, 0.014, DARK, "z");
  }
  b.cyl(0, 0.98, -2.414, 0.067, 0.067, 0.04, STEEL, "z");
  b.cyl(0, 0.98, -2.437, 0.033, 0.033, 0.015, TRIM, "z");
  b.rod([-0.62, 0.45, -1.8], [-0.62, 0.45, -2.3], 0.035, 0.035, CHROME);
  b.box(0, 0.45, -2.3, 0.1, 0.1, 0.14, "#8c9296");
  doors(b, 0.932, [0.92, -0.3, -1.24], 0.62, 1.04, BLACK);
  for (const x of [-0.72, 0.72]) {
    g.box(x, 0.84, 2.2, 0.3, 0.16, 0.04, LAMP);
    b.box(x * 1.08, 0.85, -2.206, 0.195, 0.368, 0.049, "#47101c");
    for (const y of [0.74, 0.943]) g.box(x * 1.08, y, -2.235, 0.153, 0.086, 0.018, TAIL);
    g.box(x * 1.08, 0.84, -2.235, 0.153, 0.038, 0.018, "#ffd1b9");
  }
}

/** MPV: kap pendek, atap tinggi, moncong hitam bergaris perunggu. Taksi memakai badan yang sama dengan lampu atap dan pelat kuning. */
const mpv = (coat: string, taksi: boolean) => (k: Sheet): void => {
  const { b, g } = k;
  const bronze = taksi ? "#c9ccd8" : "#8d6c49";
  b.profile([[2.0, 0.3], [2.13, 0.42], [2.14, 0.66], [2.02, 0.88], [1.4, 1.03], [-1.98, 1.05], [-2.12, 0.88], [-2.12, 0.42], [-2.02, 0.3]], 0, 1.76, coat, 0.1, 0.8, { kulit: true, rongga: wells(0.33, 0.06), bulat: 0.2 });
  for (const x of [-0.882, 0.882]) {
    b.box(x, 0.35, 0, 0.02, 0.1, 2.1, TRIM);
    b.profile([[1.0, 0.82], [-1.95, 0.9], [-1.95, 0.875], [1.0, 0.79]], x, 0.014, "#c9ccd8", 0.002);
  }
  arches(b, 0.882, 0.33, 0.06, TRIM);
  cabin(k, { f0: [1.34, 1.01], f1: [0.5, 1.62], r1: [-1.74, 1.6], r0: [-2.04, 1.04], low: 0.8, high: 0.68, posts: [0.36, -0.42, -1.3], roof: coat, front: coat, back: coat, seats: [0.1, -0.88] });
  b.box(0, 1.68, -1.84, 1.24, 0.04, 0.26, coat, { pitch: 0.12 });
  b.box(0, 0.31, 2.035, 1.41, 0.068, 0.18, TRIM);
  b.box(0, 0.5, 2.13, 1.02, 0.34, 0.05, TRIM, { taper: 1.2 });
  b.box(0, 0.73, 2.12, 1.24, 0.11, 0.05, TRIM);
  b.box(0, 0.795, 2.1, 1.2, 0.03, 0.06, bronze);
  for (const y of [0.44, 0.52, 0.6]) for (let x = -0.4; x < 0.45; x += 0.16) b.box(x, y, 2.162, 0.1, 0.02, 0.01, "#8f95a3");
  for (const x of [-1, 1]) {
    b.box(x * 0.68, 0.76, 2.083, 0.34, 0.145, 0.12, TRIM, { yaw: x * 0.45 });
    g.box(x * 0.69, 0.775, 2.14, 0.26, 0.068, 0.028, LAMP, { yaw: x * 0.45 });
    b.box(x * 0.7, 0.5, 2.104, 0.18, 0.23, 0.085, TRIM, { yaw: x * 0.4 });
    b.box(x * 0.62, 0.5, 2.178, 0.025, 0.235, 0.03, bronze);
    g.box(x * 0.71, 0.465, 2.146, 0.084, 0.048, 0.03, LAMP, { yaw: x * 0.4 });
    b.box(x * 0.66, 0.9, -2.106, 0.41, 0.145, 0.07, "#560d19", { roll: x * 0.09 });
    g.box(x * 0.67, 0.934, -2.145, 0.355, 0.036, 0.016, TAIL, { roll: x * 0.1 });
    g.box(x * 0.75, 0.875, -2.146, 0.16, 0.028, 0.016, "#ffaca2");
    b.box(x * 0.72, 0.47, -2.118, 0.18, 0.035, 0.022, "#931224");
  }
  plate(b, 0.36, 2.17, taksi ? KUNING : undefined);
  plate(b, 0.68, -2.13, taksi ? KUNING : undefined);
  if (taksi) {
    b.box(0, 1.69, -0.28, 0.72, 0.05, 0.26, TRIM);
    g.box(0, 1.8, -0.28, 0.62, 0.17, 0.2, "#fff6dc");
  }
  b.box(0, 0.4, -2.12, 1.3, 0.12, 0.04, TRIM);
  mirrors(b, 0.86, 1.1, 0.98, TRIM);
  doors(b, 0.884, [0.92, -0.42, -1.12], 0.42, 1.0, TRIM, 0.9);
};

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
  b.box(0, 0.31, 2.035, 1.41, 0.068, 0.18, TRIM);
  b.box(0, 0.5, 2.13, 1.16, 0.22, 0.06, TRIM, { taper: 1.2 });
  for (const y of [0.44, 0.5, 0.56]) b.box(0, y, 2.17, 1.1, 0.016, 0.01, "#4c4f5e");
  b.box(0, 0.8, 2.09, 0.9, 0.05, 0.08, TRIM);
  b.box(0, 0.36, 2.06, 1.3, 0.05, 0.12, "#a6abb8");
  for (const x of [-1, 1]) {
    b.rod([x * 0.36, 0.8, 2.1], [x * 0.86, 0.9, 1.56], 0.075, 0.035, TRIM);
    g.rod([x * 0.42, 0.81, 2.13], [x * 0.88, 0.905, 1.62], 0.042, 0.018, LAMP);
    b.cyl(x * 0.72, 0.52, 2.06, 0.1, 0.1, 0.08, TRIM, "z");
    g.cyl(x * 0.72, 0.52, 2.105, 0.055, 0.055, 0.02, "#ffd9a0", "z");
    b.box(x * 0.62, 0.99, -2.12, 0.43, 0.12, 0.07, "#560d19", { roll: x * 0.12 });
    g.box(x * 0.62, 1.01, -2.16, 0.4, 0.04, 0.018, TAIL, { roll: x * 0.12 });
    g.box(x * 0.73, 0.97, -2.16, 0.15, 0.022, 0.018, "#ffd0b0");
    g.rod([x * 0.81, 1.03, -2.12], [x * 0.88, 0.97, -1.72], 0.03, 0.015, TAIL);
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

interface Cat { atas: string; bawah: string; garis: string; bemper: string; karat: boolean }
/** Angkot: kabin di depan roda, badan kotak, pintu geser di kiri yang selalu terbuka, papan jurusan di kaca. */
const angkot = ({ atas, bawah, garis, bemper, karat }: Cat) => (k: Sheet): void => {
  const { b, g } = k;
  b.profile([[1.96, 0.34], [2.08, 0.46], [2.1, 0.74], [1.98, 1.0], [-2.02, 1.01], [-2.08, 0.9], [-2.08, 0.44], [-1.98, 0.34]], 0, 1.7, atas, 0.07, 0.9, { kulit: true, rongga: wells(0.32, 0.06), bulat: 0.13 });
  b.profile([[1.97, 0.33], [2.09, 0.46], [2.115, 0.64], [-2.095, 0.64], [-2.095, 0.44], [-1.99, 0.33]], 0, 1.725, bawah, 0.05, 0.95, { kulit: true, rongga: wells(0.32, 0.06), bulat: 0.1 });
  for (const x of [-1, 1]) {
    b.box(x * 0.868, 0.655, 0, 0.012, 0.035, 3.9, garis);
    b.rod([x * 0.82, 1.03, 0.62], [x * 0.82, 1.03, -1.9], 0.014, 0.014, TRIM);
  }
  // Pintu geser terbuka: lubang gelap, bangku memanjang di dalam.
  b.box(0.868, 0.78, 0.2, 0.014, 0.62, 0.74, "#17191c");
  b.box(0.876, 0.6, 0.2, 0.012, 0.09, 0.66, "#8a3a34");
  b.box(0.885, 0.74, -0.62, 0.03, 0.5, 0.8, atas);
  if (karat) for (const [x, y, z, h, l] of [[1, 0.9, -1.3, 0.1, 0.5], [-1, 0.84, -1.5, 0.14, 0.44], [-1, 0.5, 0.3, 0.1, 0.7], [-1, 0.92, 0.7, 0.07, 0.3], [1, 0.46, -0.4, 0.08, 0.5]] as const) b.box(x * 0.875, y, z, 0.012, h, l, "#26303a");
  arches(b, 0.862, 0.32, 0.06, TRIM, 0.34);
  cabin(k, { f0: [1.92, 0.99], f1: [1.24, 1.7], r1: [-1.94, 1.72], r0: [-2.04, 1.01], low: 0.8, high: 0.72, posts: [0.7, -0.2, -1.12], roof: atas, front: atas, back: atas, seats: [0.1, -0.88], post: 0.06, dash: 0.95 });
  // Papan jurusan di atas kaca depan dan belakang.
  b.box(0, 1.62, 1.35, 1.2, 0.12, 0.03, "#22338c", { pitch: -0.76 });
  b.box(0, 1.6, -1.99, 1.0, 0.12, 0.03, "#22338c");
  b.box(0, 0.78, 2.1, 1.0, 0.07, 0.03, TRIM);
  b.box(0, 0.9, 2.05, 0.9, 0.03, 0.03, TRIM);
  b.box(0, 0.44, 2.12, 1.66, 0.17, 0.12, bemper).box(0, 0.44, -2.12, 1.66, 0.15, 0.1, bemper);
  for (const x of [-1, 1]) {
    b.box(x * 0.64, 0.76, 2.09, 0.34, 0.2, 0.05, "#9aa0ae");
    g.box(x * 0.61, 0.76, 2.12, 0.24, 0.14, 0.03, LAMP);
    g.box(x * 0.78, 0.76, 2.105, 0.06, 0.14, 0.03, "#ff9a3c");
    g.box(x * 0.72, 0.8, -2.1, 0.14, 0.26, 0.04, TAIL);
  }
  plate(b, 0.46, 2.19, "#f3bd2e");
  plate(b, 0.58, -2.11, "#f3bd2e");
  mirrors(b, 0.82, 1.14, 1.72, TRIM);
  doors(b, 0.866, [1.5, 0.66], 0.42, 0.97, TRIM, 0.86);
};

/** Mobil listrik mungil: dua pintu, kotak tinggi, atap hitam, roda di sudut. */
function listrikMungil(k: Sheet): void {
  const { b, g } = k;
  const coat = "#dfe1e6";
  const roof = "#1d2025";
  b.profile([[1.74, 0.34], [1.84, 0.46], [1.85, 0.8], [1.76, 0.98], [1.2, 1.08], [-1.7, 1.1], [-1.8, 0.94], [-1.8, 0.46], [-1.72, 0.34]], 0, 1.62, coat, 0.1, 0.86, { kulit: true, rongga: wells(0.31, 0.05), bulat: 0.22 });
  arches(b, 0.812, 0.31, 0.05, coat);
  cabin(k, { f0: [1.32, 1.06], f1: [0.74, 1.76], r1: [-1.52, 1.76], r0: [-1.72, 1.08], low: 0.74, high: 0.66, posts: [-0.5], roof, front: roof, back: roof, seats: [0.1, -0.8], post: 0.07 });
  // Sisi belakang hitam sampai pinggang, dan garis lampu tipis dari sisi ke sisi.
  for (const x of [-1, 1]) {
    b.profile([[-0.5, 1.07], [-1.72, 1.09], [-1.5, 1.72], [-0.62, 1.72]], x * 0.735, 0.05, roof, 0.012);
    b.box(x * 0.815, 0.4, 0, 0.02, 0.09, 2.0, TRIM);
    b.box(x * 0.55, 0.7, 1.83, 0.3, 0.17, 0.08, roof, { yaw: x * 0.25 });
    g.box(x * 0.55, 0.73, 1.875, 0.22, 0.07, 0.03, LAMP, { yaw: x * 0.25 });
    g.box(x * 0.56, 0.76, -1.79, 0.26, 0.14, 0.05, TAIL);
  }
  b.box(0, 0.93, 1.79, 1.4, 0.06, 0.05, roof);
  g.box(0, 0.965, 1.785, 1.34, 0.02, 0.05, "#cfe6ff");
  b.box(0, 0.94, -1.79, 1.4, 0.06, 0.05, roof);
  g.box(0, 0.9, -1.8, 1.3, 0.018, 0.04, TAIL);
  b.box(0, 0.46, 1.85, 0.9, 0.12, 0.05, TRIM).box(0, 0.44, -1.8, 1.1, 0.16, 0.05, TRIM);
  plate(b, 0.5, 1.885);
  plate(b, 0.62, -1.82);
  mirrors(b, 0.8, 1.14, 0.98, roof);
  doors(b, 0.813, [0.98, -0.46], 0.44, 1.04, roof, 0.92);
}

const CARS: readonly Car[] = [
  { draw: suvKotak, half: 0.94, r: 0.38, rim: STEEL, spokes: 6, head: [0, 0.9, 2.3], tail: [0.78, 0.86, -2.24], bend: { sempit: 0.05, mundur: 0.09, sisi: 0.18 } },
  { draw: mpv("#f1f2f7", false), half: 0.882, r: 0.33, rim: "#b9beca", spokes: 5, head: [0, 0.78, 2.2], tail: [0.72, 0.9, -2.14], bend: { sempit: 0.1, mundur: 0.2, sisi: 0.3 } },
  { draw: crossoverMerah, half: 0.892, r: 0.37, rim: "#c4c8d2", spokes: 5, head: [0, 0.84, 2.2], tail: [0.64, 0.98, -2.15], bend: { sempit: 0.13, mundur: 0.26, sisi: 0.38 } },
  { draw: vanHitam, half: 0.902, r: 0.36, rim: CHROME, spokes: 7, head: [0, 0.95, 2.28], tail: [0.76, 1.0, -2.24], bend: { sempit: 0.07, mundur: 0.13, sisi: 0.2 } },
  { draw: angkot({ atas: "#2f86c4", bawah: "#2a78b2", garis: "#1d2730", bemper: "#2a78b2", karat: true }), half: 0.862, r: 0.32, rim: "#a9aebb", spokes: 0, head: [0, 0.76, 2.2], tail: [0.72, 0.8, -2.14], bend: { sempit: 0.06, mundur: 0.12, sisi: 0.16 } },
  { draw: angkot({ atas: "#ecc93a", bawah: "#3f9a55", garis: "#f4f1e4", bemper: "#3f9a55", karat: false }), half: 0.862, r: 0.32, rim: "#c8372c", spokes: 0, head: [0, 0.76, 2.2], tail: [0.72, 0.8, -2.14], bend: { sempit: 0.06, mundur: 0.12, sisi: 0.16 } },
  { draw: listrikMungil, half: 0.81, r: 0.31, rim: "#c4c8d2", spokes: 5, head: [0, 0.73, 1.9], tail: [0.56, 0.76, -1.84], bend: { sempit: 0.05, mundur: 0.12, sisi: 0.2, panjang: 1.86, mulai: 1.3 } },
  { draw: mpv("#5fb0dc", true), half: 0.882, r: 0.33, rim: "#b9beca", spokes: 5, head: [0, 0.78, 2.2], tail: [0.72, 0.9, -2.14], bend: { sempit: 0.1, mundur: 0.2, sisi: 0.3 } }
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
  // Dasar sasis dan poros terlihat di bawah bemper dari sudut kamera rendah.
  k.b.box(0, 0.29, 0, c.half * 1.55, 0.145, 3.75, TRIM);
  for (const z of [-1.4, 1.4]) k.b.cyl(0, c.r, z, 0.08, 0.08, wheelX(c) * 2, DARK, "x");
  const [x, y, z] = c.tail;
  if (style !== 0) {
    const tepi = x - 0.09;
    const alas = style === 2 ? z + 0.045 : z;
    for (const arah of [-1, 1]) {
      k.b.rod([arah * tepi, y, z], [arah * tepi, 0.58, alas], 0.008, 0.008, TRIM);
      k.b.rod([arah * tepi, 0.58, alas], [arah * (tepi - 0.08), 0.5, alas], 0.008, 0.008, TRIM);
    }
    k.b.box(0, 0.5, alas, 2 * (tepi - 0.08), 0.014, 0.015, TRIM);
    k.b.box(0, y, z, x * 1.48, 0.068, 0.038, TRIM);
    k.b.box(0, y - 0.04, z - 0.012, 0.5, 0.018, 0.032, STEEL);
  }
  const wheel = new Sketsa().wheel([0, 0, 0], c.r, TYRE, c.rim, "mobil", c.spokes);
  return { bagian: { badan: k.b, lampu: k.g, kaca: k.glass, roda: wheel }, lekuk: bendOf(c), rinci: 1, data: dataOf(c) };
}
/** Mobil mogok di jalan: satu benda utuh berkaca gelap. */
export function stalledModel(style: number): Model {
  const c = CARS[style];
  const b = new Sketsa();
  const g = new Sketsa();
  c.draw({ b, g, glass: b, tint: "#2b3556" });
  for (const x of [-1, 1]) for (const z of [1.4, -1.4]) b.wheel([x * wheelX(c), c.r, z], c.r, TYRE, c.rim, "mobil", c.spokes);
  return { bagian: { badan: b, lampu: g }, lekuk: bendOf(c), rinci: 1, data: dataOf(c) };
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
  return { bagian: { badan: b, lampu: g }, rinci: 1, data: {} };
}
