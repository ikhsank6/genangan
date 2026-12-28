import * as THREE from "three";
import { mulberry } from "./builder.ts";

/**
 * Bahan semua benda. Satu shader murah: cahaya Lambert, satu tekstur derau untuk noda dan butiran,
 * bekas air di bagian bawah, dan pantulan langit tiruan untuk cat, kaca, dan permukaan basah.
 */

const SIZE = 256;

/** Derau halus yang menyambung di keempat tepi. */
function noise(rng: () => number, cells: number, octaves: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  let sum = 0;
  for (let o = 0, n = cells, amp = 1; o < octaves; o++, n *= 2, amp *= 0.55) {
    const grid = Float32Array.from({ length: n * n }, rng);
    sum += amp;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const u = (x / SIZE) * n, v = (y / SIZE) * n;
      const i = Math.floor(u), j = Math.floor(v);
      const f = (u - i) ** 2 * (3 - 2 * (u - i)), g = (v - j) ** 2 * (3 - 2 * (v - j));
      const at = (a: number, b: number): number => grid[(b % n) * n + (a % n)];
      out[y * SIZE + x] += amp * ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g);
    }
  }
  return out.map((v) => v / sum);
}

/** R = butiran, G = noda lebar, B = paving blok, A = rumput. Dipakai bersama lewat `detailMap`. */
function detail(): THREE.DataTexture {
  const rng = mulberry(23);
  const wide = noise(rng, 4, 5), fine = noise(rng, 64, 2), blade = noise(rng, 32, 3);
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = y * SIZE + x;
    const grain = 0.5 + (fine[i] - 0.5) * 0.7 + (rng() - 0.5) * 0.55;
    // Batu bata selang-seling, 8 baris per ubin.
    const row = Math.floor(y / 32);
    const px = (x + (row % 2) * 32) % 64, py = y % 32;
    const gap = Math.min(px, 63 - px, py, 31 - py);
    const block = 0.72 + 0.2 * (((Math.floor((x + (row % 2) * 32) / 64) % 4) * 37 + row * 61) % 11) / 11;
    const pave = gap < 2 ? 0.3 : block + (grain - 0.5) * 0.25;
    data.set([grain, (wide[i] - 0.5) * 1.7 + 0.5, pave, blade[i] * 0.8 + rng() * 0.3].map((v) => Math.max(0, Math.min(255, Math.round(v * 255)))), i * 4);
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
export const detailMap = { value: detail() };

/** Warna langit untuk pantulan. Diisi World setiap suasana berubah. */
export const skyLight = { uTop: { value: new THREE.Color("#5d6377") }, uHorizon: { value: new THREE.Color("#d8a68c") }, uGround: { value: new THREE.Color("#3a3634") } };
export const wetUniform = { value: 0.12 };
/** Pekatnya bayangan daun di jalan, 0 sesudah matahari turun. */
export const shadeUniform = { value: 0 };

/** Pantulan langit tiruan: tanah gelap, garis cakrawala terang, lalu langit. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uTop, uHorizon, uGround;
vec3 skyAt(vec3 r) {
  vec3 c = mix(uHorizon, uTop, smoothstep(0.02, 0.55, r.y));
  return mix(uGround, c, smoothstep(-0.06, 0.05, r.y));
}`;

export interface SurfaceOptions extends THREE.MeshLambertMaterialParameters {
  /** Noda dan butiran menempel di dunia, jadi hanya untuk benda diam. */
  grime?: boolean;
  /** Kilap untuk seluruh benda, ditambahkan ke `aGloss` tiap titik. */
  gloss?: number;
  /** Permukaan jalan: jenis lapisan dan marka dibaca dari atribut `aRoad`. */
  road?: boolean;
}

