import * as THREE from "three";
import { MOTOR_STYLES, VEHICLES, type VehicleType } from "../../shared/config.ts";
import { Builder } from "./builder.ts";
import { outline, smoothNormals, toon, wetLine } from "./toon.ts";

const BLACK = "#16181b";
const DARK = "#24282c";
const RUBBER = "#131416";
const CHROME = "#c9ced2";
const STEEL = "#8b9298";
const SEAT = "#1d1f22";
const LAMP = "#fff3d6";
const TAIL = "#ff3b2e";

type P2 = readonly [number, number];

export const paint = wetLine(toon());
const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
const glass = new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.26, depthWrite: false });

function wheel(r: number, width: number, rim: string, style: "jari" | "palang", spokes = 5): THREE.BufferGeometry {
  const b = new Builder().frame(0, 0, 0);
  const seg = 18;
  const ring = (r0: number, r1: number, w0: number, w1: number, color: string): void => {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = ((i + 1) / seg) * Math.PI * 2;
      const P = (t: number, q: number, x: number): [number, number, number] => [x, Math.sin(t) * q, Math.cos(t) * q];
      b.quad([P(a, r0, w0), P(a, r1, w1), P(c, r1, w1), P(c, r0, w0)], color);
      b.quad([P(a, r1, -w1), P(a, r0, -w0), P(c, r0, -w0), P(c, r1, -w1)], color);
    }
  };
  const hw = width / 2;
  ring(r * 0.74, r * 0.93, hw, hw, RUBBER);
  ring(r * 0.93, r, hw, hw * 0.45, RUBBER);
  ring(r * 0.66, r * 0.74, hw * 0.7, hw * 0.95, rim);
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const c = ((i + 1) / seg) * Math.PI * 2;
    const P = (t: number, q: number, x: number): [number, number, number] => [x, Math.sin(t) * q, Math.cos(t) * q];
    b.quad([P(a, r, hw * 0.45), P(a, r, -hw * 0.45), P(c, r, -hw * 0.45), P(c, r, hw * 0.45)], "#1c1d20");
    b.quad([P(a, r * 0.66, -hw * 0.7), P(a, r * 0.66, hw * 0.7), P(c, r * 0.66, hw * 0.7), P(c, r * 0.66, -hw * 0.7)], rim);
  }
  b.cyl(0, 0, 0, r * 0.2, r * 0.2, width * 0.9, rim === CHROME ? STEEL : rim, 8, "x");
  const n = style === "jari" ? 14 : spokes;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = style === "jari" ? (i % 2 ? 0.012 : -0.012) : 0;
    const t = style === "jari" ? 0.004 : r * 0.06;
    b.rod([x, Math.sin(a) * r * 0.14, Math.cos(a) * r * 0.14], [x, Math.sin(a) * r * 0.69, Math.cos(a) * r * 0.69], t, t * 0.8, style === "jari" ? "#dfe3e6" : rim, 4);
  }
  return b.geometry();
}

interface MotorParts { body: Builder; steer: Builder; glow: Builder; steerGlow: Builder; r: number; rim: string; spoke: "jari" | "palang"; spokes: number; tyre: number }

function mirrors(b: Builder, y: number, z: number, color: string, tall = 0.24): void {
  for (const x of [-1, 1]) {
    b.rod([x * 0.2, y, z], [x * 0.27, y + tall * 0.7, z - 0.02], 0.008, 0.008, color, 4);
    b.ball(x * 0.29, y + tall, z - 0.02, 0.075, 0.05, 0.018, color, 7, 4);
  }
}
function handlebar(b: Builder, y: number, z: number, grip = DARK): void {
  b.rod([-0.33, y, z - 0.05], [0.33, y, z - 0.05], 0.013, 0.013, STEEL, 5);
  for (const x of [-1, 1]) b.rod([x * 0.24, y, z - 0.05], [x * 0.36, y, z - 0.06], 0.021, 0.021, grip, 6);
}
function forks(b: Builder, top: readonly [number, number], hub: readonly [number, number], color: string, gap = 0.07): void {
  for (const x of [-gap, gap]) {
    b.rod([x, top[1], top[0]], [x, (top[1] + hub[1]) / 2, (top[0] + hub[0]) / 2], 0.02, 0.022, color, 6);
    b.rod([x, (top[1] + hub[1]) / 2, (top[0] + hub[0]) / 2], [x, hub[1], hub[0]], 0.026, 0.024, STEEL, 6);
  }
}

