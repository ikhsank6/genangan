import { MOTOR_STYLES } from "../shared/config.ts";
import { CHROME, STEEL, type Model, type P2, Sketsa } from "./sketsa.ts";

const BLACK = "#16181b";
const DARK = "#24282c";
const SEAT = "#1d1f22";
const LAMP = "#fff3d6";
const TAIL = "#ff3b2e";

interface MotorParts { body: Sketsa; steer: Sketsa; glow: Sketsa; steerGlow: Sketsa; r: number; rim: string; spoke: "jari" | "palang"; spokes: number; tyre: number }

function mirrors(b: Sketsa, y: number, z: number, color: string, tall = 0.24): void {
  for (const x of [-1, 1]) {
    b.rod([x * 0.2, y, z], [x * 0.37, y + tall - 0.035, z - 0.002], 0.009, 0.008, color);
    b.ball(x * 0.39, y + tall - 0.035, z - 0.002, 0.074, 0.048, 0.024, color);
    b.ball(x * 0.39, y + tall - 0.035, z - 0.018, 0.065, 0.039, 0.011, "#a9bac6");
  }
}
// Tinggi dan letak setang juga menentukan genggaman pengendara saat dipotret.
const JOK = [[0.878, -0.135], [0.835, -0.145], [0.883, -0.16], [0.88, -0.14], [0.945, -0.235]] as const;
const SETANG = [[0.97, 0.44], [1.0, 0.38], [1.06, 0.36], [1.0, 0.42], [1.02, 0.4]] as const;
function handlebar(b: Sketsa, y: number, z: number): void {
  b.rod([-0.33, y, z - 0.05], [0.33, y, z - 0.05], 0.013, 0.013, STEEL);
  for (const x of [-1, 1]) {
    b.rod([x * 0.24, y, z - 0.05], [x * 0.36, y, z - 0.06], 0.021, 0.021, DARK);
    b.cyl(x * 0.365, y, z - 0.06, 0.019, 0.017, 0.018, STEEL, "x");
    b.box(x * 0.224, y, z - 0.05, 0.048, 0.064, 0.059, BLACK);
    b.rod([x * 0.21, y, z - 0.026], [x * 0.25, y - 0.015, z + 0.023], 0.012, 0.009, STEEL);
    b.rod([x * 0.25, y - 0.015, z + 0.023], [x * 0.366, y - 0.02, z + 0.016], 0.009, 0.006, STEEL);
    b.ball(x * 0.366, y - 0.02, z + 0.016, 0.01, 0.01, 0.01, CHROME);
  }
}
function forks(b: Sketsa, top: readonly [number, number], hub: readonly [number, number], color: string, gap = 0.07): void {
  for (const x of [-gap, gap]) {
    b.rod([x, top[1], top[0]], [x, (top[1] + hub[1]) / 2, (top[0] + hub[0]) / 2], 0.02, 0.022, color);
    b.rod([x, (top[1] + hub[1]) / 2, (top[0] + hub[0]) / 2], [x, hub[1], hub[0]], 0.026, 0.024, STEEL);
  }
}

