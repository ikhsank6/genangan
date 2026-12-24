import { describe, expect, it } from "vitest";
import { ITEMS, KMH, SLIP, UPGRADES, WARGA_NAMES, WIN_BONUS, type ItemKind, type UpgradeId, type VehicleType } from "../../shared/config.ts";
import { optionsFor, starterRisk } from "../../shared/interact.ts";
import { distanceToBox, FINISH_S, localToWorld, OBSTACLE_BOXES, roadEdge, SAFE_POSTS, toRoute, toWorld, walkEdge } from "../../shared/map.ts";
import { generateHoles, mulberry32 } from "../src/sim/holes.ts";
import { scatterItems, type ItemSim } from "../src/sim/items.ts";
import { Simulation, type PlayerSim, type SimEvent, type VehicleSim } from "../src/sim/Simulation.ts";

function game(players = 2, upgrades = ""): { sim: Simulation; ps: PlayerSim[] } {
  const sim = new Simulation();
  sim.upgrades = upgrades;
  const ps = Array.from({ length: players }, (_, i) => sim.addPlayer(`p${i}`, `Pemain ${i}`, "kuning"));
  sim.begin(1);
  sim.holes.length = 0;
  sim.debris.clear();
  sim.items.clear();
  return { sim, ps };
}
const place = (o: { x: number; z: number }, at: { x: number; z: number }): void => { o.x = at.x; o.z = at.z; };
const run = (sim: Simulation, seconds: number, each?: () => void): void => {
  for (let i = 0; i < Math.round(seconds * 30); i++) { each?.(); sim.step(); }
};
let seq = 1;
const send = (sim: Simulation, p: PlayerSim, m: Partial<{ moveX: number; moveY: number; yaw: number; throttle: number }>): void =>
  sim.input(p.id, { seq: ++seq, moveX: 0, moveY: 0, yaw: p.yaw, throttle: 0, ...m });
let itemId = 0;
const addItem = (sim: Simulation, kind: ItemKind, at: { x: number; z: number }, name = ITEMS[kind].label): ItemSim => {
  const item: ItemSim = { id: `t${itemId++}`, kind, name, x: at.x, z: at.z, holderId: "", delivered: false, seat: -1, carriers: new Set() };
  sim.items.set(item.id, item);
  return item;
};
const addHole = (sim: Simulation, at: { x: number; z: number }): void => {
  const r = toRoute(at.x, at.z);
  sim.holes.push({ id: `x${sim.holes.length}`, ...at, revealed: false, s: r.s, d: r.d });
};
const opts = (sim: Simulation, p: PlayerSim) => optionsFor(p, {
  elapsedMs: sim.elapsedMs, solo: sim.solo, players: sim.players, vehicles: sim.vehicles, markers: sim.markers, debris: sim.debris,
  items: sim.items, upgrades: sim.upgrades
});
const doTap = (sim: Simulation, p: PlayerSim): string => {
  const t = opts(sim, p).tap;
  if (!t || !sim.tap(p.id, t.action, t.targetId)) throw new Error("tidak ada aksi");
  return t.label;
};
const beside = (v: VehicleSim, side = 1) => localToWorld(v, side * (v.type === "motor" ? 0.75 : v.type === "suv" ? 1.3 : 1.2), 0);
const rear = (sim: Simulation, v: VehicleSim) => localToWorld(v, 0, -sim.spec(v.type).halfL - 0.4);
const board = (sim: Simulation, p: PlayerSim, v: VehicleSim, side = 1): void => {
  place(p, beside(v, side));
  expect(sim.tap(p.id, "enter", v.id)).toBe(true);
};
const seen = (sim: Simulation, type: SimEvent["type"]): SimEvent[] => sim.events.filter((e) => e.type === type);
/** Jalur utama Jalan Protokol, cukup dalam untuk perahu. */
const DEEP = { s: 660, d: 3 };

