import * as THREE from "three";
import type { ItemKind } from "../../shared/config.ts";
import type { AvatarPose, AvatarView, Expression, MakeAvatar } from "../contracts.ts";
import { makeItem, makePassenger, propMaterial, Shape, type ShapeOptions } from "./props.ts";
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
const ORDER = ["#f2c230", "#d9503f", "#3f8fd2", "#4caf6d", "#9a78d0", "#e8853a"];
function lookIndex(hex: string): number {
  const at = ORDER.indexOf(hex.toLowerCase());
  if (at >= 0) return at;
  let h = 0;
  for (const c of hex) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % LOOKS.length;
}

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

function buildBody(look: Look, color: string, helmet: boolean): THREE.BufferGeometry {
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

  if (helmet) {
    // Helm ojek tanpa merek: batok, lis, kaca yang diangkat, dan tali dagu.
    const shell = new THREE.Color(color).offsetHSL(0, 0.1, -0.02).getStyle();
    const cap = skull(1.32, 18, 12, (n) => (n.z > 0.1 && n.y < 0.42 ? 0.7 : n.y < -0.42 ? 0.72 : 1));
    s.add(cap, NONE, shell, { ...H, shade: (x, y) => (Math.abs(x) < 0.026 && y > 1.6 ? "#ffffff" : y < 1.475 ? "#2c2a52" : null) });
    const rim: P3[] = [];
    for (let i = 0; i <= 10; i++) {
      const a = -1.45 + (2.9 * i) / 10;
      rim.push([Math.sin(a) * 0.186, 1.597 + Math.cos(a) * 0.012, 0.01 + Math.cos(a) * 0.19]);
    }
    for (let i = 0; i < 10; i++) s.limb(rim[i], rim[i + 1], 0.013, 0.013, "#2c2a52", H, 6);
    for (let i = 1; i < 9; i++) s.limb([rim[i][0] * 1.04, 1.655, rim[i][2] * 1.03 - 0.002], [rim[i + 1][0] * 1.04, 1.655, rim[i + 1][2] * 1.03 - 0.002], 0.04, 0.04, i > 6 ? "#e9f9ff" : "#8ddcff", H, 6, 0.35);
    for (const side of [1, -1]) {
      s.ball([side * 0.188, 1.6, 0.02], [0.014, 0.026, 0.026], "#ffffff", H, 8, 5);
      s.limb([side * 0.135, 1.47, 0.02], [side * 0.05, 1.352, 0.075], 0.008, 0.008, "#2c2a52", H, 5);
    }
    s.limb([-0.05, 1.352, 0.075], [0.05, 1.352, 0.075], 0.009, 0.009, "#2c2a52", H, 5);
  }
  return s.geometry();
}

// ---------- Ponco ----------

