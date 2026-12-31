import * as THREE from "three";
import { COLORS, type VehicleType } from "../../shared/config.ts";
import type { AvatarPose, AvatarView, Expression, MakeAvatar } from "./tipe.ts";
import { personOf, type PersonData } from "./models.ts";
import { propMaterial, Shape } from "./props.ts";
import { surface } from "./bahan.ts";

/**
 * Tokoh pemain. Bentuknya dipahat di art/orang.ts dan dibaca dari orang.bin; di sini rangka, wajah, dan geraknya.
 * Satu tokoh paling banyak tiga draw call: badan, helm, lalu bayangan kaki atau dayung.
 */

type P3 = readonly [number, number, number];
type Side = 1 | -1;

// Tiga belas tulang pertama dipakai juga oleh warga.ts. Kiri tokoh = +x.
export const B = {
  hips: 0, chest: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, thighL: 7, shinL: 8, footL: 9, thighR: 10, shinR: 11, footR: 12,
  handL: 13, handR: 14, fingerL: 15, fingerR: 16, browL: 17, browR: 18, lidL: 19, lidR: 20, lowL: 21, lowR: 22, tail: 23
} as const;
export const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11, 4, 6, 13, 14, 2, 2, 2, 2, 2, 2, 2];

/** Letak akar tokoh dari titik nol kendaraan saat `act` "naik": x (kiri positif), y, z. */
export const SEAT: Record<VehicleType, P3> = { motor: [0, 0.78, -0.1], suv: [-0.4, 0.98, 0.3], gerobak: [0, 0, -1.86], perahu: [0, 0.46, -0.95] };
/** Titik kaki dari titik nol kendaraan saat `act` "dorong". Tangannya pas di buritan. */
export const PUSH: Record<VehicleType, P3> = { motor: [0, 0, -1.4], suv: [0, 0, -2.85], gerobak: [0, 0, -1.86], perahu: [0, 0, -2.3] };

// ---------- Rupa yang tidak ada di model ----------

type Id = (typeof COLORS)[number]["id"];
interface Gaya {
  iris: string;
  bibir: string;
  /** Lebar mulut, dan seberapa miring senyumnya. */
  mulut: number; miring: number;
  /** Bukaan kelopak saat biasa, radian. */
  buka: number;
}
const GAYA: Record<Id, Gaya> = {
  merah: { iris: "#3a2215", bibir: "#7d4136", mulut: 0.03, miring: 0.25, buka: 0.4 },
  kuning: { iris: "#3a2215", bibir: "#7d4136", mulut: 0.034, miring: 1, buka: 0.34 },
  biru: { iris: "#3a2215", bibir: "#7d4136", mulut: 0.03, miring: 0.2, buka: 0.36 },
  hijau: { iris: "#3a2215", bibir: "#7d4136", mulut: 0.034, miring: 0, buka: 0.42 },
  ungu: { iris: "#3a2215", bibir: "#7d4136", mulut: 0.028, miring: -0.7, buka: 0.26 },
  oranye: { iris: "#3a2215", bibir: "#7d4136", mulut: 0.032, miring: 0, buka: 0.32 }
};
const idOf = (hex: string): Id => (COLORS.find((c) => c.hex === hex.toLowerCase()) ?? COLORS[0]).id;

// ---------- Mulut ----------

const FACES: readonly Expression[] = ["biasa", "panik", "senang", "capek"];
const CELL = 256;
/** Lebar satu petak gambar di wajah, dalam ruang kepala. */
const SPAN = 0.27;
const mouths = new Map<Id, THREE.CanvasTexture>();