describe("letak titipan", () => {
  it("lengkap, mulai dari 40 m, bisa dijangkau, dan tidak di atas lubang atau rintangan (1.000 seed)", { timeout: 60_000 }, () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const holes = generateHoles(seed);
      const items = scatterItems(mulberry32(seed * 7919), holes);
      const count = (k: ItemKind): number => items.filter((i) => i.kind === k).length;
      for (const kind of Object.keys(ITEMS) as ItemKind[]) expect(count(kind)).toBe(ITEMS[kind].count);
      for (const i of items) {
        const r = toRoute(i.x, i.z);
        const ok = r.s >= 40 && r.s < FINISH_S && r.d > -walkEdge(r.s, -1) + 0.3 && r.d < roadEdge(r.s, 1) - 0.3 &&
          holes.every((h) => Math.hypot(h.s - r.s, h.d - r.d) > 1.1) && OBSTACLE_BOXES.every((b) => distanceToBox(b, i.x, i.z) > 0.5);
        if (!ok) throw new Error(`seed ${seed}: ${i.kind} di s=${r.s.toFixed(1)} d=${r.d.toFixed(1)}`);
        if (i.kind === "warga" && !SAFE_POSTS.some((p) => r.s > p.from && r.s < p.to)) throw new Error(`seed ${seed}: warga di luar pos aman`);
      }
      const names = items.filter((i) => i.kind === "warga").map((i) => i.name);
      expect(new Set(names).size).toBe(2);
      expect(names.every((n) => WARGA_NAMES.includes(n))).toBe(true);
    }
  });
  it("letaknya bisa diacak terpisah dari seed lubang", () => {
    const at = (scatter: number) => {
      const sim = new Simulation();
      sim.begin(5, scatter);
      return { holes: JSON.stringify(sim.holes), items: JSON.stringify([...sim.items.values()].map((i) => [i.x, i.z])) };
    };
    const [a, b] = [at(1), at(2)];
    expect(a.holes).toBe(b.holes);
    expect(a.items).not.toBe(b.items);
  });
});

