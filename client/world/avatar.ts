import * as THREE from "three";
import { COLORS, type VehicleType } from "../../shared/config.ts";
import type { AvatarPose, AvatarView, Expression, MakeAvatar } from "../contracts.ts";
import { propMaterial, Shape, type ShapeOptions } from "./props.ts";
import { INK, outline, toon, wetLine } from "./toon.ts";

type P3 = readonly [number, number, number];

// ---------- Ukuran tubuh, meter. Dipakai juga oleh warga.ts ----------

export const HIP = 0.87;
export const CHEST = 0.11; // di atas pinggul
export const NECK = 0.34; // di atas dada
export const SHOULDER_X = 0.165;
export const SHOULDER_Y = 0.29;
export const UPPER = 0.25;
export const FORE = 0.235;
export const LEG_X = 0.085;
export const THIGH = 0.4;
export const SHIN = 0.4;
export const ANKLE = 0.07;
export const HEAD_Y = 1.52;

export const B = { hips: 0, chest: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, thighL: 7, shinL: 8, footL: 9, thighR: 10, shinR: 11, footR: 12, capeL: 13, capeR: 14, capeF: 15, capeB: 16 } as const;
export const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11, 1, 1, 1, 1];
export const REST: P3[] = [
  [0, HIP, 0], [0, CHEST, 0], [0, NECK, 0],
  [SHOULDER_X, SHOULDER_Y, 0], [0, -UPPER, 0], [-SHOULDER_X, SHOULDER_Y, 0], [0, -UPPER, 0],
  [LEG_X, 0, 0], [0, -THIGH, 0], [0, -SHIN, 0], [-LEG_X, 0, 0], [0, -THIGH, 0], [0, -SHIN, 0],
  [SHOULDER_X - 0.03, SHOULDER_Y, 0], [-SHOULDER_X + 0.03, SHOULDER_Y, 0], [0, 0.0, 0.09], [0, 0.06, -0.09]
];

// ---------- Rupa menurut warna pemain ----------

interface Look { skin: string; hair: string; shirt: string; pants: string; sandal: string; fringe: number }
const LOOKS: Look[] = [
  { skin: "#ffcfa6", hair: "#4a2f6b", shirt: "#ffffff", pants: "#4456a8", sandal: "#2f86ff", fringe: 0 },
  { skin: "#cf8d5c", hair: "#231d3d", shirt: "#ffe7bd", pants: "#4b4f7a", sandal: "#ffb52e", fringe: 1 },
  { skin: "#f7be92", hair: "#a3502b", shirt: "#ff8d66", pants: "#5c4a7a", sandal: "#ff4f6d", fringe: 2 },
  { skin: "#a9693f", hair: "#2a2346", shirt: "#ffd34d", pants: "#6a5798", sandal: "#29c2a0", fringe: 3 },
  { skin: "#ffdcc2", hair: "#e0507f", shirt: "#e6ebff", pants: "#33407a", sandal: "#ff8a3c", fringe: 2 },
  { skin: "#e3a876", hair: "#1f6f8f", shirt: "#9be6ff", pants: "#454a7d", sandal: "#c04dff", fringe: 0 }
];
const indexOf = (hex: string): number => Math.max(0, COLORS.findIndex((c) => c.hex === hex.toLowerCase()));

/** Titik di permukaan kepala untuk arah (x, y, z). Dagu meruncing, belakang kepala bulat. */
function headPoint(x: number, y: number, z: number, grow: number, out: THREE.Vector3): THREE.Vector3 {
  const low = Math.max(0, -y);
  const narrow = 1 - 0.46 * low ** 1.7;
  const back = z < 0 ? 1 - 0.35 * low : 1 - 0.16 * low ** 2;
  return out.set(x * 0.142 * narrow * grow, HEAD_Y + y * 0.162 * grow, 0.005 + z * 0.146 * back * grow);
}

const NONE = new THREE.Matrix4();
export function skull(grow: number, seg: number, rings: number, move?: (n: THREE.Vector3) => number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, seg, rings);
  const p = g.getAttribute("position");
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize();
    const k = grow * (move?.(n) ?? 1);
    headPoint(n.x, n.y, n.z, k, n);
    p.setXYZ(i, n.x, n.y, n.z);
  }
  g.computeVertexNormals();
  return g;
}