/** Bebek lawas: sayap putih lebar, keranjang kawat, jok rata. */
function bebekLawas(m: MotorParts): void {
  const { body: b, steer: s, glow: g, steerGlow: sg } = m;
  Object.assign(m, { r: 0.3, rim: CHROME, spoke: "jari", tyre: 0.075 });
  b.profile([[-0.86, 0.56], [-0.84, 0.71], [-0.2, 0.7], [0.04, 0.63], [0.02, 0.44], [-0.16, 0.42], [-0.36, 0.52], [-0.7, 0.56]], 0, 0.24, BLACK, 0.03);
  for (const x of [-0.122, 0.122]) {
    b.profile([[-0.78, 0.655], [-0.78, 0.685], [-0.36, 0.67], [-0.26, 0.62], [-0.44, 0.625]], x, 0.012, "#c4372c", 0.002);
    b.profile([[-0.82, 0.62], [-0.82, 0.645], [-0.5, 0.62], [-0.3, 0.6], [-0.5, 0.6]], x, 0.012, "#2d8f86", 0.002);
  }
  b.profile([[-0.85, 0.72], [-0.82, 0.8], [-0.62, 0.815], [-0.2, 0.795], [0.05, 0.775], [0.08, 0.72], [-0.1, 0.69], [-0.8, 0.69]], 0, 0.26, SEAT, 0.03);
  b.profile([[0.02, 0.62], [0.04, 0.46], [0.3, 0.5], [0.42, 0.72], [0.36, 0.76], [0.24, 0.58]], 0, 0.17, BLACK);
  // Sayap pelindung kaki.
  for (const x of [-0.17, 0.17]) b.profile([[0.47, 0.9], [0.41, 0.92], [0.28, 0.62], [0.12, 0.45], [-0.08, 0.38], [-0.02, 0.26], [0.2, 0.22], [0.36, 0.28], [0.44, 0.56]], x, 0.11, "#eceeea", 0.025);
  b.profile([[0.47, 0.9], [0.42, 0.92], [0.33, 0.66], [0.38, 0.58]], 0, 0.3, "#eceeea", 0.02);
  // Mesin dan penutup rantai.
  b.box(0, 0.29, 0.06, 0.2, 0.2, 0.3, STEEL);
  b.cyl(0.13, 0.29, -0.02, 0.1, 0.09, 0.06, "#dfe2e0", 12, "x");
  b.profile([[0.02, 0.24], [0.02, 0.36], [-0.62, 0.38], [-0.76, 0.32], [-0.62, 0.24]], 0.13, 0.05, "#e3e6e3", 0.02);
  b.rod([-0.14, 0.26, 0.16], [-0.14, 0.22, -0.12], 0.022, 0.024, CHROME);
  b.rod([-0.14, 0.22, -0.12], [-0.15, 0.31, -0.9], 0.034, 0.045, CHROME, 8);
  for (const x of [-0.12, 0.12]) b.rod([x, 0.62, -0.48], [x, 0.32, -0.62], 0.025, 0.02, STEEL);
  b.arc(-0.65, 0.3, 0.33, Math.PI * 0.35, Math.PI * 1.02, 0.12, 0.018, BLACK);
  b.rod([-0.1, 0.78, -0.82], [0.1, 0.78, -0.82], 0.014, 0.014, CHROME);
  b.rod([0.1, 0.24, 0.0], [0.16, 0.03, -0.06], 0.012, 0.012, DARK, 4);
  g.box(0, 0.64, -0.88, 0.12, 0.07, 0.03, TAIL);
  // Bagian yang ikut belok.
  forks(s, [0.47, 0.8], [0.65, 0.3], DARK);
  s.arc(0.65, 0.3, 0.34, Math.PI * 0.12, Math.PI * 0.95, 0.13, 0.02, BLACK);
  s.profile([[0.56, 0.98], [0.42, 1.0], [0.34, 0.95], [0.4, 0.86], [0.56, 0.87]], 0, 0.24, BLACK);
  s.box(0, 0.93, 0.565, 0.17, 0.1, 0.03, CHROME);
  handlebar(s, 0.97, 0.44);
  mirrors(s, 0.97, 0.42, BLACK);
  const wire = "#d9dddf";
  for (const y of [0.62, 0.72, 0.82]) {
    const k = 0.14 + (y - 0.62) * 0.2;
    for (const x of [-k, k]) s.rod([x, y, 0.62], [x, y, 0.92], 0.005, 0.005, wire, 4);
    for (const z of [0.62, 0.92]) s.rod([-k, y, z], [k, y, z], 0.005, 0.005, wire, 4);
  }
  for (let i = 0; i <= 5; i++) {
    const z = 0.62 + i * 0.06;
    for (const x of [-1, 1]) s.rod([x * 0.14, 0.62, z], [x * 0.18, 0.82, z], 0.004, 0.004, wire, 3);
    s.rod([-0.14 + i * 0.056, 0.62, 0.92], [-0.18 + i * 0.072, 0.82, 0.92], 0.004, 0.004, wire, 3);
  }
  sg.box(0, 0.93, 0.582, 0.14, 0.075, 0.012, LAMP);
  for (const x of [-0.15, 0.15]) sg.box(x, 0.92, 0.555, 0.06, 0.05, 0.02, "#ff9a3c");
}