describe("menggendong dan menaikkan titipan", () => {
  it("menggendong warga: jalan lebih pelan, tidak bisa mendorong atau memakai alat", () => {
    const { sim, ps: [p, q] } = game();
    const v = sim.spawnVehicleAt("motor", -20, 0);
    place(p, toWorld(-12, 0));
    place(q, toWorld(-12, 2));
    const item = addItem(sim, "warga", toWorld(-11.2, 0), "Bu Sri");
    expect(doTap(sim, p)).toBe("Gendong Bu Sri");
    expect([p.carryId, item.holderId]).toEqual([item.id, p.id]);
    const from = [toRoute(p.x, p.z).s, toRoute(q.x, q.z).s];
    run(sim, 1, () => { send(sim, p, { moveY: 1 }); send(sim, q, { moveY: 1 }); });
    const [slow, fast] = [toRoute(p.x, p.z).s - from[0], toRoute(q.x, q.z).s - from[1]];
    expect(slow / fast).toBeCloseTo(ITEMS.warga.slow, 1);
    expect(p.anim).toBe("gendong");
    expect(Math.hypot(item.x - p.x, item.z - p.z)).toBeLessThan(0.01);
    place(p, rear(sim, v));
    expect(opts(sim, p).hold).toBeNull();
    expect(sim.hold(p.id, "push", v.id, true)).toBe(false);
    addHole(sim, localToWorld(p, 0, 1));
    sim.useTool(p.id);
    expect(sim.holes[0].revealed).toBe(false);
  });
  it("label aksinya sesuai jenis titipan dan kendaraan", () => {
    const { sim, ps: [p] } = game();
    const v = sim.spawnVehicleAt("suv", 60, 0);
    const item = addItem(sim, "dispenser", toWorld(50, 0));
    place(p, toWorld(49.5, 0));
    expect(doTap(sim, p)).toBe("Ambil dispenser");
    expect(opts(sim, p).tap).toMatchObject({ action: "drop", label: "Taruh" });
    place(p, beside(v));
    expect(doTap(sim, p)).toBe("Naikkan ke mobil");
    expect([p.carryId, item.holderId]).toEqual(["", v.id]);
    expect(opts(sim, p).tap).toMatchObject({ action: "enter" });
    place(p, rear(sim, v));
    expect(doTap(sim, p)).toBe("Turunkan dispenser");
    expect(p.carryId).toBe(item.id);
  });
  it("titipan ikut kendaraan yang berjalan", () => {
    const { sim, ps: [p] } = game();
    const v = sim.spawnVehicleAt("suv", 60, 0);
    const item = addItem(sim, "warga", toWorld(60, 3.5), "Bu Sri");
    place(p, item);
    doTap(sim, p);
    place(p, beside(v));
    doTap(sim, p);
    board(sim, p, v);
    run(sim, 4, () => send(sim, p, { throttle: 0.5 }));
    expect(toRoute(item.x, item.z).s).toBeGreaterThan(64);
    expect(Math.hypot(item.x - v.x, item.z - v.z)).toBeLessThan(1.5);
  });
  it("warga dan dispenser memakai kursi, kucing dan paket tidak, kursi pengemudi selalu disisakan", () => {
    const { sim, ps: [p, q] } = game();
    const v = sim.spawnVehicleAt("motor", 60, 0);
    const load = (kind: ItemKind): string => {
      const i = addItem(sim, kind, toWorld(50, 0));
      place(p, i);
      doTap(sim, p);
      place(p, beside(v));
      return doTap(sim, p);
    };
    expect(load("kucing")).toBe("Naikkan ke motor");
    expect(load("paket")).toBe("Naikkan ke motor");
    expect(load("warga")).toBe("Naikkan ke motor");
    expect(load("dispenser")).toBe("Taruh");
    board(sim, q, v, -1);
    expect(v.driverId).toBe(q.id);
    place(p, toWorld(40, 0));
    sim.step();
    place(p, beside(v));
    expect(opts(sim, p).tap?.action).not.toBe("enter");
    expect(sim.tap(p.id, "enter", v.id)).toBe(false);
  });
  it("penumpang tidak pernah menempati kursi titipan", () => {
    const { sim, ps } = game(4);
    const v = sim.spawnVehicleAt("suv", 60, 0);
    const item = addItem(sim, "warga", toWorld(50, 0), "Bu Sri");
    place(ps[0], item);
    doTap(sim, ps[0]);
    place(ps[0], beside(v));
    doTap(sim, ps[0]);
    for (const p of ps.slice(0, 3)) board(sim, p, v);
    expect(new Set([...ps.slice(0, 3).map((p) => p.seat), item.seat]).size).toBe(4);
    place(ps[3], beside(v));
    expect(sim.tap(ps[3].id, "enter", v.id)).toBe(false);
  });
  it("jatuh saat tersangkut, saat berenang, dan saat pemain putus", () => {
    const carry = (at: { x: number; z: number }) => {
      const g = game();
      const item = addItem(g.sim, "paket", at);
      place(g.ps[0], at);
      doTap(g.sim, g.ps[0]);
      return { ...g, item, p: g.ps[0] };
    };
    const a = carry(toWorld(60, 1));
    addHole(a.sim, toWorld(60, 1));
    a.sim.step();
    expect([a.p.anim, a.p.carryId, a.item.holderId]).toEqual(["tersangkut", "", ""]);

    const b = carry(toWorld(700, 5));
    place(b.p, toWorld(700, 10.8));
    run(b.sim, 0.2);
    expect([b.p.anim, b.p.carryId]).toEqual(["berenang", ""]);
    const r = toRoute(b.item.x, b.item.z);
    expect(r.d).toBeLessThan(roadEdge(r.s, 1));

    const c = carry(toWorld(60, 1));
    c.sim.setConnected(c.p.id, false);
    expect([c.p.carryId, c.item.holderId]).toEqual(["", ""]);
    const d = carry(toWorld(60, 1));
    d.sim.removePlayer(d.p.id);
    expect(d.item.holderId).toBe("");
  });
  it("dua orang berebut: hanya yang pertama mendapatkannya", () => {
    const { sim, ps: [p, q] } = game();
    const item = addItem(sim, "kucing", toWorld(60, 0));
    place(p, toWorld(59.5, 0));
    place(q, toWorld(60.5, 0));
    expect(sim.tap(p.id, "take", item.id)).toBe(true);
    expect(sim.tap(q.id, "take", item.id)).toBe(false);
    expect(item.holderId).toBe(p.id);
  });
});

