import * as THREE from "three";
import { detailMap, SKY_GLSL, skyLight } from "./bahan.ts";

export const MAX_WAKES = 10;
export const MAX_LAMPS = 8;

const vertex = /* glsl */ `
attribute vec4 aData;
attribute vec2 aFlow;
uniform float uTime, uMinutes;
varying vec3 vWorld;
varying vec4 vData;
varying vec2 vFlow;
void main() {
  vec3 p = position;
  p.y = aData.y * uMinutes + sin(p.x * 0.7 + uTime * 1.1) * 0.008 + sin(p.z * 0.9 - uTime * 0.9) * 0.008;
  vWorld = p;
  vData = vec4(aData.x + aData.y * uMinutes, aData.zw, 0.0);
  vFlow = aFlow;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const fragment = /* glsl */ `
#define WAKES ${MAX_WAKES}
#define LAMPS ${MAX_LAMPS}
uniform float uTime, uRain, uFogDensity, uFine;
uniform vec3 uFog, uMud, uAmbient;
uniform vec4 uWakes[WAKES];
uniform vec3 uLamps[LAMPS];
uniform vec3 uLampColor[LAMPS];
uniform sampler2D uDetail;
varying vec3 vWorld;
varying vec4 vData;
varying vec2 vFlow;
${SKY_GLSL}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/* Riak hujan: satu tetes per sel, melebar lalu hilang. */
vec2 drops(vec2 p, float t) {
  vec2 cell = floor(p), f = fract(p);
  float h = hash(cell);
  float life = fract(t * (0.8 + h * 0.6) + h * 7.0);
  vec2 c = f - vec2(0.3 + 0.4 * hash(cell + 3.1), 0.3 + 0.4 * hash(cell + 8.7));
  float r = length(c);
  float ring = smoothstep(0.05, 0.0, abs(r - life * 0.42)) * (1.0 - life);
  return normalize(c + 1e-4) * ring;
}
void main() {
  float depth = vData.x;
  if (depth < -0.02) discard;
  vec2 p = vWorld.xz;
  vec2 drift = p - vFlow * uTime * 0.9;
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 view = toCam / dist;
  float open = 1.0 - vData.z;

  float a = texture2D(uDetail, drift * 0.055 + vec2(uTime * 0.010, 0.0)).g;
  float b = texture2D(uDetail, drift.yx * 0.061 - vec2(0.0, uTime * 0.012)).g;
  float c = texture2D(uDetail, drift * 0.17 - vec2(uTime * 0.020, uTime * 0.013)).g;
  float d = texture2D(uDetail, drift.yx * 0.19 + vec2(uTime * 0.017, 0.0)).g;
  /* Riak jauh diredam supaya kaki langit tidak berkerlip. */
  float calm = 1.0 / (1.0 + dist * 0.035);
  vec2 n = (vec2(a, b) - 0.5) * 0.10 + (vec2(c, d) - 0.5) * 0.16 * calm;

  if (uFine > 0.5 && dist < 20.0) {
    vec2 rings = drops(p * 4.2, uTime) + drops(p * 6.1 + 5.0, uTime * 1.2);
    n += rings * 0.26 * uRain * open * smoothstep(20.0, 5.0, dist);
  }
  float foam = 0.0;
  for (int i = 0; i < WAKES; i++) {
    vec4 w = uWakes[i];
    if (w.w <= 0.0) continue;
    vec2 q = p - w.xy;
    float r = length(q);
    float fade = exp(-r * 0.55) * w.w;
    float wave = sin((r + (c - 0.5) * 0.9) * 4.6 - uTime * 8.0);
    n += normalize(q + 1e-4) * wave * fade * 0.30;
    foam = max(foam, smoothstep(w.z + 0.55, w.z * 0.4, r + (d - 0.5) * 0.9) * min(1.0, w.w) * smoothstep(0.42, 0.72, c));
    foam = max(foam, smoothstep(0.55, 1.0, wave) * fade * 0.55 * smoothstep(0.45, 0.65, d));
  }
  /* Arus: buih tipis memanjang searah alirannya. */
  float moving = step(0.1, length(vFlow));
  float streak = texture2D(uDetail, vec2(dot(drift, vec2(vFlow.y, -vFlow.x)) * 0.55, dot(drift, vFlow) * 0.06)).g;
  foam = max(foam, smoothstep(0.60, 0.86, streak) * moving * 0.45);

  vec3 normal = normalize(vec3(-n.x, 1.0, -n.y));
  float fresnel = 0.04 + 0.80 * pow(1.0 - clamp(dot(view, normal), 0.0, 1.0), 3.6);
  vec3 ray = reflect(-view, normal);
  vec3 sky = skyAt(vec3(ray.x, abs(ray.y) + 0.02, ray.z)) * mix(0.18, 1.0, open);
  vec3 mud = uMud * uAmbient * (0.82 + 0.36 * a) * mix(0.55, 1.0, open);
  /* Air keruh: garis jalan masih terbaca di air dangkal, sebetis sudah pekat. */
  float body = 1.0 - exp(-max(depth, 0.0) * 7.5);
  vec3 color = mix(mud, sky, fresnel / max(body + (1.0 - body) * fresnel, 1e-3));
  float alpha = body + (1.0 - body) * fresnel;

  /* Lampu memanjang ke arah kamera, tepinya dipatahkan riak. */
  for (int i = 0; i < LAMPS; i++) {
    vec3 shade = uLampColor[i];
    if (shade.r + shade.g + shade.b <= 0.0) continue;
    vec2 line = normalize(uLamps[i].xz - cameraPosition.xz + 1e-4);
    vec2 side = vec2(line.y, -line.x);
    float across = dot(uLamps[i].xz - p, side) + dot(n, side) * 7.0;
    float height = uLamps[i].y - vWorld.y;
    float eye = cameraPosition.y - vWorld.y;
    float total = length(uLamps[i].xz - cameraPosition.xz);
    float along = dot(p - cameraPosition.xz, line) - total * eye / (eye + height) + dot(n, line) * 9.0;
    float width = 0.16 + height * 0.06;
    float beam = exp(-across * across / (width * width)) + 0.22 * exp(-across * across / (width * width * 14.0));
    float glow = beam * exp(-abs(along) * (along > 0.0 ? 0.30 : 0.24)) * (0.55 + 0.9 * smoothstep(0.35, 0.65, c));
    glow *= 0.6 / (1.0 + max(0.0, height - 1.5) * 0.22);
    color += shade * glow;
    alpha = max(alpha, min(1.0, glow));
  }
  color = mix(color, mix(mud, sky, 0.55) + 0.16 * uAmbient, clamp(foam, 0.0, 1.0) * 0.62);
  alpha = clamp(max(alpha, foam * 0.55), 0.0, 1.0) * smoothstep(-0.02, 0.012, depth);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  gl_FragColor = vec4(mix(color, uFog, fog), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export type WaterMaterial = THREE.ShaderMaterial & { uniforms: Record<string, THREE.IUniform> };
export function waterMaterial(): WaterMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 }, uMinutes: { value: 0 }, uRain: { value: 0.6 }, uFine: { value: 1 }, uFogDensity: { value: 0.015 },
      uFog: { value: new THREE.Color("#6f8296") }, uMud: { value: new THREE.Color("#86694a") }, uAmbient: { value: new THREE.Color("#ffffff") },
      uDetail: detailMap, ...skyLight,
      uWakes: { value: Array.from({ length: MAX_WAKES }, () => new THREE.Vector4()) },
      uLamps: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector3(0, -999, 0)) },
      uLampColor: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Color(0)) }
    }
  }) as WaterMaterial;
}

