import * as THREE from "three";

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
uniform float uTime, uRain, uFogDensity, uDetail;
uniform vec3 uSky, uFog, uMud, uMudLight, uAmbient;
uniform vec4 uWakes[WAKES];
uniform vec3 uLamps[LAMPS];
uniform vec3 uLampColor[LAMPS];
varying vec3 vWorld;
varying vec4 vData;
varying vec2 vFlow;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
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
  vec2 slope = vec2(noise(drift * 1.1 + uTime * 0.25) - 0.5, noise(drift * 1.1 + 17.0 - uTime * 0.2) - 0.5);
  vec2 n = slope * 0.16 + vec2(noise(drift * 3.6 + uTime * 0.3) - 0.5, noise(drift * 3.6 + 9.0) - 0.5) * 0.10;
  float open = 1.0 - vData.z;
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 view = toCam / dist;

  float rings = 0.0;
  if (uDetail > 0.5) {
    vec2 r1 = drops(p * 2.0, uTime);
    vec2 r2 = drops(p * 3.1 + 5.0, uTime * 1.2);
    n += (r1 + r2) * 0.30 * uRain * open;
    rings = smoothstep(0.25, 0.55, length(r1) + length(r2)) * uRain * open * smoothstep(26.0, 8.0, dist);
  }
  float foam = 0.0;
  for (int i = 0; i < WAKES; i++) {
    vec4 w = uWakes[i];
    if (w.w <= 0.0) continue;
    vec2 d = p - w.xy;
    float r = length(d);
    float fade = exp(-r * 0.5) * w.w;
    /* Jarak digoyang derau dan lengkungnya diputus supaya terbaca sebagai riak, bukan lingkaran utuh. */
    float wave = sin((r + 0.55 * (noise(p * 1.6 + uTime * 0.5) - 0.5)) * 5.0 - uTime * 9.0);
    n += normalize(d + 1e-4) * wave * fade * 0.32;
    foam = max(foam, step(0.965 - fade * 0.09, wave * 0.5 + 0.5) * step(0.10, fade) * step(0.44, noise(p * 2.3 - uTime * 0.4)));
    foam = max(foam, step(r, w.z + 0.16 * noise(p * 6.0 + uTime)) * step(0.15, w.w));
  }
  float moving = step(0.1, length(vFlow));
  float streak = noise(vec2(dot(drift, vec2(vFlow.y, -vFlow.x)) * 2.6, dot(drift, vFlow) * 0.30));
  foam = max(foam, step(0.80, streak) * moving * 0.75);

  vec3 normal = normalize(vec3(-n.x, 1.0, -n.y));
  float facing = 1.0 - max(dot(view, normal), 0.0);
  /* Pantulan langit dibuat bertingkat, bukan gradasi halus. */
  float fresnel = 0.10 + 0.30 * smoothstep(0.52, 0.55, facing) + 0.26 * smoothstep(0.76, 0.79, facing) + 0.16 * smoothstep(0.90, 0.92, facing);
  vec3 mud = mix(uMudLight, uMud, 0.45 * smoothstep(0.20, 0.23, depth - vData.y * 0.06 + slope.x * 0.05) + 0.55 * smoothstep(0.40, 0.44, depth + slope.y * 0.06));
  vec3 color = mix(mud * uAmbient, uSky * mix(0.35, 1.0, open), fresnel);
  float glint = smoothstep(0.17, 0.18, slope.x + slope.y * 0.5) * open;
  color = mix(color, uSky * 1.15, glint * 0.28);

  /* Lampu memanjang ke arah kamera seperti di aspal basah, tepinya dipatahkan riak. */
  for (int i = 0; i < LAMPS; i++) {
    vec3 c = uLampColor[i];
    if (c.r + c.g + c.b <= 0.0) continue;
    vec2 toLamp = uLamps[i].xz - p;
    vec2 line = normalize(uLamps[i].xz - cameraPosition.xz + 1e-4);
    float across = abs(dot(toLamp, vec2(line.y, -line.x)) + n.x * 5.0 + sin(dot(p, line) * 5.0 + uTime * 2.0) * 0.10);
    float height = uLamps[i].y - vWorld.y;
    float eye = cameraPosition.y - vWorld.y;
    float total = length(uLamps[i].xz - cameraPosition.xz);
    float centre = total * eye / (eye + height);
    float along = dot(p - cameraPosition.xz, line) - centre;
    float reach = exp(-abs(along) * (along > 0.0 ? 0.22 : 0.34));
    float width = 0.30 + height * 0.05;
    float core = smoothstep(width, width * 0.72, across) * step(0.16, reach + n.y * 0.7);
    float halo = smoothstep(width * 4.0, 0.0, across) * reach;
    color += c * (core * 0.95 * smoothstep(0.1, 0.4, reach + 0.15) + halo * 0.30);
  }
  color = mix(color, mix(uSky, vec3(1.0), 0.72) * uAmbient, clamp(foam * 0.72 + rings * 0.55, 0.0, 0.85));
  float edge = step(depth, 0.035 + 0.02 * noise(p * 5.0 + uTime * 0.6));
  color = mix(color, mix(uSky, vec3(1.0), 0.6) * uAmbient, edge * 0.45);
  float alpha = clamp(smoothstep(-0.02, 0.22, depth) * 0.95 + foam * 0.5 + rings * 0.3 + fresnel * 0.3, 0.0, 0.98) * smoothstep(-0.02, 0.0, depth);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  gl_FragColor = vec4(mix(color, uFog, fog), mix(alpha, 1.0, fog));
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
      uTime: { value: 0 }, uMinutes: { value: 0 }, uRain: { value: 0.6 }, uDetail: { value: 1 }, uFogDensity: { value: 0.015 },
      uSky: { value: new THREE.Color("#8ea3b8") }, uFog: { value: new THREE.Color("#6f8296") },
      uMud: { value: new THREE.Color("#5d3a2c") }, uMudLight: { value: new THREE.Color("#b98352") }, uAmbient: { value: new THREE.Color("#ffffff") },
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
  vec3 color = mix(vec3(0.86, 0.80, 0.66), vec3(0.03, 0.02, 0.02), hole);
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
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAmount: { value: 0.6 }, uColor: { value: new THREE.Color("#c9d6e4") } },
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