function buildBody(look: Look): THREE.BufferGeometry {
  const s = new Shape();
  const { skin, hair, shirt, pants, sandal } = look;
  const cuff = new THREE.Color(pants).lerp(new THREE.Color("#ffffff"), 0.3).getStyle();
  const spine: ShapeOptions = { bone: B.hips, bend: { bone: B.chest, weight: (_x, y) => (y - 0.93) / 0.1 } };
  // Batang tubuh.
  s.ball([0, 0.885, 0], [0.13, 0.1, 0.1], pants, { bone: B.hips }, 12, 8);
  s.limb([0, 0.97, 0], [0, 1.21, 0], 0.118, 0.138, shirt, spine, 14, 0.74);
  s.limb([-0.12, 1.25, 0], [0.12, 1.25, 0], 0.062, 0.062, shirt, { bone: B.chest }, 10);
  s.limb([0, 1.27, 0], [0, 1.4, 0.005], 0.046, 0.044, skin, { bone: B.chest }, 10);
  s.torus([0, 1.305, 0], 0.052, 0.014, new THREE.Color(shirt).multiplyScalar(0.82).getStyle(), { bone: B.chest, rot: [Math.PI / 2, 0, 0] });

  for (const side of [1, -1]) {
    const arm = side > 0 ? B.armL : B.armR;
    const fore = side > 0 ? B.foreL : B.foreR;
    const x = side * SHOULDER_X;
    const top = HIP + CHEST + SHOULDER_Y;
    s.limb([x, top - 0.005, 0], [x, top - 0.15, 0], 0.056, 0.054, shirt, { bone: arm });
    s.limb([x, top - 0.12, 0], [x, top - UPPER, 0], 0.038, 0.035, skin, { bone: arm });
    s.limb([x, top - UPPER, 0], [x, top - UPPER - FORE, 0], 0.037, 0.029, skin, { bone: fore });
    // Tangan besar: telapak, jari menekuk, ibu jari ke depan.
    const h = top - UPPER - FORE;
    s.ball([x, h - 0.045, 0.004], [0.032, 0.054, 0.046], skin, { bone: fore }, 10, 7);
    s.limb([x - side * 0.006, h - 0.08, 0.02], [x - side * 0.02, h - 0.118, 0.018], 0.024, 0.019, skin, { bone: fore }, 7);
    s.limb([x - side * 0.006, h - 0.08, -0.018], [x - side * 0.02, h - 0.114, -0.016], 0.024, 0.019, skin, { bone: fore }, 7);
    s.limb([x - side * 0.008, h - 0.025, 0.036], [x - side * 0.022, h - 0.072, 0.062], 0.018, 0.014, skin, { bone: fore }, 6);

    const thigh = side > 0 ? B.thighL : B.thighR;
    const shin = side > 0 ? B.shinL : B.shinR;
    const foot = side > 0 ? B.footL : B.footR;
    const lx = side * LEG_X;
    const knee = HIP - THIGH;
    s.limb([lx, HIP - 0.02, 0], [lx, knee, 0], 0.083, 0.062, pants, { bone: thigh }, 11);
    s.limb([lx, knee, 0], [lx, knee - 0.11, 0], 0.062, 0.066, pants, { bone: shin }, 11);
    s.torus([lx, knee - 0.135, 0], 0.06, 0.021, cuff, { bone: shin, rot: [Math.PI / 2, 0, 0] });
    s.torus([lx, knee - 0.165, 0], 0.058, 0.019, cuff, { bone: shin, rot: [Math.PI / 2, 0, 0] });
    s.limb([lx, knee - 0.14, -0.006], [lx, ANKLE + 0.01, 0], 0.047, 0.032, skin, { bone: shin }, 10);
    s.ball([lx, knee - 0.2, -0.02], [0.04, 0.08, 0.04], skin, { bone: shin }, 8, 6);
    // Kaki dan sandal jepit.
    s.limb([lx, 0.062, -0.035], [lx, 0.05, 0.12], 0.042, 0.04, skin, { bone: foot }, 9, 0.85);
    s.ball([lx - side * 0.022, 0.052, 0.158], [0.022, 0.02, 0.026], skin, { bone: foot }, 7, 5);
    s.limb([lx, 0.012, -0.055], [lx + side * 0.004, 0.012, 0.135], 0.052, 0.06, sandal, { bone: foot }, 12, 0.24);
    s.limb([lx, 0.024, -0.055], [lx + side * 0.004, 0.024, 0.135], 0.049, 0.056, "#ffffff", { bone: foot }, 12, 0.16);
    for (const e of [-1, 1]) s.limb([lx - side * 0.004, 0.086, 0.125], [lx + e * 0.047, 0.05, 0.03], 0.011, 0.012, sandal, { bone: foot }, 6);
  }

  // Kepala, telinga, dan hidung kecil.
  const H: ShapeOptions = { bone: B.head };
  s.add(skull(1, 16, 12), NONE, skin, H);
  for (const side of [1, -1]) s.ball([side * 0.14, 1.5, -0.005], [0.022, 0.036, 0.026], skin, H, 8, 6);
  s.ball([0, 1.462, 0.15], [0.009, 0.01, 0.012], skin, H, 6, 5);

  // Rambut: tempurung yang masuk ke dalam kepala di bagian wajah, lalu helai poni.
  s.add(skull(1.09, 16, 11, (n) => (n.z > 0.12 && n.y < 0.5 ? 0.84 : n.y < -0.55 ? 0.84 : 1)), NONE, hair, H);
  const at = new THREE.Vector3();
  const lock = (azimuth: number, from: number, to: number, r: number, drift = 0, grow = 1.08): void => {
    const pts: P3[] = [];
    for (let i = 0; i <= 2; i++) {
      const el = from + ((to - from) * i) / 2;
      const az = azimuth + (drift * i) / 2;
      headPoint(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el), grow + 0.03 * i, at);
      pts.push([at.x, at.y, at.z]);
    }
    s.limb(pts[0], pts[1], r * 0.8, r, hair, H, 7, 0.55);
    s.limb(pts[1], pts[2], r, r * 0.12, hair, H, 7, 0.55);
  };
  const styles: [number, number, number, number, number][][] = [
    // Belah samping.
    [[-0.75, 1.1, 0.2, 0.036, -0.25], [-0.3, 1.1, 0.3, 0.04, -0.3], [0.15, 1.1, 0.34, 0.042, 0.2], [0.55, 1.1, 0.26, 0.038, 0.3], [0.95, 1.0, 0.0, 0.034, 0.15]],
    // Pendek berjambul.
    [[-0.7, 0.95, 0.44, 0.032, 0.1], [-0.3, 1.0, 0.42, 0.036, 0.15], [0.1, 1.0, 0.4, 0.036, 0.15], [0.5, 0.95, 0.42, 0.032, 0.1]],
    // Poni lurus.
    [[-0.85, 1.1, 0.12, 0.036, 0], [-0.5, 1.15, 0.3, 0.036, 0], [-0.17, 1.15, 0.27, 0.038, 0], [0.17, 1.15, 0.3, 0.038, 0], [0.5, 1.15, 0.27, 0.036, 0], [0.85, 1.1, 0.12, 0.036, 0]],
    // Poni miring.
    [[-0.9, 1.1, 0.1, 0.036, -0.1], [-0.5, 1.2, 0.3, 0.042, -0.4], [0, 1.2, 0.36, 0.044, -0.45], [0.5, 1.2, 0.44, 0.04, -0.4]]
  ];
  for (const [a, f, t, r, d] of styles[look.fringe]) lock(a, f, t, r, d);
  // Cambang; dua gaya berambut panjang sampai bahu.
  const long = look.fringe === 2;
  for (const side of [1, -1]) {
    lock(side * 1.3, 0.7, long ? -0.62 : -0.25, 0.034, side * -0.05, 1.05);
    if (long) s.limb([side * 0.135, 1.44, 0.05], [side * 0.125, 1.25, 0.1], 0.03, 0.008, hair, H, 7, 0.6);
  }

  return s.geometry();
}