describe("kas armada", () => {
  const finishWith = (outcome: "menang" | "evakuasi" | "armada_habis") => {
    const { sim, ps } = game();
    const v = sim.spawnVehicleAt("suv", FINISH_S - 30, 0);
    const [cat, box, left] = [addItem(sim, "kucing", toWorld(1000, 0)), addItem(sim, "paket", toWorld(1001, 0)), addItem(sim, "warga", toWorld(500, 0), "Bu Sri")];
    place(ps[0], cat);
    sim.tap(ps[0].id, "take", cat.id);
    place(ps[0], toWorld(FINISH_S + 3, 0));
    place(ps[1], box);
    sim.tap(ps[1].id, "take", box.id);
    place(ps[1], beside(v));
    doTap(sim, ps[1]);
    sim.step();
    expect([cat.delivered, box.delivered, ps[0].carryId]).toEqual([true, false, ""]);
    if (outcome === "menang") {
      board(sim, ps[1], v);
      for (let i = 0; i < 30 * 30 && !sim.outcome; i++) { send(sim, ps[1], { throttle: 0.6 }); sim.step(); }
    } else {
      if (outcome === "evakuasi") sim.elapsedMs = 20 * 60_000;
      else v.engine = "mati";
      sim.step();
    }
    expect(sim.outcome).toBe(outcome);
    return { sim, ps, left, result: sim.result("r") };
  };
  it("menang: semua yang sampai ditambah bonus", () => {
    const { sim, ps, left, result } = finishWith("menang");
    expect(result.earned).toBe(ITEMS.kucing.value + ITEMS.paket.value + WIN_BONUS);
    expect(result.money).toBe(result.earned);
    expect(left.delivered).toBe(false);
    expect(result.items).toHaveLength(3);
    expect(result.items.find((i) => i.kind === "warga")).toEqual({ kind: "warga", name: "Bu Sri", value: ITEMS.warga.value, delivered: false });
    expect(result.players.map((p) => p.itemsCarried)).toEqual([1, 1]);
    expect(seen(sim, "itemDelivered")).toHaveLength(2);
    expect(ps).toHaveLength(2);
  });
  it.each(["evakuasi", "armada_habis"] as const)("%s: yang sudah sampai tetap dibayar, tanpa bonus", (outcome) => {
    const { sim, result } = finishWith(outcome);
    expect(result.earned).toBe(ITEMS.kucing.value);
    sim.step();
    expect(sim.result("r").money).toBe(ITEMS.kucing.value);
  });
  it("kas dan peningkatan bertahan setelah main lagi, titipan tidak", () => {
    const { sim } = finishWith("menang");
    expect(sim.buyUpgrade("dayung", "Sari")).toBe("closed");
    sim.backToLobby();
    expect(sim.items.size).toBe(0);
    expect(sim.buyUpgrade("tempel", "Sari")).toBe("poor");
    expect(sim.buyUpgrade("dayung", "Sari")).toBe("ok");
    expect(sim.buyUpgrade("dayung", "Sari")).toBe("owned");
    const left = ITEMS.kucing.value + ITEMS.paket.value + WIN_BONUS - UPGRADES.dayung.price;
    expect([sim.money, sim.upgrades]).toEqual([left, "dayung"]);
    expect(seen(sim, "upgradeBought")).toEqual([{ type: "upgradeBought", id: "dayung", name: "Sari" }]);
    sim.begin(2);
    expect([sim.money, sim.upgrades, sim.items.size]).toEqual([left, "dayung", 7]);
    expect(sim.buyUpgrade("snorkel", "Sari")).toBe("closed");
  });
  it("muatan gandengan dihitung begitu penariknya sampai", () => {
    const { sim, ps } = game();
    const suv = sim.spawnVehicleAt("suv", FINISH_S + 1, 0);
    const cart = sim.spawnVehicleAt("gerobak", FINISH_S - 7, 0);
    cart.towedBy = suv.id;
    const item = addItem(sim, "paket", cart);
    item.holderId = cart.id;
    ps.forEach((p) => place(p, toWorld(FINISH_S + 4, 2)));
    sim.step();
    expect(sim.outcome).toBe("menang");
    expect(item.delivered).toBe(true);
  });
});

