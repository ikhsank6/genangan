// Pratinjau karakter, titipan, dan efek tanpa server.
// ?lihat=pose|langkah|uji|duduk|gendong|wajah|warna|benda|efek|ghost|jarak  &putar=radian  &malam=1  &awal=detik  &fokus=indeks  &q=rendah|sedang|tinggi
import "@fontsource-variable/plus-jakarta-sans";
import * as THREE from "three";
import { COLORS, SEATS, type VehicleType } from "../shared/config.ts";
import type { AvatarPose, AvatarView, Quality, Symbol3 } from "../client/contracts.ts";
import { makeAvatar } from "../client/world/avatar.ts";
import { createFx } from "../client/world/fx.ts";
import { makeDebris, makeItem, makeMarker } from "../client/world/props.ts";
import { loadModels } from "../client/world/models.ts";
import { makeVehicle } from "../client/world/vehicles.ts";

const q = new URLSearchParams(location.search);
const num = (k: string, fallback: number): number => Number(q.get(k) ?? fallback);
const show = q.get("lihat") ?? "pose";
const turn = num("putar", 0.5);
const night = q.has("malam");

const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector<HTMLCanvasElement>("#scene")!, antialias: true });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.info.autoReset = false;
const scene = new THREE.Scene();
scene.background = new THREE.Color(night ? "#39357e" : "#d7a3bd");
scene.fog = new THREE.FogExp2(night ? "#39357e" : "#d7a3bd", 0.0125);
const sun = new THREE.DirectionalLight(night ? "#a9c0ff" : "#ffd0a0", night ? 1.1 : 2.6);
sun.position.set(-6, 9, 8);
scene.add(new THREE.HemisphereLight("#cfc8ff", "#8a6a9a", night ? 1.75 : 2.1), sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: night ? "#4a4690" : "#a989b8" }));
floor.position.y = -0.002;
scene.add(floor);
const camera = new THREE.PerspectiveCamera(num("fov", 34), 1, 0.1, 200);

const base: AvatarPose = { anim: "diam", speed: 0, depth: 0, expression: "biasa", tool: "", carry: "", light: false, wind: 0.35, ghost: 0, wave: 0, flair: 0, talking: false, riding: "", driving: false };
const actors: { view: AvatarView; pose: AvatarPose }[] = [];
const tags: { el: HTMLElement; at: THREE.Vector3 }[] = [];
const water = new THREE.MeshBasicMaterial({ color: "#6f8fe8", transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });

function tag(text: string, x: number, y: number, z: number): void {
  const el = document.createElement("div");
  el.className = "tag";
  el.textContent = text;
  document.body.append(el);
  tags.push({ el, at: new THREE.Vector3(x, y, z) });
}
function actor(i: number, patch: Partial<AvatarPose>, x: number, y: number, z: number, helmet = i % 3 === 1): AvatarView {
  const view = makeAvatar(COLORS[i % COLORS.length].hex, helmet);
  view.root.position.set(x, y, z);
  view.root.rotation.y = turn;
  scene.add(view.root);
  actors.push({ view, pose: { ...base, ...patch } });
  return view;
}
/** Kotak air setinggi depth di sekitar satu karakter. */
function pool(x: number, z: number, depth: number): void {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 2.4).rotateX(-Math.PI / 2), water);
  m.position.set(x, depth, z);
  m.renderOrder = 2;
  scene.add(m);
}
/** Deretan karakter dalam baris; `fokus` mendekatkan kamera ke satu di antaranya. */
function row(list: [string, Partial<AvatarPose>][], per: number, gap = 1.75): void {
  list.forEach(([name, patch], i) => {
    const x = ((i % per) - (per - 1) / 2) * gap;
    const z = -Math.floor(i / per) * 3.4;
    const y = Math.floor(i / per) * 2.35;
    actor(i, patch, x, y, z);
    if (y) { const s = new THREE.Mesh(new THREE.BoxGeometry(per * gap, 0.06, 2.6), floor.material); s.position.set(0, y - 0.034, z); if (patch.anim !== "tersangkut") scene.add(s); }
    if (patch.depth) pool(x, z, y + patch.depth);
    tag(name, x, y - 0.1, z + 0.9);
  });
  const f = num("fokus", -1);
  const rows = Math.ceil(list.length / per);
  if (f >= 0) {
    const t = actors[f].view.root.position;
    camera.position.set(t.x, t.y + 1.35, t.z + num("jauh", 3.4));
    camera.lookAt(t.x, t.y + num("tinggi", 0.95), t.z);
  } else {
    camera.position.set(0, 2.2 + rows * 0.6, num("jauh", 6 + per * 1.15));
    camera.lookAt(0, rows * 1.05, -rows);
  }
}