/** Mulut, rona, dan keringat. Kolom = ekspresi; baris atas diam, baris bawah bicara. */
function mouthAtlas(id: Id): THREE.CanvasTexture {
  const old = mouths.get(id);
  if (old) return old;
  const look = GAYA[id];
  const canvas = document.createElement("canvas");
  canvas.width = CELL * 4;
  canvas.height = CELL * 2;
  const g = canvas.getContext("2d")!;
  g.lineCap = g.lineJoin = "round";
  const m = CELL / SPAN;
  const X = (x: number): number => 128 + x * m;
  const Y = (y: number): number => 128 - y * m;
  const ink = "rgba(58,26,20,0.75)";
  const line = (w: number, color: string, draw: () => void): void => {
    g.lineWidth = w * m; g.strokeStyle = color; g.beginPath(); draw(); g.stroke();
  };
  /** Mulut terbuka: bibir atas melengkung `up`, rahang turun `drop`. */
  const open = (w: number, up: number, drop: number, skew: number, teeth: number, tongue: boolean): void => {
    const y = -0.082;
    const l = Y(y + up + skew * -0.006), r = Y(y + up + skew * 0.008);
    const shape = (): void => {
      g.beginPath();
      g.moveTo(X(-w), l);
      g.quadraticCurveTo(X(0), Y(y - up * 0.35), X(w), r);
      g.bezierCurveTo(X(w * 0.92), Y(y - drop * 1.15), X(-w * 0.92), Y(y - drop * 1.15), X(-w), l);
      g.closePath();
    };
    shape(); g.fillStyle = "#3d1512"; g.fill();
    g.save(); shape(); g.clip();
    if (tongue) { g.fillStyle = "#a8574e"; g.beginPath(); g.ellipse(X(0), Y(y - drop * 0.98), w * 0.6 * m, drop * 0.42 * m, 0, 0, Math.PI * 2); g.fill(); }
    if (teeth > 0) {
      g.fillStyle = "#ded6c8";
      g.beginPath(); g.moveTo(X(-w), l - 2); g.quadraticCurveTo(X(0), Y(y - up * 0.35) - 2, X(w), r - 2);
      g.lineTo(X(w), r + teeth * 0.7 * m); g.quadraticCurveTo(X(0), Y(y - up * 0.35 - teeth), X(-w), l + teeth * 0.7 * m); g.closePath(); g.fill();
    }
    g.restore();
    shape(); g.lineWidth = 0.0036 * m; g.strokeStyle = ink; g.stroke();
    // Lipatan di ujung bibir.
    line(0.0038, ink, () => { g.moveTo(X(-w - 0.003), l - 4); g.lineTo(X(-w), l + 1); g.moveTo(X(w + 0.003), r - 4); g.lineTo(X(w), r + 1); });
  };
  /** Mulut tertutup dengan sedikit bibir bawah. */
  const shut = (w: number, curve: number, skew: number): void => {
    const y = -0.084;
    const l = Y(y + curve - skew * 0.006), r = Y(y + curve + skew * 0.009);
    line(0.006, look.bibir + "7f", () => { g.moveTo(X(-w * 0.5), Y(y + curve * 0.2 - 0.003)); g.quadraticCurveTo(X(0), Y(y - curve * 0.3 - 0.004), X(w * 0.5), Y(y + curve * 0.2 - 0.003)); });
    line(0.0052, ink, () => { g.moveTo(X(-w), l); g.quadraticCurveTo(X(skew * -0.004), Y(y - curve * 0.9), X(w), r); });
  };
  FACES.forEach((face, col) => {
    for (const talk of [0, 1]) {
      g.save();
      g.translate(col * CELL, talk * CELL);
      g.beginPath(); g.rect(2, 2, CELL - 4, CELL - 4); g.clip();
      const w = look.mulut;
      if (face === "biasa") {
        if (talk) open(w * 0.78, 0.004, 0.022, look.miring * 0.6, 0.007, true);
        else if (look.miring > 0.8) open(w, 0.008, 0.013, look.miring, 0.011, false);
        else shut(w * 1.08, 0.009, look.miring);
      } else if (face === "senang") open(w * 1.22, 0.012, talk ? 0.036 : 0.026, look.miring * 0.5, 0.0125, true);
      else if (face === "panik") open(w * (talk ? 0.86 : 1.05), talk ? -0.004 : -0.012, talk ? 0.034 : 0.024, 0, 0.01, talk === 1);
      else if (talk) open(w * 0.7, -0.003, 0.018, 0, 0, true);
      else shut(w * 0.85, -0.005, 0.4);
      // Kumis mengikuti permukaan pipi dan tetap tersambung saat dilihat dari samping.
      if (id === "biru" || id === "oranye") {
        const tebal = id === "oranye";
        const lebar = tebal ? 0.045 : 0.039;
        for (const sisi of [-1, 1]) {
          g.beginPath();
          g.moveTo(X(0), Y(-0.061));
          g.quadraticCurveTo(X(sisi * 0.026), Y(-0.055), X(sisi * lebar), Y(-0.078));
          g.quadraticCurveTo(X(sisi * 0.024), Y(tebal ? -0.079 : -0.072), X(0), Y(-0.069));
          g.closePath();
          g.fillStyle = tebal ? "#aba49a" : "#251912";
          g.fill();
        }
      }
      if (face === "senang") for (const s of [-1, 1]) {
        g.fillStyle = "rgba(190,80,60,0.14)"; g.beginPath(); g.ellipse(X(s * 0.082), Y(-0.05), 0.024 * m, 0.013 * m, 0, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.premultiplyAlpha = true;
  t.anisotropy = 4;
  mouths.set(id, t);
  return t;
}

// ---------- Bahan ----------

interface Uniforms {
  uAtlas: { value: THREE.Texture };
  /** Petak mulut yang sedang dipakai. */
  uCell: { value: THREE.Vector2 };
  /** Pusat kepala dan skalanya. */
  uHead: { value: THREE.Vector4 };
  /** Pusat mata kiri dan jari-jari bola matanya. */
  uEye: { value: THREE.Vector4 };
  uIris: { value: THREE.Color };
  uBaju: { value: number };
  /** Arah lirik, lalu besar iris. */
  uLook: { value: THREE.Vector3 };
}

/** Mata dan mulut digambar di shader, jadi tidak menambah draw call. */
function skinMaterial(uniforms: Uniforms, faded: boolean): THREE.MeshLambertMaterial {
  const material = surface({ gloss: 0.06, transparent: faded, opacity: faded ? 0.5 : 1 });
  material.customProgramCacheKey = () => "tokoh";
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aKind;\nvarying float vKind;\nvarying vec3 vRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKind = aKind;\nvRest = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying float vKind;
        varying vec3 vRest;
        uniform sampler2D uAtlas;
        uniform vec2 uCell;
        uniform vec4 uHead;
        uniform vec4 uEye;
        uniform vec3 uIris;
        uniform float uBaju;
        uniform vec3 uLook;`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        float lit = 0.0;
        // Kerutan kain merapat di pinggang dan melengkung ke arah jahitan samping.
        float bawahLeher = uHead.y - vRest.y;
        // Jahitan mengikuti kain ketika bahu berputar, tanpa dua permukaan saling menembus.
        if (vKind > 2.5) {
          float depan = smoothstep(0.02, 0.055, vRest.z);
          float x = abs(vRest.x);
          if (uBaju == 1.0 || uBaju == 2.0) {
            float zip = 1.0 - smoothstep(0.003, 0.006, x);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.022, 0.028), zip * depan);
          }
          if (uBaju == 1.0 && x < 0.195) {
            float tali = abs(bawahLeher - 0.369 + 0.9 * vRest.x);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.024, 0.028, 0.038), 1.0 - smoothstep(0.018, 0.021, tali));
          }
          if (uBaju >= 3.0) {
            float tepi = mix(0.113, 0.18, smoothstep(0.16, 0.32, bawahLeher));
            float rompi = 1.0 - smoothstep(tepi - 0.004, tepi, x);
            float leher = max(0.009, 0.086 - 0.46 * (bawahLeher - 0.135));
            rompi *= mix(1.0, smoothstep(leher, leher + 0.003, x), depan);
            float pita = abs(abs(bawahLeher - 0.435) - 0.055);
            vec3 kaus = uBaju == 3.0 ? vec3(0.082,0.091,0.104) : vec3(0.152,0.144,0.097);
            vec3 kain = mix(vec3(0.72,0.73,0.67), diffuseColor.rgb, smoothstep(0.014,0.018,pita));
            diffuseColor.rgb = mix(kaus, kain, rompi);
          }
          if (uBaju == 2.0) {
            float pundak = bawahLeher - 0.31 + x * 0.22;
            diffuseColor.rgb = mix(vec3(0.025,0.035,0.053), diffuseColor.rgb, smoothstep(-0.002,0.002,pundak));
            diffuseColor.rgb += vec3(0.29,0.37,0.4) * (1.0 - smoothstep(0.003,0.006,abs(pundak)));
          }
        }
        if (vRest.z < -0.04 && bawahLeher > 0.18 && bawahLeher < 0.69 && vKind > 2.5) {
          float lipat = bawahLeher + 0.52 * vRest.x * vRest.x + 0.018 * sin(25.0 * vRest.x + 14.0 * bawahLeher);
          float garis = sin(lipat * 102.0 + sin(lipat * 67.0)) * 0.15 + sin(lipat * 185.0) * 0.06;
          float tepi = smoothstep(0.05, 0.19, abs(vRest.x));
          float kuat = smoothstep(0.18, 0.28, bawahLeher) * (1.0 - smoothstep(0.58, 0.69, bawahLeher));
          diffuseColor.rgb *= 1.0 + kuat * (garis - tepi * 0.22);
          lit += kuat * max(0.0, garis) * 0.7;
        }
        {
          // Mulut dibentangkan mengitari kepala supaya tidak melar di pipi.
          vec2 f = vec2(atan(vRest.x, max(vRest.z - uHead.z, 1e-3)) * 0.118, (vRest.y - uHead.y) / uHead.w) / ${SPAN.toFixed(3)} + 0.5;
          vec4 paint = texture2D(uAtlas, vec2((uCell.x + clamp(f.x, 0.01, 0.99)) * 0.25, 1.0 - (uCell.y + 1.0 - clamp(f.y, 0.01, 0.99)) * 0.5));
          if (vKind > 0.5 && vKind < 1.5 && vRest.z > uHead.z) diffuseColor.rgb = diffuseColor.rgb * (1.0 - paint.a) + paint.rgb;
        }
        if (vKind > 0.5 && vKind < 1.5) lit += 0.26;
        if (vKind > 1.5 && vKind < 2.5) {
          vec2 e = vec2(vRest.x - sign(vRest.x) * uEye.x, vRest.y - uEye.y) / uEye.w;
          vec2 q = e - uLook.xy - vec2(sign(vRest.x) * 0.075, 0.025);
          float r = length(q);
          float soft = fwidth(r) * 1.2 + 0.01;
          float size = 0.515 * uLook.z;
          vec3 iris = mix(uIris * 0.6, uIris * 1.5 + 0.01, 1.0 - smoothstep(-size, size * 0.2, q.y));
          iris = mix(iris, uIris * 0.22, smoothstep(size * 0.74, size * 0.96, r));
          iris = mix(vec3(0.012, 0.008, 0.016), iris, smoothstep(size * 0.46 - soft, size * 0.46 + soft, r));
          diffuseColor.rgb = mix(iris, vec3(0.63, 0.59, 0.54), smoothstep(size - soft, size + soft, r));
          // Bayangan kelopak atas.
          diffuseColor.rgb *= mix(vec3(0.66, 0.6, 0.72), vec3(1.0), 1.0 - smoothstep(0.12, 0.62, e.y));
          float spark = 0.8 * (1.0 - smoothstep(0.1 - soft, 0.1 + soft, length(q - vec2(-0.14, 0.18))));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), spark);
          lit = 0.04 + spark * 0.5;
        }`)
      .replace("#include <opaque_fragment>", "outgoingLight += diffuseColor.rgb * lit;\n#include <opaque_fragment>");
  };
  return material;
}

const blobMaterial = new THREE.MeshBasicMaterial({ color: "#0c0b0c", transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
let blobGeometry: THREE.BufferGeometry | null = null;

/** Dayung: sumbu +y = gagang, titik nol = genggaman bawah. */
let paddleGeometry: THREE.BufferGeometry | null = null;
function paddle(): THREE.BufferGeometry {
  if (paddleGeometry) return paddleGeometry;
  const s = new Shape();
  s.limb([0, -0.5, 0], [0, 0.6, 0], 0.017, 0.017, "#8d6b46", undefined, 8);
  s.limb([-0.055, 0.61, 0], [0.055, 0.61, 0], 0.019, 0.019, "#5b4330", undefined, 7);
  s.limb([0, -0.52, 0], [0, -0.82, 0], 0.07, 0.09, "#b98a35", undefined, 10, 0.2);
  return (paddleGeometry = s.geometry());
}

/** Helm setengah muka. Titik nol = pusat kepala, satuannya ruang kepala. */
let helmetGeometry: THREE.BufferGeometry | null = null;
function helmet(): THREE.BufferGeometry {
  if (helmetGeometry) return helmetGeometry;
  const s = new Shape();
  // Sudut bukaan hanya bergantung pada arah mendatar agar tepi helm tidak melipat ke wajah.
  const sisi = 48, baris = 24;
  const shell = new THREE.SphereGeometry(1, sisi, baris, 0, 2 * Math.PI, 0, 0.9 * Math.PI);
  const p = shell.getAttribute("position");
  const tepi: P3[] = [];
  for (let j = 0; j <= sisi; j++) {
    const t = 2 * Math.PI * j / sisi;
    const x = -Math.cos(t), z = Math.sin(t);
    const batas = Math.acos(lerp(-0.8, 0.245, smoothstep(z, 0.11, 0.8)));
    for (let i = 0; i <= baris; i++) {
      const a = batas * i / baris;
      const r = Math.sin(a);
      const titik: P3 = [x * r * 0.164, 0.044 + Math.cos(a) * 0.164, -0.014 + z * r * 0.18];
      p.setXYZ(i * (sisi + 1) + j, ...titik);
      if (i === baris) tepi.push(titik);
    }
  }
  shell.computeVertexNormals();
  s.add(shell, new THREE.Matrix4(), "#ffffff");
  for (let j = 0; j < sisi; j++) s.limb(tepi[j], tepi[j + 1], 0.009, 0.009, "#585a60", undefined, 8);
  s.ball([0, 0.089, 0.141], [0.102, 0.009, 0.059], "#c4c7d1", undefined, 32, 8);
  for (const x of [-1, 1]) {
    s.ball([x * 0.159, 0.028, 0.02], [0.007, 0.019, 0.019], "#969ca3");
    s.limb([x * 0.148, -0.014, 0.034], [x * 0.064, -0.146, 0.05], 0.009, 0.008, "#414247");
    s.limb([x * 0.064, -0.146, 0.05], [0, -0.153, 0.052], 0.008, 0.008, "#414247");
  }
  s.box([0, 0.045, -0.192], [0.092, 0.014, 0.01], "#e0e0e0");
  return (helmetGeometry = s.geometry());
}

// ---------- Gerak ----------

// Saluran pose. Sasaran pergelangan di ruang dada, telapak kaki di ruang akar.
const HX = 0, HY = 1, HZ = 2, HP = 3, HW = 4, HR = 5, CP = 6, CW = 7, CR = 8, NP = 9, NW = 10, NR = 11;
const LF = 12, RF = 15, LFP = 18, RFP = 19, KN = 20;
/** Tiap tangan: letak (3), siku keluar, arah jari (3), arah telapak (3), kuatnya arah itu, genggaman. */
const LH = 21, RH = 33, OUT = 3, AIM = 4, PALM = 7, HOLD = 10, CURL = 11;
/** Kelopak atas dan bawah, alis naik, alis berkerut, lirik x dan y, besar iris. */
const EYE = 45, COUNT = 52;

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), dir = new THREE.Vector3(), perp = new THREE.Vector3(), up = new THREE.Vector3(), lo = new THREE.Vector3();
const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), basis = new THREE.Matrix4();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), NONE = new THREE.Quaternion();
const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** IK dua tulang. `up` dan `lo` berisi arah tulang atas dan bawah setelahnya. sign +1 = lutut, −1 = siku. */
export function reach(upper: THREE.Bone, lower: THREE.Bone, target: THREE.Vector3, pole: THREE.Vector3, l1: number, l2: number, sign: Side): void {
  dir.copy(target).sub(upper.position);
  const d = clamp(dir.length(), 0.1, l1 + l2 - 0.003);
  dir.normalize();
  perp.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  up.copy(dir).multiplyScalar(cosA).addScaledVector(perp, sinA);
  lo.copy(dir).multiplyScalar(d).addScaledVector(up, -l1).divideScalar(l2);
  by.copy(up).negate();
  bz.copy(perp).multiplyScalar(cosA).addScaledVector(dir, -sinA).multiplyScalar(sign);
  bx.crossVectors(by, bz);
  upper.quaternion.setFromRotationMatrix(basis.makeBasis(bx, by, bz));
  const half = (Math.acos(clamp(up.dot(lo), -1, 1)) / 2) * sign;
  lower.quaternion.set(Math.sin(half), 0, 0, Math.cos(half));
}

/** Ukuran tubuh satu tokoh, dibaca dari letak sendinya. */
interface Size { hip: number; chest: number; neck: number; shoulder: [number, number]; upper: number; fore: number; legX: number; thigh: number; shin: number; ankle: number; hand: number }
function sizeOf(d: PersonData): Size {
  const s = d.sendi;
  const far = (a: number, b: number): number => Math.hypot(s[a][0] - s[b][0], s[a][1] - s[b][1], s[a][2] - s[b][2]);
  return {
    hip: s[B.hips][1], chest: s[B.chest][1] - s[B.hips][1], neck: s[B.head][1] - s[B.chest][1], shoulder: [s[B.armL][0], s[B.armL][1] - s[B.chest][1]],
    upper: far(B.armL, B.foreL), fore: far(B.foreL, B.handL), legX: s[B.thighL][0], thigh: far(B.thighL, B.shinL), shin: far(B.shinL, B.footL), ankle: s[B.footL][1], hand: d.tangan
  };
}
/** Putaran tulang pada bentuk aslinya: lengan dan tungkai terbuka. */
function restTurn(d: PersonData, i: number): number {
  if (i === B.armL || i === B.foreL || i === B.handL || i === B.fingerL) return d.buka;
  if (i === B.armR || i === B.foreR || i === B.handR || i === B.fingerR) return -d.buka;
  if (i === B.thighL || i === B.shinL) return d.jejak;
  return i === B.thighR || i === B.shinR ? -d.jejak : 0;
}

class Avatar implements AvatarView {
  readonly root = new THREE.Group();
  private readonly id: Id;
  private readonly size: Size;
  private readonly bones: THREE.Bone[] = [];
  private readonly rest: THREE.Vector3[] = [];
  private readonly skeleton: THREE.Skeleton;
  private readonly body: THREE.SkinnedMesh;
  private readonly uniforms: Uniforms;
  private readonly skin: THREE.MeshLambertMaterial;
  private faded: THREE.MeshLambertMaterial | null = null;
  private readonly flat: THREE.MeshBasicMaterial;
  private readonly held: THREE.Mesh;
  private readonly helm: THREE.Mesh;
  private readonly shell: THREE.MeshLambertMaterial;
  private readonly blob: THREE.Mesh;
  private readonly now = new Float32Array(COUNT);
  private readonly aim = new Float32Array(COUNT);
  private readonly kept = new Float32Array(COUNT);
  private readonly seed: number;
  private phase = 0;
  private fresh = true;
  private blink = 1;
  private ghost: 0 | 1 | 2 = 0;
  /** Ayunan kuncir dan ujung kain: sudut dan lajunya, ke depan lalu ke samping. */
  private readonly swing = [0, 0, 0, 0];

  constructor(color: string) {
    this.id = idOf(color);
    this.seed = COLORS.findIndex((c) => c.id === this.id) * 1.7;
    const { geometry, data } = personOf(this.id);
    this.size = sizeOf(data);
    const inverse = data.sendi.map((at, i) => {
      const b = new THREE.Bone();
      const p = PARENT[i];
      b.position.set(...at);
      if (p >= 0) b.position.sub(v1.set(...data.sendi[p])).applyAxisAngle(bz.set(0, 0, 1), -restTurn(data, p));
      this.bones.push(b);
      this.rest.push(b.position.clone());
      (p >= 0 ? this.bones[p] : this.root).add(b);
      return new THREE.Matrix4().makeRotationZ(restTurn(data, i)).setPosition(...at).invert();
    });
    this.skeleton = new THREE.Skeleton(this.bones, inverse);
    this.uniforms = {
      uAtlas: { value: mouthAtlas(this.id) }, uCell: { value: new THREE.Vector2() },
      uHead: { value: new THREE.Vector4(...data.pusat, data.kepala) }, uEye: { value: new THREE.Vector4(...data.mata, data.bola) },
      uBaju: { value: this.id === "merah" ? 1 : this.id === "biru" ? 2 : this.id === "kuning" ? 3 : this.id === "oranye" ? 4 : 0 },
      uIris: { value: new THREE.Color(GAYA[this.id].iris) }, uLook: { value: new THREE.Vector3(0, 0, 1) }
    };
    this.skin = skinMaterial(this.uniforms, false);
    this.flat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color("#5a5c62"), 0.55) });
    this.body = this.skinned(geometry, this.skin);

    this.shell = surface({ gloss: 0.55, color: new THREE.Color(color).lerp(new THREE.Color("#202126"), 0.12) });
    this.helm = new THREE.Mesh(helmet(), this.shell);
    this.helm.name = "helm";
    this.helm.position.set(...data.pusat).sub(v1.set(...data.sendi[B.head]));
    this.helm.scale.setScalar(data.kepala);
    this.helm.visible = false;
    this.bones[B.head].add(this.helm);
    this.held = new THREE.Mesh(paddle(), propMaterial);
    this.held.visible = false;
    blobGeometry ??= new THREE.CircleGeometry(0.34, 20).rotateX(-Math.PI / 2);
    this.blob = new THREE.Mesh(blobGeometry, blobMaterial);
    this.blob.position.y = 0.015;
    this.root.add(this.held, this.blob);
  }

  private skinned(g: THREE.BufferGeometry, m: THREE.Material): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.bind(this.skeleton, new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.8);
    this.root.add(mesh);
    return mesh;
  }

  update(p: AvatarPose, dt: number, time: number): void {
    const t = time + this.seed;
    this.pose(p, dt, t);
    this.mood(p, t);
    const { now, aim } = this;
    // Langkah mengikuti lebih rapat supaya ayunannya tidak menciut.
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * (p.act === "dorong" || (p.act === "naik" && p.riding === "gerobak") ? 24 : 13));
    this.fresh = false;
    for (let i = 0; i < COUNT; i++) now[i] += (aim[i] - now[i]) * k;
    this.solve();
    this.face(p, dt, t);
    this.sway(p, dt, t);
    this.dress(p);
  }

  // ---------- Sasaran pose ----------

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
  private foot(side: Side, x: number, y: number, z: number, pitch = 0): void {
    const o = side > 0 ? LF : RF;
    this.aim[o] = x * side; this.aim[o + 1] = y; this.aim[o + 2] = z;
    this.aim[side > 0 ? LFP : RFP] = pitch;
  }
  /** Ruang akar ke ruang dada, memakai sasaran pinggul dan dada. */
  private inChest(v: THREE.Vector3): THREE.Vector3 {
    const a = this.aim;
    v.set(v.x - a[HX], v.y - a[HY], v.z - a[HZ]).applyQuaternion(q1.setFromEuler(e1.set(a[HP], a[HW], a[HR], "YXZ")).invert());
    v.y -= this.size.chest;
    return v.applyQuaternion(q1.setFromEuler(e1.set(a[CP], a[CW], a[CR], "YXZ")).invert());
  }
  /** Tangan bebas di ruang dada, dihitung dari bahu dalam satuan panjang lengan. x positif = menjauh dari badan. */
  private hand(side: Side, x: number, y: number, z: number, out = 0.3, curl = 0.25): void {
    const o = side > 0 ? LH : RH;
    const { shoulder: [sx, sy], upper, fore } = this.size;
    const l = upper + fore;
    const a = this.aim;
    a[o] = side * (sx + x * l); a[o + 1] = sy + y * l; a[o + 2] = z * l;
    a[o + OUT] = out; a[o + HOLD] = 0; a[o + CURL] = curl;
  }
  /** Tangan di titik `at` ruang akar. `f` = arah jari, `n` = arah telapak; x keduanya ditulis untuk tangan kiri. */
  private grab(side: Side, at: P3, f: P3, n: P3, curl = 1, out = 0.5, hold = 1): void {
    const o = side > 0 ? LH : RH;
    const { hand } = this.size;
    const a = this.aim;
    v1.set(at[0], at[1], at[2]);
    v1.x -= side * (f[0] * 0.066 + n[0] * 0.03) * hand;
    v1.y -= (f[1] * 0.066 + n[1] * 0.03) * hand;
    v1.z -= (f[2] * 0.066 + n[2] * 0.03) * hand;
    this.inChest(v1).toArray(a, o);
    a[o + OUT] = out;
    a[o + AIM] = f[0] * side; a[o + AIM + 1] = f[1]; a[o + AIM + 2] = f[2];
    a[o + PALM] = n[0] * side; a[o + PALM + 1] = n[1]; a[o + PALM + 2] = n[2];
    a[o + HOLD] = hold; a[o + CURL] = curl;
  }
  /** Menjalankan pose lain, lalu mencampurnya sebanyak `k` ke pose yang sudah ada. */
  private blend(k: number, pose: () => void): void {
    if (k <= 0) return;
    this.kept.set(this.aim);
    pose();
    for (let i = 0; i < COUNT; i++) this.aim[i] = lerp(this.kept[i], this.aim[i], k);
  }

  private pose(p: AvatarPose, dt: number, t: number): void {
    const { size, aim } = this;
    aim[KN] = 0.12;
    if (p.act === "naik") this.ride(p, dt, t);
    else if (p.act === "dorong") this.push(p, dt, t);
    else {
      const tall = size.ankle + 0.02 + (size.thigh + size.shin) * 0.985;
      const breath = Math.sin(t * 2);
      this.hips(0, tall + breath * 0.003, 0);
      this.chest(0.02 + breath * 0.012);
      this.head(-0.02 - breath * 0.01, Math.sin(t * 0.37) * 0.16);
      this.foot(1, size.legX + 0.045, 0, 0.03);
      this.foot(-1, size.legX + 0.045, 0, 0.0);
      for (const s of [1, -1] as const) this.hand(s, 0.14, -0.96, 0.08);
      if (p.potret) {
        this.chest(0, -0.08);
        this.head(p.expression === "capek" ? 0.1 : -0.015, 0.15, 0.025);
      } else if (p.act === "senang") this.cheer(t, tall);
      else if (p.act === "sedih") {
        this.hips(0, tall - 0.035, -0.01, 0.03);
        this.chest(0.3 + breath * 0.02);
        this.head(0.36, Math.sin(t * 0.8) * 0.14);
        for (const s of [1, -1] as const) this.hand(s, 0.02, -0.93, 0.2, 0.1, 0.35);
      } else {
        this.idle(t, tall, breath);
        if (p.expression === "capek") this.blend(0.9, () => {
          // Membungkuk, tangan bertumpu di lutut.
          this.hips(0, tall - 0.08, -0.1, 0.42);
          this.chest(0.42 + breath * 0.05);
          this.head(-0.42 + breath * 0.03);
          for (const s of [1, -1] as const) this.grab(s, [s * (size.legX + 0.05), size.ankle + size.shin + 0.1, 0.1], [0.1, -0.8, 0.5], [0, -0.5, -0.9], 0.5, 0.8);
        });
        // Air dalam: kedua tangan diangkat ke samping supaya seimbang.
        this.blend(smoothstep(p.depth, 0.45, 0.8), () => {
          for (const s of [1, -1] as const) this.hand(s, 0.55, -0.12 + Math.sin(t * 2.6 + s) * 0.1, 0.25, 0.9, 0.1);
        });
        const k = 1 - p.flair / 1.2;
        if (p.flair > 0) this.blend(smoothstep(k, 0, 0.14) * (1 - smoothstep(k, 0.82, 1)), () => this.flourish(k, t, tall));
      }
    }
    if (p.wave > 0) {
      // Tangan kiri, karena tangan kanan memegang gas atau dayung.
      const s = Math.sin(t * 11) * 0.22;
      this.blend(Math.min(1, p.wave * 4), () => {
        this.hand(1, 0.42 + s, 0.72 - Math.abs(s) * 0.2, 0.2, 0.9, 0);
        aim[CR] += 0.05;
      });
    }
  }

  /** Sikap khas tiap tokoh saat berdiri. */
  private idle(t: number, tall: number, breath: number): void {
    const { size, aim } = this;
    const { hip, legX } = size;
    const slow = Math.sin(t * 0.55);
    const waist = (s: Side, y: number, x: number, z = 0.02): void => this.grab(s, [s * x, y, z], [-0.75, -0.62, 0.2], [-0.35, 0, -1], 0.9, 1.7);
    if (this.id === "merah") {
      // Berat badan di kaki kiri, tangan kiri di pinggang.
      this.hips(0.035, tall - 0.012 + breath * 0.003, 0, 0, -0.12, 0.07);
      this.chest(-0.02 + breath * 0.012, 0.08, -0.1);
      this.head(-0.04, 0.1 + Math.sin(t * 0.37) * 0.14, 0.06);
      this.foot(1, legX + 0.03, 0, -0.01);
      this.foot(-1, legX + 0.1, 0, 0.09);
      waist(1, hip + 0.085, 0.18);
      this.hand(-1, 0.2, -0.93, 0.12 + slow * 0.03, 0.4, 0.45);
    } else if (this.id === "kuning") {
      // Santai miring, jempol kanan diacungkan rendah.
      this.hips(-0.04, tall - 0.012, 0, -0.04, 0.12, -0.07);
      this.chest(0.1 + breath * 0.014, -0.06, 0.1);
      this.head(-0.08, Math.sin(t * 0.37) * 0.2, -0.1);
      this.foot(1, legX + 0.12, 0, 0.1);
      this.foot(-1, legX + 0.02, 0, -0.01);
      waist(1, hip + 0.03, 0.155, 0.05);
      this.hand(-1, 0.24, -0.92, 0.14 + slow * 0.04, 0.5, 0.35);
    } else if (this.id === "biru") {
      // Mengepalkan tangan di depan dada.
      this.hips(slow * 0.02, tall - 0.008, 0, -0.05, 0, slow * 0.02);
      this.chest(-0.02 + breath * 0.016);
      this.foot(1, legX + 0.085, 0, 0.03);
      this.foot(-1, legX + 0.085, 0, 0.01);
      for (const s of [1, -1] as const) this.grab(s, [s * 0.088, hip + size.chest + size.shoulder[1] - 0.1 + breath * 0.004, 0.185], [-0.45, 0.85, 0.1], [0, 0.1, -1], 1, 1.1);
    } else if (this.id === "hijau") {
      this.hips(slow * 0.012, tall - 0.006, 0, -0.03, 0, slow * 0.03);
      this.chest(-0.03 + breath * 0.014, 0, -slow * 0.03);
      this.head(-0.04, Math.sin(t * 0.37) * 0.16, 0.05);
      this.foot(1, legX + 0.06, 0, 0.03);
      this.foot(-1, legX + 0.06, 0, 0.01);
      for (const s of [1, -1] as const) waist(s, hip + 0.09, 0.215);
    } else if (this.id === "ungu") {
      // Bungkuk santai, kepala mengangguk mengikuti irama.
      const beat = Math.abs(Math.sin(t * 2.6));
      this.hips(-0.03, tall - 0.02, 0, -0.08, 0.1, -0.05);
      this.chest(0.2 + breath * 0.01, -0.05, 0.06);
      this.head(-0.12 + beat * 0.09, 0.05 + slow * 0.12, 0.08);
      this.foot(1, legX + 0.1, 0, 0.12);
      this.foot(-1, legX + 0.03, 0, -0.02);
      this.hand(1, 0.1, -0.9, 0.22 + beat * 0.03, 0.6, 0.6);
      waist(-1, hip + 0.02, 0.15, 0.04);
    } else {
      // Tegap, tangan di belakang.
      this.hips(0, tall, 0, -0.03);
      this.chest(-0.05 + breath * 0.014);
      this.head(0.0, Math.sin(t * 0.37) * 0.24);
      this.foot(1, legX + 0.06, 0, 0.02);
      this.foot(-1, legX + 0.06, 0, 0.02);
      for (const s of [1, -1] as const) this.grab(s, [s * 0.05, hip + 0.05, -0.2], [-0.95, -0.3, 0], [0, 0, 1], 0.6, 1.2);
    }
    aim[KN] = 0.2;
  }

  /** Gaya singkat saat baru dipilih. `k` berjalan 0..1. */
  private flourish(k: number, t: number, tall: number): void {
    const { size } = this;
    const beat = Math.sin(k * Math.PI * 6);
    const hit = Math.sin(Math.min(1, k * 2.2) * Math.PI);
    if (this.id === "merah") {
      // Kepalan tangan kanan ke atas.
      this.chest(-0.12, 0.2, 0.08);
      this.head(-0.12, -0.1, -0.08);
      this.hand(-1, 0.42, 0.62 + hit * 0.12, 0.3, 1.2, 1);
    } else if (this.id === "kuning") {
      // "Terus, terus": kedua tangan mengayun ke belakang.
      this.head(-0.1, 0, beat * 0.08);
      for (const s of [1, -1] as const) this.hand(s, 0.32, 0.42 + beat * 0.2, 0.62 - beat * 0.18, 0.8, 0.05);
    } else if (this.id === "biru") {
      // Memuntir gas, badan maju sedikit.
      this.hips(0, tall - 0.05, 0.02, 0.05);
      this.chest(0.14 + hit * 0.06, 0, beat * 0.03);
      for (const s of [1, -1] as const) this.grab(s, [s * 0.27, size.hip + size.chest + 0.06, 0.36], [0, s < 0 ? -0.45 - beat * 0.45 : -0.4, 1], [0, -1, s < 0 ? -0.4 - beat * 0.4 : -0.35], 1, 1);
    } else if (this.id === "hijau") {
      // Melambai memanggil pembeli.
      this.head(-0.08, -0.12, 0.12);
      this.chest(-0.06, 0, 0.1);
      this.hand(-1, 0.45, 0.66, 0.25 + beat * 0.12, 0.9, 0.1 + Math.max(0, beat) * 0.6);
    } else if (this.id === "ungu") {
      // Gitar bayangan.
      this.chest(0.26, 0.12, -0.12);
      this.head(0.08 + beat * 0.2, 0.2, -0.06);
      this.grab(1, [0.4, size.hip + size.chest + 0.16, 0.26], [-0.2, 0.7, -0.6], [-0.8, 0, -0.6], 0.6 + beat * 0.3, 0.9);
      this.grab(-1, [-0.05, size.hip + 0.02 + beat * 0.09, 0.27], [-0.85, -0.4, 0.1], [0, 0, -1], 0.55, 0.9);
    } else {
      // Hormat.
      this.chest(-0.1);
      this.head(-0.05);
      this.grab(-1, [-0.13, size.hip + size.chest + size.neck + 0.24, 0.12], [-0.75, 0.62, 0.15], [0.2, -0.75, -0.3], 0, 1.4);
      this.hand(1, 0.06, -0.98, 0.02, 0.1, 0.2);
    }
    void t;
  }

  /** Layar hasil: melompat kecil dengan tangan ke atas. */
  private cheer(t: number, tall: number): void {
    const { size, aim } = this;
    const beat = Math.sin(t * 6);
    const hop = Math.max(0, beat);
    this.hips(0, tall - 0.05 + hop * 0.1 - Math.max(0, -beat) * 0.03, 0, -0.04, 0, Math.sin(t * 3) * 0.05);
    this.chest(-0.1, Math.sin(t * 3) * 0.12);
    this.head(-0.16, Math.sin(t * 3) * 0.1, Math.sin(t * 3) * 0.08);
    this.foot(1, size.legX + 0.06, hop * 0.07, 0.03, hop * 0.35);
    this.foot(-1, size.legX + 0.06, hop * 0.07, 0, hop * 0.35);
    for (const s of [1, -1] as const) this.hand(s, 0.45, 0.72 + hop * 0.12, 0.18, 0.9, this.id === "merah" || this.id === "ungu" ? 1 : 0.05);
    aim[KN] = 0.3;
  }

  /** Badan condong ke buritan, kaki melangkah. Air yang dalam memendekkan langkah dan mengangkat kaki lebih tinggi. */
  private push(p: AvatarPose, dt: number, t: number): void {
    const { size } = this;
    const speed = Math.abs(p.speed);
    const moving = speed > 0.12;
    const heave = moving ? 0 : Math.sin(t * 3.4) * 0.5 + 0.5;
    const wade = smoothstep(p.depth, 0.15, 0.7);
    const run = smoothstep(speed, 2, 4);
    const lean = 1 - run * 0.55;
    const low = size.hip * (0.86 + run * 0.06);
    const bob = moving ? Math.cos(this.phase * 2) * 0.014 : 0;
    this.hips(0, low - heave * 0.02 - bob, -0.16 * lean + heave * 0.05, 0.3 * lean, moving ? -Math.cos(this.phase) * 0.12 : 0, moving ? Math.sin(this.phase) * 0.05 + p.steer * 0.08 : 0);
    this.chest(0.44 * lean + 0.05, moving ? Math.cos(this.phase) * 0.08 : 0, p.steer * 0.08);
    this.head(-0.6 * lean + heave * 0.25, p.steer * -0.3, Math.sin(t * 5) * 0.02);
    if (moving) {
      const a = (0.19 + 0.075 * Math.min(speed, 5)) * (1 - wade * 0.3) * (size.hip / 0.85);
      this.phase = (this.phase + (dt * p.speed * Math.PI) / (2 * a)) % (Math.PI * 2);
      for (const side of [1, -1] as const) {
        const f = this.phase + (side > 0 ? 0 : Math.PI);
        const swing = Math.max(0, -Math.sin(f));
        const pitch = -0.3 * Math.cos(f) + swing * (0.25 + run * 0.5);
        this.foot(side, size.legX + 0.01, swing * (0.07 + wade * 0.13 + run * 0.1) + Math.max(0, pitch) * 0.08, Math.cos(f) * a - 0.3 * lean, pitch);
      }
    } else {
      this.foot(1, size.legX + 0.02, 0, -0.1);
      this.foot(-1, size.legX + 0.02, 0.04, -0.62, 0.6);
    }
    // Gerobak punya palang, yang lain didorong dengan telapak.
    const y = p.riding === "suv" ? 0.98 : p.riding === "perahu" ? 0.6 : p.riding === "gerobak" ? 0.94 : 0.86;
    const z = p.riding === "suv" ? 0.56 : p.riding === "motor" ? 0.47 : 0.44;
    for (const s of [1, -1] as const) {
      if (p.riding === "gerobak") this.grab(s, [s * 0.27, y, z], [0, -0.25, 1], [0, -1, -0.25], 1, 0.7);
      else this.grab(s, [s * (p.riding === "motor" ? 0.1 : 0.24), y, z], [0, 0.85, 0.4], [0, -0.35, 1], 0.05, 0.6);
    }
  }

  /** Titik nol = dudukan. Lutut menekuk dan badan mengeper saat roda di udara. */
  private ride(p: AvatarPose, dt: number, t: number): void {
    if (p.riding === "gerobak") return this.push(p, dt, t);
    const { size, aim } = this;
    const go = Math.min(1, Math.abs(p.speed) / 4);
    const bump = Math.sin(t * 9) * 0.004 * go;
    const breath = Math.sin(t * 2) * 0.012;
    const lift = Math.min(1, p.air / 0.5);
    aim[KN] = 0.35;
    if (p.riding === "motor") {
      const [tinggi, mundur] = p.seat ?? [0.865, -0.13];
      const [gripY, gripZ] = p.grip ?? [1.015, 0.33];
      const [, alas, asal] = SEAT.motor;
      this.hips(0, tinggi - alas + bump + lift * 0.13, mundur - asal - lift * 0.08, 0.06 + lift * 0.3, 0, p.steer * 0.2);
      this.chest(0.23 + go * 0.06 + breath + lift * 0.1, 0, p.steer * 0.1);
      this.head(-0.28 - go * 0.05 - lift * 0.2, p.speed === 0 ? 0.58 : p.steer * -0.35 + Math.sin(t * 0.4) * 0.08, p.steer * -0.12);
      const turn = p.steer * 0.3;
      for (const s of [1, -1] as const) {
        this.foot(s, 0.21, 0.30 - alas, (mundur < -0.2 ? -0.12 : 0) - asal, 0.08);
        // Setang berputar di poros 0,57 m di depan dudukan.
        const gx = s * 0.29, gz = gripZ - 0.47;
        this.grab(s, [gx * Math.cos(turn) - gz * Math.sin(turn), gripY - alas, 0.47 - asal + gx * Math.sin(turn) + gz * Math.cos(turn)], [0, -0.24, 1], [0, -1, -0.24], 1, 0.36);
      }
    } else if (p.riding === "suv") {
      this.hips(0, -0.35 + bump, -0.12, -0.24);
      this.chest(0.14 + breath, 0, p.steer * 0.08);
      this.head(0.06, p.steer * -0.3 + Math.sin(t * 0.4) * 0.18);
      for (const s of [1, -1] as const) {
        this.foot(s, 0.1, -0.55, 0.42, -0.4);
        this.grab(s, [s * 0.15, 0.14 + s * p.steer * 0.06, 0.26], [-0.5, 0.5, 0.7], [0, -0.7, 0.7], 1, 0.5);
      }
    } else {
      // Mendayung di sisi kanan: tangan atas mendorong, tangan bawah menarik.
      const c = t * (2.2 + go * 2);
      const pull = Math.cos(c);
      const out = Math.max(0, -Math.sin(c)) * 0.14;
      this.hips(0, 0.1 + bump + lift * 0.08, 0, -0.02, 0, p.steer * 0.1);
      this.chest(0.16 + pull * 0.16 + breath, 0.1 + pull * -0.24, p.steer * 0.08 - 0.05);
      this.head(-0.14 - pull * 0.08, p.steer * -0.35 - 0.1 + pull * 0.12);
      for (const s of [1, -1] as const) this.foot(s, 0.17, -0.27, 0.36 - (s > 0 ? 0 : 0.06), -0.15);
      this.grab(-1, [-0.42, 0.16 + out, 0.2 + pull * 0.22], [-0.3, -0.35, 1], [0.9, -0.3, 0.2], 1, 0.7);
      this.grab(1, [-0.13, 0.6 + out, 0.3 - pull * 0.07], [-0.9, -0.1, 0.5], [0, -1, 0], 1, 1);
    }
  }

  /** Mata, alis, dan lirikan menurut ekspresi. */
  private mood(p: AvatarPose, t: number): void {
    const a = this.aim;
    const lid = GAYA[this.id].buka;
    const set = (top: number, low: number, raise: number, knit: number, iris: number): void => {
      a[EYE] = top; a[EYE + 1] = low; a[EYE + 2] = raise; a[EYE + 3] = knit; a[EYE + 6] = iris;
    };
    if (p.expression === "panik") set(0.56, 0.39, 0.01, 0.135, 0.96);
    else if (p.expression === "senang") set(0.39, 0.19, 0.006, -0.05, 1.03);
    else if (p.expression === "capek") set(0.16, 0.29, 0.003, 0.11, 1);
    else set(lid + 0.055, 0.31, 0, 0.065, 1);
    // Lirikan melompat dari satu titik ke titik lain, tidak meluncur.
    const look = Math.floor(t * 0.7);
    const wander = p.potret ? 0 : p.act === "naik" || p.act === "dorong" ? 0.3 : 1;
    a[EYE + 4] = clamp((Math.sin(look * 12.9) * 0.12) * wander - p.steer * 0.26, -0.3, 0.3);
    a[EYE + 5] = Math.sin(look * 7.7) * 0.05 * wander - (p.act === "sedih" ? 0.22 : 0);
  }

  // ---------- Dari sasaran ke tulang ----------

  private solve(): void {
    const { now, bones, size } = this;
    const hips = bones[B.hips];
    const chest = bones[B.chest];
    hips.position.set(now[HX], now[HY], now[HZ]);
    hips.quaternion.setFromEuler(e1.set(now[HP], now[HW], now[HR], "YXZ"));
    chest.quaternion.setFromEuler(e1.set(now[CP], now[CW], now[CR], "YXZ"));
    bones[B.head].quaternion.setFromEuler(e1.set(now[NP], now[NW], now[NR], "YXZ"));
    for (const side of [1, -1] as const) {
      const [thigh, shin, foot] = side > 0 ? [bones[B.thighL], bones[B.shinL], bones[B.footL]] : [bones[B.thighR], bones[B.shinR], bones[B.footR]];
      const o = side > 0 ? LF : RF;
      const pitch = now[side > 0 ? LFP : RFP];
      // Mata kaki berada di atas telapak menurut kemiringan kaki.
      v1.set(now[o], now[o + 1] + Math.cos(pitch) * size.ankle, now[o + 2] + Math.sin(pitch) * size.ankle);
      q1.copy(hips.quaternion).invert();
      v1.sub(hips.position).applyQuaternion(q1);
      v2.set(side * now[KN], 0.15, 1).applyQuaternion(q1);
      reach(thigh, shin, v1, v2, size.thigh, size.shin, 1);
      q2.copy(hips.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert();
      foot.quaternion.copy(q2).multiply(q1.setFromEuler(e1.set(pitch, side * (0.14 + now[KN] * 0.4), 0, "YXZ")));
    }
    for (const side of [1, -1] as const) {
      const [arm, fore, hand, finger] = side > 0 ? [bones[B.armL], bones[B.foreL], bones[B.handL], bones[B.fingerL]] : [bones[B.armR], bones[B.foreR], bones[B.handR], bones[B.fingerR]];
      const o = side > 0 ? LH : RH;
      v1.fromArray(now, o);
      v2.set(side * (0.2 + now[o + OUT]), -0.6, -0.55);
      reach(arm, fore, v1, v2, size.upper, size.fore, -1);
      hand.quaternion.identity();
      const hold = now[o + HOLD];
      if (hold > 0.01) {
        // Sumbu tangan: jari ke −y, telapak kiri ke −x, ibu jari ke +z.
        by.fromArray(now, o + AIM).negate().normalize();
        bx.fromArray(now, o + PALM).multiplyScalar(-side);
        bx.addScaledVector(by, -bx.dot(by)).normalize();
        bz.crossVectors(bx, by);
        q1.setFromRotationMatrix(basis.makeBasis(bx, by, bz));
        q2.copy(hips.quaternion).multiply(chest.quaternion).multiply(arm.quaternion).multiply(fore.quaternion).invert();
        hand.quaternion.copy(NONE).slerp(q2.multiply(q1), Math.min(1, hold));
      }
      finger.rotation.z = -side * now[o + CURL] * 1.45;
    }
  }

  private face(p: AvatarPose, dt: number, t: number): void {
    const { now, bones, uniforms } = this;
    // Kedip tiap 2 sampai 5 detik, 0,14 detik lamanya.
    this.blink -= dt;
    if (this.blink < -0.14) this.blink = 2 + Math.abs(Math.sin(t * 12.9898)) * 3;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.14) * Math.PI) : 0;
    const top = lerp(now[EYE], -0.32, Math.min(1, shut * 1.5));
    const low = lerp(now[EYE + 1], 0.24, shut);
    bones[B.lidL].rotation.x = bones[B.lidR].rotation.x = -top;
    bones[B.lowL].rotation.x = bones[B.lowR].rotation.x = low;
    for (const [i, side] of [[B.browL, 1], [B.browR, -1]] as const) {
      const rest = this.rest[i];
      // Satu alis sedikit lebih tinggi supaya wajahnya tidak kaku.
      const raise = now[EYE + 2] + (p.expression === "biasa" && side < 0 ? 0.002 : 0) - shut * 0.003;
      bones[i].position.set(rest.x, rest.y + raise, rest.z - raise * 0.3);
      bones[i].rotation.z = -side * now[EYE + 3];
    }
    uniforms.uLook.value.set(now[EYE + 4], now[EYE + 5], now[EYE + 6]);
    uniforms.uCell.value.set(FACES.indexOf(p.expression), p.talking && Math.sin(t * 17) + Math.sin(t * 11.3) > -0.2 ? 1 : 0);
  }

  /** Kuncir, handuk, dan peluit mengayun seperti bandul yang ditarik laju, angin, dan hentakan. */
  private sway(p: AvatarPose, dt: number, t: number): void {
    const s = this.swing;
    const { now } = this;
    const step = Math.min(dt, 0.05);
    const wind = p.wind * (0.25 + Math.sin(t * 5.3) * 0.12 + Math.sin(t * 8.1) * 0.08);
    const lean = now[HP] + now[CP] + now[NP];
    const back = -wind - Math.min(1, Math.abs(p.speed) * 0.09) - lean * 0.5 + Math.sin(this.phase * 2) * 0.1 - p.air * 0.6;
    const side = Math.sin(t * 2.3) * 0.05 + p.steer * 0.35 + Math.sin(this.phase) * 0.12;
    s[1] += ((back - s[0]) * 60 - s[1] * 7) * step;
    s[3] += ((side - s[2]) * 60 - s[3] * 7) * step;
    s[0] = clamp(s[0] + s[1] * step, -1.2, 0.8);
    s[2] = clamp(s[2] + s[3] * step, -0.8, 0.8);
    this.bones[B.tail].rotation.set(-s[0] * 0.6, 0, s[2] * 0.7);
  }

  /** Genggaman satu tangan dalam ruang akar. */
  private grip(side: Side, out: THREE.Vector3): THREE.Vector3 {
    const { bones, size } = this;
    const [arm, fore, hand] = side > 0 ? [bones[B.armL], bones[B.foreL], bones[B.handL]] : [bones[B.armR], bones[B.foreR], bones[B.handR]];
    out.set(-side * 0.03, -0.066, 0).multiplyScalar(size.hand);
    for (const b of [hand, fore, arm, bones[B.chest], bones[B.hips]]) out.applyQuaternion(b.quaternion).add(b.position);
    return out;
  }

  /** Bahan, helm, dayung, dan bayangan kaki. */
  private dress(p: AvatarPose): void {
    if (p.ghost !== this.ghost) {
      this.ghost = p.ghost;
      if (p.ghost === 1) this.faded ??= skinMaterial(this.uniforms, true);
      this.body.material = p.ghost === 2 ? this.flat : p.ghost === 1 ? this.faded! : this.skin;
    }
    this.helm.visible = p.riding === "motor" && (p.act === "naik" || p.act === "dorong") && p.ghost !== 2;
    this.held.visible = p.act === "naik" && p.riding === "perahu" && p.ghost !== 2;
    if (this.held.visible) {
      this.grip(-1, this.held.position);
      this.held.quaternion.setFromUnitVectors(UP, this.grip(1, v2).sub(this.held.position).normalize());
    }
    this.blob.visible = p.ghost === 0 && p.depth < 0.06 && (p.act !== "naik" || p.riding === "gerobak");
  }

  /** Geometri dan gambar mulut tetap di cache untuk pemain berikutnya. */
  dispose(): void {
    this.root.removeFromParent();
    this.skeleton.dispose();
    this.skin.dispose();
    this.faded?.dispose();
    this.flat.dispose();
    this.shell.dispose();
  }
}

export const makeAvatar: MakeAvatar = (color) => new Avatar(color);
