import { describe, expect, it } from "vitest";
import { MARKERS_PER_PLAYER, VEHICLES, type VehicleType } from "../../shared/config.ts";
import { headingAt, toRoute, toWorld, localToWorld, FINISH_S } from "../../shared/map.ts";
import { Simulation, type PlayerSim, type VehicleSim } from "../src/sim/Simulation.ts";

function game(players = 2): { sim: Simulation; ps: PlayerSim[] } {
  const sim = new Simulation();
  const ps = Array.from({ length: players }, (_, i) => sim.addPlayer(`p${i}`, `Pemain ${i}`, "kuning"));
  sim.begin(1);
  sim.holes.length = 0;
  sim.debris.clear();
  return { sim, ps };
}
const place = (p: PlayerSim, at: { x: number; z: number }): void => { p.x = at.x; p.z = at.z; };
const behind = (v: VehicleSim, lx = 0) => localToWorld(v, lx, -VEHICLES[v.type].halfL - 0.4);
const run = (sim: Simulation, seconds: number, each?: () => void): void => {
  for (let i = 0; i < seconds * 30; i++) { each?.(); sim.step(); }
};
let seq = 1;
const send = (sim: Simulation, p: PlayerSim, m: Partial<{ moveX: number; moveY: number; yaw: number; throttle: number }>): void =>
  sim.input(p.id, { seq: ++seq, moveX: 0, moveY: 0, yaw: p.yaw, throttle: 0, ...m });
const addHole = (sim: Simulation, at: { x: number; z: number }) => {
  const r = toRoute(at.x, at.z);
  const h = { id: `x${sim.holes.length}`, ...at, revealed: false, s: r.s, d: r.d };
  sim.holes.push(h);
  return h;
};

describe("mendorong bersama (MP-4)", () => {
  const travel = (type: VehicleType, people: number): number => {
    const { sim, ps } = game(4);
    const v = sim.spawnVehicleAt(type, 40, 0);
    const from = toRoute(v.x, v.z).s;
    ps.slice(0, people).forEach((p, i) => {
      place(p, behind(v, (i - 1) * 0.3));
      expect(sim.hold(p.id, "push", v.id, true)).toBe(true);
    });
    run(sim, 10);
    return (toRoute(v.x, v.z).s - from) / 10;
  };
  it("dua orang mendorong motor lebih cepat daripada satu, sesuai tabel", () => {
    expect(travel("motor", 1)).toBeGreaterThan(0.85);
    expect(travel("motor", 1)).toBeLessThan(1.05);
    expect(travel("motor", 2)).toBeGreaterThan(1.4);
    expect(travel("motor", 2)).toBeLessThan(1.65);
  });
  it("SUV berat: satu orang hampir tidak bergerak, tiga orang jalan", () => {
    expect(travel("suv", 1)).toBeLessThan(0.3);
    expect(travel("suv", 3)).toBeGreaterThan(0.85);
  });
  it("dorongan berlawanan saling meniadakan", () => {
    const { sim, ps } = game(2);
    const v = sim.spawnVehicleAt("motor", 40, 0);
    place(ps[0], behind(v));
    place(ps[1], localToWorld(v, 0, VEHICLES.motor.halfL + 0.4));
    sim.hold(ps[0].id, "push", v.id, true);
    sim.hold(ps[1].id, "push", v.id, true);
    run(sim, 3);
    expect(Math.abs(toRoute(v.x, v.z).s - 40)).toBeLessThan(0.1);
  });
});

describe("terperosok", () => {
  const stuckMotor = () => {
    const g = game(2);
    const v = g.sim.spawnVehicleAt("motor", 40, 0);
    const h = addHole(g.sim, localToWorld(v, 0, 0.65));
    g.sim.step();
    expect(v.stuck).toBe(true);
    expect(h.revealed).toBe(true);
    return { ...g, v };
  };
  it("satu pendorong tidak cukup, ditambah pengemudi dengan gas cukup", () => {
    const { sim, ps, v } = stuckMotor();
    place(ps[0], behind(v));
    sim.hold(ps[0].id, "push", v.id, true);
    run(sim, 4);
    expect(v.stuck).toBe(true);
    place(ps[1], localToWorld(v, 0.8, 0));
    expect(sim.tap(ps[1].id, "enter", v.id)).toBe(true);
    run(sim, 2, () => send(sim, ps[1], { throttle: 0.5 }));
    expect(v.stuck).toBe(false);
  });
  it("tarikan tali dari kendaraan bermesin membebaskan", () => {
    const { sim, ps, v } = stuckMotor();
    const suv = sim.spawnVehicleAt("suv", 48, 0);
    place(ps[0], localToWorld(suv, 0, -2.6));
    ps[0].toolA = "tali";
    sim.useTool(ps[0].id);
    expect(ps[0].ropeFrom).toBe(suv.id);
    place(ps[0], localToWorld(v, 0.8, 0));
    sim.useTool(ps[0].id);
    expect(v.towedBy).toBe(suv.id);
    place(ps[1], localToWorld(suv, 1.4, 0));
    sim.tap(ps[1].id, "enter", suv.id);
    run(sim, 8, () => send(sim, ps[1], { throttle: 0.6 }));
    expect(v.stuck).toBe(false);
    expect(toRoute(v.x, v.z).s).toBeGreaterThan(42);
  });
});