/** Matic merah: dek rata, panel samping tajam, pelek perunggu. */
function maticMerah(m: MotorParts): void {
  const { body: b, steer: s, glow: g, steerGlow: sg } = m;
  Object.assign(m, { r: 0.285, rim: "#7a5633", spoke: "palang", spokes: 6, tyre: 0.11 });
  const red = "#c3202b";
  // Dek dan bawah bodi.
  b.profile([[0.38, 0.24], [0.36, 0.34], [0.05, 0.33], [-0.1, 0.36], [-0.22, 0.3], [-0.16, 0.2], [0.3, 0.19]], 0, 0.32, DARK, 0.025);
  b.profile([[-0.02, 0.33], [-0.02, 0.68], [-0.16, 0.72], [-0.6, 0.64], [-0.46, 0.42], [-0.2, 0.33]], 0, 0.25, BLACK);
  for (const x of [-0.13, 0.13]) b.profile([[-0.12, 0.7], [-0.2, 0.42], [-0.32, 0.44], [-0.5, 0.58], [-0.9, 0.78], [-0.9, 0.82], [-0.5, 0.73]], x, 0.06, red, 0.018);
  b.profile([[-0.8, 0.83], [-0.92, 0.85], [-0.5, 0.78], [-0.28, 0.76], [-0.02, 0.74], [0.02, 0.69], [-0.3, 0.66], [-0.78, 0.76]], 0, 0.27, SEAT, 0.025);
  b.profile([[-0.7, 0.86], [-0.95, 0.9], [-0.95, 0.87], [-0.72, 0.82]], 0, 0.2, BLACK, 0.01);
  // Tameng depan.
  b.profile([[0.32, 0.88], [0.24, 0.8], [0.22, 0.36], [0.34, 0.26], [0.42, 0.36], [0.44, 0.7]], 0, 0.36, DARK, 0.03);
  for (const x of [-0.13, 0.13]) b.profile([[0.36, 0.92], [0.4, 0.55], [0.36, 0.3], [0.48, 0.44], [0.66, 0.62], [0.72, 0.7], [0.62, 0.8], [0.48, 0.94]], x, 0.13, red, 0.03);
  b.profile([[0.5, 0.94], [0.72, 0.7], [0.66, 0.64], [0.44, 0.8]], 0, 0.22, red, 0.02);
  b.profile([[0.62, 0.7], [0.72, 0.69], [0.69, 0.62], [0.6, 0.6]], 0, 0.3, BLACK, 0.01);
  // Mesin, knalpot, sokbreker.
  b.box(0.12, 0.3, -0.36, 0.12, 0.18, 0.5, DARK);
  b.cyl(0.19, 0.31, -0.24, 0.08, 0.08, 0.03, "#33383d", 10, "x");
  b.rod([-0.14, 0.24, -0.2], [-0.16, 0.28, -0.46], 0.02, 0.026, STEEL);
  b.profile([[-0.42, 0.24], [-0.44, 0.36], [-0.84, 0.46], [-0.92, 0.42], [-0.86, 0.32]], -0.17, 0.1, BLACK, 0.02);
  b.box(-0.17, 0.41, -0.9, 0.07, 0.07, 0.05, CHROME, { pitch: 0.3 });
  b.rod([0.12, 0.62, -0.62], [0.12, 0.34, -0.68], 0.03, 0.026, "#30353a");
  b.profile([[-0.72, 0.62], [-0.88, 0.58], [-0.98, 0.36], [-0.95, 0.35], [-0.84, 0.54]], 0, 0.12, BLACK, 0.008);
  g.box(0, 0.8, -0.93, 0.2, 0.04, 0.02, TAIL);
  for (const x of [-1, 1]) {
    g.rod([x * 0.07, 0.66, 0.735], [x * 0.17, 0.74, 0.62], 0.02, 0.012, LAMP, 5);
    g.rod([x * 0.09, 0.8, 0.645], [x * 0.18, 0.84, 0.53], 0.009, 0.006, "#eaf4ff", 4);
  }
  forks(s, [0.5, 0.6], [0.65, 0.285], BLACK, 0.075);
  s.arc(0.65, 0.285, 0.31, Math.PI * 0.18, Math.PI * 0.86, 0.13, 0.02, red);
  s.profile([[0.5, 1.02], [0.36, 1.04], [0.28, 0.97], [0.34, 0.88], [0.5, 0.92]], 0, 0.2, BLACK);
  s.profile([[0.53, 1.0], [0.42, 1.08], [0.36, 1.06], [0.46, 0.95]], 0, 0.17, red, 0.015);
  handlebar(s, 1.0, 0.38);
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
    g.rod([x * 0.03, 0.72, 0.8], [x * 0.2, 0.83, 0.64], 0.013, 0.009, "#f2f8ff", 4);
    g.rod([x * 0.07, 0.65, 0.755], [x * 0.17, 0.7, 0.68], 0.022, 0.014, LAMP, 5);
  }
  forks(s, [0.5, 0.62], [0.65, 0.28], BLACK, 0.09);
  s.arc(0.65, 0.28, 0.305, Math.PI * 0.2, Math.PI * 0.9, 0.17, 0.022, coat);
  s.profile([[0.46, 1.02], [0.34, 1.06], [0.28, 1.0], [0.36, 0.9]], 0, 0.18, deep);
  handlebar(s, 1.06, 0.36);
  mirrors(s, 1.06, 0.38, BLACK, 0.24);
  sg.box(0, 1.075, 0.37, 0.14, 0.04, 0.05, "#9fd0e8");
}

