// Bahan dan cahaya studio foto. Hanya dipakai saat memotret, jadi boleh mahal.
import * as THREE from "three";

/** Cat berlapis pernis, dan plastik atau karet yang kusam, dibedakan lewat atribut aGloss dari kendaraan.bin. */
const cat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
cat.onBeforeCompile = (s) => {
  const varyings = "varying float vGloss;\nvarying vec3 vPosisi;";
  s.vertexShader = s.vertexShader
    .replace("#include <common>", `#include <common>\nattribute float aGloss;\n${varyings}`)
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGloss = aGloss;\nvPosisi = position;");
  s.fragmentShader = s.fragmentShader
    .replace("#include <common>", `#include <common>\n${varyings}`)
    .replace("#include <color_fragment>", `#include <color_fragment>
      // Alur ban mengikuti arah putar roda. Posisi lokal berpusat pada as.
      if (vGloss < 0.05) {
        float a = atan(vPosisi.y, vPosisi.z);
        float sisi = abs(vPosisi.x);
        float alur = abs(fract(a * 48.0 / PI2 + sisi * 16.0) - 0.5);
        float tapak = 1.0 - smoothstep(0.032, 0.089, sisi);
        float karet = 1.0 - smoothstep(0.045, 0.095, alur);
        diffuseColor.rgb = vec3(0.024, 0.026, 0.031) * (1.0 - 0.84 * karet * tapak);
      }`)
    .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(0.82, vGloss > 0.95 ? 0.05 : 0.26, smoothstep(0.1, 0.8, vGloss));")
    .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.clearcoat *= smoothstep(0.15, 0.8, vGloss);");
};

const helm = new THREE.MeshPhysicalMaterial({
  vertexColors: true, color: "#292d36", roughness: 0.23, clearcoat: 1, clearcoatRoughness: 0.055
});

/** Kendaraan dari Blender memakai cat studio. Orang tetap memakai bahannya sendiri. */
export function bahan(benda: THREE.Object3D): void {
  benda.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.receiveShadow = !o.material.transparent;
    if (o instanceof THREE.SkinnedMesh) return;
    if (o.name === "helm") o.material = helm;
    else if (o.material instanceof THREE.MeshLambertMaterial && o.geometry.getAttribute("aGloss")) o.material = cat;
  });
}

/** Langit senja untuk dipantulkan: atas biru kelabu, cakrawala jingga, dan dua petak awan terang yang memberi kilap di lekuk bodi. */
export function langitSenja(renderer: THREE.WebGLRenderer): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d")!;
  const l = g.createLinearGradient(0, 0, 0, 512);
  for (const [t, w] of [[0, "#c3cbdb"], [0.3, "#a4aabd"], [0.44, "#d9b7a4"], [0.495, "#f0c9a6"], [0.505, "#4a4644"], [1, "#2c2a2a"]] as const) l.addColorStop(t, w);
  g.fillStyle = l;
  g.fillRect(0, 0, 1024, 512);
  g.filter = "blur(3px)";
  g.fillStyle = "#ffffff";
  for (const x of [90, 420, 700]) g.fillRect(x, 60, 190, 74);
  for (let x = 0; x < 1024; x += 86) {
    const y = 204 - (x * 7) % 84;
    g.fillStyle = "#222835";
    g.fillRect(x, y, 59, 264 - y);
    g.fillStyle = "#596171";
    g.fillRect(x + 45, y, 14, 264 - y);
    g.fillStyle = "#ebc6a0";
    for (let j = y + 12; j < 243; j += 21) g.fillRect(x + 4, j, 32, 4);
  }
  g.filter = "none";
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  const p = new THREE.PMREMGenerator(renderer);
  const hasil = p.fromEquirectangular(t).texture;
  p.dispose();
  t.dispose();
  return hasil;
}