describe("peningkatan bengkel", () => {
  it("snorkel: motor tahan di 0,45 m dan starternya aman di 0,4 m", () => {
    const stalled = (upgrades: string): boolean => {
      const { sim } = game(2, upgrades);
      const v = sim.spawnVehicleAt("motor", 440, 2);
      run(sim, 5);
      expect(sim.depthUnder(v)).toBeGreaterThan(0.45);
      return v.engine === "mogok";
    };
    expect([stalled(""), stalled("snorkel")]).toEqual([true, false]);
    const v = { ...toWorld(380, 0), type: "motor", wet: 10 } as unknown as VehicleSim;
    expect(starterRisk(v, 0)).not.toBe("");
    expect(starterRisk(v, 0, "snorkel")).toBe("");
  });
  it.each([["", 5], ["dayung", 8], ["dayung,tempel", 12]])("perahu dengan '%s' melaju %i km/jam", (upgrades, kmh) => {
    const { sim, ps: [p] } = game(2, upgrades);
    const v = sim.spawnVehicleAt("perahu", 600, 3);
    board(sim, p, v);
    let top = 0;
    run(sim, 6, () => { send(sim, p, { throttle: 1 }); top = Math.max(top, v.speed); });
    expect(top / KMH).toBeCloseTo(kmh, 0);
  });
  it.each([["", true], ["offroad", false]])("mobil di lubang dengan '%s', pengemudi menahan gas sendirian: tetap macet = %s", (upgrades, stuck) => {
    const { sim, ps: [p] } = game(2, upgrades);
    const v = sim.spawnVehicleAt("suv", 60, 0);
    board(sim, p, v);
    addHole(sim, localToWorld(v, -0.75, 1.4));
    sim.step();
    expect(v.stuck).toBe(true);
    run(sim, 2, () => send(sim, p, { throttle: 0.6 }));
    expect(v.stuck).toBe(stuck);
  });
  it("ban off-road tanpa pengemudi tetap butuh dua orang", () => {
    const { sim, ps: [p] } = game(2, "offroad");
    const v = sim.spawnVehicleAt("suv", 60, 0);
    addHole(sim, localToWorld(v, -0.75, 1.4));
    sim.step();
    place(p, rear(sim, v));
    expect(sim.hold(p.id, "push", v.id, true)).toBe(true);
    run(sim, 3);
    expect(v.stuck).toBe(true);
  });
  it("winch membebaskan motor dan teman yang tersangkut dalam 1,5 detik", () => {
    const { sim, ps: [p, q] } = game(2, "winch");
    const suv = sim.spawnVehicleAt("suv", 60, 0);
    const motor = sim.spawnVehicleAt("motor", 68, 0);
    addHole(sim, localToWorld(motor, 0, 0.65));
    board(sim, p, suv);
    sim.step();
    expect(motor.stuck).toBe(true);
    expect(opts(sim, p).hold).toEqual({ action: "winch", targetId: motor.id, label: "Derek motor" });
    expect(sim.hold(p.id, "winch", motor.id, true)).toBe(true);
    run(sim, 1.3);
    expect(motor.stuck).toBe(true);
    run(sim, 0.4);
    expect([motor.stuck, p.action]).toEqual([false, ""]);

    const at = toWorld(54, 1);
    addHole(sim, at);
    place(q, at);
    sim.step();
    expect(opts(sim, p).hold).toEqual({ action: "winch", targetId: q.id, label: "Derek Pemain 1" });
    sim.hold(p.id, "winch", q.id, true);
    run(sim, 1.6);
    expect(q.anim).not.toBe("tersangkut");
    expect(opts(sim, p).hold).toBeNull();
  });
  it("winch butuh peningkatan, mesin hidup, pengemudi, dan jarak 10 m", () => {
    const setup = (upgrades: string, s: number) => {
      const { sim, ps } = game(2, upgrades);
      const suv = sim.spawnVehicleAt("suv", 60, 0);
      const motor = sim.spawnVehicleAt("motor", s, 0);
      motor.stuck = true;
      board(sim, ps[0], suv);
      board(sim, ps[1], suv, -1);
      return { sim, ps, suv, can: (p: PlayerSim) => sim.hold(p.id, "winch", motor.id, true) };
    };
    const none = setup("", 68);
    expect(none.can(none.ps[0])).toBe(false);
    const far = setup("winch", 71);
    expect(far.can(far.ps[0])).toBe(false);
    const g = setup("winch", 68);
    expect(g.can(g.ps[1])).toBe(false);
    g.suv.engine = "mogok";
    expect(g.can(g.ps[0])).toBe(false);
    g.suv.engine = "hidup";
    expect(g.can(g.ps[0])).toBe(true);
    expect(g.sim.tap(g.ps[0].id, "exit", g.suv.id)).toBe(true);
    expect(g.ps[0].action).toBe("");
  });
});