/** Bebek merah: sayap putih lebar, lampu kotak, jok rata, jari-jari krom. */
function bebekMerah(m: MotorParts): void {
  const { body: b, steer: s, glow: g, steerGlow: sg } = m;
  Object.assign(m, { r: 0.3, rim: CHROME, spoke: "jari", tyre: 0.075 });
  const red = "#a8261f";
  b.profile([[-0.86, 0.56], [-0.84, 0.71], [-0.2, 0.7], [0.04, 0.63], [0.02, 0.44], [-0.16, 0.42], [-0.36, 0.52], [-0.7, 0.56]], 0, 0.24, red, 0.03);
  for (const x of [-0.122, 0.122]) {
    b.profile([[-0.78, 0.655], [-0.78, 0.685], [-0.36, 0.67], [-0.26, 0.62], [-0.44, 0.625]], x, 0.012, "#e9d9a8", 0.002);
    b.profile([[-0.82, 0.62], [-0.82, 0.645], [-0.5, 0.62], [-0.3, 0.6], [-0.5, 0.6]], x, 0.012, "#e0a63a", 0.002);
  }
  b.profile([[-0.85, 0.72], [-0.82, 0.8], [-0.62, 0.815], [-0.2, 0.795], [0.05, 0.775], [0.08, 0.72], [-0.1, 0.69], [-0.8, 0.69]], 0, 0.26, SEAT, 0.03);
  b.profile([[0.02, 0.62], [0.04, 0.46], [0.3, 0.5], [0.42, 0.72], [0.36, 0.76], [0.24, 0.58]], 0, 0.17, red);
  // Sayap pelindung kaki.
  for (const x of [-0.17, 0.17]) b.profile([[0.47, 0.9], [0.41, 0.92], [0.28, 0.62], [0.12, 0.45], [-0.08, 0.38], [-0.02, 0.26], [0.2, 0.22], [0.36, 0.28], [0.44, 0.56]], x, 0.11, "#eceeea", 0.025);
  b.profile([[0.47, 0.9], [0.42, 0.92], [0.33, 0.66], [0.38, 0.58]], 0, 0.3, "#eceeea", 0.02);
  // Mesin dan penutup rantai.
  b.box(0, 0.29, 0.06, 0.2, 0.2, 0.3, STEEL);
  b.cyl(0.13, 0.29, -0.02, 0.1, 0.09, 0.06, "#dfe2e0", "x");
  b.profile([[0.02, 0.24], [0.02, 0.36], [-0.62, 0.38], [-0.76, 0.32], [-0.62, 0.24]], 0.13, 0.05, "#e3e6e3", 0.02);
  b.rod([-0.14, 0.26, 0.16], [-0.14, 0.22, -0.12], 0.022, 0.024, CHROME);
  b.rod([-0.14, 0.22, -0.12], [-0.15, 0.31, -0.9], 0.034, 0.045, CHROME);
  for (const x of [-0.12, 0.12]) b.rod([x, 0.62, -0.48], [x, 0.32, -0.62], 0.025, 0.02, STEEL);
  b.arc(-0.65, 0.3, 0.33, Math.PI * 0.35, Math.PI * 1.02, 0.12, 0.018, BLACK);
  b.rod([-0.1, 0.78, -0.82], [0.1, 0.78, -0.82], 0.014, 0.014, CHROME);
  b.rod([0.1, 0.24, 0.0], [0.16, 0.21, -0.23], 0.012, 0.012, DARK);
  g.box(0, 0.64, -0.88, 0.12, 0.07, 0.03, TAIL);
  // Bagian yang ikut belok.
  forks(s, [0.47, 0.8], [0.65, 0.3], DARK);
  s.arc(0.65, 0.3, 0.34, Math.PI * 0.12, Math.PI * 0.95, 0.13, 0.02, red);
  s.profile([[0.56, 0.98], [0.42, 1.0], [0.34, 0.95], [0.4, 0.86], [0.56, 0.87]], 0, 0.24, red);
  s.profile([[0.52, 0.9], [0.46, 0.92], [0.5, 0.62], [0.58, 0.6]], 0, 0.2, red, 0.02);
  s.box(0, 0.93, 0.565, 0.17, 0.1, 0.03, CHROME);
  mirrors(s, 0.97, 0.42, BLACK);
  s.box(0, 0.93, 0.581, 0.167, 0.098, 0.012, BLACK);
  sg.box(0, 0.93, 0.589, 0.148, 0.078, 0.012, "#d5d7ce");
  for (const x of [-0.05, -0.025, 0, 0.025, 0.05]) sg.box(x, 0.93, 0.596, 0.016, 0.06, 0.004, LAMP);
  for (const x of [-0.146, 0.146]) s.box(x, 0.92, 0.535, 0.078, 0.07, 0.04, BLACK);
  for (const x of [-0.15, 0.15]) sg.box(x, 0.92, 0.555, 0.06, 0.05, 0.02, "#ff9a3c");
}

