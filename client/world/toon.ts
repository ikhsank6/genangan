import * as THREE from "three";

/** Tiga undakan cahaya: bayangan, tengah, terang. */
const steps = new THREE.DataTexture(new Uint8Array([96, 96, 168, 168, 255, 255, 255, 255]), 8, 1, THREE.RedFormat);
steps.minFilter = steps.magFilter = THREE.NearestFilter;
steps.needsUpdate = true;

/** Undakan yang sama dengan pergantian lembut, untuk kulit, rambut, dan kain tokoh. */
const ramp = new Uint8Array(64);
for (let i = 0; i < 64; i++) {
  const v = i / 63;
  ramp[i] = Math.round(255 * (0.4 + 0.32 * THREE.MathUtils.smoothstep(v, 0.4, 0.6) + 0.28 * THREE.MathUtils.smoothstep(v, 0.62, 0.9)));
}
export const softSteps = new THREE.DataTexture(ramp, 64, 1, THREE.RedFormat);
softSteps.minFilter = softSteps.magFilter = THREE.LinearFilter;
softSteps.needsUpdate = true;

export const toon = (o: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: steps, ...o });

/** Menggelapkan bagian benda yang baru saja terkena air. Dipakai dinding dan bodi kendaraan. */
export const wetUniform = { value: 0.12 };
export function wetLine<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWetLine = wetUniform;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vWetY;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWetY = (modelMatrix * vec4(transformed, 1.0)).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vWetY;\nuniform float uWetLine;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(0.58, 0.47, 0.45), vec3(1.0), smoothstep(uWetLine, uWetLine + 0.02, vWetY));");
  };
  return material;
}

export const INK = "#1a1838";
const outlineUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uInk: { value: new THREE.Color(INK) }, uWidth: { value: 1 }, uAlpha: { value: 1 } }]);
const outlineSource = {
  vertexShader: /* glsl */ `
    attribute vec3 aSmooth;
    uniform float uWidth;
    #include <fog_pars_vertex>
    void main() {
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(normalMatrix * aSmooth);
      mvPosition.xyz += n * clamp(-mvPosition.z * 0.0019, 0.0045, 0.045) * uWidth;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uInk;
    uniform float uAlpha;
    #include <fog_pars_fragment>
    void main() {
      gl_FragColor = vec4(uInk, uAlpha);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`
};
export function outlineMaterial(width = 1): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({ ...outlineSource, uniforms: THREE.UniformsUtils.clone(outlineUniforms), side: THREE.BackSide, fog: true });
  m.uniforms.uWidth.value = width;
  return m;
}
export const outline = outlineMaterial();
export const outlineFar = outlineMaterial(0.8);

/** Normal rata-rata per posisi, supaya kulit garis tepi tidak pecah di sudut tajam. */
export function smoothNormals(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const sums = new Map<string, [number, number, number]>();
  const key = (i: number): string => `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const v = sums.get(k) ?? [0, 0, 0];
    v[0] += nor.getX(i); v[1] += nor.getY(i); v[2] += nor.getZ(i);
    sums.set(k, v);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = sums.get(key(i))!;
    const len = Math.hypot(...v) || 1;
    out[i * 3] = v[0] / len; out[i * 3 + 1] = v[1] / len; out[i * 3 + 2] = v[2] / len;
  }
  g.setAttribute("aSmooth", new THREE.BufferAttribute(out, 3));
  return g;
}

/** Bulatan cahaya lembut untuk pendar lampu neon. */
export function haloTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,0.75)");
  r.addColorStop(0.35, "rgba(255,255,255,0.28)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
