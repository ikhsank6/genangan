import { describe, expect, it } from "vitest";
import { EVACUATION_MS, HELP_RANGE, HOLES, ITEMS, LAST_CALL_MS, SHIELD, VEHICLES, WET, type VehicleType } from "../../shared/config.ts";
import { distanceToBox, FINISH_S, headingAt, OBSTACLE_BOXES, OBSTACLES, RAMPS, roadEdge, toRoute, toWorld } from "../../shared/map.ts";
import { Simulation, type PlayerSim, type SimEvent } from "../src/sim/Simulation.ts";

function game(picks: VehicleType[], seed = 5): { sim: Simulation; p: PlayerSim[] } {
  const sim = new Simulation();
  const p = picks.map((pick, i) => Object.assign(sim.addPlayer(`p${i}`, `Pemain ${i}`, "merah"), { pick, status: "main" as const }));
  sim.begin(seed);
  return { sim, p };
}
const put = (p: PlayerSim, s: number, d: number): PlayerSim => Object.assign(p, toWorld(s, d), { yaw: headingAt(s), speed: 0, y: 0, vy: 0 });
function run(sim: Simulation, seconds: number, each?: (t: number) => void): SimEvent[] {
  const seen: SimEvent[] = [];
  for (let t = 0; t < seconds * 30; t++) {
    each?.(t);
    sim.step();
    seen.push(...sim.events);
    sim.events = [];
  }
  return seen;
}
let seq = 1000;
const gas = (sim: Simulation, p: PlayerSim, throttle = 1, jump = false): void => sim.input(p.id, { seq: ++seq, throttle, steer: 0, jump });
const stall = (p: PlayerSim): PlayerSim => Object.assign(p, { mode: "mogok" as const, wet: 100 });
const DEEP = { s: 655, d: 0 };

describe("mulai", () => {
  it("empat pemain berjajar di Pos Siaga tanpa bertumpuk, masing-masing dengan kendaraannya", () => {
    const { sim, p } = game(["motor", "suv", "gerobak", "perahu"]);
    for (const a of p) {
      expect(toRoute(a.x, a.z).s).toBeLessThan(0);
      for (const b of p) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(VEHICLES[a.pick].halfW + VEHICLES[b.pick].halfW);
    }
    expect(sim.holes.length).toBeGreaterThan(25);
    expect(sim.score).toBe(0);
  });
  it("satu pemain cukup", () => {
    const { sim, p: [a] } = game(["motor"]);
    run(sim, 4, () => gas(sim, a));
    expect(toRoute(a.x, a.z).s).toBeGreaterThan(5);
  });
});

describe("titipan", () => {
  it("jumlah dan nilainya sama di semua permainan, semuanya bisa dijangkau", () => {
    const sums = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const { sim } = game(["motor"], seed);
      const kinds = { nasi: 0, obat: 0, kucing: 0, kresek: 0 };
      for (const i of sim.items.values()) {
        kinds[i.kind]++;
        const { s, d } = toRoute(i.x, i.z);
        expect(Math.abs(d)).toBeLessThan(roadEdge(s, d < 0 ? -1 : 1) - 0.4);
        // Yang di jalan tidak ada di dalam mobil dan tidak di atas lubang.
        if (i.y > 0.8) continue;
        for (const b of OBSTACLE_BOXES) expect(distanceToBox(b, i.x, i.z), `seed ${seed} s ${s.toFixed(0)}`).toBeGreaterThan(0.3);
        for (const h of sim.holes) expect(Math.hypot(h.x - i.x, h.z - i.z)).toBeGreaterThan(HOLES.radius);
      }
      sums.add(JSON.stringify([kinds, sim.total]));
    }
    expect(sums.size).toBe(1);
    expect([...sums][0]).toContain('"kucing":1');
  });
  it("diambil dengan melewatinya, sekali saja, dan masuk nilai bersama", () => {
    const { sim, p: [a, b] } = game(["motor", "motor"]);
    const rice = [...sim.items.values()].find((i) => i.kind === "nasi" && i.y < 0.8)!;
    const r = toRoute(rice.x, rice.z);
    put(a, r.s, r.d);
    const seen = run(sim, 0.1);
    expect(seen.filter((e) => e.type === "taken" && e.itemId === rice.id)).toHaveLength(1);
    expect(sim.score).toBeGreaterThanOrEqual(ITEMS.nasi.value);
    const had = sim.score;
    put(a, 5, 0);
    put(b, r.s, r.d);
    expect(run(sim, 0.1).some((e) => e.type === "taken" && e.itemId === rice.id)).toBe(false);
    expect(sim.score).toBe(had);
  });
  it("kucing di atap mobil tidak terambil dari jalan, tetapi terambil dari atap", () => {
    const { sim, p: [a] } = game(["motor"]);
    const cat = [...sim.items.values()].find((i) => i.kind === "kucing")!;
    const { s, d } = toRoute(cat.x, cat.z);
    put(a, s, d + 1.4);
    run(sim, 0.2);
    expect(cat.taken).toBe(false);
    put(a, s, d);
    a.y = OBSTACLES.find((o) => o.macet)!.h;
    run(sim, 0.1);
    expect(cat.taken).toBe(true);
    expect(sim.score).toBeGreaterThanOrEqual(ITEMS.kucing.value);
  });
  it("kresek memberi kebal lalu muncul lagi", () => {
    const { sim, p: [a] } = game(["motor"]);
    const bag = [...sim.items.values()].find((i) => i.kind === "kresek")!;
    const { s, d } = toRoute(bag.x, bag.z);
    put(a, s, d);
    run(sim, 0.1);
    expect(a.shield).toBeGreaterThan(SHIELD.kresek - 0.5);
    put(a, 5, 0);
    run(sim, ITEMS.kresek.again + 0.5);
    expect(bag.taken).toBe(false);
  });
});