describe("mesin di dalam permainan", () => {
  it("motor mogok di underpass, didorong ke bahu jalan, dikeringkan, lalu hidup lagi", () => {
    const { sim, ps } = game(2);
    const v = sim.spawnVehicleAt("motor", 440, 2);
    run(sim, 2);
    expect(v.engine).toBe("mogok");
    expect(sim.stalls).toBe(1);
    run(sim, 10);
    expect(v.wet).toBe(100);
    expect(v.damage).toBe(0);
    const at = toWorld(562, -10.8);
    v.body.setTranslation({ x: at.x, y: 0.5, z: at.z }, true);
    v.body.setRotation({ x: 0, y: Math.sin(headingAt(562) / 2), z: 0, w: Math.cos(headingAt(562) / 2) }, true);
    sim.step();
    place(ps[0], localToWorld(v, 0.8, 0));
    expect(sim.hold(ps[0].id, "dry", v.id, true)).toBe(true);
    run(sim, 12.5);
    expect(v.wet).toBeLessThan(40);
    place(ps[1], localToWorld(v, -0.8, 0));
    sim.tap(ps[1].id, "enter", v.id);
    sim.startEngine(ps[1].id);
    expect(v.engine).toBe("hidup");
    expect(ps[0].stats.stallsHelped).toBe(1);
  });
  it("motor di atas gerobak tetap kering melewati underpass", () => {
    const { sim, ps } = game(2);
    const cart = sim.spawnVehicleAt("gerobak", 362, 2);
    const motor = sim.spawnVehicleAt("motor", 359.4, 2);
    motor.wet = 0;
    ps.forEach((p, i) => {
      place(p, localToWorld(cart, i === 0 ? 1 : -1, 0));
      expect(sim.hold(p.id, "load", cart.id, true)).toBe(true);
    });
    run(sim, 1.6);
    expect(cart.cargoId).toBe(motor.id);
    run(sim, 3);
    expect(motor.wet).toBe(0);
    expect(motor.engine).toBe("hidup");
    ps.forEach((p, i) => { place(p, behind(cart, i * 0.4 - 0.2)); sim.hold(p.id, "push", cart.id, true); });
    run(sim, 45);
    expect(sim.depthUnder(cart)).toBeGreaterThan(VEHICLES.motor.filter);
    expect(Math.hypot(motor.x - cart.x, motor.z - cart.z)).toBeLessThan(0.01);
    expect(motor.engine).toBe("hidup");
  });
  it("penumpang dan pengemudi berebut kursi: hanya satu yang menyetir", () => {
    const { sim, ps } = game(2);
    const v = sim.spawnVehicleAt("motor", 40, 0);
    place(ps[0], localToWorld(v, 0.8, 0));
    place(ps[1], localToWorld(v, -0.8, 0));
    expect(sim.tap(ps[0].id, "enter", v.id)).toBe(true);
    expect(sim.tap(ps[1].id, "enter", v.id)).toBe(true);
    expect(v.driverId).toBe(ps[0].id);
    expect([ps[0].seat, ps[1].seat]).toEqual([0, 1]);
  });
});

