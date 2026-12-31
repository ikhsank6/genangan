// Pratinjau dunia tanpa server. &truk=1 menjalankan truk dan ombaknya. ?s=posisi &d=geser &v=laju &t=menit &back=1 &motor=1 (deretan kendaraan) &q=rendah|sedang|tinggi
import "@fontsource-variable/plus-jakarta-sans";
import * as THREE from "three";
import { CAR_STYLES, MOTOR_STYLES, type VehicleType } from "../shared/config.ts";
import { groundY, headingAt, toWorld } from "../shared/map.ts";
import { loadModels } from "../art/world/models.ts";
import { makeVehicle } from "../art/world/vehicles.ts";
import { createFx } from "../art/world/fx.ts";
import { TruckField } from "../art/world/truk.ts";
import { createWarga } from "../art/world/warga.ts";
import { World, type Quality } from "../art/world/world.ts";

const q = new URLSearchParams(location.search);
const num = (k: string, fallback: number): number => Number(q.get(k) ?? fallback);
await loadModels();
const world = new World(document.querySelector<HTMLCanvasElement>("#scene")!, (q.get("q") as Quality) ?? "sedang");
window.addEventListener("resize", () => world.resize());
const warga = createWarga(world.scene, world.porches ?? [], (q.get("q") as Quality) ?? "sedang");

const fx = createFx(world.scene, "sedang");
const trucks = q.has("truk") ? new TruckField(() => undefined) : null;
if (trucks) world.scene.add(trucks.root);

let s = num("s", 0);
const show = q.has("motor");
const models: THREE.Group[] = [];
if (show) {
  // motor=1 menampilkan semua jenis, motor=mobil hanya mobil.
  const cars = q.get("motor") === "mobil";
  const list: [VehicleType, number, number, number][] = cars
    ? CAR_STYLES.map((c, i) => ["suv", c.id, 6 + (i % 2) * 3.4, -4.8 + i * 2.4])
    : [...MOTOR_STYLES.map((m, i): [VehicleType, number, number, number] => ["motor", m.id, 4.6, -2.7 + i * 1.8]), ["suv", 0, 9, -4.6], ["gerobak", 0, 9, 0], ["perahu", 0, 9, 4.6]];
  list.forEach(([type, style, ahead, side]) => {
    const m = makeVehicle(type, style);
    const at = toWorld(s + ahead, side);
    m.root.position.set(at.x, groundY(s + ahead, 0), at.z);
    m.root.rotation.y = headingAt(s) + num("putar", 2.2);
    world.scene.add(m.root);
    models.push(m.root);
  });
}
let last = performance.now();
world.renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  s += dt * num("v", 0);
  if (s > 1035) s = 0;
  const elapsed = num("t", (Math.max(0, s) / 1030) * 3) * 60_000 + (q.has("diam") ? 0 : now % 60_000) * (trucks ? 1 : 0);
  world.setElapsed(elapsed);
  world.moving.length = 0;
  const look = q.has("back") ? -14 : show ? 7 : 14;
  const eye = toWorld(s, num("d", 0.6));
  const aim = toWorld(s + look, num("ke", 0));
  world.camera.position.set(eye.x, Math.max(0, groundY(s, 0)) + num("y", show ? 1.7 : 2.6), eye.z);
  world.camera.lookAt(aim.x, Math.max(0, groundY(s + look, 0)) + (show ? 0.6 : 0.9), aim.z);
  world.focus.set(aim.x, 0, aim.z);
  trucks?.update(elapsed, now / 1000, dt, world.camera.position, fx, world.moving);
  fx.update(dt);
  warga.update(dt, world.camera.position, q.has("dekat") ? [world.camera.position] : []);
  world.render(dt);
  Object.assign(window, { info: world.renderer.info.render });
});