describe("mogok dan bantu", () => {
  it("dua orang menghidupkan mesin lebih cepat daripada sendiri, dan yang membantu dicatat", () => {
    const time = (help: boolean): number => {
      const { sim, p: [a, b] } = game(["motor", "motor"]);
      stall(put(a, DEEP.s, DEEP.d));
      put(b, DEEP.s, DEEP.d + (help ? 1.6 : -60));
      let done = 0;
      const seen = run(sim, 8, (t) => {
        if (a.mode !== "mogok") { done ||= t; return; }
        if (t % 6 === 0) { sim.assist(a.id); if (help) sim.assist(b.id); }
      });
      expect(seen.some((e) => e.type === "started" && e.id === a.id && e.by === (help ? b.id : ""))).toBe(true);
      expect(b.helped).toBe(help ? 1 : 0);
      return done;
    };
    expect(time(true)).toBeLessThan(time(false) * 0.7);
  });
  it("bantuan hanya sampai jarak tertentu, di luarnya tombolnya jadi klakson", () => {
    const { sim, p: [a, b] } = game(["motor", "motor"]);
    stall(put(a, 30, 0));
    put(b, 30 + HELP_RANGE + 2, 0);
    sim.assist(b.id);
    expect(sim.events).toEqual([{ type: "horn", id: b.id }]);
    expect(a.wet).toBe(100);
  });
  it("mengetuk lebih cepat dari jatah tidak menambah apa pun", () => {
    const { sim, p: [a] } = game(["motor"]);
    stall(put(a, 30, 0));
    for (let i = 0; i < 100; i++) sim.assist(a.id);
    expect(a.wet).toBeCloseTo(100 - WET.tap * WET.tapsPerSecond, 5);
  });
  it("mogok dihitung sekali per kejadian", () => {
    const { sim, p: [a] } = game(["motor"]);
    put(a, DEEP.s, DEEP.d);
    a.wet = 99;
    run(sim, 2);
    expect(a.mode).toBe("mogok");
    expect(a.stalls).toBe(1);
  });
});

describe("menyusul", () => {
  it("muncul di belakang pemain paling belakang, bukan di lubang, mobil, atau papan", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { sim, p: [a, b] } = game(["motor", "suv"], seed);
      const s = 40 + (seed * 97) % 960;
      put(a, s + 60 > FINISH_S ? s : s + 60, 0);
      put(b, s, 0);
      const c = sim.addPlayer("c", "Telat", "biru");
      const r = toRoute(c.x, c.z);
      expect(r.s).toBeLessThan(s);
      expect(r.s).toBeGreaterThan(s - 45);
      for (const h of sim.holes) expect(Math.hypot(h.x - c.x, h.z - c.z)).toBeGreaterThan(1.5);
      for (const box of OBSTACLE_BOXES) expect(distanceToBox(box, c.x, c.z)).toBeGreaterThan(1.5);
      for (const ramp of RAMPS) expect(r.s > ramp.s - 1 && r.s < ramp.s + ramp.len + 1 && Math.abs(r.d - ramp.d) < ramp.halfW).toBe(false);
      expect(c.late).toBe(true);
    }
  });
  it("empat orang yang menyusul bersamaan tidak bertumpuk", () => {
    const { sim, p: [a] } = game(["motor"]);
    put(a, 220, 0);
    const late = ["x", "y", "z"].map((id) => sim.addPlayer(id, id, "biru"));
    for (const q of late) for (const r of late) if (q !== r) expect(Math.hypot(q.x - r.x, q.z - r.z)).toBeGreaterThan(1.5);
  });
});