describe("keseimbangan", () => {
  const crew = (type: VehicleType, people: number, upgrades = "") => {
    const g = game(4, upgrades);
    const v = g.sim.spawnVehicleAt(type, type === "perahu" ? DEEP.s : 60, type === "perahu" ? DEEP.d : 0);
    const riders = g.ps.slice(0, people);
    riders.forEach((p, i) => board(g.sim, p, v, i % 2 ? -1 : 1));
    return { ...g, v, riders };
  };
  /** Detik sampai terbalik, atau Infinity. */
  const lean = (g: ReturnType<typeof crew>, seconds: number, x: (p: PlayerSim) => number): number => {
    for (let i = 1; i <= seconds * 30; i++) {
      for (const p of g.riders) send(g.sim, p, { moveX: x(p) });
      g.sim.step();
      if (g.v.flipped) return i / 30;
    }
    return Infinity;
  };
  it.each([["perahu", 1], ["perahu", 2], ["perahu", 3], ["perahu", 4], ["gerobak", 1], ["gerobak", 3]] as const)(
    "%s dengan %i orang yang duduk diam stabil", (type, people) => {
      const g = crew(type, people);
      let worst = 0;
      expect(lean(g, 20, () => { worst = Math.max(worst, Math.abs(g.v.tilt)); return 0; })).toBe(Infinity);
      expect(worst).toBeLessThan(people === 2 && type === "perahu" ? 0.6 : 0.45);
    });
  it.each([["perahu", 4, 1], ["perahu", 4, -1], ["perahu", 3, 1], ["gerobak", 3, 1], ["gerobak", 2, -1]] as const)(
    "%s dengan %i orang condong ke sisi yang sama (%i) terbalik dalam 1,5 sampai 2,5 detik", (type, people, side) => {
      const g = crew(type, people);
      const t = lean(g, 6, () => side);
      expect(t).toBeGreaterThanOrEqual(1.4);
      expect(t).toBeLessThanOrEqual(2.6);
      expect(Math.sign(g.v.tilt)).toBe(-side);
    });
  it("pengemudi perahu yang menyetir penuh sendirian tidak membalikkannya", () => {
    const g = crew("perahu", 1, "tempel");
    let worst = 0;
    run(g.sim, 15, () => { send(g.sim, g.ps[0], { moveX: 1, throttle: 1 }); worst = Math.max(worst, Math.abs(g.v.tilt)); });
    expect(g.v.flipped).toBe(false);
    expect(worst).toBeGreaterThan(0.05);
  });
  it("condong ke arah berlawanan menahan kemiringan", () => {
    const g = crew("gerobak", 2);
    expect(lean(g, 10, (p) => (p === g.riders[0] ? 1 : -1))).toBe(Infinity);
    expect(Math.abs(g.v.tilt)).toBeLessThan(0.05);
  });
  it("gerobak kosong yang diam tegak lagi", () => {
    const { sim } = game();
    const v = sim.spawnVehicleAt("gerobak", 60, 0);
    v.tilt = 0.8;
    run(sim, 6);
    expect(Math.abs(v.tilt)).toBeLessThan(0.05);
  });
  it("terbalik: orang, titipan, dan motor muatan terlempar, lalu dibalikkan dua orang", () => {
    const g = crew("perahu", 2);
    const { sim, v, ps } = g;
    const motor = sim.spawnVehicleAt("motor", 640, 3);
    motor.carrierId = v.id;
    motor.collider.setEnabled(false);
    v.cargoId = motor.id;
    const cat = addItem(sim, "kucing", v);
    cat.holderId = v.id;
    v.tilt = 0.99;
    v.tiltRate = 3;
    sim.step();
    expect(v.flipped).toBe(true);
    expect(ps.slice(0, 2).map((p) => p.vehicleId)).toEqual(["", ""]);
    expect([v.driverId, v.cargoId, motor.carrierId, cat.holderId]).toEqual(["", "", "", ""]);
    expect(motor.collider.isEnabled()).toBe(true);
    for (const o of [ps[0], ps[1], cat]) {
      const d = Math.hypot(o.x - v.x, o.z - v.z);
      expect(d).toBeGreaterThan(0.9);
      expect(d).toBeLessThan(4);
    }
    sim.step();
    expect(ps[0].anim).toBe("terpeleset");
    run(sim, 1);
    const from = { x: v.x, z: v.z };
    place(ps[0], beside(v));
    sim.items.clear();
    expect(opts(sim, ps[0])).toEqual({ tap: null, hold: { action: "flip", targetId: v.id, label: "Balikkan perahu" } });
    expect(sim.tap(ps[0].id, "enter", v.id)).toBe(false);
    sim.hold(ps[0].id, "flip", v.id, true);
    run(sim, 3);
    expect(v.flipped).toBe(true);
    expect(Math.hypot(v.x - from.x, v.z - from.z)).toBeLessThan(0.05);
    place(ps[1], beside(v, -1));
    expect(sim.hold(ps[1].id, "flip", v.id, true)).toBe(true);
    run(sim, 1.6);
    expect([v.flipped, v.tilt, ps[0].action, ps[1].action]).toEqual([false, expect.closeTo(0, 1), "", ""]);
    expect(seen(sim, "vehicleFlipped")).toHaveLength(1);
    expect(seen(sim, "vehicleRighted")).toHaveLength(1);
  });
  it("satu pemain tersisa bisa membalikkan gerobak sendiri", () => {
    const { sim, ps: [p, q] } = game();
    const v = sim.spawnVehicleAt("gerobak", 60, 0);
    v.flipped = true;
    sim.setConnected(q.id, false);
    place(p, beside(v));
    expect(opts(sim, p).hold?.label).toBe("Balikkan gerobak");
    sim.hold(p.id, "flip", v.id, true);
    run(sim, 1.7);
    expect(v.flipped).toBe(false);
  });
});