export function surface({ grime = false, gloss = 0, road = false, ...o }: SurfaceOptions = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  m.defines = { ...(grime ? { GRIME: 1 } : {}), ...(road ? { ROAD: 1 } : {}) };
  m.customProgramCacheKey = () => `bahan${Number(grime)}${Number(road)}`;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, skyLight, { uDetail: detailMap, uWetLine: wetUniform, uShade: shadeUniform, uGloss: { value: gloss } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", /* glsl */ `#include <common>
        attribute float aGloss;
        varying float vGloss;
        varying vec3 vAt, vUpright;
        #ifdef ROAD
          attribute vec4 aRoad;
          varying vec4 vRoad;
        #endif`)
      .replace("#include <project_vertex>", /* glsl */ `#include <project_vertex>
        vGloss = aGloss;
        #ifdef ROAD
          vRoad = aRoad;
        #endif
        #ifdef USE_INSTANCING
          vAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          vUpright = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;
        #else
          vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vUpright = mat3(modelMatrix) * objectNormal;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        ${SKY_GLSL}
        varying float vGloss;
        varying vec3 vAt, vUpright;
        uniform sampler2D uDetail;
        uniform float uWetLine, uGloss, uShade;
        #ifdef ROAD
          varying vec4 vRoad;
        #endif`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        vec3 upright = normalize(vUpright);
        float shine = clamp(vGloss + uGloss, 0.0, 1.0);
        float damp = 0.0;
        #ifdef GRIME
        {
          float flat_ = step(0.75, abs(upright.y));
          vec2 along = abs(upright.x) > abs(upright.z) ? vAt.zy : vAt.xy;
          vec2 q = mix(along, vAt.xz, flat_);
          float wide = texture2D(uDetail, q * 0.11).g;
          /* Air hujan meninggalkan lajur tegak di dinding, paling pekat di dekat puncaknya. */
          float streak = texture2D(uDetail, vec2(along.x * 0.55, along.y * 0.035)).g;
          float grain = texture2D(uDetail, q * 0.9).r;
          float dirt = mix(smoothstep(0.5, 1.0, streak) * 0.42, 0.0, flat_) + smoothstep(0.52, 0.95, wide) * 0.24;
          float k = 1.0 - shine;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.40, 0.37), dirt * k);
          diffuseColor.rgb *= 1.0 + (grain - 0.5) * 0.22 * k;
          /* Genting: baris melintang di bidang miring. */
          float tile = step(0.25, upright.y) * step(upright.y, 0.97) * k;
          float row = fract(vAt.y * 5.0);
          diffuseColor.rgb *= 1.0 - tile * 0.45 * smoothstep(0.75, 1.0, row);
        }
        #endif
        #ifdef ROAD
        {
          /* x = jenis: 0 aspal, 1 beton, 2 paving, 3 rumput, 4 kanstin, 5 lumpur. y = geser dari as, z = jarak ke tepi, w = posisi di rute. */
          vec4 near_ = texture2D(uDetail, vAt.xz * 0.7);
          vec4 far_ = texture2D(uDetail, vAt.xz * 0.045);
          float kind = floor(vRoad.x + 0.5);
          float tone = 1.0;
          if (kind < 0.5) {
            tone = (0.72 + 0.56 * near_.r) * mix(0.78, 1.16, far_.g);
            /* Tambalan aspal: petak yang lebih gelap dengan tepi tegas. */
            vec2 patch_ = floor(vec2(vRoad.w / 9.0, (vRoad.y + 20.0) / 2.6));
            float r = fract(sin(dot(patch_, vec2(41.3, 289.1))) * 43758.5453);
            tone *= 1.0 - 0.26 * step(0.86, r) * step(0.28, fract(vRoad.w / 9.0)) * step(0.12, fract((vRoad.y + 20.0) / 2.6));
            float worn = smoothstep(0.30, 0.55, texture2D(uDetail, vAt.xz * 0.4).g + near_.r * 0.25);
            /* Garis putus tiap lajur 3,4 m dari as, dan garis tepi. Garis yang masih kelihatan berarti airnya dangkal. */
            float lane = abs(abs(vRoad.y) - 3.4 * step(1.7, abs(vRoad.y)));
            float dash = step(lane, 0.085) * step(fract(vRoad.w / 8.0), 0.42) * step(1.6, vRoad.z);
            float side = step(abs(vRoad.z - 0.45), 0.07);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.85, 0.81), max(dash, side) * mix(0.55, 1.0, worn));
          }
          else if (kind < 1.5) tone = (0.84 + 0.3 * near_.r) * mix(0.72, 1.15, far_.g);
          else if (kind < 2.5) tone = texture2D(uDetail, vec2(vRoad.w, vRoad.y) * 0.42).b * mix(0.75, 1.2, far_.g);
          else if (kind < 3.5) tone = mix(0.45, 1.35, texture2D(uDetail, vAt.xz * 0.35).a) * mix(0.75, 1.2, far_.g);
          else if (kind < 4.5) tone = mix(0.55, 1.1, texture2D(uDetail, vAt.xz * 0.33 + vAt.y * 0.4).g) * (0.85 + 0.3 * near_.r);
          else tone = (0.8 + 0.4 * near_.r) * mix(0.7, 1.2, far_.g);
          diffuseColor.rgb *= tone;
          /* Bayangan daun di tepi jalan selama matahari masih tinggi. */
          float leafy = smoothstep(0.47, 0.60, texture2D(uDetail, vAt.xz * 0.075 + 0.31).g + (texture2D(uDetail, vAt.xz * 0.33).g - 0.5) * 0.45);
          diffuseColor.rgb *= 1.0 - leafy * uShade * smoothstep(5.0, 0.5, vRoad.z > 8.5 ? 0.0 : vRoad.z);
          damp = (kind < 0.5 ? 1.0 : kind < 2.5 ? 0.7 : 0.1) * smoothstep(0.35, 0.75, far_.g + (texture2D(uDetail, vAt.xz * 0.16).g - 0.5) * 0.5);
        }
        #endif
        /* Cat asli jarang sejenuh warna palet, apalagi basah dan berdebu. */
        float peak = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float dye = (peak - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / max(peak, 1e-3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), smoothstep(0.62, 1.0, dye) * 0.16);
        diffuseColor.rgb *= mix(vec3(0.50, 0.44, 0.38), vec3(1.0), smoothstep(uWetLine, uWetLine + 0.08, vAt.y));`)
      .replace("#include <opaque_fragment>", /* glsl */ `
        {
          vec3 eye = normalize(cameraPosition - vAt);
          vec3 n = normalize(upright) * (gl_FrontFacing ? 1.0 : -1.0);
          float graze = pow(1.0 - clamp(dot(eye, n), 0.0, 1.0), 4.0);
          vec3 sky = skyAt(reflect(-eye, n));
          float mirror = shine * mix(0.10, 0.85, graze) + damp * mix(0.03, 0.62, graze);
          outgoingLight = mix(outgoingLight, sky, clamp(mirror, 0.0, 0.9));
        }
        #include <opaque_fragment>`);
  };
  return m;
}