// ---------- Wajah ----------

const CELL = 256;
const FACES: Expression[] = ["biasa", "panik", "senang", "capek"];
let atlas: THREE.CanvasTexture | null = null;

/** Baris: 0 mata terbuka, 1 berkedip, 2 bicara, 3 bicara sambil berkedip. */
function faceAtlas(): THREE.CanvasTexture {
  if (atlas) return atlas;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = CELL * 4;
  const g = canvas.getContext("2d")!;
  g.lineCap = g.lineJoin = "round";
  const ink = "#241a3d";
  const line = (w: number, color: string, draw: () => void): void => {
    g.lineWidth = w; g.strokeStyle = color; g.beginPath(); draw(); g.stroke();
  };
  const oval = (x: number, y: number, rx: number, ry: number, fill: string): void => {
    g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  };
  const eye = (x: number, dir: number, look: Expression, closed: boolean): void => {
    const y = 140;
    if (closed && look !== "panik") {
      const up = look === "senang" ? -16 : 10;
      return line(9, ink, () => { g.moveTo(x - 25, y + 4); g.quadraticCurveTo(x, y + 4 + up * 1.5, x + 25, y + 4); });
    }
    if (closed) return line(8, ink, () => { g.moveTo(x - dir * 22, y - 14); g.lineTo(x + dir * 14, y); g.lineTo(x - dir * 22, y + 14); });
    if (look === "panik") {
      oval(x, y, 31, 35, ink); oval(x, y, 25, 29, "#ffffff"); oval(x + dir * 2, y + 2, 8, 10, ink);
      return;
    }
    const lid = look === "capek" ? 2 : -30;
    g.save();
    g.beginPath(); g.rect(x - 44, y + lid, 88, 90); g.clip();
    oval(x, y + 1, 25, 30, "#ffffff");
    const iris = g.createLinearGradient(0, y - 28, 0, y + 28);
    iris.addColorStop(0, "#2a1748"); iris.addColorStop(0.5, "#6b3a5e"); iris.addColorStop(1, "#ff9a5c");
    g.fillStyle = iris; g.beginPath(); g.ellipse(x - dir * 1, y + 1, 19, 28, 0, 0, Math.PI * 2); g.fill();
    oval(x - dir * 1, y + 2, 9, 14, "#1d1233");
    oval(x - 7, y - 11, 8, 10, "#ffffff"); oval(x + 8, y + 13, 4.5, 5.5, "#ffffff");
    g.restore();
    // Bulu mata atas tebal dengan ujung luar yang naik.
    if (look === "capek") {
      line(9, ink, () => { g.moveTo(x - dir * 26, y + 1); g.lineTo(x + dir * 28, y + 6); });
      line(4, "#a46a7a", () => { g.moveTo(x - 17, y + 41); g.quadraticCurveTo(x, y + 47, x + 17, y + 41); });
    } else {
      line(10, ink, () => { g.moveTo(x - dir * 25, y - 16); g.quadraticCurveTo(x + dir * 2, y - 41, x + dir * 27, y - 13); g.lineTo(x + dir * 33, y - 19); });
      line(4, ink, () => { g.moveTo(x - 11, y + 31); g.quadraticCurveTo(x, y + 34, x + 12, y + 31); });
    }
  };
  FACES.forEach((look, col) => {
    for (let row = 0; row < 4; row++) {
      const closed = row % 2 === 1;
      const talk = row >= 2;
      g.save();
      g.translate(col * CELL, row * CELL);
      g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip();
      for (const dir of [-1, 1]) {
        const x = 128 + dir * 51;
        eye(x, dir, look, closed);
        // Alis.
        const [inner, outer] = look === "panik" ? [72, 92] : look === "capek" ? [92, 108] : look === "senang" ? [84, 88] : [87, 91];
        line(8, ink, () => { g.moveTo(x - dir * 22, inner); g.quadraticCurveTo(x + dir * 4, Math.min(inner, outer) - 7, x + dir * 25, outer); });
        if (look === "senang") oval(x + dir * 14, 182, 17, 9, "rgba(255,90,110,0.55)");
        if (look === "biasa") line(3.5, "rgba(230,80,100,0.6)", () => { for (const k of [0, 10]) { g.moveTo(x + dir * (10 + k), 180); g.lineTo(x + dir * (6 + k), 189); } });
      }
      // Mulut.
      const mouth = (rx: number, ry: number, y: number): void => {
        oval(128, y, rx + 4, ry + 4, ink); oval(128, y, rx, ry, "#8e1f3f");
        g.save(); g.beginPath(); g.ellipse(128, y, rx, ry, 0, 0, Math.PI * 2); g.clip();
        oval(128, y + ry, rx * 0.8, ry * 0.7, "#ff7d8a"); g.fillStyle = "#ffffff"; g.fillRect(128 - rx, y - ry, rx * 2, ry * 0.35);
        g.restore();
      };
      if (look === "panik") {
        if (talk) mouth(24, 23, 212);
        else {
          g.fillStyle = "#8e1f3f"; g.strokeStyle = ink; g.lineWidth = 6; g.beginPath();
          g.moveTo(98, 206); g.quadraticCurveTo(108, 194, 118, 203); g.quadraticCurveTo(128, 194, 138, 203); g.quadraticCurveTo(148, 194, 158, 206);
          g.quadraticCurveTo(156, 232, 128, 230); g.quadraticCurveTo(100, 232, 98, 206); g.closePath(); g.fill(); g.stroke();
        }
      } else if (look === "senang") {
        const h = talk ? 30 : 20;
        g.fillStyle = "#8e1f3f"; g.strokeStyle = ink; g.lineWidth = 6; g.beginPath();
        g.moveTo(102, 198); g.quadraticCurveTo(128, 206, 154, 198); g.quadraticCurveTo(150, 198 + h * 1.6, 128, 198 + h * 1.5); g.quadraticCurveTo(106, 198 + h * 1.6, 102, 198); g.closePath(); g.fill(); g.stroke();
        oval(128, 198 + h * 0.95, 13, 6, "#ff7d8a");
      } else if (talk) mouth(13, 12, 210);
      else if (look === "capek") line(6, ink, () => { g.moveTo(108, 212); g.quadraticCurveTo(116, 204, 124, 211); g.quadraticCurveTo(133, 218, 146, 209); });
      else line(6, ink, () => { g.moveTo(112, 206); g.quadraticCurveTo(129, 215, 145, 204); });

      if (look === "panik") {
        // Garis biru tegak di dahi, tanda syok ala komik.
        const shade = g.createLinearGradient(0, 0, 0, 110);
        shade.addColorStop(0, "rgba(60,90,220,0.75)"); shade.addColorStop(1, "rgba(60,90,220,0)");
        g.fillStyle = shade; g.fillRect(26, 0, 204, 110);
        [[44, 96], [60, 74], [76, 104], [92, 66], [164, 66], [180, 104], [196, 74], [212, 96]].forEach(([x, y]) => line(7, "#2b4bd8", () => { g.moveTo(x, 6); g.lineTo(x, y); }));
      }
      if (look === "panik" || look === "capek") {
        // Tetes keringat.
        g.fillStyle = "#9fe6ff"; g.strokeStyle = "#2b4bd8"; g.lineWidth = 4; g.beginPath();
        g.moveTo(222, 140); g.quadraticCurveTo(238, 166, 222, 172); g.quadraticCurveTo(206, 166, 222, 140); g.fill(); g.stroke();
      }
      g.restore();
    }
  });
  atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 4;
  atlas.repeat.set(0.25, 0.25);
  return atlas;
}