describe("pemain dalam bahaya", () => {
  it("tersangkut di lubang, ditarik teman", () => {
    const { sim, ps } = game(2);
    const at = toWorld(60, 1);
    addHole(sim, at);
    place(ps[0], at);
    sim.step();
    expect(ps[0].anim).toBe("tersangkut");
    place(ps[1], toWorld(61, 1));
    expect(sim.hold(ps[1].id, "rescue", ps[0].id, true)).toBe(true);
    run(sim, 1.2);
    expect(ps[0].anim).not.toBe("tersangkut");
  });
  it("tidak ditolong 15 detik: hanyut, lalu kembali di pos aman terakhir", () => {
    const { sim, ps } = game(2);
    const at = toWorld(260, 1);
    addHole(sim, at);
    place(ps[0], at);
    run(sim, 15.2);
    expect(ps[0].anim).toBe("hanyut");
    run(sim, 10.2);
    expect(ps[0].anim).toBe("diam");
    expect(toRoute(ps[0].x, ps[0].z).s).toBeGreaterThan(170);
    expect(toRoute(ps[0].x, ps[0].z).s).toBeLessThan(180);
    expect(ps[0].stats.timesSwept).toBe(1);
  });
  it("pemain di saluran bisa ditarik tali dari jarak 8 m", () => {
    const { sim, ps } = game(2);
    place(ps[0], toWorld(700, 10.8));
    place(ps[1], toWorld(702, 5));
    ps[1].toolA = "tali";
    run(sim, 0.5);
    expect(ps[0].anim).toBe("berenang");
    place(ps[1], toWorld(702, 5));
    sim.useTool(ps[1].id);
    run(sim, 3, () => place(ps[1], toWorld(702, 5)));
    expect(ps[0].anim).not.toBe("berenang");
  });
  it("tongkat mengungkap lubang dalam 2,5 m saja, dan lubang terungkap tidak menjebak", () => {
    const { sim, ps } = game(2);
    const near = addHole(sim, toWorld(62, 0));
    const far = addHole(sim, toWorld(64, 0));
    place(ps[0], toWorld(60, 0));
    sim.useTool(ps[0].id);
    expect([near.revealed, far.revealed]).toEqual([true, false]);
    place(ps[0], near);
    sim.step();
    expect(ps[0].anim).not.toBe("tersangkut");
  });
});

describe("keluar mendadak", () => {
  it("pengemudi putus: kursi kosong, kendaraan berhenti, muatan dan tali tetap utuh", () => {
    const { sim, ps } = game(2);
    const v = sim.spawnVehicleAt("suv", 40, 0);
    place(ps[0], localToWorld(v, 1.4, 0));
    sim.tap(ps[0].id, "enter", v.id);
    run(sim, 3, () => send(sim, ps[0], { throttle: 0.6 }));
    expect(v.speed).toBeGreaterThan(1);
    sim.setConnected(ps[0].id, false);
    expect(v.driverId).toBe("");
    run(sim, 6);
    expect(Math.abs(v.speed)).toBeLessThan(0.05);
    sim.removePlayer(ps[0].id);
    run(sim, 1);
    expect(sim.players.size).toBe(1);
  });
  it("satu pemain tersisa bisa membebaskan motor sendiri", () => {
    const { sim, ps } = game(2);
    sim.setConnected(ps[1].id, false);
    const v = sim.spawnVehicleAt("motor", 40, 0);
    addHole(sim, localToWorld(v, 0, 0.65));
    sim.step();
    place(ps[0], behind(v));
    sim.hold(ps[0].id, "push", v.id, true);
    run(sim, 2);
    expect(v.stuck).toBe(false);
  });
});

describe("batas penanda dan akhir permainan", () => {
  it("penanda maksimal 3 dan kembali saat dicabut", () => {
    const { sim, ps } = game(2);
    ps[0].slot = 1;
    place(ps[0], toWorld(60, 0));
    for (let i = 0; i < 5; i++) sim.useTool(ps[0].id);
    expect(sim.markers.size).toBe(MARKERS_PER_PLAYER);
    const [m] = sim.markers.values();
    place(ps[1], m);
    expect(sim.tap(ps[1].id, "pickup", m.id)).toBe(true);
    expect(ps[0].markersLeft).toBe(1);
  });
  it("menang hanya jika semua yang tersambung dan satu kendaraan bermesin sampai", () => {
    const { sim, ps } = game(2);
    const v = sim.spawnVehicleAt("motor", FINISH_S + 6, 0);
    place(ps[0], toWorld(FINISH_S + 4, 2));
    place(ps[1], toWorld(FINISH_S - 40, 0));
    sim.step();
    expect(sim.outcome).toBe("");
    place(ps[1], toWorld(FINISH_S + 4, -2));
    sim.step();
    expect(sim.outcome).toBe("menang");
    expect(sim.result("r").stars).toBe(3);
    expect(v.engine).toBe("hidup");
  });
  it("kalah jika semua kendaraan bermesin mati total atau menit ke-20 lewat", () => {
    const a = game(2);
    a.sim.spawnVehicleAt("motor", 40, 0).engine = "mati";
    a.sim.spawnVehicleAt("gerobak", 50, 0);
    a.sim.step();
    expect(a.sim.outcome).toBe("armada_habis");
    const b = game(2);
    b.sim.spawnVehicleAt("motor", 5, 0);
    b.sim.elapsedMs = 20 * 60_000;
    b.sim.step();
    expect(b.sim.outcome).toBe("evakuasi");
  });
});
