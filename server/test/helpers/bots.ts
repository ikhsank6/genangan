import { VEHICLES, type VehicleType } from "../../../shared/config.ts";
import { headingAt, localToWorld, SAFE_POSTS, shallowLane, toRoute, toWorld, wrapAngle } from "../../../shared/map.ts";
import { isRunning } from "../../../shared/engine.ts";
import { safePath } from "../../src/sim/holes.ts";
import { Simulation, type PlayerSim, type VehicleSim } from "../../src/sim/Simulation.ts";

/** Dua bot: satu menyetir mengikuti jalur aman, satu mendorong dan mengeringkan saat mogok. */
export function play(type: VehicleType, seed: number, trace?: (sim: Simulation, v: VehicleSim, s: number) => void): { minutes: number; sim: Simulation } {
  const sim = new Simulation();
  const [a, b] = ["a", "b"].map((id) => sim.addPlayer(id, id, "merah"));
  a.pick = type;
  sim.parkPicks();
  sim.begin(seed);
  const path = safePath(sim.holes, (s) => (s > 590 ? shallowLane(s) : s > 540 ? -2 : s > 352 ? 1.6 : 0))!;
  const v = [...sim.vehicles.values()][0];
  const shoulder = SAFE_POSTS[3];
  let seq = 0;
  let parked = false;
  const beside = (p: PlayerSim, lx: number, lz: number): void => { Object.assign(p, localToWorld(v, lx, lz)); };
  const steer = (s: number, aim: number): number => {
    const t = toWorld(s + 5, aim);
    return Math.max(-1, Math.min(1, -wrapAngle(Math.atan2(t.x - v.x, t.z - v.z) - v.yaw) * 2.5));
  };
  while (!sim.outcome) {
    const { s } = toRoute(v.x, v.z);
    const i = Math.max(0, Math.min(path.length - 1, Math.round(s + 5)));
    const dryingSpot = type === "motor" && !isRunning(v.engine) && s > shoulder.from - 14 && s < shoulder.to - 4;
    const aim = dryingSpot ? shoulder.d : path[i];
    if (!a.vehicleId) { beside(a, VEHICLES[type].halfW + 0.4, 0); sim.tap("a", "enter", v.id); }
    parked = dryingSpot && s > shoulder.s - 3 && sim.depthUnder(v) < 0.25;
    if (isRunning(v.engine) && !v.stuck) {
      if (b.action) sim.hold("b", "", "", false);
      if (!b.vehicleId) { beside(b, -VEHICLES[type].halfW - 0.4, 0); sim.tap("b", "enter", v.id); }
    } else {
      if (b.vehicleId) sim.tap("b", "exit", v.id);
      if (parked && !v.stuck) {
        if (b.action !== "dry") { sim.hold("b", "", "", false); beside(b, -VEHICLES[type].halfW - 0.4, 0); sim.hold("b", "dry", v.id, true); }
        if (v.wet < 38) sim.startEngine("a");
      } else if (b.action !== "push") {
        sim.hold("b", "", "", false);
        beside(b, 0, -VEHICLES[type].halfL - 0.4);
        sim.hold("b", "push", v.id, true);
      }
    }
    seq++;
    const cruise = type === "motor" ? 0.5 : 0.4;
    sim.input("a", { seq, moveX: parked ? 0 : steer(s, aim), moveY: 0, yaw: headingAt(s), throttle: cruise });
    sim.input("b", { seq, moveX: 0, moveY: 0, yaw: b.yaw, throttle: 0 });
    sim.step();
    trace?.(sim, v, s);
  }
  return { minutes: sim.elapsedMs / 60_000, sim };
}
