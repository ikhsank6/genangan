import "@fontsource-variable/plus-jakarta-sans";
import * as THREE from "three";
import { groundY, toWorld } from "../shared/map.ts";
import { World } from "./world/world.ts";

// Pratinjau sementara: kamera menyusuri rute sementara layar dan kontrolnya belum ada.
document.body.style.cssText = "margin:0;overflow:hidden;background:#17357a";
const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
canvas.style.cssText = "display:block;width:100vw;height:100dvh";
const world = new World(canvas, "sedang");
window.addEventListener("resize", () => world.resize());

const start = Number(new URLSearchParams(location.search).get("s") ?? 0);
const speed = Number(new URLSearchParams(location.search).get("v") ?? 9);
const back = new URLSearchParams(location.search).get("back") !== null;
let last = performance.now();
let s = start;
world.renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  s += dt * speed;
  if (s > 1035) s = 0;
  world.setElapsed(Number(new URLSearchParams(location.search).get("t") ?? (Math.max(0, s) / 1030) * 11) * 60_000);
  const eye = toWorld(s, 0.6);
  const aim = toWorld(s + (back ? -14 : 14), 0);
  world.camera.position.set(eye.x, Math.max(0.6, groundY(s, 0)) + 2.6, eye.z);
  world.camera.lookAt(new THREE.Vector3(aim.x, Math.max(0, groundY(s + 14, 0)) + 0.9, aim.z));
  world.focus.set(aim.x, 0, aim.z);
  world.render(dt);
  (window as any).info = world.renderer.info.render;
});