await loadModels();
const fx = createFx(scene, (q.get("q") as Quality) ?? "sedang");
let tick: (t: number) => void = () => {};

if (show === "pose") row([
  ["diam", {}], ["jalan 1,6", { anim: "jalan", speed: 1.6 }], ["lari 4", { anim: "jalan", speed: 4 }], ["jalan air 0,8", { anim: "jalan", speed: 1, depth: 0.8 }],
  ["dorong", { anim: "dorong", speed: 0.5, expression: "capek" }], ["keringkan", { anim: "keringkan" }],
  ["tersangkut", { anim: "tersangkut", expression: "panik" }], ["berenang 1,4", { anim: "berenang", depth: 1.4, speed: 0.8 }], ["hanyut 1,4", { anim: "hanyut", depth: 1.4, expression: "panik" }],
  ["tusuk", { anim: "tusuk", tool: "tongkat" }], ["melambai", { anim: "melambai", expression: "senang" }], ["terpeleset", { anim: "terpeleset", expression: "panik" }]
], 6);
else if (show === "langkah") {
  // Satu gerak dilihat dari samping pada delapan saat berurutan.
  const patch: Partial<AvatarPose> = { anim: (q.get("anim") as AvatarPose["anim"]) ?? "jalan", speed: num("v", 1.6), depth: num("dalam", 0), carry: (q.get("bawa") ?? "") as AvatarPose["carry"], tool: (q.get("alat") ?? "") as AvatarPose["tool"] };
  row(Array.from({ length: 8 }, (_, i) => [`${i}`, patch]), 8, 1.2);
  actors.forEach((a, i) => { for (let k = 0; k < 60 + i * num("jeda", 5); k++) a.view.update(a.pose, 1 / 60, k / 60 - i * 1.7); });
} else if (show === "gendong") row([
  ["kucing", { anim: "gendong", carry: "kucing", expression: "senang" }], ["paket", { anim: "jalan", speed: 1.5, carry: "paket" }], ["dispenser", { anim: "jalan", speed: 1, carry: "dispenser", expression: "capek" }], ["warga", { anim: "gendong", speed: 1, carry: "warga" }],
  ["tongkat", { tool: "tongkat" }], ["penanda", { tool: "penanda" }], ["tali", { tool: "tali" }], ["senter", { tool: "senter", light: true }]
], 4, 2);
else if (show === "wajah") row([
  ["biasa", {}], ["panik", { expression: "panik" }], ["senang", { expression: "senang", talking: true }], ["capek", { expression: "capek" }]
], 4, 0.9);
else if (show === "warna") row(COLORS.map((c, i) => [c.label, { anim: i % 2 ? "jalan" : "diam", speed: i % 2 ? 3.5 : 0 }]), 6, 1.1);
else if (show === "ghost") row([["penuh", {}], ["menyambung ulang", { ghost: 1 }], ["memuat", { ghost: 2 }], ["frasa", { wave: 9 }]], 4, 1.3);
else if (show === "uji") {
  // Semua kombinasi pose bergantian pada empat karakter: mencari angka rusak dan mengukur waktu.
  const anims = ["diam", "jalan", "dorong", "keringkan", "duduk", "tersangkut", "berenang", "hanyut", "tusuk", "melambai", "gendong", "terpeleset"] as const;
  const carries = ["", "kucing", "paket", "dispenser", "warga"] as const;
  const tools = ["", "tongkat", "penanda", "tali", "senter"] as const;
  const rides = ["motor", "suv", "gerobak", "perahu"] as const;
  for (let i = 0; i < 4; i++) actor(i, {}, (i - 1.5) * 1.4, 0, 0);
  let n = 0, bad = 0;
  const start = performance.now();
  for (const anim of anims) for (const carry of carries) for (const tool of tools) for (const speed of [0, 1.6, 4]) for (const depth of [0, 0.6, 1.4]) {
    const riding = anim === "duduk" ? rides[n % 4] : "";
    for (const a of actors) {
      Object.assign(a.pose, { anim, carry, tool, speed, depth, riding, driving: n % 2 === 0, light: n % 3 === 0, wave: n % 5 ? 0 : 1, talking: n % 2 === 0, ghost: n % 11 === 0 ? 1 : n % 13 === 0 ? 2 : 0 });
      a.view.update(a.pose, 1 / 60, n / 60);
      a.view.root.traverse((o) => { if (!Number.isFinite(o.quaternion.x + o.quaternion.w + o.position.x + o.position.y)) bad++; });
    }
    n++;
  }
  console.log(`uji: ${n} pose x 4 karakter, ${bad} angka rusak, ${((performance.now() - start) / n).toFixed(3)} ms per frame untuk 4 karakter`);
  camera.position.set(0, 2, 7);
  camera.lookAt(0, 0.9, 0);
  const gone = actors.pop()!;
  gone.view.dispose();
  console.log(`uji: setelah dispose masih di adegan = ${gone.view.root.parent !== null}`);
} else if (show === "jarak") {
  actor(0, { anim: "jalan", speed: 3.5 }, 0, 0, 0).root.rotation.y = Math.PI;
  camera.fov = 62;
  camera.position.set(0.6, 2.5, 5);
  camera.lookAt(0, 1.1, 0);
} else if (show === "duduk") {
  // Tinggi dudukan yang sama dengan yang harus dipakai pemanggil.
  const SEAT_Y: Record<VehicleType, number> = { motor: 0.78, suv: num("jok", 0.98), gerobak: 0.65, perahu: 0.46 };
  const list: [VehicleType, number, number][] = [["motor", 0, -5.2], ["gerobak", 0, -2.5], ["perahu", 0, 0.7], ["suv", num("gaya", 0), 4.6]];
  for (const [type, style, x] of list) {
    const m = makeVehicle(type, style);
    m.root.position.set(x, 0, 0);
    m.root.rotation.y = turn;
    scene.add(m.root);
    SEATS[type].forEach(([left, ahead], i) => {
      const v = actor(i, { anim: "duduk", riding: type, driving: i === 0 && type !== "gerobak" }, left, SEAT_Y[type], ahead);
      v.root.rotation.y = 0;
      m.root.add(v.root);
    });
    tag(type, x, -0.1, 1.5);
  }
  const f = num("fokus", -1);
  const at = f >= 0 ? list[f][2] : 0;
  camera.position.set(at, 2.3, num("jauh", f >= 0 ? 5 : 12));
  camera.lookAt(at, 0.95, 0);
} else if (show === "benda") {
  const things: [string, THREE.Object3D][] = [
    ["kucing", makeItem("kucing", 0)], ["paket", makeItem("paket", 1)], ["dispenser", makeItem("dispenser", 0)], ["warga 0", makeItem("warga", 0)], ["warga 1", makeItem("warga", 1)],
    ["sampah", makeDebris("sampah")], ["tajam", makeDebris("tajam")], ["penanda", makeMarker()]
  ];
  things.forEach(([name, o], i) => {
    const x = (i - 3.5) * 1.05;
    o.position.x = x;
    o.rotation.y = turn;
    scene.add(o);
    tag(name, x, -0.08, 0.5);
  });
  camera.position.set(0, 1.8, num("jauh", 8.5));
  camera.lookAt(0, 0.8, 0);
} else {
  const symbols: Symbol3[] = ["panik", "marah", "pusing", "kaget", "keringat", "hati", "uang"];
  let smoke = 0, puff = 0, burst = 0;
  const from = new THREE.Vector3(3.2, 1, 0), to = new THREE.Vector3(6, 0.9, -1);
  const ropes = [{ from, to }];
  tick = (t) => {
    fx.ropes(ropes);
    fx.speed(num("laju", 0.8));
    if (t > smoke) { smoke = t + 0.12; fx.smoke(-1.2, 0.7, 0, "hitam"); }
    if (t > puff) { puff = t + 0.12; fx.smoke(-3, 0.7, 0, "putih"); }
    if (t > burst) {
      burst = t + 0.9;
      symbols.forEach((s, i) => fx.symbol(-4.4 + i * 1.45, 2.7, 0, s));
      fx.splash(0.9, 0.05, 0.6, 0.3);
      fx.splash(2.5, 0.05, 0.6, 1);
    }
  };
  fx.ping(4.7, 0, -4, 8);
  camera.position.set(0, 2.2, 9.5);
  camera.lookAt(0, 1.5, 0);
}

function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

let time = 0;
function step(dt: number): void {
  time += dt;
  tick(time);
  for (const a of actors) a.view.update(a.pose, dt, time);
  fx.update(dt, camera);
}
for (let i = 0; i < num("awal", 1.5) * 60; i++) step(1 / 60);

const info = document.querySelector<HTMLElement>("#info")!;
const v = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  if (!q.has("diam")) step(1 / 60);
  renderer.info.reset();
  renderer.render(scene, camera);
  const { calls, triangles } = renderer.info.render;
  info.textContent = `${calls} draw call, ${triangles} segitiga, ${actors.length} karakter`;
  for (const { el, at } of tags) {
    v.copy(at).project(camera);
    el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
    el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
  }
});