/** Bebek biru: sayap menyatu dengan lampu ganda, buritan runcing, knalpot krom. */
function bebekBiru(m: MotorParts): void {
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
  b.cyl(0.12, 0.29, 0.0, 0.1, 0.09, 0.06, "#4a5056", 12, "x");
  b.rod([-0.13, 0.28, 0.2], [-0.14, 0.2, -0.05], 0.022, 0.024, STEEL);
  b.rod([-0.14, 0.2, -0.05], [-0.15, 0.25, -0.4], 0.024, 0.03, STEEL);
  b.rod([-0.15, 0.25, -0.4], [-0.16, 0.38, -0.92], 0.05, 0.044, CHROME, 8);
  b.profile([[-0.05, 0.26], [-0.05, 0.34], [-0.66, 0.34], [-0.7, 0.26]], 0.11, 0.04, "#3b4046", 0.01);
  for (const x of [-0.12, 0.12]) b.rod([x, 0.64, -0.5], [x, 0.32, -0.62], 0.026, 0.022, "#c23a30");
  b.arc(-0.65, 0.295, 0.32, Math.PI * 0.4, Math.PI * 1.02, 0.12, 0.016, BLACK);
  g.box(0, 0.8, -0.94, 0.14, 0.05, 0.02, TAIL);
  for (const x of [-1, 1]) g.rod([x * 0.06, 0.73, 0.65], [x * 0.17, 0.79, 0.56], 0.026, 0.014, "#ffb066", 5);
  forks(s, [0.49, 0.66], [0.65, 0.295], "#b98d45", 0.07);
  s.cyl(0.06, 0.295, 0.65, 0.11, 0.11, 0.008, "#b9bec2", 14, "x");
  s.arc(0.65, 0.295, 0.325, Math.PI * 0.12, Math.PI * 0.9, 0.12, 0.02, teal);
  s.profile([[0.58, 0.96], [0.48, 1.05], [0.36, 1.03], [0.34, 0.95], [0.5, 0.88]], 0, 0.24, teal, 0.03);
  s.profile([[0.52, 1.03], [0.46, 1.12], [0.42, 1.1], [0.44, 1.02]], 0, 0.16, "#2b3138", 0.008);
  handlebar(s, 1.0, 0.42);
  mirrors(s, 1.0, 0.42, BLACK, 0.25);
  for (const x of [-1, 1]) sg.ball(x * 0.058, 0.96, 0.555, 0.045, 0.04, 0.03, LAMP, 8, 4);
}