/** Matic striping: tameng merah, panel samping dan spatbor biru, garis kuning putih. */
function maticStriping(m: MotorParts): void {
  const { body: b, steer: s, glow: g, steerGlow: sg } = m;
  Object.assign(m, { r: 0.285, rim: "#2a2d31", spoke: "palang", spokes: 6, tyre: 0.11 });
  const red = "#c3202b";
  const blue = "#1f5fc4";
  // Dek dan bawah bodi.
  b.profile([[0.38, 0.24], [0.36, 0.34], [0.05, 0.33], [-0.1, 0.36], [-0.22, 0.3], [-0.16, 0.2], [0.3, 0.19]], 0, 0.32, DARK, 0.025);
  b.profile([[-0.02, 0.33], [-0.02, 0.68], [-0.16, 0.72], [-0.6, 0.64], [-0.46, 0.42], [-0.2, 0.33]], 0, 0.25, BLACK);
  for (const x of [-0.13, 0.13]) b.profile([[-0.12, 0.7], [-0.2, 0.42], [-0.32, 0.44], [-0.5, 0.58], [-0.9, 0.78], [-0.9, 0.82], [-0.5, 0.73]], x, 0.06, blue, 0.018);
  // Striping karangan, tanpa tulisan.
  for (const x of [-0.163, 0.163]) {
    b.profile([[-0.3, 0.52], [-0.42, 0.56], [-0.62, 0.72], [-0.5, 0.71]], x, 0.01, "#f2c12e", 0.002);
    b.profile([[-0.24, 0.52], [-0.3, 0.52], [-0.5, 0.71], [-0.42, 0.71]], x, 0.01, red, 0.002);
    b.profile([[-0.62, 0.68], [-0.72, 0.71], [-0.86, 0.8], [-0.76, 0.78]], x, 0.01, "#f3f5f4", 0.002);
  }
  b.profile([[-0.87, 0.82], [-0.86, 0.87], [-0.74, 0.89], [-0.48, 0.85], [-0.34, 0.79], [-0.12, 0.755], [0, 0.74], [0.01, 0.69], [-0.3, 0.68], [-0.7, 0.75]], 0, 0.3, SEAT, 0.025);
  b.profile([[-0.7, 0.86], [-0.95, 0.9], [-0.95, 0.87], [-0.72, 0.82]], 0, 0.2, BLACK, 0.01);
  // Tameng depan.
  b.profile([[0.32, 0.88], [0.24, 0.8], [0.22, 0.36], [0.34, 0.26], [0.42, 0.36], [0.44, 0.7]], 0, 0.36, DARK, 0.03);
  for (const x of [-0.13, 0.13]) b.profile([[0.36, 0.92], [0.4, 0.55], [0.36, 0.3], [0.48, 0.44], [0.66, 0.62], [0.72, 0.7], [0.62, 0.8], [0.48, 0.94]], x, 0.13, red, 0.03);
  b.profile([[0.5, 0.94], [0.72, 0.7], [0.66, 0.64], [0.44, 0.8]], 0, 0.22, red, 0.02);
  b.profile([[0.62, 0.7], [0.72, 0.69], [0.69, 0.62], [0.6, 0.6]], 0, 0.3, BLACK, 0.01);
  // Mesin, knalpot, sokbreker.
  b.box(0.12, 0.3, -0.36, 0.12, 0.18, 0.5, DARK);
  b.cyl(0.19, 0.31, -0.24, 0.08, 0.08, 0.03, "#33383d", "x");
  b.rod([-0.14, 0.24, -0.2], [-0.16, 0.28, -0.46], 0.02, 0.026, STEEL);
  b.profile([[-0.42, 0.24], [-0.44, 0.36], [-0.84, 0.46], [-0.92, 0.42], [-0.86, 0.32]], -0.17, 0.1, BLACK, 0.02);
  b.box(-0.17, 0.41, -0.9, 0.07, 0.07, 0.05, CHROME, { pitch: 0.3 });
  b.rod([0.12, 0.62, -0.62], [0.12, 0.34, -0.68], 0.03, 0.026, "#30353a");
  b.profile([[-0.72, 0.62], [-0.88, 0.58], [-0.98, 0.36], [-0.95, 0.35], [-0.84, 0.54]], 0, 0.12, BLACK, 0.008);
  g.box(0, 0.8, -0.93, 0.2, 0.04, 0.02, TAIL);
  for (const x of [-1, 1]) {
    b.rod([x * 0.042, 0.649, 0.713], [x * 0.16, 0.746, 0.685], 0.044, 0.031, BLACK);
    g.rod([x * 0.046, 0.649, 0.741], [x * 0.158, 0.746, 0.71], 0.018, 0.013, LAMP);
    g.rod([x * 0.09, 0.775, 0.668], [x * 0.17, 0.843, 0.58], 0.009, 0.006, "#eaf4ff");
  }
  forks(s, [0.5, 0.6], [0.65, 0.285], BLACK, 0.075);
  s.arc(0.65, 0.285, 0.31, Math.PI * 0.18, Math.PI * 0.86, 0.13, 0.02, blue);
  s.profile([[0.5, 1.02], [0.36, 1.04], [0.28, 0.97], [0.34, 0.88], [0.5, 0.92]], 0, 0.2, BLACK);
  s.profile([[0.53, 1.0], [0.42, 1.08], [0.36, 1.06], [0.46, 0.95]], 0, 0.17, red, 0.015);
  mirrors(s, 1.0, 0.38, BLACK, 0.26);
  sg.box(0, 1.045, 0.36, 0.12, 0.035, 0.05, "#9fd0e8");
}