const FACE_SPAN = 0.3;
const FACE_TOP = 1.664;
let faceGeometry: THREE.BufferGeometry | null = null;
/** Selembar kulit di depan kepala. UV datar dari depan supaya gambar tidak melar. */
function facePatch(): THREE.BufferGeometry {
  if (faceGeometry) return faceGeometry;
  const nx = 10, ny = 10;
  const g = new THREE.PlaneGeometry(1, 1, nx, ny);
  const p = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const az = p.getX(i) * 2.35;
    const el = p.getY(i) * 2.1 - 0.12;
    headPoint(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el), 1.012, v);
    uv.setXY(i, THREE.MathUtils.clamp(0.5 + v.x / FACE_SPAN, 0.004, 0.996), THREE.MathUtils.clamp(1 - (FACE_TOP - v.y) / FACE_SPAN, 0.004, 0.996));
    p.setXYZ(i, v.x, v.y - HIP - CHEST - NECK, v.z);
  }
  g.computeVertexNormals();
  return (faceGeometry = g);
}

// ---------- Dayung. Sumbu +y = gagang, titik nol = genggaman bawah ----------

let paddleGeometry: THREE.BufferGeometry | null = null;
function paddle(): THREE.BufferGeometry {
  if (paddleGeometry) return paddleGeometry;
  const s = new Shape();
  s.limb([0, -0.62, 0], [0, 0.55, 0], 0.016, 0.016, "#d9a066", undefined, 8);
  s.limb([-0.05, 0.56, 0], [0.05, 0.56, 0], 0.017, 0.017, "#b87a42", undefined, 7);
  s.limb([0, -0.66, 0], [0, -0.88, 0], 0.075, 0.085, "#ffd45e", undefined, 10, 0.18);
  return (paddleGeometry = s.geometry());
}

