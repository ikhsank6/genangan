// Pratinjau tokoh dan efek tanpa server.
// ?lihat=tokoh|pose|langkah|naik|dorong|wajah|gaya|ghost|jarak|uji|efek  &tokoh=0..5  &putar=radian  &malam=1  &awal=detik  &fokus=indeks  &jauh=meter  &diam=1
import "@fontsource-variable/plus-jakarta-sans";
import * as THREE from "three";
import { COLORS, VEHICLE_TYPES, VEHICLES, type VehicleType } from "../shared/config.ts";
import type { AvatarPose, AvatarView, Expression, Quality, Symbol3 } from "../client/contracts.ts";
import { makeAvatar, PUSH, SEAT } from "../client/world/tokoh.ts";
import { createFx } from "../client/world/fx.ts";
import { loadModels } from "../client/world/models.ts";
import { makeVehicle } from "../client/world/vehicles.ts";

const q = new URLSearchParams(location.search);
const num = (k: string, fallback: number): number => Number(q.get(k) ?? fallback);
const show = q.get("lihat") ?? "tokoh";
const who = num("tokoh", 0);
const turn = num("putar", 0.35);
const night = q.has("malam");

const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector<HTMLCanvasElement>("#scene")!, antialias: true });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.info.autoReset = false;
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene();
scene.background = new THREE.Color(night ? "#39357e" : "#d7a3bd");
scene.fog = new THREE.FogExp2(night ? "#39357e" : "#d7a3bd", 0.0125);
const sun = new THREE.DirectionalLight(night ? "#a9c0ff" : "#ffd0a0", night ? 1.1 : 2.6);
sun.position.set(-6, 9, 8);
scene.add(new THREE.HemisphereLight("#cfc8ff", "#8a6a9a", night ? 1.75 : 2.1), sun);
const ground = new THREE.MeshBasicMaterial({ color: night ? "#4a4690" : "#a989b8" });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), ground);
floor.position.y = -0.002;
scene.add(floor);
const camera = new THREE.PerspectiveCamera(num("fov", 30), 1, 0.1, 200);

const base: AvatarPose = { act: "diam", riding: "motor", speed: 0, steer: 0, air: 0, depth: 0, expression: "biasa", talking: false, flair: 0, wave: 0, wind: 0.35, ghost: 0 };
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
function actor(i: number, patch: Partial<AvatarPose>, x: number, y: number, z: number, parent: THREE.Object3D = scene): AvatarView {
  const view = makeAvatar(COLORS[i % COLORS.length].hex);
  view.root.position.set(x, y, z);
  if (parent === scene) view.root.rotation.y = turn;
  parent.add(view.root);
  actors.push({ view, pose: { ...base, ...patch } });
  return view;
}
/** Kotak air setinggi depth. */
function pool(x: number, z: number, depth: number, w = 1.4, l = 2.4): void {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), water);
  m.position.set(x, depth, z);
  m.renderOrder = 2;
  scene.add(m);
}
function look(x: number, y: number, far: number, at = y): void {
  camera.position.set(x, y, num("jauh", far));
  camera.lookAt(x, num("tinggi", at), 0);
}
/** Deretan tokoh; `fokus` mendekatkan kamera ke satu di antaranya. */
function row(list: readonly (readonly [string, number, Partial<AvatarPose>])[], gap = 1.15): void {
  list.forEach(([name, i, patch], n) => {
    const x = (n - (list.length - 1) / 2) * gap;
    actor(i, patch, x, 0, 0);
    if (patch.depth) pool(x, 0, patch.depth, gap * 0.95);
    tag(name, x, -0.1, 0.5);
  });
  const f = num("fokus", -1);
  if (f >= 0) look(actors[f].view.root.position.x, 1.3, 4.2, 0.9);
  else look(0, 1.35, 1.6 + list.length * gap * 1.12, 0.85);
}
/** Kendaraan dengan tokohnya, memakai dudukan yang sama dengan permainan. */
function vehicle(type: VehicleType, style: number, x: number, patch: Partial<AvatarPose>, i: number): void {
  const m = makeVehicle(type, style).root;
  m.position.set(x, 0, 0);
  m.rotation.y = turn;
  scene.add(m);
  actor(i, { riding: type, ...patch }, ...(patch.act === "dorong" ? PUSH : SEAT)[type], m);
  if (patch.depth) pool(x, 0, patch.depth, 2.4, 5.4);
  tag(`${VEHICLES[type].label}, ${COLORS[i % COLORS.length].tokoh}`, x, -0.1, 1.6);
}

await loadModels();
const fx = createFx(scene, (q.get("q") as Quality) ?? "sedang");
let tick: (t: number) => void = () => {};
const MOODS: readonly Expression[] = ["biasa", "panik", "senang", "capek"];