/** Matic bongsor: tameng lebar, kaca depan tinggi, jok bertingkat. */
function maticBongsor(m: MotorParts): void {
  const { body: b, steer: s, glow: g, steerGlow: sg } = m;
  Object.assign(m, { r: 0.28, rim: "#2c2f33", spoke: "palang", spokes: 5, tyre: 0.14 });
  const coat = "#2a2f36";
  const deep = "#1a1d21";
  b.profile([[0.42, 0.22], [0.42, 0.44], [0.12, 0.56], [-0.08, 0.6], [-0.3, 0.44], [-0.3, 0.24], [0.2, 0.18]], 0, 0.36, deep, 0.03);
  for (const x of [-0.16, 0.16]) {
    b.profile([[0.04, 0.6], [-0.06, 0.38], [-0.36, 0.42], [-0.62, 0.62], [-0.95, 0.76], [-0.9, 0.82], [-0.4, 0.74]], x, 0.08, coat, 0.02);
    b.profile([[0.4, 0.28], [0.36, 0.38], [-0.1, 0.36], [-0.16, 0.28]], x * 1.12, 0.06, coat, 0.012);
  }
  b.profile([[-0.42, 0.88], [-0.86, 0.87], [-0.9, 0.82], [-0.4, 0.74], [0.02, 0.68], [0.08, 0.76], [-0.12, 0.8], [-0.34, 0.8]], 0, 0.32, "#25272b", 0.03);
  b.profile([[-0.74, 0.9], [-0.98, 0.94], [-0.98, 0.9], [-0.76, 0.86]], 0, 0.24, deep, 0.01);
  // Tameng dan lampu garis.
  b.profile([[0.34, 0.98], [0.26, 0.84], [0.26, 0.4], [0.42, 0.26], [0.52, 0.42], [0.76, 0.64], [0.8, 0.72], [0.64, 0.9], [0.5, 1.04]], 0, 0.3, coat, 0.04);
  for (const x of [-0.16, 0.16]) b.profile([[0.38, 0.92], [0.34, 0.42], [0.46, 0.36], [0.72, 0.62], [0.66, 0.78], [0.5, 0.96]], x, 0.11, coat, 0.03);
  b.profile([[0.48, 1.03], [0.6, 0.98], [0.44, 1.36], [0.36, 1.36]], 0, 0.26, "#3a4550", 0.01);
  b.box(0.13, 0.3, -0.38, 0.13, 0.2, 0.5, DARK);
  b.rod([-0.16, 0.26, -0.24], [-0.17, 0.3, -0.42], 0.022, 0.03, STEEL);
  b.profile([[-0.38, 0.26], [-0.42, 0.42], [-0.86, 0.5], [-0.95, 0.44], [-0.9, 0.32]], -0.19, 0.12, deep, 0.025);
  for (const x of [-0.15, 0.15]) b.rod([x, 0.66, -0.66], [x, 0.36, -0.66], 0.032, 0.028, "#3a3f45");
  b.arc(-0.65, 0.28, 0.31, Math.PI * 0.6, Math.PI * 1.05, 0.15, 0.018, deep);
  g.box(0, 0.8, -0.95, 0.24, 0.035, 0.02, TAIL);
  for (const x of [-1, 1]) {
    g.rod([x * 0.03, 0.72, 0.8], [x * 0.2, 0.83, 0.64], 0.013, 0.009, "#f2f8ff");
    g.rod([x * 0.07, 0.65, 0.755], [x * 0.17, 0.7, 0.68], 0.022, 0.014, LAMP);
  }
  forks(s, [0.5, 0.62], [0.65, 0.28], BLACK, 0.09);
  s.arc(0.65, 0.28, 0.305, Math.PI * 0.2, Math.PI * 0.9, 0.17, 0.022, coat);
  s.profile([[0.46, 1.02], [0.34, 1.06], [0.28, 1.0], [0.36, 0.9]], 0, 0.18, deep);
  mirrors(s, 1.06, 0.38, BLACK, 0.24);
  sg.box(0, 1.075, 0.37, 0.14, 0.04, 0.05, "#9fd0e8");
}