const MOTORS = [bebekLawas, maticMerah, maticBongsor, bebekBiru];
if (MOTORS.length !== MOTOR_STYLES.length) throw new Error("Jumlah model motor tidak cocok dengan MOTOR_STYLES");

function suv(b: Builder, g: Builder, w: Builder): void {
  const coat = "#c9ccc8";
  const low = "#33383c";
  b.profile([[2.2, 0.42], [2.22, 0.72], [2.12, 0.98], [1.0, 1.08], [-2.12, 1.08], [-2.2, 0.9], [-2.2, 0.42], [-1.86, 0.36], [1.9, 0.36]], 0, 1.86, coat, 0.07, 0.86);
  b.profile([[2.24, 0.36], [2.25, 0.6], [-2.24, 0.6], [-2.24, 0.36], [-1.9, 0.3], [1.9, 0.3]], 0, 1.9, low, 0.03, 0.96);
  // Lengkung roda.
  for (const z of [1.4, -1.4]) for (const x of [-0.93, 0.93]) b.cyl(x, 0.44, z, 0.46, 0.46, 0.05, low, 14, "x");
  // Tiang, atap, dan rak.
  for (const x of [-0.76, 0.76]) {
    b.rod([x, 1.06, 0.98], [x * 0.92, 1.68, 0.36], 0.05, 0.045, coat, 5);
    b.rod([x, 1.06, -0.3], [x * 0.92, 1.68, -0.28], 0.05, 0.045, low, 5);
    b.rod([x, 1.06, -1.3], [x * 0.92, 1.68, -1.3], 0.05, 0.045, low, 5);
    b.rod([x, 1.06, -2.08], [x * 0.92, 1.68, -1.86], 0.06, 0.05, coat, 5);
    b.box(x * 0.86, 1.8, -0.75, 0.04, 0.04, 2.0, BLACK);
  }
  b.profile([[0.42, 1.66], [0.34, 1.74], [-1.86, 1.75], [-1.94, 1.68], [-1.86, 1.65]], 0, 1.5, coat, 0.03, 0.88);
  for (const z of [0.1, -0.75, -1.6]) b.box(0, 1.8, z, 1.32, 0.03, 0.05, BLACK);
  // Kursi dan dasbor.
  b.box(0, 1.08, 0.74, 1.5, 0.16, 0.34, DARK);
  for (const [x, z] of [[-0.4, 0.1], [0.4, 0.1], [-0.4, -0.88], [0.4, -0.88]]) {
    b.box(x, 0.98, z + 0.2, 0.52, 0.14, 0.5, "#3a3a3d");
    b.box(x, 1.24, z - 0.06, 0.5, 0.5, 0.12, "#3a3a3d", { pitch: -0.12 });
  }
  // Muka, buritan, ban serep, knalpot.
  b.box(0, 0.8, 2.2, 1.1, 0.24, 0.05, BLACK);
  for (const y of [0.74, 0.8, 0.86]) b.box(0, y, 2.23, 1.04, 0.025, 0.02, CHROME);
  b.box(0, 0.48, 2.25, 1.4, 0.14, 0.06, "#8c9296");
  for (const x of [-0.98, 0.98]) b.ball(x, 1.16, 0.82, 0.08, 0.1, 0.07, coat, 6, 4);
  b.cyl(0, 0.98, -2.28, 0.33, 0.33, 0.18, RUBBER, 14, "z");
  b.cyl(0, 0.98, -2.38, 0.2, 0.2, 0.03, STEEL, 12, "z");
  b.rod([-0.62, 0.45, -1.8], [-0.62, 0.45, -2.3], 0.035, 0.035, CHROME, 7);
  b.box(0, 0.45, -2.3, 0.1, 0.1, 0.14, "#8c9296");
  for (const x of [-0.94, 0.94]) for (const z of [0.42, -0.72]) b.box(x, 0.98, z, 0.03, 0.04, 0.18, BLACK);
  for (const x of [-0.72, 0.72]) {
    g.box(x, 0.84, 2.2, 0.3, 0.16, 0.04, LAMP);
    g.box(x * 1.08, 0.86, -2.2, 0.16, 0.34, 0.04, TAIL);
  }
  // Kaca.
  const pane = (p: readonly (readonly [number, number, number])[]): void => { w.quad(p, "#ffffff"); w.quad([p[1], p[0], p[3], p[2]], "#ffffff"); };
  pane([[-0.74, 1.08, 0.98], [0.74, 1.08, 0.98], [0.68, 1.66, 0.38], [-0.68, 1.66, 0.38]]);
  pane([[-0.72, 1.08, -2.08], [0.72, 1.08, -2.08], [0.68, 1.66, -1.88], [-0.68, 1.66, -1.88]]);
  for (const x of [-1, 1]) pane([[x * 0.77, 1.08, 0.94], [x * 0.77, 1.08, -2.04], [x * 0.7, 1.66, -1.86], [x * 0.7, 1.66, 0.36]]);
}