if (show === "tokoh") row(COLORS.map((c, i) => [c.tokoh, i, { act: (q.get("act") as AvatarPose["act"]) ?? "diam", expression: (q.get("mimik") as Expression) ?? "biasa" }]), 1.05);
else if (show === "pose") row([
  ["diam", who, {}], ["bergaya", who, { flair: 0.6 }], ["melambai", who, { wave: 9 }], ["di air 0,8", who, { depth: 0.8 }],
  ["mendorong", who, { act: "dorong", speed: 1.2, expression: "capek" }], ["senang", who, { act: "senang", expression: "senang" }], ["sedih", who, { act: "sedih", expression: "capek" }]
]);
else if (show === "langkah") {
  // Satu gerak dilihat pada delapan saat berurutan.
  row(Array.from({ length: 8 }, (_, i) => [`${i}`, who, { act: "dorong", speed: num("v", 1.2), depth: num("dalam", 0) }] as const), 1.2);
  actors.forEach((a, i) => { for (let k = 0; k < 60 + i * num("jeda", 5); k++) a.view.update(a.pose, 1 / 60, k / 60); });
} else if (show === "wajah") {
  // Tampak dekat: satu tokoh dengan empat ekspresi, atau keenamnya.
  const all = !q.has("tokoh");
  const list = all ? COLORS.map((c, i) => [c.tokoh, i, { expression: (q.get("mimik") as Expression) ?? "biasa" }] as const) : MOODS.map((m) => [m, who, { expression: m, talking: q.has("bicara") }] as const);
  row(list, 0.62);
  tags.forEach((g) => g.at.setY(1.12));
  look(0, 1.5, all ? 6.2 : 4.2, 1.45);
} else if (show === "gaya") {
  row(COLORS.map((c, i) => [c.tokoh, i, {}]), 1.05);
  tick = (t) => { for (const a of actors) a.pose.flair = Math.max(0, 1.2 - ((t - num("sejak", 1)) % 2.4)); };
} else if (show === "ghost") row([["penuh", who, {}], ["menyambung ulang", who, { ghost: 1 }], ["memuat", who, { ghost: 2 }]], 1.3);
else if (show === "naik" || show === "dorong") {
  const only = q.get("kendaraan") as VehicleType | null;
  const list = VEHICLE_TYPES.filter((t) => (only ? t === only : show === "naik" || t === "motor" || t === "suv"));
  const wide = 3.9;
  list.forEach((t, i) => vehicle(t, num("rupa", 0), (i - (list.length - 1) / 2) * wide, { act: show, speed: num("v", show === "naik" ? 4 : 1), steer: num("setir", 0), air: num("lompat", 0), depth: num("dalam", 0), expression: (q.get("mimik") as Expression) ?? "biasa" }, who + i));
  look(0, 2, 5 + list.length * 2.6, 0.85);
} else if (show === "uji") {
  // Semua kombinasi pose bergantian pada keenam tokoh: mencari angka rusak dan mengukur waktu.
  COLORS.forEach((_, i) => actor(i, {}, (i - 2.5) * 1.2, 0, 0));
  let n = 0, bad = 0;
  const start = performance.now();
  for (const act of ["diam", "naik", "dorong", "senang", "sedih"] as const) for (const riding of VEHICLE_TYPES) for (const speed of [-2, 0, 1.6, 7]) for (const depth of [0, 0.6, 1.4]) for (const steer of [-1, 0, 1]) {
    for (const a of actors) {
      Object.assign(a.pose, { act, riding, speed, depth, steer, air: n % 4 ? 0 : 0.8, wave: n % 5 ? 0 : 1, flair: n % 7 ? 0 : 0.7, talking: n % 2 === 0, expression: MOODS[n % 4], ghost: n % 11 === 0 ? 1 : n % 13 === 0 ? 2 : 0 });
      a.view.update(a.pose, 1 / 60, n / 60);
      a.view.root.traverse((o) => { if (!Number.isFinite(o.quaternion.x + o.quaternion.w + o.position.x + o.position.y)) bad++; });
    }
    n++;
  }
  console.log(`uji: ${n} pose x 6 tokoh, ${bad} angka rusak, ${((performance.now() - start) / n).toFixed(3)} ms per frame untuk 6 tokoh`);
  look(0, 1.4, 8, 0.9);
  const gone = actors.pop()!;
  gone.view.dispose();
  console.log(`uji: setelah dispose masih di adegan = ${gone.view.root.parent !== null}`);
} else if (show === "jarak") {
  // Seperti kamera permainan, 15 m di belakang.
  COLORS.forEach((_, i) => { actor(i, {}, (i - 2.5) * 1.4, 0, 0).root.rotation.y = i % 2 ? Math.PI : 0; });
  camera.fov = 62;
  look(0, 2.5, 15, 1);
} else {
  const symbols: Symbol3[] = ["panik", "marah", "pusing", "kaget", "keringat", "hati", "uang"];
  let smoke = 0, puff = 0, burst = 0;
  tick = (t) => {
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
  look(0, 2.2, 9.5, 1.5);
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
  info.textContent = `${calls} draw call, ${triangles} segitiga, ${actors.length} tokoh`;
  for (const { el, at } of tags) {
    v.copy(at).project(camera);
    el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
    el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
  }
});
