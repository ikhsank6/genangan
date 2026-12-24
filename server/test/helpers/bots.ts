import type { VehicleType } from "../../../shared/config.ts";
import { clamp, depthAt, FINISH_S, roadEdge, shallowLane, toRoute, toWorld, wrapAngle } from "../../../shared/map.ts";
import { safePath } from "../../src/sim/holes.ts";
import { Simulation, type PlayerSim } from "../../src/sim/Simulation.ts";

export interface BotGame { sim: Simulation; ms: number }

/** Semua pemain disetir bot mengikuti jalur yang selalu dijamin ada, sampai permainan selesai. */
export function playAll(picks: readonly VehicleType[], seed: number, maxSeconds = 720, lazy: readonly number[] = [], sloppy = 0): BotGame {
  const sim = new Simulation();
  picks.forEach((pick, i) => {
    const p = sim.addPlayer(`p${i}`, `Bot ${i}`, "merah");
    p.pick = pick;
    p.status = "main";
  });
  sim.begin(seed);
  const path = safePath(sim.holes, shallowLane)!;
  // Perahu mencari sisi yang dalam.
  const deep = safePath(sim.holes, deepSide)!;
  let seq = 0;
  for (let t = 0; t < maxSeconds * 30 && !sim.outcome; t++) {
    seq++;
    [...sim.players.values()].forEach((p, i) => {
      if (lazy.includes(i)) return;
      drive(sim, p, p.pick === "perahu" ? deep : path, seq, i, sloppy);
      const near = p.mode === "mogok" || sim.nearestStalled(p);
      if (near && t % 7 === 0) sim.assist(p.id);
    });
    sim.step();
    sim.events = [];
  }
  return { sim, ms: sim.elapsedMs };
}

export function deepSide(s: number): number {
  let best = 0;
  for (let d = -6; d <= 6; d += 0.5) if (Math.abs(d) < roadEdge(s, d < 0 ? -1 : 1) - 1.2 && depthAt(s, d, 0) > depthAt(s, best, 0) + 0.02) best = d;
  return best;
}
export function drive(sim: Simulation, p: PlayerSim, path: readonly number[], seq: number, lane = 0, sloppy = 0): void {
  const r = toRoute(p.x, p.z);
  const look = r.s + 4 + Math.abs(p.speed) * 0.5;
  const want = look < 0 ? lane * 0.8 - 1.2 : path[clamp(Math.round(look), 0, path.length - 1)];
  // Yang ceroboh berhenti melenceng sesudah menabrak, seperti orang yang mulai memperhatikan jalan.
  const calm = clamp(Math.abs(p.speed) - 0.5, 0, 1);
  const sway = calm * sloppy * Math.sin(r.s / 17 + lane + sim.seed) * Math.sin(r.s / 41 + sim.seed);
  const goal = toWorld(Math.min(look, FINISH_S + 20), look > FINISH_S ? (lane - 1.5) * 1.6 : want + sway);
  const off = wrapAngle(Math.atan2(goal.x - p.x, goal.z - p.z) - p.yaw);
  // Yang tertahan mundur sebentar.
  const stuck = Math.abs(p.speed) < 0.3 && p.mode === "jalan" && sim.elapsedMs > 3000 && seq % 90 < 30;
  sim.input(p.id, { seq, throttle: p.arrivedMs ? 0 : stuck ? -1 : 1, steer: clamp(-off * 2.4, -1, 1) * (stuck ? -1 : 1), jump: false });
}