// ---------- Bahan bersama ----------

export const solid = wetLine(toon());
const faded = wetLine(toon({ transparent: true, opacity: 0.5 }));
const skinnedOutline = (alpha: number): THREE.ShaderMaterial => {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uInk: { value: new THREE.Color(INK) }, uAlpha: { value: alpha } }]),
    vertexShader: /* glsl */ `
      attribute vec3 aSmooth;
      #include <common>
      #include <skinning_pars_vertex>
      #include <fog_pars_vertex>
      void main() {
        vec3 objectNormal = aSmooth;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        mvPosition.xyz += normalize(normalMatrix * objectNormal) * clamp(-mvPosition.z * 0.0017, 0.0035, 0.045);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: outline.fragmentShader,
    side: THREE.BackSide,
    fog: true,
    transparent: alpha < 1
  });
  return m;
};
export const lineSolid = skinnedOutline(1);
const lineFaded = skinnedOutline(0.45);

let blobGeometry: THREE.CircleGeometry | null = null;
const blobMaterial = new THREE.MeshBasicMaterial({ color: "#1a1040", transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

// ---------- Gerak ----------

// Saluran pose. Tangan dalam ruang dada, kaki dan arah barang dalam ruang akar.
const HX = 0, HY = 1, HZ = 2, HP = 3, HW = 4, HR = 5, CP = 6, CW = 7, CR = 8, NP = 9, NW = 10, NR = 11;
const LH = 12, RH = 15, LF = 18, RF = 21, LFP = 24, RFP = 25, LE = 26, RE = 27, KN = 28, COUNT = 29;

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), dir = new THREE.Vector3(), perp = new THREE.Vector3(), up = new THREE.Vector3(), lo = new THREE.Vector3();
const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), basis = new THREE.Matrix4();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);

/** IK dua tulang. `up` dan `lo` berisi arah tulang atas dan bawah setelahnya. sign +1 = lutut, −1 = siku. */
export function reach(upper: THREE.Bone, lower: THREE.Bone, target: THREE.Vector3, pole: THREE.Vector3, l1: number, l2: number, sign: 1 | -1): void {
  dir.copy(target).sub(upper.position);
  const d = THREE.MathUtils.clamp(dir.length(), 0.1, l1 + l2 - 0.003);
  dir.normalize();
  perp.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  const cosA = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  up.copy(dir).multiplyScalar(cosA).addScaledVector(perp, sinA);
  lo.copy(dir).multiplyScalar(d).addScaledVector(up, -l1).divideScalar(l2);
  by.copy(up).negate();
  bz.copy(perp).multiplyScalar(cosA).addScaledVector(dir, -sinA).multiplyScalar(sign);
  bx.crossVectors(by, bz);
  upper.quaternion.setFromRotationMatrix(basis.makeBasis(bx, by, bz));
  const half = (Math.acos(THREE.MathUtils.clamp(up.dot(lo), -1, 1)) / 2) * sign;
  lower.quaternion.set(Math.sin(half), 0, 0, Math.cos(half));
}

const bodies = new Map<string, THREE.BufferGeometry>();

/** Dudukan pengemudi dari titik nol kendaraan: x (kiri positif), y, z. Akar tokoh ditaruh di sini saat `act` "naik". */
export const SEAT: Record<VehicleType, P3> = { motor: [0, 0.78, -0.05], suv: [-0.4, 0.98, 0.3], gerobak: [0, 0, -1.72], perahu: [0, 0.46, -0.95] };
/** Titik kaki dari titik nol kendaraan saat `act` "dorong". Tangannya pas di buritan. */
export const PUSH: Record<VehicleType, P3> = { motor: [0, 0, -1.35], suv: [0, 0, -2.95], gerobak: [0, 0, -1.72], perahu: [0, 0, -2.3] };

class Avatar implements AvatarView {
  readonly root = new THREE.Group();
  private readonly bones: THREE.Bone[] = [];
  private readonly skeleton: THREE.Skeleton;
  private readonly body: THREE.SkinnedMesh;
  private readonly lines: THREE.SkinnedMesh;
  private readonly face: THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>;
  private readonly held: THREE.Mesh;
  private readonly blob: THREE.Mesh;
  private readonly flat: THREE.MeshBasicMaterial;
  private readonly now = new Float32Array(COUNT);
  private readonly aim = new Float32Array(COUNT);
  private readonly index: number;
  private phase = 0;
  private fresh = true;
  private blink = 1;
  private ghost: 0 | 1 | 2 = 0;

  constructor(color: string) {
    this.index = indexOf(color);
    REST.forEach((at, i) => {
      const b = new THREE.Bone();
      b.position.set(...at);
      this.bones.push(b);
      (i ? this.bones[PARENT[i]] : this.root).add(b);
    });
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);
    let geometry = bodies.get(color);
    if (!geometry) bodies.set(color, (geometry = buildBody({ ...LOOKS[this.index], shirt: color })));
    this.body = this.skinned(geometry, solid);
    this.lines = this.skinned(geometry, lineSolid);

    const map = faceAtlas().clone();
    map.needsUpdate = true;
    this.face = new THREE.Mesh(facePatch(), toon({ vertexColors: false, map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    this.bones[B.head].add(this.face);

    this.held = new THREE.Mesh(paddle(), propMaterial);
    this.held.visible = false;
    blobGeometry ??= new THREE.CircleGeometry(0.34, 20).rotateX(-Math.PI / 2) as THREE.CircleGeometry;
    this.blob = new THREE.Mesh(blobGeometry, blobMaterial);
    this.blob.position.y = 0.015;
    this.root.add(this.held, this.blob);
    this.flat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color("#5a4fa0"), 0.55) });
  }

  private skinned(g: THREE.BufferGeometry, m: THREE.Material): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.bind(this.skeleton, new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7);
    this.root.add(mesh);
    return mesh;
  }

  update(p: AvatarPose, dt: number, time: number): void {
    const t = time + this.index * 1.7;
    this.pose(p, dt, t);
    const { now, aim } = this;
    // Langkah mengikuti lebih rapat supaya ayunannya tidak menciut.
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * (p.act === "dorong" ? 24 : 13));
    this.fresh = false;
    for (let i = 0; i < COUNT; i++) now[i] += (aim[i] - now[i]) * k;
    this.solve();
    this.dress(p, dt, t);
  }

  private hand(side: 1 | -1, x: number, y: number, z: number, out = 0.3): void {
    const o = side > 0 ? LH : RH;
    this.aim[o] = x * side; this.aim[o + 1] = y; this.aim[o + 2] = z;
    this.aim[side > 0 ? LE : RE] = out;
  }
  /** Sasaran tangan dalam ruang akar, untuk setang, dayung, dan bodi mobil. x tidak dicerminkan. */
  private handAt(side: 1 | -1, x: number, y: number, z: number, out = 0.4): void {
    const o = side > 0 ? LH : RH;
    v1.set(x, y, z).sub(this.bones[B.hips].position).applyQuaternion(q1.copy(this.bones[B.hips].quaternion).invert());
    v1.sub(this.bones[B.chest].position).applyQuaternion(q1.copy(this.bones[B.chest].quaternion).invert());
    this.aim[o] = v1.x; this.aim[o + 1] = v1.y; this.aim[o + 2] = v1.z;
    this.aim[side > 0 ? LE : RE] = out;
  }
  private foot(side: 1 | -1, x: number, y: number, z: number, pitch = 0): void {
    const o = side > 0 ? LF : RF;
    this.aim[o] = x * side; this.aim[o + 1] = y; this.aim[o + 2] = z;
    this.aim[side > 0 ? LFP : RFP] = pitch;
  }
  private hips(x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0): void {
    const a = this.aim;
    a[HX] = x; a[HY] = y; a[HZ] = z; a[HP] = pitch; a[HW] = yaw; a[HR] = roll;
  }
  private chest(pitch: number, yaw = 0, roll = 0): void {
    this.aim[CP] = pitch; this.aim[CW] = yaw; this.aim[CR] = roll;
  }
  private head(pitch: number, yaw = 0, roll = 0): void {
    this.aim[NP] = pitch; this.aim[NW] = yaw; this.aim[NR] = roll;
  }

  private pose(p: AvatarPose, dt: number, t: number): void {
    const breath = Math.sin(t * 2);
    const tired = p.expression === "capek" ? 1 : 0;
    this.aim[KN] = 0.1;
    if (p.act === "naik") this.ride(p, dt, t);
    else if (p.act === "dorong") this.push(p, dt, t);
    else {
      const shift = Math.sin(t * 0.55);
      this.hips(shift * 0.018, 0.862 + breath * 0.004, 0, 0, 0.05, shift * 0.02);
      this.chest(0.02 + breath * 0.014 + tired * 0.2, 0, -shift * 0.02);
      this.head(-breath * 0.012 - tired * 0.05, Math.sin(t * 0.37) * 0.28, shift * 0.03);
      this.foot(1, 0.105, 0, 0.045);
      this.foot(-1, 0.095, 0, -0.03);
      for (const s of [1, -1] as const) this.hand(s, 0.235, -0.165 + breath * 0.004, 0.045, 0.2);
      if (p.act === "senang") {
        const hop = Math.abs(Math.sin(t * 6)) * 0.05;
        this.aim[HY] += hop;
        this.aim[LF + 1] = this.aim[RF + 1] = hop * 0.8;
        for (const s of [1, -1] as const) this.hand(s, 0.3, 0.66 + Math.sin(t * 12 + s) * 0.04, 0.1, 0.9);
        this.head(-0.18, Math.sin(t * 3) * 0.12);
      } else if (p.act === "sedih") {
        this.chest(0.3 + breath * 0.02);
        this.head(0.38, Math.sin(t * 0.8) * 0.12);
        for (const s of [1, -1] as const) this.hand(s, 0.17, -0.19, 0.09, 0.1);
      }
      // Air dalam: kedua tangan diangkat ke samping supaya seimbang.
      const wade = p.act === "diam" ? THREE.MathUtils.smoothstep(p.depth, 0.45, 0.8) : 0;
      if (wade > 0.01) for (const s of [1, -1] as const) this.hand(s, 0.235 + wade * 0.2, -0.165 + wade * 0.5 + Math.sin(t * 2.6 + s) * 0.05 * wade, 0.05 + wade * 0.07, 0.2 + wade * 0.7);
    }
    const flair = p.act === "diam" ? Math.min(1, p.flair * 5, (1.2 - p.flair) * 7) : 0;
    if (flair > 0) {
      this.hand(-1, 0.3, 0.6 * flair, 0.12, 0.9);
      this.chest(-0.08 * flair, 0, 0.06 * flair);
    }
    if (p.wave > 0) {
      const swing = Math.sin(t * 11) * 0.13 * Math.min(1, p.wave * 4);
      this.hand(1, 0.33 + swing, 0.66 - Math.abs(swing) * 0.2, 0.1, 0.9);
      this.aim[NR] -= 0.08;
    }
  }

  /** Badan condong ke buritan, kaki melangkah. Air yang dalam memendekkan langkah dan mengangkat kaki lebih tinggi. */
  private push(p: AvatarPose, dt: number, t: number): void {
    const speed = Math.abs(p.speed);
    const moving = speed > 0.12;
    const heave = moving ? 0 : Math.sin(t * 3.4) * 0.5 + 0.5;
    const wade = THREE.MathUtils.smoothstep(p.depth, 0.2, 0.7);
    this.hips(0, 0.72 - heave * 0.02, -0.2 + heave * 0.05, 0.32, 0, moving ? Math.sin(this.phase) * 0.04 : 0);
    this.chest(0.5);
    this.head(-0.6 + heave * 0.25, 0, Math.sin(t * 5) * 0.03);
    if (moving) {
      const a = (0.2 + 0.075 * Math.min(speed, 4)) * (1 - wade * 0.3);
      this.phase = (this.phase + (dt * speed * Math.PI) / (2 * a)) % (Math.PI * 2);
      for (const side of [1, -1] as const) {
        const f = this.phase + (side > 0 ? 0 : Math.PI);
        const swing = Math.max(0, -Math.sin(f));
        const pitch = -0.32 * Math.cos(f) + swing * 0.2;
        this.foot(side, 0.09, swing * (0.07 + wade * 0.12) + Math.max(0, pitch) * 0.07, Math.cos(f) * a - 0.38, pitch);
      }
    } else {
      this.foot(1, 0.09, 0, -0.12);
      this.foot(-1, 0.09, 0.04, -0.72, 0.6);
    }
    const y = p.riding === "suv" ? 0.98 : p.riding === "perahu" ? 0.6 : 0.88;
    for (const s of [1, -1] as const) this.handAt(s, s * (p.riding === "motor" ? 0.12 : 0.24), y, 0.5, 0.5);
  }

  /** Titik nol = dudukan. Lutut menekuk dan badan turun saat roda di udara dan sesudah mendarat. */
  private ride(p: AvatarPose, dt: number, t: number): void {
    const bump = Math.sin(t * 9) * 0.004 * Math.min(1, Math.abs(p.speed));
    const breath = Math.sin(t * 2) * 0.012;
    const lift = Math.min(1, p.air / 0.5);
    this.aim[KN] = 0.35;
    this.head(-0.06 - lift * 0.1, p.steer * -0.3 + Math.sin(t * 0.4) * 0.12, p.steer * 0.08);
    if (p.riding === "suv") {
      this.hips(0, -0.35 + bump, -0.12, -0.24);
      this.chest(0.14 + breath, 0, p.steer * 0.08);
      for (const s of [1, -1] as const) {
        this.foot(s, 0.1, -0.55, 0.42, -0.4);
        this.handAt(s, s * 0.15, 0.14 + s * p.steer * 0.06, 0.24, 0.5);
      }
    } else if (p.riding === "perahu") {
      const c = t * (2.4 + Math.min(2, Math.abs(p.speed)) * 0.8);
      const pull = Math.cos(c);
      const up = Math.max(0, -Math.sin(c)) * 0.16;
      this.hips(0, 0.09 + lift * 0.1, 0, -0.05, 0, p.steer * 0.1);
      this.chest(0.14 + pull * 0.16 + breath, pull * -0.22, p.steer * 0.08);
      for (const s of [1, -1] as const) this.foot(s, 0.15, -0.29, 0.36);
      this.handAt(-1, -0.4, 0.27 + up, 0.2 + pull * 0.24, 0.6);
      this.handAt(1, -0.14, 0.68 + up, 0.26 - pull * 0.06, 0.9);
    } else if (p.riding === "gerobak") {
      this.push(p, dt, t);
    } else {
      this.hips(0, 0.09 + bump + lift * 0.1, -0.02 - lift * 0.05, 0.02 + lift * 0.2, 0, p.steer * 0.16);
      this.chest(0.16 + breath + lift * 0.12, 0, p.steer * 0.1);
      for (const s of [1, -1] as const) {
        this.foot(s, 0.12, -0.44, 0.27);
        this.handAt(s, s * 0.3, 0.22, 0.38 + s * p.steer * 0.08, 0.7);
      }
    }
  }

  private solve(): void {
    const { now, bones } = this;
    const hips = bones[B.hips];
    const chest = bones[B.chest];
    hips.position.set(now[HX], now[HY], now[HZ]);
    hips.quaternion.setFromEuler(e1.set(now[HP], now[HW], now[HR], "YXZ"));
    chest.quaternion.setFromEuler(e1.set(now[CP], now[CW], now[CR], "YXZ"));
    bones[B.head].quaternion.setFromEuler(e1.set(now[NP], now[NW], now[NR], "YXZ"));
    for (const side of [1, -1] as const) {
      const thigh = bones[side > 0 ? B.thighL : B.thighR];
      const shin = bones[side > 0 ? B.shinL : B.shinR];
      const o = side > 0 ? LF : RF;
      const pitch = now[side > 0 ? LFP : RFP];
      // Mata kaki berada di atas telapak menurut kemiringan kaki.
      v1.set(now[o], now[o + 1] + Math.cos(pitch) * ANKLE, now[o + 2] + Math.sin(pitch) * ANKLE);
      q1.copy(hips.quaternion).invert();
      v1.sub(hips.position).applyQuaternion(q1);
      v2.set(side * now[KN], 0.15, 1).applyQuaternion(q1);
      reach(thigh, shin, v1, v2, THIGH, SHIN, 1);
      q2.copy(hips.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert();
      bones[side > 0 ? B.footL : B.footR].quaternion.copy(q2).multiply(q1.setFromEuler(e1.set(pitch, side * 0.12, 0, "YXZ")));
    }
    for (const side of [1, -1] as const) {
      const arm = bones[side > 0 ? B.armL : B.armR];
      const o = side > 0 ? LH : RH;
      v1.set(now[o], now[o + 1], now[o + 2]);
      v2.set(side * (0.2 + now[side > 0 ? LE : RE]), -0.6, -0.55);
      reach(arm, bones[side > 0 ? B.foreL : B.foreR], v1, v2, UPPER, FORE, -1);
    }
  }

  /** Genggaman satu tangan dalam ruang akar. */
  private grip(side: 1 | -1, out: THREE.Vector3): THREE.Vector3 {
    const o = side > 0 ? LH : RH;
    out.set(this.now[o], this.now[o + 1], this.now[o + 2]).applyQuaternion(this.bones[B.chest].quaternion).add(this.bones[B.chest].position);
    return out.applyQuaternion(this.bones[B.hips].quaternion).add(this.bones[B.hips].position);
  }

  /** Bahan, wajah, dan dayung. */
  private dress(p: AvatarPose, dt: number, t: number): void {
    if (p.ghost !== this.ghost) {
      this.ghost = p.ghost;
      this.body.material = p.ghost === 2 ? this.flat : p.ghost === 1 ? faded : solid;
      this.lines.material = p.ghost === 1 ? lineFaded : lineSolid;
      this.lines.visible = this.face.visible = p.ghost !== 2;
      this.face.material.opacity = p.ghost === 1 ? 0.6 : 1;
    }
    this.held.visible = p.act === "naik" && p.riding === "perahu" && p.ghost !== 2;
    if (this.held.visible) {
      this.grip(-1, this.held.position);
      this.held.quaternion.setFromUnitVectors(UP, this.grip(1, v2).sub(this.held.position).normalize());
    }
    this.blob.visible = p.ghost === 0 && p.depth < 0.06 && p.act !== "naik";
    // Kedip tiap 2 sampai 5 detik, 0,12 detik lamanya.
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 2 + Math.abs(Math.sin(t * 12.9898)) * 3;
    const col = FACES.indexOf(p.expression);
    const row = (this.blink < 0 ? 1 : 0) + (p.talking && Math.sin(t * 17) + Math.sin(t * 11.3) > -0.2 ? 2 : 0);
    this.face.material.map!.offset.set(col * 0.25, 1 - (row + 1) * 0.25);
  }

  /** Geometri dan bahan bersama tetap di cache untuk pemain berikutnya. */
  dispose(): void {
    this.root.removeFromParent();
    this.skeleton.dispose();
    this.flat.dispose();
    this.face.material.map?.dispose();
    this.face.material.dispose();
  }
}

export const makeAvatar: MakeAvatar = (color) => new Avatar(color);