/** Bebek toska: sayap menyatu dengan lampu ganda, buritan runcing, knalpot krom. */
function bebekToska(m: MotorParts): void {
  const { body: b, steer: s, glow: g, steerGlow: sg } = m;
  Object.assign(m, { r: 0.295, rim: "#1f2225", spoke: "palang", spokes: 5, tyre: 0.09 });
  const teal = "#27b3bd";
  b.profile([[0.02, 0.66], [0.02, 0.5], [-0.3, 0.5], [-0.58, 0.6], [-0.94, 0.78], [-0.9, 0.82], [-0.3, 0.74]], 0, 0.22, BLACK);
  for (const x of [-0.115, 0.115]) {
    b.profile([[0.12, 0.6], [0.02, 0.52], [-0.3, 0.57], [-0.92, 0.79], [-0.5, 0.73], [-0.1, 0.68]], x, 0.03, teal, 0.012);
    b.profile([[-0.06, 0.6], [-0.3, 0.635], [-0.64, 0.73], [-0.3, 0.665]], x * 1.13, 0.012, "#f0f3f2", 0.002);
  }
  b.profile([[-0.42, 0.86], [-0.84, 0.88], [-0.9, 0.83], [-0.4, 0.74], [0.04, 0.7], [0.1, 0.76], [-0.1, 0.8], [-0.3, 0.8]], 0, 0.25, SEAT, 0.028);
  b.rod([-0.11, 0.86, -0.74], [-0.09, 0.93, -0.95], 0.014, 0.014, BLACK);
  b.rod([0.11, 0.86, -0.74], [0.09, 0.93, -0.95], 0.014, 0.014, BLACK);
  b.rod([-0.09, 0.93, -0.95], [0.09, 0.93, -0.95], 0.014, 0.014, BLACK);
  b.profile([[0.06, 0.64], [0.0, 0.5], [0.24, 0.46], [0.4, 0.7], [0.34, 0.78]], 0, 0.15, BLACK);
  for (const x of [-0.15, 0.15]) {
    b.profile([[0.4, 0.92], [0.3, 0.72], [0.1, 0.5], [0.0, 0.34], [0.14, 0.26], [0.32, 0.36], [0.46, 0.56], [0.62, 0.66], [0.6, 0.78]], x, 0.09, teal, 0.025);
    b.profile([[0.3, 0.56], [0.12, 0.4], [0.18, 0.34], [0.34, 0.46]], x * 1.24, 0.04, BLACK, 0.01);
  }
  b.profile([[0.42, 0.93], [0.36, 0.84], [0.5, 0.64], [0.66, 0.68], [0.6, 0.82]], 0, 0.28, teal, 0.03);
  b.box(0, 0.3, 0.08, 0.2, 0.22, 0.3, STEEL);
  b.cyl(0.12, 0.29, 0.0, 0.1, 0.09, 0.06, "#4a5056", "x");
  b.rod([-0.13, 0.28, 0.2], [-0.14, 0.2, -0.05], 0.022, 0.024, STEEL);
  b.rod([-0.14, 0.2, -0.05], [-0.15, 0.25, -0.4], 0.024, 0.03, STEEL);
  b.rod([-0.15, 0.25, -0.4], [-0.16, 0.38, -0.92], 0.05, 0.044, CHROME);
  b.profile([[-0.05, 0.26], [-0.05, 0.34], [-0.66, 0.34], [-0.7, 0.26]], 0.11, 0.04, "#3b4046", 0.01);
  for (const x of [-0.12, 0.12]) b.rod([x, 0.64, -0.5], [x, 0.32, -0.62], 0.026, 0.022, "#c23a30");
  b.arc(-0.65, 0.295, 0.32, Math.PI * 0.4, Math.PI * 1.02, 0.12, 0.016, BLACK);
  g.box(0, 0.8, -0.94, 0.14, 0.05, 0.02, TAIL);
  for (const x of [-1, 1]) g.rod([x * 0.06, 0.73, 0.65], [x * 0.17, 0.79, 0.56], 0.026, 0.014, "#ffb066");
  forks(s, [0.49, 0.66], [0.65, 0.295], "#b98d45", 0.07);
  s.cyl(0.06, 0.295, 0.65, 0.11, 0.11, 0.008, "#b9bec2", "x");
  s.arc(0.65, 0.295, 0.325, Math.PI * 0.12, Math.PI * 0.9, 0.12, 0.02, teal);
  s.profile([[0.58, 0.96], [0.48, 1.05], [0.36, 1.03], [0.34, 0.95], [0.5, 0.88]], 0, 0.24, teal, 0.03);
  s.profile([[0.52, 1.03], [0.46, 1.12], [0.42, 1.1], [0.44, 1.02]], 0, 0.16, "#2b3138", 0.008);
  mirrors(s, 1.0, 0.42, BLACK, 0.25);
  for (const x of [-1, 1]) sg.ball(x * 0.058, 0.96, 0.555, 0.045, 0.04, 0.03, LAMP);
}