/** Lonceng dari leher ke paha, ditambah tudung (atau lipatan tudung untuk pemakai helm). Muka dalam digambar lebih dulu dalam satu draw call. */
function buildPonco(helmet: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const skin: number[] = [];
  const weight: number[] = [];
  const cape: number[] = [];
  const idx: number[] = [];
  const cols = 27;

  const grid = (rows: number, wrap: boolean, n: number, point: (u: number, v: number) => { p: P3; bones: [number, number][]; flap: number }): void => {
    const base = pos.length / 3;
    const w = wrap ? n : n + 1;
    for (let j = 0; j <= rows; j++) for (let i = 0; i < w; i++) {
      const { p, bones, flap } = point(i / n, j / rows);
      pos.push(...p);
      for (let k = 0; k < 4; k++) { skin.push(bones[k]?.[0] ?? 0); weight.push(bones[k]?.[1] ?? 0); }
      cape.push(flap, i / n);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const a = base + j * w + i;
      const b = base + j * w + ((i + 1) % w);
      idx.push(a, a + w, b, b, a + w, b + w);
    }
  };

  const ease = (a: number, b: number, x: number): number => THREE.MathUtils.smoothstep(x, a, b);
  grid(7, true, cols, (u, v) => {
    const th = u * Math.PI * 2; // 0 = depan
    const sx = Math.sin(th);
    const cz = Math.cos(th);
    const shoulder = Math.min(1, v / 0.22);
    const drop = Math.max(0, (v - 0.22) / 0.78);
    const fold = 1 + Math.cos(th * 9) * 0.045 * drop;
    const rx = THREE.MathUtils.lerp(0.075, 0.232, Math.sin((shoulder * Math.PI) / 2)) + drop * 0.12;
    const rz = THREE.MathUtils.lerp(0.075, 0.15, Math.sin((shoulder * Math.PI) / 2)) + drop * 0.12;
    const hem = 0.62 + 0.13 * sx * sx;
    const y = v < 0.22 ? 1.338 - 0.062 * shoulder ** 1.6 - 0.02 * sx * sx * shoulder : THREE.MathUtils.lerp(1.276 - 0.02 * sx * sx, hem, drop);
    const loose = ease(0.1, 0.7, drop);
    const side = sx * sx * ease(0.0, 0.35, drop);
    const front = cz * cz * loose;
    const sum = side + front;
    return {
      p: [sx * rx * fold, y, cz * rz * fold],
      bones: [[B.chest, 1 - sum], [sx > 0 ? B.capeL : B.capeR, side], [cz > 0 ? B.capeF : B.capeB, front]],
      flap: v
    };
  });

  if (helmet) {
    // Tudung terlipat di tengkuk.
    grid(4, true, 10, (u, v) => {
      const a = u * Math.PI * 2;
      const f = v * Math.PI;
      return { p: [Math.cos(f) * 0.15, 1.335 + Math.sin(f) * Math.sin(a) * 0.05, -0.1 + Math.sin(f) * (0.045 + Math.cos(a) * 0.055)], bones: [[B.chest, 1]], flap: 0 };
    });
  } else {
    // Tudung: dari bingkai wajah ke belakang kepala, bibir atasnya menjorok sebagai pet.
    grid(6, true, 18, (u, v) => {
      const a = u * Math.PI * 2;
      const polar = THREE.MathUtils.lerp(1.13, Math.PI, v);
      const up = Math.sin(a);
      const r = Math.sin(polar);
      const lip = Math.max(0, up) ** 1.5 * (1 - v) ** 3;
      const y = up * r * (up > 0 ? 0.212 : 0.2);
      return {
        p: [-Math.cos(a) * r * (0.196 - (up < 0 ? 0.035 * up * up : 0)), HEAD_Y + 0.005 + y + lip * 0.012, -0.012 + Math.cos(polar) * 0.21 + lip * 0.07],
        bones: up < -0.55 ? [[B.head, 0.45], [B.chest, 0.55]] : [[B.head, 1]],
        flap: v < 0.02 ? 1 : 0
      };
    });
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nor = Array.from(g.getAttribute("normal").array);
  const n = pos.length / 3;
  // Salinan muka dalam dengan normal terbalik, digambar sebelum muka luar.
  const inner: number[] = [];
  for (let i = 0; i < idx.length; i += 3) inner.push(idx[i] + n, idx[i + 2] + n, idx[i + 1] + n);
  g.setAttribute("position", new THREE.Float32BufferAttribute([...pos, ...pos], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([...nor, ...nor.map((c) => -c)], 3));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute([...skin, ...skin], 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute([...weight, ...weight], 4));
  g.setAttribute("aCape", new THREE.Float32BufferAttribute([...cape, ...cape], 2));
  g.setIndex([...inner, ...idx]);
  return g;
}

interface PoncoUniforms { uTime: { value: number }; uWind: { value: number }; uAlpha: { value: number }; uFlat: { value: number }; uFlatColor: { value: THREE.Color } }
function poncoMaterial(color: string): { material: THREE.MeshToonMaterial; uniforms: PoncoUniforms } {
  const uniforms: PoncoUniforms = { uTime: { value: 0 }, uWind: { value: 0 }, uAlpha: { value: 1 }, uFlat: { value: 0 }, uFlatColor: { value: new THREE.Color() } };
  const material = toon({ vertexColors: false, transparent: true, color: new THREE.Color(color).offsetHSL(0, 0.12, 0.03) });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aCape;\nvarying vec2 vCape;\nuniform float uTime;\nuniform float uWind;")
      .replace("#include <skinning_vertex>", /* glsl */ `#include <skinning_vertex>
        float loose = aCape.x * aCape.x * step(0.001, position.y) * step(position.y, 1.3);
        float th = aCape.y * 6.2832;
        // Dihitung per titik: sudutnya melompat dari 1 ke 0 di sambungan.
        vCape = vec2(aCape.x, sin(th * 9.0 + 1.2));
        float wave = sin(th * 3.0 + aCape.x * 5.0 - uTime * 9.0) * 0.6 + sin(th * 5.0 - uTime * 13.0) * 0.4;
        transformed += vec3(sin(th), 0.18, cos(th)) * wave * loose * (0.008 + uWind * 0.05);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vCape;\nuniform float uAlpha;\nuniform float uFlat;\nuniform vec3 uFlatColor;")
      .replace("#include <opaque_fragment>", /* glsl */ `
        float rim = 1.0 - abs(dot(normalize(vViewPosition), normal));
        float shine = smoothstep(0.945, 0.955, dot(normal, normalize(vec3(-0.5, 0.55, 0.67))));
        float streak = smoothstep(0.62, 0.68, vCape.y) * step(0.3, vCape.x) * step(vCape.x, 0.9);
        outgoingLight = mix(outgoingLight, vec3(1.0), shine * 0.75 + streak * 0.16);
        diffuseColor.a = mix(0.5, 0.86, smoothstep(0.35, 0.8, rim)) + shine * 0.3 + streak * 0.12;
        float trim = step(0.955, vCape.x);
        outgoingLight = mix(outgoingLight, outgoingLight * 0.62, trim);
        diffuseColor.a = mix(diffuseColor.a, 0.96, trim);
        float ink = smoothstep(0.9, 0.94, rim) * 0.8;
        outgoingLight = mix(outgoingLight, vec3(0.0103, 0.0091, 0.0395), ink);
        diffuseColor.a = mix(diffuseColor.a, 1.0, ink) * uAlpha;
        if (uFlat > 0.5) { outgoingLight = uFlatColor; diffuseColor.a = 1.0; }
        #include <opaque_fragment>`);
  };
  return { material, uniforms };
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

// ---------- Barang di tangan. Sumbu +y = arah barang, titik nol = genggaman ----------

type Held = "tongkat" | "penanda" | "tali" | "senter" | "lap" | "dayung";
const heldCache = new Map<Held, THREE.BufferGeometry>();
function heldGeometry(kind: Held): THREE.BufferGeometry {
  const old = heldCache.get(kind);
  if (old) return old;
  const s = new Shape();
  if (kind === "tongkat") {
    s.limb([0, -0.75, 0], [0, 1.05, 0], 0.017, 0.014, "#d8bd4e", undefined, 8);
    for (const y of [-0.45, -0.15, 0.2, 0.55, 0.88]) s.ball([0, y, 0], [0.022, 0.012, 0.022], "#a5862e", undefined, 8, 4);
    s.tube([0, -0.72, 0], 0.019, 0.019, 0.1, 1, "#ff3b4e", undefined, 8);
  } else if (kind === "penanda") {
    for (const [x, z, r] of [[0, 0, 0], [0.025, 0.01, 0.05], [-0.02, 0.018, -0.06]]) {
      s.limb([x, -0.35, z], [x + r, 0.5, z], 0.011, 0.008, "#c9b04a", undefined, 6);
      s.box([x + r - 0.055, 0.44, z], [0.11, 0.08, 0.008], "#ff2f45");
    }
  } else if (kind === "tali") {
    for (const [r, y, c] of [[0.13, 0, "#ff9d2e"], [0.12, 0.02, "#ffc04d"], [0.135, -0.02, "#ffc04d"]] as const) s.torus([0, -0.1, y], r, 0.014, c);
    s.limb([0, 0.05, -0.03], [0, 0.0, 0.03], 0.022, 0.022, "#ff3b4e", undefined, 6);
  } else if (kind === "senter") {
    s.limb([0, -0.06, 0], [0, 0.09, 0], 0.02, 0.02, "#33315c", undefined, 8);
    s.tube([0, 0.13, 0], 0.022, 0.036, 0.06, 1, "#ffb52e", undefined, 10);
    s.ball([0, 0.158, 0], [0.032, 0.008, 0.032], "#fffbe0", undefined, 10, 4);
  } else if (kind === "lap") {
    s.ball([0, 0.02, 0], [0.075, 0.03, 0.06], "#ffd23d", undefined, 8, 5);
    s.ball([0.05, 0.0, 0.03], [0.05, 0.022, 0.05], "#ffe27a", { rot: [0.3, 0, 0.4] }, 7, 4);
  } else {
    s.limb([0, -0.72, 0], [0, 0.55, 0], 0.016, 0.016, "#d9a066", undefined, 8);
    s.limb([-0.05, 0.56, 0], [0.05, 0.56, 0], 0.017, 0.017, "#b87a42", undefined, 7);
    s.limb([0, -0.76, 0], [0, -0.98, 0], 0.075, 0.085, "#ff6a3d", undefined, 10, 0.18);
  }
  const g = s.geometry();
  heldCache.set(kind, g);
  return g;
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

let beamGeometry: THREE.BufferGeometry | null = null;
const beamMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
/** Kerucut cahaya senter, memudar ke ujung. Lampu sungguhan diatur oleh pemanggil. */
function beam(): THREE.BufferGeometry {
  if (beamGeometry) return beamGeometry;
  const g = new THREE.CylinderGeometry(0.85, 0.035, 5, 20, 5, true);
  g.translate(0, 2.65, 0);
  const p = g.getAttribute("position");
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = 0.09 * Math.max(0, 1 - (p.getY(i) - 0.15) / 5) ** 1.6;
    c.set([k, k * 0.9, k * 0.6], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return (beamGeometry = g);
}

// ---------- Gerak ----------

// Saluran pose. Tangan dalam ruang dada, kaki dan arah barang dalam ruang akar.
const HX = 0, HY = 1, HZ = 2, HP = 3, HW = 4, HR = 5, CP = 6, CW = 7, CR = 8, NP = 9, NW = 10, NR = 11;
const LH = 12, RH = 15, LF = 18, RF = 21, LFP = 24, RFP = 25, LE = 26, RE = 27, TD = 28, KN = 31, COUNT = 32;

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), dir = new THREE.Vector3(), perp = new THREE.Vector3(), up = new THREE.Vector3(), lo = new THREE.Vector3();
const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), basis = new THREE.Matrix4();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);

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

const bodyCache = new Map<string, THREE.BufferGeometry>();
const poncoCache = new Map<boolean, THREE.BufferGeometry>();
const cached = <K, V>(m: Map<K, V>, k: K, make: () => V): V => {
  let v = m.get(k);
  if (v === undefined) m.set(k, (v = make()));
  return v;
};

class Avatar implements AvatarView {
  readonly root = new THREE.Group();
  private readonly bones: THREE.Bone[] = [];
  private readonly skeleton: THREE.Skeleton;
  private readonly body: THREE.SkinnedMesh;
  private readonly lines: THREE.SkinnedMesh;
  private readonly ponco: THREE.SkinnedMesh;
  private readonly plastic: ReturnType<typeof poncoMaterial>;
  private readonly face: THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>;
  private readonly held: THREE.Mesh;
  private readonly heldLine: THREE.Mesh;
  private readonly cone: THREE.Mesh;
  private readonly blob: THREE.Mesh;
  private readonly flat: THREE.MeshBasicMaterial;
  private readonly carried = new Map<ItemKind, THREE.Object3D>();
  private readonly now = new Float32Array(COUNT);
  private readonly aim = new Float32Array(COUNT);
  private readonly seed: number;
  private phase = 0;
  private fresh = true;
  private blink = 1;
  private heldKind: Held | "" = "";
  private carry: ItemKind | "" = "";
  private ghost: 0 | 1 | 2 = 0;

  constructor(color: string, helmet: boolean) {
    const index = lookIndex(color);
    this.seed = index * 1.7;
    REST.forEach((at, i) => {
      const b = new THREE.Bone();
      b.position.set(...at);
      this.bones.push(b);
      (i ? this.bones[PARENT[i]] : this.root).add(b);
    });
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);

    const bodyGeometry = cached(bodyCache, `${color}:${helmet}`, () => buildBody(LOOKS[index], color, helmet));
    this.plastic = poncoMaterial(color);
    this.body = this.skinned(bodyGeometry, solid);
    this.lines = this.skinned(bodyGeometry, lineSolid);
    this.ponco = this.skinned(cached(poncoCache, helmet, () => buildPonco(helmet)), this.plastic.material);
    // Sebelum air (renderOrder 2), supaya bagian yang terendam ikut tertutup air.
    this.ponco.renderOrder = 1;

    const map = faceAtlas().clone();
    map.needsUpdate = true;
    this.face = new THREE.Mesh(facePatch(), toon({ vertexColors: false, map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    this.bones[B.head].add(this.face);

    this.held = new THREE.Mesh(heldGeometry("tongkat"), propMaterial);
    this.heldLine = new THREE.Mesh(this.held.geometry, outline);
    this.held.add(this.heldLine);
    this.cone = new THREE.Mesh(beam(), beamMaterial);
    this.cone.renderOrder = 4;
    this.held.add(this.cone);
    this.held.visible = false;

    blobGeometry ??= new THREE.CircleGeometry(0.34, 20).rotateX(-Math.PI / 2) as THREE.CircleGeometry;
    this.blob = new THREE.Mesh(blobGeometry, blobMaterial);
    this.blob.position.y = 0.015;
    this.root.add(this.held, this.blob);
    this.flat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color("#5a4fa0"), 0.55) });
    this.plastic.uniforms.uFlatColor.value.copy(this.flat.color);
  }

  private skinned(g: THREE.BufferGeometry, m: THREE.Material): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.bind(this.skeleton, new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7);
    this.root.add(mesh);
    return mesh;
  }

  update(p: AvatarPose, dt: number, time: number): void {
    const t = time + this.seed;
    this.pose(p, dt, t);
    const { now, aim } = this;
    // Gerak cepat mengikuti lebih rapat supaya ayunannya tidak menciut.
    const rate = p.anim === "jalan" || p.anim === "tusuk" || p.anim === "keringkan" ? 24 : 13;
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * rate);
    this.fresh = false;
    for (let i = 0; i < COUNT; i++) now[i] += (aim[i] - now[i]) * k;
    this.solve(p);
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
  private point(x: number, y: number, z: number): void {
    this.aim[TD] = x; this.aim[TD + 1] = y; this.aim[TD + 2] = z;
  }

  private stride(speed: number, dt: number, depth: number): { run: number; a: number } {
    const run = THREE.MathUtils.smoothstep(speed, 2.2, 3.6);
    const wade = THREE.MathUtils.smoothstep(depth, 0.2, 0.7);
    const a = (0.2 + 0.075 * Math.min(speed, 4)) * (1 - wade * 0.3);
    this.phase = (this.phase + (dt * speed * Math.PI) / (2 * a)) % (Math.PI * 2);
    const lift = 0.07 + run * 0.13 + wade * 0.12;
    for (const side of [1, -1] as const) {
      const f = this.phase + (side > 0 ? 0 : Math.PI);
      const c = Math.cos(f);
      const swing = Math.max(0, -Math.sin(f));
      const pitch = -0.32 * c + swing * (0.2 + run * 0.7);
      this.foot(side, 0.075, swing * lift + Math.max(0, pitch) * 0.07, c * a - run * 0.05, pitch);
    }
    return { run, a };
  }

  private pose(p: AvatarPose, dt: number, t: number): void {
    const moving = Math.abs(p.speed) > 0.12;
    const speed = Math.abs(p.speed);
    const wade = THREE.MathUtils.smoothstep(p.depth, 0.45, 0.8);
    const breath = Math.sin(t * 2);
    const tired = p.expression === "capek" ? 1 : 0;
    this.aim[KN] = 0.1;
    this.point(0.1, 1, 0.12);

    switch (p.anim) {
      case "duduk": this.sit(p, t); break;
      case "dorong": {
        const heave = moving ? 0 : Math.sin(t * 3.4) * 0.5 + 0.5;
        this.hips(0, 0.72 - heave * 0.02, -0.2 + heave * 0.05, 0.32, 0, Math.sin(this.phase) * 0.04);
        this.chest(0.5, 0, 0);
        this.head(-0.6 + heave * 0.25, 0, Math.sin(t * 5) * 0.03);
        if (moving) {
          this.stride(speed, dt, 0.4);
          this.aim[LF + 2] -= 0.38; this.aim[RF + 2] -= 0.38;
        } else {
          this.foot(1, 0.09, 0, -0.12, 0);
          this.foot(-1, 0.09, 0.04, -0.72, 0.6);
        }
        for (const s of [1, -1] as const) this.handAt(s, s * 0.21, 0.98, 0.5, 0.5);
        break;
      }
      case "keringkan": {
        const rub = Math.sin(t * 15) * 0.045;
        this.hips(0, 0.36, -0.08, 0.1, 0.12);
        this.chest(0.42, -0.1, 0);
        this.head(0.12, Math.sin(t * 1.1) * 0.08);
        this.foot(1, 0.15, 0, 0.16, 0);
        this.foot(-1, 0.13, 0.05, -0.1, 0.6);
        this.aim[KN] = 0.7;
        this.handAt(1, 0.1, 0.5, 0.5, 0.6);
        this.handAt(-1, -0.03 + rub, 0.53 + rub * 0.4, 0.46, 0.7);
        this.point(0.2, 1, 0.3);
        break;
      }
      case "tersangkut": {
        // Kaki masuk lubang sampai pinggang, tangan ke atas minta tolong.
        const pull = Math.sin(t * 5);
        this.hips(0, 0.2 + pull * 0.025, 0, 0.05, 0, pull * 0.07);
        this.chest(0.08 + pull * 0.05, Math.sin(t * 2.5) * 0.18, -pull * 0.06);
        this.head(-0.22, Math.sin(t * 2.1) * 0.35);
        this.foot(1, 0.09, -0.6, 0.02, 0.4);
        this.foot(-1, 0.09, -0.56, -0.04, 0.4);
        this.hand(1, 0.33 + Math.sin(t * 9) * 0.07, 0.72 + pull * 0.03, 0.05, 1);
        this.hand(-1, 0.33 - Math.sin(t * 9 + 1) * 0.07, 0.72 - pull * 0.03, 0.05, 1);
        break;
      }
      case "berenang": {
        // Gaya dada. Akar tetap di dasar, badan mengapung setinggi depth.
        const c = t * 3.6;
        const glide = Math.max(0, Math.sin(c));
        this.hips(0, p.depth - 0.17 + Math.sin(c) * 0.025, -0.3, 1.22);
        this.chest(-0.16 - glide * 0.12);
        this.head(-1.0);
        this.hand(1, 0.16 + (1 - glide) * 0.3, 0.42 + glide * 0.26, 0.16, 0.8);
        this.hand(-1, 0.16 + (1 - glide) * 0.3, 0.42 + glide * 0.26, 0.16, 0.8);
        for (const s of [1, -1] as const) this.foot(s, 0.1 + (1 - glide) * 0.12, p.depth - 0.36 + (1 - glide) * 0.05, -1.0 + (1 - glide) * 0.26, 1.35);
        break;
      }
      case "hanyut": {
        // Terseret arus: badan miring, tangan menggapai bergantian.
        const c = t * 4.4;
        this.hips(Math.sin(t * 1.9) * 0.06, p.depth - 0.52 + Math.sin(t * 3) * 0.05, 0, -0.5, Math.sin(t * 0.9) * 0.5, Math.sin(t * 2.3) * 0.28);
        this.chest(0.1, Math.sin(c) * 0.25, Math.sin(c) * 0.12);
        this.head(0.1, Math.sin(t * 3.1) * 0.4, Math.sin(t * 2.3) * -0.2);
        this.hand(1, 0.3, 0.42 + Math.sin(c) * 0.34, 0.16 + Math.cos(c) * 0.12, 1);
        this.hand(-1, 0.3, 0.42 - Math.sin(c) * 0.34, 0.16 - Math.cos(c) * 0.12, 1);
        for (const s of [1, -1] as const) this.foot(s, 0.14, p.depth - 1.0 + s * Math.sin(c * 1.3) * 0.12, 0.46 + s * Math.cos(c * 1.3) * 0.14, -0.2);
        this.aim[KN] = 0.3;
        break;
      }
      case "terpeleset": {
        // Jatuh terduduk ke belakang, kaki terangkat.
        const wob = Math.sin(t * 7) * 0.05;
        this.hips(0, 0.13, -0.12, -0.72, 0, wob);
        this.chest(0.34, 0, wob);
        this.head(0.34, 0, Math.sin(t * 4) * 0.16);
        this.foot(1, 0.17, 0.5 + wob, 0.56, -0.9);
        this.foot(-1, 0.13, 0.34 - wob, 0.62, -0.7);
        this.aim[KN] = 0.4;
        this.handAt(1, 0.42, 0.1, -0.36, 0.8);
        this.handAt(-1, -0.46, 0.74 + wob * 2, -0.2, 1);
        break;
      }
      default: this.stand(p, dt, t, { moving, speed, wade, breath, tired });
    }
    if (p.carry && p.anim !== "tersangkut" && p.anim !== "hanyut" && p.anim !== "berenang") this.hug(p);
    if (p.wave > 0) {
      const s = Math.min(1, p.wave * 4);
      const swing = Math.sin(t * 11) * 0.13 * s;
      // Tangan kiri jika tangan kanan memegang alat atau setir.
      const free = p.tool || p.riding || p.carry ? 1 : -1;
      this.hand(free, 0.33 + swing, 0.66 - Math.abs(swing) * 0.2, 0.1, 0.9);
      this.aim[NR] += free * -0.08;
    }
  }

  private stand(p: AvatarPose, dt: number, t: number, m: { moving: boolean; speed: number; wade: number; breath: number; tired: number }): void {
    const { moving, speed, wade, breath, tired } = m;
    let run = 0;
    if (moving) {
      const s = this.stride(speed, dt, p.depth);
      run = s.run * (1 - wade);
      const reachY = Math.sqrt(Math.max(0.2, 0.79 ** 2 - (s.a * 0.82) ** 2));
      const bob = Math.cos(this.phase * 2);
      this.hips(Math.sin(this.phase) * 0.018, ANKLE + reachY - 0.005 - bob * (0.012 + run * 0.018), 0, 0.04 + run * 0.1, -Math.cos(this.phase) * 0.12, -Math.sin(this.phase) * 0.035);
      this.chest(0.05 + run * 0.18 + wade * 0.06 + tired * 0.12, Math.cos(this.phase) * (0.16 + run * 0.1), Math.sin(this.phase) * 0.03);
      this.head(-0.05 - run * 0.2 + tired * 0.08 - bob * 0.02, -Math.cos(this.phase) * 0.06);
      for (const side of [1, -1] as const) {
        const c = Math.cos(this.phase) * -side;
        this.hand(side, 0.235 - run * 0.03, -0.165 + run * 0.17 + Math.abs(c) * 0.035 + run * c * 0.09, 0.04 + c * (0.15 + run * 0.07), 0.2);
      }
    } else {
      const shift = Math.sin(t * 0.55);
      this.hips(shift * 0.018, 0.862 + breath * 0.004, 0, 0, 0.05, shift * 0.02);
      this.chest(0.02 + breath * 0.014 + tired * 0.2, 0, -shift * 0.02);
      this.head(-breath * 0.012 - tired * 0.05, Math.sin(t * 0.37) * 0.28, shift * 0.03);
      this.foot(1, 0.105, 0, 0.045);
      this.foot(-1, 0.095, 0, -0.03);
      for (const s of [1, -1] as const) this.hand(s, 0.235, -0.165 + breath * 0.004, 0.045, 0.2);
      if (tired && !p.tool) for (const s of [1, -1] as const) this.handAt(s, s * 0.13, 0.6, 0.13, 0.8);
    }
    // Air dalam: kedua tangan diangkat ke samping supaya seimbang.
    if (wade > 0.01 && !p.carry) for (const s of [1, -1] as const) {
      const o = s > 0 ? LH : RH;
      const sway = Math.sin(t * 2.6 + s) * 0.05;
      this.blend(o, s * 0.43, 0.34 + sway, 0.12, wade);
      this.aim[s > 0 ? LE : RE] = 0.2 + wade * 0.7;
    }
    if (p.anim === "melambai") {
      const swing = Math.sin(t * 8) * 0.16;
      this.hand(-1, 0.3 + swing, 0.72 - Math.abs(swing) * 0.2, 0.06, 0.9);
      this.handAt(1, 0.2, 0.96, 0.02, 1.4);
      this.chest(0, 0, 0.05 + swing * 0.12);
      this.head(-0.1, 0, swing * 0.3);
      return;
    }
    if (p.anim === "tusuk") {
      // Tongkat dihunjamkan ke depan bawah dengan dua tangan.
      const c = THREE.MathUtils.euclideanModulo(t * 1.7, 1);
      const jab = c < 0.3 ? c / 0.3 : c < 0.42 ? 1 : 1 - (c - 0.42) / 0.58;
      const down = jab * jab * 0.26;
      this.hips(0, 0.8 - down * 0.2, -0.02, 0.1, -0.2);
      this.chest(0.16 + down * 0.7, 0.05);
      this.head(0.22);
      this.foot(1, 0.12, 0, 0.24);
      this.foot(-1, 0.13, 0, -0.2);
      this.handAt(-1, -0.25, 1.2 - down, 0.26 + down * 0.35, 0.8);
      this.handAt(1, -0.16, 0.92 - down, 0.4 + down * 0.35, 0.6);
      this.point(-0.3, 0.95, -0.46);
      return;
    }
    if (p.carry) return;
    // Alat di tangan kanan.
    if (p.tool === "tongkat") {
      const swing = moving ? Math.cos(this.phase) * 0.08 : 0;
      this.hand(-1, 0.3, wade * 0.25 + 0.04, 0.2 + swing, 0.4);
      this.point(-0.06, 1, 0.1 - swing * 1.4);
    } else if (p.tool === "senter" || p.light) {
      this.hand(-1, 0.19, 0.06 + wade * 0.2, 0.28, 0.4);
      this.point(0.05, -0.1, 1);
    } else if (p.tool === "penanda") {
      this.hand(-1, 0.25, -0.02 + wade * 0.25, 0.17, 0.3);
      this.point(-0.12, 1, 0.3);
    } else if (p.tool === "tali") {
      this.aim[RH + 2] += 0.02;
      this.point(-0.1, 1, 0.05);
    }
  }

  private blend(o: number, x: number, y: number, z: number, k: number): void {
    const a = this.aim;
    a[o] += (x - a[o]) * k; a[o + 1] += (y - a[o + 1]) * k; a[o + 2] += (z - a[o + 2]) * k;
  }

  private sit(p: AvatarPose, t: number): void {
    const bump = Math.sin(t * 9) * 0.004 * Math.min(1, Math.abs(p.speed));
    const breath = Math.sin(t * 2) * 0.012;
    this.head(-0.06, Math.sin(t * 0.4) * 0.18);
    this.aim[KN] = 0.35;
    if (p.riding === "suv") {
      // Badan merosot dan bersandar supaya kepala tidak menembus atap dan kaca depan yang landai.
      this.hips(0, -0.35 + bump, -0.12, -0.24);
      this.chest(0.14 + breath);
      this.head(0.06, Math.sin(t * 0.4) * 0.18);
      for (const s of [1, -1] as const) {
        this.foot(s, 0.1, -0.55, 0.42, -0.4);
        if (p.driving) this.handAt(s, s * 0.15, 0.14, 0.24, 0.5);
        else this.hand(s, 0.13, -0.08, 0.24, 0.5);
      }
    } else if (p.riding === "perahu") {
      this.hips(0, 0.09, 0, -0.05);
      this.chest(0.12 + breath);
      for (const s of [1, -1] as const) this.foot(s, 0.15, -0.29, 0.36, 0);
      if (p.driving) {
        // Mendayung di sisi kanan: tangan atas mendorong, tangan bawah menarik.
        const c = t * (2.4 + Math.min(2, Math.abs(p.speed)) * 0.8);
        const pull = Math.cos(c);
        const lift = Math.max(0, -Math.sin(c)) * 0.16;
        this.chest(0.14 + pull * 0.16, pull * -0.22);
        this.handAt(-1, -0.4, 0.27 + lift, 0.2 + pull * 0.24, 0.6);
        this.handAt(1, -0.14, 0.68 + lift, 0.26 - pull * 0.06, 0.9);
        this.point(0.5, 0.85, -pull * 0.45);
      } else for (const s of [1, -1] as const) this.hand(s, 0.17, -0.1, 0.2, 0.5);
    } else if (p.riding === "gerobak") {
      this.hips(0, 0.1, -0.05, -0.12);
      this.chest(0.2 + breath);
      for (const s of [1, -1] as const) {
        this.foot(s, 0.13, 0.0, 0.27, 0);
        this.handAt(s, s * 0.12, 0.36, 0.3, 0.8);
      }
    } else {
      this.hips(0, 0.09 + bump, -0.02, 0.02);
      this.chest(p.driving ? 0.16 + breath : 0.1 + breath);
      for (const s of [1, -1] as const) {
        if (p.driving) {
          this.foot(s, 0.12, -0.44, 0.27, 0);
          this.handAt(s, s * 0.3, 0.22, 0.38, 0.7);
        } else {
          this.foot(s, 0.23, -0.42, 0.16, 0);
          this.handAt(s, s * 0.13, 0.26, 0.31, 0.8);
        }
      }
    }
  }

  private hug(p: AvatarPose): void {
    if (p.carry === "dispenser" || p.carry === "warga") {
      // Di punggung: badan condong, tangan menahan beban di samping pinggang.
      this.aim[CP] += 0.3;
      this.aim[NP] -= 0.24;
      for (const s of [1, -1] as const) {
        if (p.carry === "warga") this.hand(s, 0.24, -0.07, 0.1, 1);
        else this.hand(s, 0.15, 0.3, 0.13, 0.6);
      }
    } else {
      const wide = p.carry === "paket" ? 0.17 : 0.07;
      const y = p.anim === "duduk" ? 0.0 : 0.02;
      this.aim[CP] -= p.carry === "paket" ? 0.08 : 0;
      this.hand(1, wide, y - 0.06, 0.27, 0.6);
      this.hand(-1, wide, y + (p.carry === "kucing" ? 0.02 : -0.06), 0.27, 0.6);
    }
  }

  private solve(p: AvatarPose): void {
    const { now, bones } = this;
    const hips = bones[B.hips];
    const chest = bones[B.chest];
    hips.position.set(now[HX], now[HY], now[HZ]);
    hips.quaternion.setFromEuler(e1.set(now[HP], now[HW], now[HR], "YXZ"));
    chest.quaternion.setFromEuler(e1.set(now[CP], now[CW], now[CR], "YXZ"));
    bones[B.head].quaternion.setFromEuler(e1.set(now[NP], now[NW], now[NR], "YXZ"));

    let front = 0;
    let back = 0;
    for (const side of [1, -1] as const) {
      const thigh = bones[side > 0 ? B.thighL : B.thighR];
      const shin = bones[side > 0 ? B.shinL : B.shinR];
      const foot = bones[side > 0 ? B.footL : B.footR];
      const o = side > 0 ? LF : RF;
      const pitch = now[side > 0 ? LFP : RFP];
      // Mata kaki berada di atas telapak menurut kemiringan kaki.
      v1.set(now[o], now[o + 1] + Math.cos(pitch) * ANKLE, now[o + 2] + Math.sin(pitch) * ANKLE);
      q1.copy(hips.quaternion).invert();
      v1.sub(hips.position).applyQuaternion(q1);
      v2.set(side * now[KN], 0.15, 1).applyQuaternion(q1);
      reach(thigh, shin, v1, v2, THIGH, SHIN, 1);
      const swing = Math.atan2(up.z, -up.y);
      front = Math.max(front, swing);
      back = Math.max(back, -swing);
      q2.copy(hips.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert();
      foot.quaternion.copy(q2).multiply(q1.setFromEuler(e1.set(pitch, side * 0.12, 0, "YXZ")));
    }

    // Di dalam mobil ponco ditahan supaya tidak menembus pintu.
    const spread = p.riding === "suv" ? 0.15 : 1.35;
    for (const side of [1, -1] as const) {
      const arm = bones[side > 0 ? B.armL : B.armR];
      const o = side > 0 ? LH : RH;
      v1.set(now[o], now[o + 1], now[o + 2]);
      v2.set(side * (0.2 + now[side > 0 ? LE : RE]), -0.6, -0.55);
      reach(arm, bones[side > 0 ? B.foreL : B.foreR], v1, v2, UPPER, FORE, -1);
      // Sisi ponco ikut terangkat bersama lengan atas, tetapi tidak sampai terbalik.
      q1.setFromUnitVectors(DOWN, up);
      const angle = 2 * Math.acos(Math.min(1, Math.abs(q1.w)));
      bones[side > 0 ? B.capeL : B.capeR].quaternion.identity().slerp(q1, angle > 0.01 ? Math.min(0.85, spread / angle) : 0);
      if (side < 0 && this.held.visible) {
        // Genggaman tangan kanan dalam ruang akar.
        v1.copy(arm.position).addScaledVector(up, UPPER).addScaledVector(lo, FORE + 0.065);
        v1.applyQuaternion(chest.quaternion).add(chest.position).applyQuaternion(hips.quaternion).add(hips.position);
        this.held.position.copy(v1);
        this.held.quaternion.setFromUnitVectors(UP, v2.set(now[TD], now[TD + 1], now[TD + 2]).normalize());
      }
    }
    const lean = Math.max(0, now[CP]);
    bones[B.capeF].quaternion.setFromAxisAngle(v1.set(1, 0, 0), -THREE.MathUtils.clamp(front * 0.92 + lean - 0.12, 0, 1.75));
    const blow = p.wind * 0.22 + Math.min(4, Math.abs(p.speed)) * 0.09;
    bones[B.capeB].quaternion.setFromAxisAngle(v1, THREE.MathUtils.clamp(back * 0.75 + blow + (p.riding ? 0.55 : 0) + (p.anim === "keringkan" ? 0.5 : 0), 0, 1.3));
  }

  /** Bahan, wajah, dan barang yang dipegang. */
  private dress(p: AvatarPose, dt: number, t: number): void {
    const { uniforms } = this.plastic;
    uniforms.uTime.value = t;
    uniforms.uWind.value = Math.min(1, p.wind + Math.abs(p.speed) * 0.06);
    if (p.ghost !== this.ghost) {
      this.ghost = p.ghost;
      this.body.material = p.ghost === 2 ? this.flat : p.ghost === 1 ? faded : solid;
      this.lines.material = p.ghost === 1 ? lineFaded : lineSolid;
      this.lines.visible = this.face.visible = p.ghost !== 2;
      this.face.material.opacity = p.ghost === 1 ? 0.6 : 1;
      uniforms.uAlpha.value = p.ghost === 1 ? 0.55 : 1;
      uniforms.uFlat.value = p.ghost === 2 ? 1 : 0;
    }
    this.blob.visible = p.ghost === 0 && p.depth < 0.06 && !p.riding;

    // Kedip tiap 2 sampai 5 detik, 0,12 detik lamanya.
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 2 + Math.abs(Math.sin(t * 12.9898)) * 3;
    const col = FACES.indexOf(p.expression);
    const row = (this.blink < 0 ? 1 : 0) + (p.talking && Math.sin(t * 17) + Math.sin(t * 11.3) > -0.2 ? 2 : 0);
    this.face.material.map!.offset.set(col * 0.25, 1 - (row + 1) * 0.25);

    const want: Held | "" =
      p.ghost === 2 || p.carry ? "" :
      p.anim === "keringkan" ? "lap" :
      p.anim === "tusuk" ? "tongkat" :
      p.anim === "duduk" ? (p.riding === "perahu" && p.driving ? "dayung" : "") :
      p.anim === "diam" || p.anim === "jalan" ? (p.light ? "senter" : p.tool) : "";
    if (want !== this.heldKind) {
      this.heldKind = want;
      this.held.visible = want !== "";
      if (want) this.held.geometry = this.heldLine.geometry = heldGeometry(want);
    }
    this.cone.visible = want === "senter" && p.light;

    const carry = p.ghost === 2 ? "" : p.carry;
    if (carry !== this.carry) {
      const old = this.carry && this.carried.get(this.carry);
      if (old) old.visible = false;
      this.carry = carry;
      if (carry) this.load(carry).visible = true;
    }
  }

  private load(kind: ItemKind): THREE.Object3D {
    return cached(this.carried, kind, () => {
      const item = kind === "warga" ? makePassenger(Math.round(this.seed)) : makeItem(kind, 0);
      if (kind === "kucing") item.position.set(0, -0.09, 0.235);
      else if (kind === "paket") item.position.set(0, -0.12, 0.33);
      else if (kind === "dispenser") { item.position.set(0, -0.42, -0.36); item.scale.setScalar(0.82); }
      else item.position.set(0, -0.02, -0.27);
      this.bones[B.chest].add(item);
      return item;
    });
  }

  /** Geometri dan bahan bersama tetap di cache untuk pemain berikutnya. */
  dispose(): void {
    this.root.removeFromParent();
    this.skeleton.dispose();
    this.plastic.material.dispose();
    this.flat.dispose();
    this.face.material.map?.dispose();
    this.face.material.dispose();
  }
}

export const makeAvatar: MakeAvatar = (color, helmet) => new Avatar(color, helmet);