const swirlVertex = /* glsl */ `
attribute float aShown;
varying vec2 vUv;
varying float vShown;
void main() {
  vUv = uv * 2.0 - 1.0;
  vShown = aShown;
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const swirlFragment = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying float vShown;
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float a = atan(vUv.y, vUv.x);
  float arms = sin(a * 3.0 + r * 9.0 + uTime * 3.2);
  float swirl = smoothstep(0.25, 0.9, arms) * smoothstep(1.0, 0.45, r) * smoothstep(0.0, 0.18, r);
  float hole = smoothstep(0.36, 0.06, r);
  float ring = vShown * smoothstep(0.05, 0.0, abs(r - 0.72)) * step(0.0, sin(a * 10.0));
  vec3 color = mix(vec3(0.52, 0.45, 0.37), vec3(0.03, 0.02, 0.02), hole);
  color = mix(color, vec3(1.0, 0.77, 0.18), ring);
  gl_FragColor = vec4(color, max(max(swirl * mix(0.34, 0.6, vShown), hole * mix(0.4, 0.9, vShown)), ring));
  #include <colorspace_fragment>
}`;
/** Pusaran tanda lubang. Cincin putus-putus kuning muncul setelah lubang terungkap. */
export function swirlMesh(max: number): THREE.InstancedMesh {
  const g = new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2);
  g.setAttribute("aShown", new THREE.InstancedBufferAttribute(new Float32Array(max), 1));
  const m = new THREE.ShaderMaterial({ vertexShader: swirlVertex, fragmentShader: swirlFragment, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } } });
  const mesh = new THREE.InstancedMesh(g, m, max);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** Hujan sebagai bilah tipis yang seluruhnya digerakkan di GPU. */
export function rainMesh(count: number): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 3));
  g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAmount: { value: 0.6 }, uColor: { value: new THREE.Color("#b9bfc8") } },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime, uAmount;
      uniform vec3 uCenter;
      varying float vA;
      const vec3 BOX = vec3(30.0, 16.0, 30.0);
      void main() {
        float speed = 14.0 + aSeed.x * 6.0;
        vec3 p = aSeed * BOX;
        p.y = mod(p.y - uTime * speed, BOX.y) + uCenter.y - 6.0;
        p.xz = mod(p.xz - uCenter.xz + vec2(uTime * 1.6, 0.0), BOX.xz) - BOX.xz * 0.5 + uCenter.xz;
        vec4 view = viewMatrix * vec4(p, 1.0);
        float far = -view.z;
        /* Lebar minimum mengikuti jarak supaya bilah jauh tidak hilang di antara piksel. */
        view.x += position.x * max(0.006, far * 0.0009);
        view.xyz += (viewMatrix * vec4(-0.07, 0.62, 0.0, 0.0)).xyz * position.y * (0.6 + uAmount * 0.7);
        vA = step(aSeed.z, uAmount) * (0.16 + 0.24 * aSeed.y) * smoothstep(0.6, 2.2, far) * (0.35 + 0.65 * position.y);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vA;
      void main() { gl_FragColor = vec4(uColor, vA); }`
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}