/** Motor klasik: lampu bulat, tangki tetes air, jok panjang berjahit, mesin tegak terbuka. */
function klasik(m: MotorParts): void {
  const { body: b, steer: s, glow: g, steerGlow: sg } = m;
  Object.assign(m, { r: 0.31, rim: "#5a6066", spoke: "jari", tyre: 0.1 });
  const coat = "#1c2220";
  const gold = "#a98a4c";
  // Tangki dengan bantalan lutut.
  b.profile([[0.36, 0.86], [0.3, 0.93], [0.1, 0.95], [-0.08, 0.86], [-0.12, 0.77], [0.3, 0.75]], 0, 0.27, coat, 0.07, 0.7, { bulat: 0.1 });
  for (const x of [-0.137, 0.137]) {
    b.profile([[0.16, 0.88], [-0.02, 0.86], [-0.06, 0.79], [0.12, 0.79]], x, 0.014, "#0d0f0f", 0.003);
    b.profile([[0.33, 0.855], [0.18, 0.86], [0.18, 0.845], [0.33, 0.84]], x, 0.01, gold, 0.002);
  }
  b.cyl(0, 0.955, 0.14, 0.035, 0.035, 0.02, CHROME);
  // Jok berjahit.
  b.profile([[-0.06, 0.8], [-0.1, 0.87], [-0.4, 0.88], [-0.78, 0.9], [-0.84, 0.85], [-0.8, 0.79], [-0.4, 0.78]], 0, 0.26, SEAT, 0.035);
  for (let z = -0.18; z > -0.76; z -= 0.09) b.box(0, 0.888 + (-0.18 - z) * 0.02, z, 0.2, 0.012, 0.012, "#34373b");
  // Rangka dan tutup samping.
  for (const x of [-0.08, 0.08]) {
    b.rod([x, 0.76, 0.32], [x, 0.28, 0.24], 0.02, 0.02, BLACK);
    b.rod([x, 0.28, 0.24], [x, 0.26, -0.24], 0.02, 0.02, BLACK);
    b.rod([x * 1.3, 0.76, -0.05], [x * 1.3, 0.75, -0.78], 0.018, 0.018, BLACK);
    b.rod([x, 0.76, -0.14], [x, 0.26, -0.24], 0.02, 0.02, BLACK);
  }
  for (const x of [-0.13, 0.13]) {
    b.profile([[-0.12, 0.74], [-0.14, 0.52], [-0.36, 0.52], [-0.44, 0.7], [-0.4, 0.75]], x, 0.05, coat, 0.02);
    b.box(x * 1.2, 0.66, -0.26, 0.008, 0.02, 0.14, gold);
  }
  // Mesin tegak bersirip.
  b.box(0, 0.36, 0.04, 0.22, 0.2, 0.36, "#2b2f32");
  for (const x of [-1, 1]) b.cyl(x * 0.12, 0.36, -0.02, 0.1, 0.09, 0.05, "#3a3f43", "x");
  for (let i = 0; i < 6; i++) b.box(0, 0.49 + i * 0.035, 0.1, 0.2 - (i % 2) * 0.03, 0.018, 0.2, i % 2 ? BLACK : "#565c61");
  b.rod([-0.07, 0.6, 0.2], [-0.12, 0.3, 0.26], 0.022, 0.024, "#2d3033");
  b.rod([-0.12, 0.3, 0.26], [-0.15, 0.26, -0.2], 0.026, 0.03, "#2d3033");
  b.rod([-0.15, 0.26, -0.2], [-0.17, 0.36, -0.9], 0.048, 0.044, "#1d1f21");
  for (const x of [-0.13, 0.13]) {
    b.rod([x, 0.72, -0.52], [x, 0.34, -0.64], 0.034, 0.03, STEEL);
    b.rod([x * 0.8, 0.3, -0.2], [x * 0.8, 0.31, -0.65], 0.022, 0.022, BLACK);
  }
  b.arc(-0.65, 0.31, 0.335, Math.PI * 0.32, Math.PI * 0.98, 0.14, 0.018, coat);
  g.box(0, 0.74, -0.97, 0.13, 0.08, 0.05, TAIL);
  for (const x of [-0.15, 0.15]) g.ball(x, 0.72, -0.9, 0.035, 0.035, 0.03, "#ff9a3c");
  forks(s, [0.46, 0.88], [0.65, 0.31], BLACK, 0.085);
  s.arc(0.65, 0.31, 0.335, Math.PI * 0.2, Math.PI * 0.88, 0.13, 0.016, coat);
  s.cyl(0.09, 0.31, 0.65, 0.12, 0.12, 0.008, "#b9bec2", "x");
  s.cyl(0, 0.89, 0.55, 0.115, 0.085, 0.12, BLACK, "z");
  s.cyl(0, 0.89, 0.615, 0.118, 0.118, 0.02, CHROME, "z");
  for (const x of [-0.06, 0.06]) s.cyl(x, 1.0, 0.46, 0.045, 0.045, 0.05, BLACK, "z");
  mirrors(s, 1.02, 0.4, BLACK, 0.26);
  sg.cyl(0, 0.89, 0.63, 0.098, 0.098, 0.012, LAMP, "z");
  for (const x of [-0.16, 0.16]) sg.ball(x, 0.86, 0.52, 0.035, 0.035, 0.03, "#ff9a3c");
}