/** Bulatan cahaya lembut untuk pendar lampu. */
export function haloTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,0.8)");
  r.addColorStop(0.2, "rgba(255,255,255,0.3)");
  r.addColorStop(0.5, "rgba(255,255,255,0.07)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Separuh kiri: serumpun daun untuk dahan pohon. Separuh kanan: pelepah palem dari pangkal (bawah) ke ujung. Dipotong dengan alphaTest, jadi tidak perlu diurutkan. */
export function leafTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  const rng = mulberry(71);
  const blade = (x: number, y: number, turn: number, long: number, wide: number, v: number): void => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.fillStyle = `rgb(${v},${v},${Math.floor(v * 0.82)})`;
    g.beginPath();
    g.moveTo(-long, 0); g.quadraticCurveTo(0, -wide, long, 0); g.quadraticCurveTo(0, wide, -long, 0);
    g.fill();
    g.restore();
  };
  for (let i = 0; i < 420; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 108;
    blade(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, rng() * 7, 13, 7, 125 + Math.floor(rng() * 120 - r * 0.25));
  }
  for (let i = 0; i < 34; i++) {
    const y = 246 - i * 7;
    const long = 58 * Math.sin(Math.PI * Math.min(1, 0.22 + i / 40)) + 6;
    for (const side of [-1, 1]) blade(384 + side * long * 0.72, y - long * 0.42, side * -0.55, long, 6.5, 135 + Math.floor(rng() * 90));
  }
  g.fillStyle = "#b9b08a";
  g.fillRect(381, 6, 6, 250);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