describe("akhir", () => {
  it("semua sampai: langsung selesai", () => {
    const { sim, p: [a, b] } = game(["motor", "motor"]);
    put(a, FINISH_S - 0.5, -1.5);
    put(b, FINISH_S - 0.5, 1.5);
    const seen = run(sim, 3, () => { if (!sim.outcome) [a, b].forEach((p) => gas(sim, p)); });
    expect(seen.filter((e) => e.type === "arrived")).toHaveLength(2);
    expect(sim.outcome).toBe("menang");
    expect(sim.result("x").stars).toBe(1);
  });
  it("yang belum sampai diberi 60 detik, lalu tetap menang", () => {
    const { sim, p: [a, b] } = game(["motor", "motor"]);
    put(a, FINISH_S - 0.5, 0);
    const seen = run(sim, LAST_CALL_MS / 1000 - 3, (t) => { if (t < 60) gas(sim, a); });
    expect(seen.some((e) => e.type === "lastCall")).toBe(true);
    expect(sim.outcome).toBe("");
    run(sim, 6);
    expect(sim.outcome).toBe("menang");
    const r = sim.result("x");
    expect(r.players.find((p) => p.id === b.id)!.arrivedMs).toBe(0);
    expect(r.durationMs).toBe(a.arrivedMs);
  });
  it("yang menyusul atau putus tidak ditunggu", () => {
    const { sim, p: [a, b] } = game(["motor", "motor"]);
    sim.addPlayer("c", "Telat", "biru");
    sim.setConnected(b.id, false);
    put(a, FINISH_S - 0.5, 0);
    run(sim, 2, () => gas(sim, a));
    expect(sim.outcome).toBe("menang");
  });
  it("tidak ada yang sampai: dijemput tim penolong", () => {
    const { sim } = game(["motor"]);
    sim.elapsedMs = EVACUATION_MS - 500;
    run(sim, 1);
    expect(sim.outcome).toBe("evakuasi");
    expect(sim.result("x")).toMatchObject({ stars: 0, outcome: "evakuasi" });
  });
  it("kembali ke lobi membersihkan semuanya, dan putaran berikutnya mulai dari nol", () => {
    const { sim, p: [a] } = game(["motor"]);
    put(a, FINISH_S - 0.5, 0);
    run(sim, 2, () => gas(sim, a));
    sim.backToLobby();
    expect([sim.running, sim.holes.length, sim.items.size, a.arrivedMs]).toEqual([false, 0, 0, 0]);
    sim.begin(9);
    expect([sim.score, a.items, a.stalls, sim.elapsedMs]).toEqual([0, 0, 0, 0]);
    expect(toRoute(a.x, a.z).s).toBeLessThan(0);
  });
});

describe("input", () => {
  it("input lama dan input ulang diabaikan", () => {
    const { sim, p: [a] } = game(["motor"]);
    sim.input(a.id, { seq: 10, throttle: 1, steer: 0, jump: false });
    sim.input(a.id, { seq: 9, throttle: -1, steer: 1, jump: true });
    expect(a.input.throttle).toBe(1);
  });
  it("lompatan di antara dua langkah tidak hilang dan hanya terjadi sekali", () => {
    const { sim, p: [a] } = game(["motor"]);
    sim.input(a.id, { seq: 1, throttle: 0, steer: 0, jump: true });
    sim.input(a.id, { seq: 2, throttle: 0, steer: 0, jump: false });
    expect(run(sim, 2).filter((e) => e.type === "ride" && e.kind === "lompat")).toHaveLength(1);
  });
  it("kendaraan berhenti kalau pengemudinya tidak mengirim apa-apa lagi", () => {
    const { sim, p: [a] } = game(["motor"]);
    put(a, 20, 0);
    gas(sim, a);
    run(sim, 0.9);
    expect(a.speed).toBeGreaterThan(2);
    run(sim, 6);
    expect(Math.abs(a.speed)).toBeLessThan(0.05);
  });
});