function gerobak(b: Builder): void {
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
  b.ball(0.32, 0.74, 0.72, 0.2, 0.12, 0.2, "#c9a24b", 6, 4);
}

function perahu(b: Builder): void {
  const hull = "#e2662b";
  const n = 7;
  const ring: [number, number, number][] = [[-0.62, 0.3, -1.6], [-0.62, 0.3, 0.6], [-0.42, 0.36, 1.3], [0, 0.42, 1.62], [0.42, 0.36, 1.3], [0.62, 0.3, 0.6], [0.62, 0.3, -1.6]];
  for (let i = 0; i < n - 1; i++) b.rod(ring[i], ring[i + 1], 0.225, 0.225, i % 2 ? "#ec7434" : hull, 9);
  for (const p of ring) b.ball(p[0], p[1], p[2], 0.225, 0.225, 0.225, hull, 9, 6);
  b.rod([-0.5, 0.32, -1.42], [0.5, 0.32, -1.42], 0.03, 0.03, DARK);
  b.box(0, 0.16, -0.2, 1.0, 0.06, 2.7, "#3b4147");
  b.box(0, 0.32, -1.5, 1.0, 0.4, 0.06, "#4a5157");
  for (const z of [-1.0, 0.1, 0.85]) b.rod([-0.45, 0.34, z], [0.45, 0.34, z], 0.12, 0.12, "#d55a22", 8);
  const rope = "#efe9d8";
  for (const x of [-0.8, 0.8]) for (let z = -1.4; z < 0.5; z += 0.48) {
    b.rod([x, 0.44, z], [x * 1.04, 0.32, z + 0.24], 0.012, 0.012, rope, 4);
    b.rod([x * 1.04, 0.32, z + 0.24], [x, 0.44, z + 0.48], 0.012, 0.012, rope, 4);
  }
  for (const x of [-0.835, 0.835]) b.box(x, 0.36, -0.5, 0.02, 0.12, 1.3, "#f1f4ee");
}