describe("tergelincir (tarik gas stabil)", () => {
  const ride = (throttle: number, steer: number, seconds: number) => {
    const { sim, ps: [p] } = game();
    const v = sim.spawnVehicleAt("motor", 20, 0);
    board(sim, p, v);
    let top = 0;
    // Setir diayun supaya motor tetap di jalan, tetapi tiap banting tetap penuh.
    run(sim, seconds, () => {
      const flip = Math.floor(sim.elapsedMs / 900) % 2 ? 1 : -1;
      send(sim, p, { throttle, moveX: steer * flip });
      top = Math.max(top, v.speed / KMH);
    });
    return { slips: seen(sim, "vehicleSlipped").length, top, sim, p, v };
  };
  it.each([[8 / 15], [10 / 15]])("gas %f (8 sampai 10 km/jam) dengan setir penuh selalu aman", (throttle) => {
    const r = ride(throttle, 1, 25);
    expect(r.slips).toBe(0);
    expect(r.top).toBeGreaterThan(7);
  });
  it("gas penuh lurus aman, gas penuh dengan setir dibanting tergelincir", () => {
    expect(ride(1, 0.3, 15).slips).toBe(0);
    const r = ride(1, 1, 15);
    expect(r.top).toBeGreaterThan(SLIP.from / KMH);
    expect(r.slips).toBeGreaterThan(0);
  });
  it("saat tergelincir setir tidak mempan, laju turun, dan pulih setelah 1,2 detik", () => {
    const { sim, ps: [p] } = game();
    const v = sim.spawnVehicleAt("motor", 20, 0);
    board(sim, p, v);
    for (let i = 0; i < 600 && !v.slipping; i++) { send(sim, p, { throttle: 1, moveX: v.speed > SLIP.from ? 1 : 0 }); sim.step(); }
    expect(v.slipping).toBe(true);
    const [yaw, speed] = [v.yaw, v.speed];
    let left = 0;
    while (v.slipping) { send(sim, p, { throttle: 1, moveX: 1 }); sim.step(); left++; }
    expect(left / 30).toBeCloseTo(SLIP.seconds, 1);
    expect(v.speed).toBeLessThan(speed * 0.4);
    expect(Math.abs(v.yaw - yaw)).toBeLessThan(0.15);
  });
  it("mobil tidak tergelincir", () => {
    const { sim, ps: [p] } = game();
    const v = sim.spawnVehicleAt("suv", 20, 0);
    board(sim, p, v);
    run(sim, 6, () => send(sim, p, { throttle: 1, moveX: 1 }));
    expect(v.slipping).toBe(false);
  });
});