const MOTORS = [bebekMerah, maticStriping, maticBongsor, bebekToska, klasik];
if (MOTORS.length !== MOTOR_STYLES.length) throw new Error("Jumlah model motor tidak cocok dengan MOTOR_STYLES");

/** Bagian `setang` ikut berputar saat belok. */
export function motorModel(style: number): Model {
  const m: MotorParts = { body: new Sketsa(), steer: new Sketsa(), glow: new Sketsa(), steerGlow: new Sketsa(), r: 0.29, rim: STEEL, spoke: "palang", spokes: 5, tyre: 0.1 };
  MOTORS[style](m);
  const [sy, sz] = SETANG[style];
  handlebar(m.steer, sy, sz);
  // Piringan rem dengan kaliper, baut as, dan pijakan di luar bodi.
  const cakram = m.tyre * 0.5 + 0.012;
  m.steer.cyl(cakram, m.r, 0.65, 0.108, 0.108, 0.008, "#92979d", "x");
  m.steer.cyl(cakram + 0.006, m.r, 0.65, 0.068, 0.068, 0.009, DARK, "x");
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    m.steer.cyl(cakram + 0.005, m.r + Math.sin(a) * 0.087, 0.65 + Math.cos(a) * 0.087, 0.006, 0.006, 0.003, BLACK, "x");
  }
  m.steer.box(cakram + 0.009, m.r + 0.04, 0.56, 0.035, 0.09, 0.048, "#555258", { pitch: -0.4 });
  for (const sisi of [-1, 1]) {
    m.steer.cyl(sisi * 0.098, m.r, 0.65, 0.015, 0.015, 0.015, CHROME, "x");
    const z = style === 4 ? -0.08 : 0.04;
    m.body.cyl(sisi * 0.18, 0.278, z, 0.022, 0.022, 0.16, DARK, "x");
    m.body.cyl(sisi * 0.256, 0.278, z, 0.023, 0.023, 0.01, STEEL, "x");
  }
  const tinggi = [0.64, 0.8, 0.8, 0.8, 0.74][style];
  const ujung = [-0.88, -0.93, -0.95, -0.94, -0.97][style];
  m.body.box(0, tinggi - 0.145, -0.955, 0.15, 0.26, 0.035, BLACK, { pitch: 0.24, taper: 1.35 });
  m.body.rod([0, tinggi - 0.04, ujung + 0.05], [0, tinggi - 0.14, -0.98], 0.045, 0.04, BLACK);
  const [x, y] = [[-0.15, 0.31], [-0.17, 0.41], [-0.19, 0.42], [-0.16, 0.38], [-0.17, 0.36]][style];
  m.body.cyl(x, y, -0.921, 0.047, 0.043, 0.074, STEEL, "z");
  m.body.cyl(x, y, -0.963, 0.031, 0.031, 0.013, BLACK, "z");
  m.body.box(0, tinggi, ujung, 0.24, 0.115, 0.062, "#65111c", { taper: 1.24 });
  m.glow.box(0, tinggi, ujung - 0.034, 0.164, 0.074, 0.018, TAIL, { taper: 1.38 });
  m.glow.box(0, tinggi, ujung - 0.046, 0.092, 0.024, 0.009, "#ffb35d");
  for (const x of [-1, 1]) {
    m.body.rod([x * 0.075, tinggi - 0.035, ujung], [x * 0.142, tinggi - 0.03, ujung + 0.012], 0.012, 0.01, BLACK);
    m.body.ball(x * 0.143, tinggi - 0.03, ujung, 0.036, 0.024, 0.023, "#d18b39");
  }
  const wheel = new Sketsa().wheel([0, 0, 0], m.r, m.tyre, m.rim, m.spoke, m.spoke === "jari" ? 28 : m.spokes);
  return { bagian: { badan: m.body, lampu: m.glow, setang: m.steer, lampuSetang: m.steerGlow, roda: wheel }, rinci: 1, data: { r: m.r, seat: [...JOK[style]], grip: [sy, sz - 0.055], tail: [0, tinggi, ujung] } };
}