export interface VehicleModel {
  root: THREE.Group;
  /** Bagian yang ikut stang. */
  steer: THREE.Group | null;
  wheels: THREE.Object3D[];
  wheelRadius: number;
  /** Titik lampu depan di ruang lokal, untuk cahaya sorot. */
  headlight: THREE.Vector3 | null;
}

const cache = new Map<string, () => VehicleModel>();

/** Bagian padat mendapat kulit garis tepi sebagai anak. */
function solidMesh(g: THREE.BufferGeometry): THREE.Mesh {
  const m = new THREE.Mesh(smoothNormals(g), paint);
  m.add(new THREE.Mesh(g, outline));
  return m;
}
const mesh = (b: Builder, material: THREE.Material): THREE.Mesh => (material === paint ? solidMesh(b.geometry()) : new THREE.Mesh(b.geometry(), material));

function motorFactory(style: number): () => VehicleModel {
  const m: MotorParts = { body: new Builder(), steer: new Builder(), glow: new Builder(), steerGlow: new Builder(), r: 0.29, rim: STEEL, spoke: "palang", spokes: 5, tyre: 0.1 };
  MOTORS[style](m);
  const PIVOT = 0.47;
  const body = mesh(m.body, paint);
  const glow = mesh(m.glow, glowMaterial);
  const steer = mesh(m.steer, paint);
  const steerGlow = mesh(m.steerGlow, glowMaterial);
  const rim = solidMesh(wheel(m.r, m.tyre, m.rim, m.spoke, m.spokes));
  return () => {
    const root = new THREE.Group();
    const fork = new THREE.Group();
    fork.position.z = PIVOT;
    const inner = new THREE.Group();
    inner.position.z = -PIVOT;
    fork.add(inner);
    const front = rim.clone();
    front.position.set(0, m.r, 0.65);
    const rear = rim.clone();
    rear.position.set(0, m.r, -0.65);
    inner.add(steer.clone(), steerGlow.clone(), front);
    root.add(body.clone(), glow.clone(), rear, fork);
    return { root, steer: fork, wheels: [front, rear], wheelRadius: m.r, headlight: new THREE.Vector3(0, 0.85, 0.75) };
  };
}

function otherFactory(type: Exclude<VehicleType, "motor">): () => VehicleModel {
  const b = new Builder();
  const g = new Builder();
  const w = new Builder();
  if (type === "suv") suv(b, g, w);
  else if (type === "gerobak") gerobak(b);
  else perahu(b);
  const parts = [mesh(b, paint)];
  if (!g.empty) parts.push(mesh(g, glowMaterial));
  if (!w.empty) parts.push(mesh(w, glass));
  const r = type === "suv" ? 0.38 : 0.34;
  const spec = VEHICLES[type];
  const rim = spec.wheels.length ? solidMesh(type === "suv" ? wheel(r, 0.24, STEEL, "palang", 6) : wheel(r, 0.06, STEEL, "jari")) : null;
  return () => {
    const root = new THREE.Group();
    for (const p of parts) root.add(p.clone());
    const wheels = spec.wheels.map(([x, z]) => {
      const q = rim!.clone();
      q.position.set(x * (type === "suv" ? 1.08 : 1), r, z);
      root.add(q);
      return q;
    });
    return { root, steer: null, wheels, wheelRadius: r, headlight: type === "suv" ? new THREE.Vector3(0, 0.9, 2.3) : null };
  };
}

export function makeVehicle(type: VehicleType, style = 0): VehicleModel {
  const s = type === "motor" ? Math.min(MOTORS.length - 1, Math.max(0, style)) : 0;
  const key = `${type}:${s}`;
  let make = cache.get(key);
  if (!make) cache.set(key, (make = type === "motor" ? motorFactory(s) : otherFactory(type)));
  return make();
}
