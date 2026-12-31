// Pratinjau jalan 2D tanpa server. ?misi=mampang|kemang|daan-mogot &cabang=1.. (berjalan di cabang itu) &s=posisi &d=geser &t=detik &v=laju &naik=motor|suv|gerobak|perahu &rupa=0 &warna=merah
// &setir=-1..1 &angkut=1 &mogok=1 &kresek=1 &y=tinggi &panggung=1 &diam=1 (waktu berhenti)
import "@fontsource-variable/plus-jakarta-sans";
import { COLORS, type VehicleType } from "../shared/config.ts";
import { arahJalan, CABANG, jalurCabang, misi, pakaiRute, toWorld } from "../shared/map.ts";
import type { PlayerView } from "../shared/state.ts";
import { ChaseCam } from "../client/camera.ts";
import { muatGambar } from "../client/jalan/gambar.ts";
import { Layar } from "../client/jalan/layar.ts";
import { Rider } from "../client/rider.ts";
import { StageSet } from "../client/stage.ts";
import { Simulation } from "../server/src/sim/Simulation.ts";

const q = new URLSearchParams(location.search);
const num = (k: string, lain: number): number => Number(q.get(k) ?? lain);
await muatGambar();
const rute = misi(q.get("misi") ?? "").id;
pakaiRute(rute);
const layar = new Layar(document.querySelector("canvas")!);
const kamera = new ChaseCam(layar.kamera);
const panggung = new StageSet();
const type = (q.get("naik") ?? "motor") as VehicleType;
const color = q.get("warna") ?? "merah";
panggung.vehicle({ type, style: num("rupa", 0) });
panggung.color(COLORS.find((c) => c.id === color)!.hex);
addEventListener("resize", () => layar.ukur());

const sim = new Simulation(rute);
sim.begin(num("benih", 5));
const saya = new Rider();
saya.dress({ id: "a", pick: type, style: num("rupa", 0), color, status: "main" } as PlayerView);
let s = num("s", 20);
let waktu = num("w", 3);
let lalu = performance.now();
const lama: number[] = [];
function bingkai(now: number): void {
  const dt = q.has("diam") ? 0.016 : Math.min(0.1, (now - lalu) / 1000);
  lalu = now;
  if (!q.has("diam")) { waktu += dt; s += num("v", 0) * dt; }
  const elapsed = num("t", 0) * 1000 + (q.has("diam") ? 0 : waktu * 1000);
  const mulai = performance.now();
  const c = CABANG[num("cabang", 0) - 1];
  const d = (c && s > c.from && s < c.to ? jalurCabang(c, s) : 0) + num("d", 0);
  const p = toWorld(s, d);
  Object.assign(saya.at, { ...p, yaw: arahJalan(s, d) + num("putar", 0), y: num("y", 0), speed: num("laju", num("v", 7)), steer: num("setir", 0) });
  const haul = q.has("angkut") ? 5 : 0;
  saya.update({ mode: q.has("mogok") ? "mogok" : "jalan", wet: 0, shield: q.has("kresek") ? 8 : 0, haul }, { fx: layar.efek, elapsed, time: waktu, dt });
  const depan = q.has("panggung");
  if (depan) panggung.aim(layar.kamera);
  else kamera.update({ ...saya.at, y: saya.y, type, hauled: haul > 0 }, elapsed, waktu, dt, false);
  layar.lukis({
    elapsed, waktu, dt, tenang: q.has("tenang"), truk: !depan, pengendara: depan ? [] : [saya], saya: depan ? null : saya.at,
    items: depan ? undefined : sim.items, debris: depan ? undefined : sim.debris, hazards: depan ? undefined : new Map(sim.holes.map((h) => [h.id, h])),
    depan: depan ? (g, k) => panggung.lukis(g, k, "naik", dt, false) : undefined
  });
  lama.push(performance.now() - mulai);
  if (lama.length > 60) lama.shift();
  document.querySelector("#info")!.textContent = `s ${s.toFixed(0)}, ${(lama.reduce((a, b) => a + b, 0) / lama.length).toFixed(1)} ms, tajam ${layar.rasio}`;
  requestAnimationFrame(bingkai);
}
requestAnimationFrame(bingkai);