export function cartModel(): Model {
  const b = new Sketsa();
  const wood = ["#8a6340", "#7b5636", "#936c48"];
  for (let i = 0; i < 6; i++) b.box(-0.5 + i * 0.2, 0.62, 0, 0.18, 0.05, 2.1, wood[i % 3]);
  for (const x of [-0.58, 0.58]) {
    b.box(x, 0.56, 0, 0.07, 0.1, 2.2, "#5d4028");
    for (const y of [0.76, 0.94]) b.box(x, y, 0, 0.04, 0.12, 2.1, wood[1]);
    for (const z of [-1.0, 0, 1.0]) b.box(x, 0.8, z, 0.06, 0.46, 0.06, "#5d4028");
  }
  b.box(0, 0.86, 1.04, 1.14, 0.3, 0.04, "#2f6fb5");
  for (const x of [-0.42, 0.42]) {
    b.rod([x, 0.6, -1.0], [x, 0.94, -1.42], 0.025, 0.025, "#5d4028");
  }
  b.rod([-0.5, 0.94, -1.42], [0.5, 0.94, -1.42], 0.025, 0.025, "#3f464b");
  b.rod([-0.66, 0.34, 0], [0.66, 0.34, 0], 0.025, 0.025, STEEL);
  for (const x of [-0.5, 0.5]) b.box(x, 0.46, 0, 0.06, 0.2, 0.1, STEEL);
  b.ball(0.32, 0.74, 0.72, 0.2, 0.12, 0.2, "#c9a24b");
  const r = 0.34;
  return { bagian: { badan: b, roda: new Sketsa().wheel([0, 0, 0], r, 0.06, STEEL, "jari", 14) }, rinci: 1, data: { r } };
}

export function boatModel(): Model {
  const b = new Sketsa();
  const hull = "#e2662b";
  const n = 7;
  const ring: [number, number, number][] = [[-0.62, 0.3, -1.6], [-0.62, 0.3, 0.6], [-0.42, 0.36, 1.3], [0, 0.42, 1.62], [0.42, 0.36, 1.3], [0.62, 0.3, 0.6], [0.62, 0.3, -1.6]];
  for (let i = 0; i < n - 1; i++) b.rod(ring[i], ring[i + 1], 0.225, 0.225, i % 2 ? "#ec7434" : hull);
  for (const p of ring) b.ball(p[0], p[1], p[2], 0.225, 0.225, 0.225, hull);
  b.rod([-0.5, 0.32, -1.42], [0.5, 0.32, -1.42], 0.03, 0.03, DARK);
  b.box(0, 0.16, -0.2, 1.0, 0.06, 2.7, "#3b4147");
  b.box(0, 0.32, -1.5, 1.0, 0.4, 0.06, "#4a5157");
  for (const z of [-1.0, 0.1, 0.85]) b.rod([-0.45, 0.34, z], [0.45, 0.34, z], 0.12, 0.12, "#d55a22");
  const rope = "#efe9d8";
  for (const x of [-0.8, 0.8]) for (let z = -1.4; z < 0.5; z += 0.48) {
    b.rod([x, 0.44, z], [x * 1.04, 0.32, z + 0.24], 0.012, 0.012, rope);
    b.rod([x * 1.04, 0.32, z + 0.24], [x, 0.44, z + 0.48], 0.012, 0.012, rope);
  }
  for (const x of [-0.835, 0.835]) b.box(x, 0.36, -0.5, 0.02, 0.12, 1.3, "#f1f4ee");
  return { bagian: { badan: b }, rinci: 1, data: {} };
}
