import { describe, expect, it } from "vitest";
import { ANGKUT, COMBO_MAX, EVACUATION_MS, HELP_RANGE, HOLES, ITEMS, LAST_CALL_MS, OMBAK, SHIELD, TRICKS, TRUK, VEHICLES, WET, type VehicleType } from "../../shared/config.ts";
import { distanceToBox, FINISH_S, headingAt, LAWAN, OBSTACLE_BOXES, OBSTACLES, roadEdge, tahanDiJalan, toRoute, toWorld } from "../../shared/map.ts";
import { trucksAt, waveIn } from "../../shared/ombak.ts";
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
const gas = (sim: Simulation, p: PlayerSim, throttle = 1): void => sim.input(p.id, { seq: ++seq, throttle, steer: 0 });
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
    expect(p.every((q) => q.aksi.points === 0)).toBe(true);
  });
  it("satu pemain cukup", () => {
    const { sim, p: [a] } = game(["motor"]);
    run(sim, 4, () => gas(sim, a));
    expect(toRoute(a.x, a.z).s).toBeGreaterThan(5);
  });
  it("pemain yang belum menyetir tetap melaju sampai masuk gang", () => {
    for (const type of ["motor", "suv", "gerobak", "perahu"] as const) {
      const { sim, p: [a] } = game([type]);
      let far = -Infinity;
      run(sim, 14, () => {
        gas(sim, a);
        far = Math.max(far, toRoute(a.x, a.z).s);
      });
      expect(far, type).toBeGreaterThan(38);
    }
  });
});

describe("titipan", () => {
  it("jumlah dan nilainya sama di semua permainan, semuanya bisa dijangkau", () => {
    const sums = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const { sim } = game(["motor"], seed);
      const kinds = { nasi: 0, obat: 0, kucing: 0, kresek: 0, angkut: 0 };
      for (const i of sim.items.values()) {
        kinds[i.kind]++;
        const { s, d } = toRoute(i.x, i.z);
        expect(Math.abs(tahanDiJalan(s, d, 0.4) - d)).toBeLessThan(0.05);
        // Yang di jalan tidak ada di dalam mobil dan tidak di atas lubang.
        if (i.y > 0.8) continue;
        const lokasi = `seed ${seed} s ${s.toFixed(0)}`;
        const rintangan = Math.min(...OBSTACLE_BOXES.map((b) => distanceToBox(b, i.x, i.z)));
        const lubang = Math.min(...sim.holes.map((h) => Math.hypot(h.x - i.x, h.z - i.z)));
        expect(rintangan, lokasi).toBeGreaterThan(0.3);
        expect(lubang, lokasi).toBeGreaterThan(HOLES.radius);
      }
      sums.add(JSON.stringify(kinds));
    }
    expect(sums.size).toBe(1);
    expect([...sums][0]).toContain('"kucing":1');
  });
  it("diambil dengan melewatinya, sekali saja, dan memberi poin", () => {
    const { sim, p: [a, b] } = game(["motor", "motor"]);
    const rice = [...sim.items.values()].find((i) => i.kind === "nasi" && i.y < 0.8)!;
    const r = toRoute(rice.x, rice.z);
    put(a, r.s, r.d);
    const seen = run(sim, 0.1);
    expect(seen.filter((e) => e.type === "taken" && e.itemId === rice.id)).toHaveLength(1);
    expect(a.aksi.points).toBeGreaterThanOrEqual(ITEMS.nasi.value);
    const had = a.items;
    put(a, 5, 0);
    put(b, r.s, r.d);
    expect(run(sim, 0.1).some((e) => e.type === "taken" && e.itemId === rice.id)).toBe(false);
    expect(a.items).toBe(had);
  });
  it("kucing di atap mobil terjemput dengan lewat di sampingnya, di permainan mana pun", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { sim, p: [a] } = game(["suv"], seed);
      const cat = [...sim.items.values()].find((i) => i.kind === "kucing")!;
      const { s, d } = toRoute(cat.x, cat.z);
      const sides = [-1, 1].filter((side) => {
        const at = toWorld(s, d + side * 2.25);
        return Math.abs(d + side * 2.25) < roadEdge(s, side as -1 | 1) - 1 && OBSTACLE_BOXES.every((b) => distanceToBox(b, at.x, at.z) > VEHICLES.suv.halfW);
      });
      expect(sides.length, `seed ${seed}`).toBeGreaterThan(0);
      put(a, s, d + sides[0] * 4.5);
      if (OBSTACLE_BOXES.every((b) => distanceToBox(b, a.x, a.z) > 1.2)) {
        run(sim, 0.1);
        expect(cat.taken).toBe(false);
      }
      put(a, s, d + sides[0] * 2.25);
      run(sim, 0.1);
      expect(cat.taken, `seed ${seed}`).toBe(true);
      expect(sim.cat).toBe(true);
    }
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
  it("ojek gerobak mengangkut motor melewati air dalam dengan pelan, dan menghidupkan yang mogok", () => {
    const { sim, p: [a] } = game(["motor"]);
    const cart = [...sim.items.values()].find((i) => i.kind === "angkut")!;
    const { s, d } = toRoute(cart.x, cart.z);
    put(a, s, d);
    Object.assign(a, { mode: "mogok", wet: 100 });
    run(sim, 0.1);
    expect(a.mode).toBe("jalan");
    expect(a.haul).toBeGreaterThan(ANGKUT.seconds - 0.5);
    run(sim, ANGKUT.seconds - 1);
    expect(a.mode).toBe("jalan");
    expect(a.speed).toBeLessThanOrEqual(ANGKUT.laju + 0.01);
    expect(a.wet).toBeLessThan(WET.startBelow);
    run(sim, 1);
    expect(a.haul).toBe(0);
  });
  it("ojek gerobak hanya untuk motor", () => {
    const { sim, p: [a] } = game(["suv"]);
    const cart = [...sim.items.values()].find((i) => i.kind === "angkut")!;
    const { s, d } = toRoute(cart.x, cart.z);
    put(a, s, d);
    run(sim, 0.1);
    expect(cart.taken).toBe(false);
    expect(a.haul).toBe(0);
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
  it("muncul di belakang pemain paling belakang, bukan di lubang atau mobil", () => {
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
    expect(sim.result("x")).toMatchObject({ stars: 2, cat: false });
    expect(sim.result("x").early).toBeGreaterThan(0);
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
    expect([a.aksi.points, a.items, a.stalls, sim.elapsedMs]).toEqual([0, 0, 0, 0]);
    expect(toRoute(a.x, a.z).s).toBeLessThan(0);
  });
});

describe("aksi dan kombo", () => {
  const car = OBSTACLES.findIndex((o) => o.kind === "mobil" && !o.macet);
  const past = (sim: Simulation, p: PlayerSim, space: number): SimEvent[] => {
    sim.holes = [];
    sim.items.clear();
    sim.debris.clear();
    const o = OBSTACLES[car];
    put(p, o.s - 9, o.d + o.halfW + VEHICLES.motor.halfW + space);
    return run(sim, 3, () => gas(sim, p)).filter((e) => e.type === "trick");
  };
  it("melewati mobil dari dekat dihitung mepet, dari jauh tidak", () => {
    const { sim, p: [a] } = game(["motor"]);
    expect(past(sim, a, 1.6)).toEqual([]);
    expect(past(sim, a, 0.4)).toEqual([{ type: "trick", id: a.id, kind: "mepet", points: TRICKS.mepet.points, combo: 1 }]);
    expect(a.aksi.combo).toBe(2);
    // Mobil yang sama tidak memberi poin dua kali.
    expect(past(sim, a, 0.4)).toEqual([]);
  });
  it("menabrak menghapus kombo dan tidak dihitung mepet", () => {
    const { sim, p: [a] } = game(["motor"]);
    a.aksi.combo = 4;
    const o = OBSTACLES[car];
    sim.holes = [];
    put(a, o.s - 9, o.d);
    const seen = run(sim, 2.5, () => gas(sim, a));
    expect(seen.some((e) => e.type === "ride" && e.kind === "tabrak")).toBe(true);
    expect(a.aksi.combo).toBe(1);
  });
  it("masuk lubang menghapus kombo", () => {
    const { sim, p: [a] } = game(["motor"]);
    sim.holes = [{ id: "h0", s: 60, d: -1, ...toWorld(60, -1) }];
    sim.items.clear();
    a.aksi.combo = 3;
    put(a, 46, -1);
    run(sim, 3, () => gas(sim, a));
    expect(a.aksi.combo).toBe(1);
  });
  it("kombo mengalikan titipan dan berhenti di batasnya", () => {
    const { p: [a] } = game(["motor"]);
    for (let i = 0; i < 9; i++) a.aksi.trick("mepet");
    expect(a.aksi.combo).toBe(COMBO_MAX);
    expect(a.aksi.pick(ITEMS.nasi.value)).toBe(ITEMS.nasi.value * COMBO_MAX);
  });
  it("menolong teman memberi poin", () => {
    const { sim, p: [a, b] } = game(["motor", "motor"]);
    stall(put(a, 30, 0));
    put(b, 30, 1.6);
    const seen = run(sim, 6, (t) => { if (t % 5 === 0) sim.assist(b.id); });
    expect(seen).toContainEqual({ type: "trick", id: b.id, kind: "bantu", points: TRICKS.bantu.points, combo: 1 });
  });
});

describe("truk dan ombak", () => {
  /** Di Rasuna Said sampai ombak pertama lewat, dengan laju yang dijaga tetap. */
  const wait = (speed: number, pick: VehicleType = "motor"): { sim: Simulation; p: PlayerSim; seen: SimEvent[] } => {
    const { sim, p: [a] } = game([pick]);
    sim.holes = [];
    sim.items.clear();
    sim.debris.clear();
    a.aksi.combo = 3;
    sim.elapsedMs = 20_000;
    const seen = run(sim, 28, () => {
      put(a, 720, 0);
      Object.assign(a, { speed, wet: 0, shield: 0, mode: "jalan" });
      gas(sim, a, speed ? 1 : 0);
    });
    return { sim, p: a, seen };
  };
  const swept = (seen: SimEvent[]): number => seen.filter((e) => e.type === "ride" && e.kind === "ombak").length;
  const dodged = (seen: SimEvent[]): number => seen.filter((e) => e.type === "trick" && e.kind === "ombak").length;
  it("yang ngebut tersapu dan kehilangan kombo", () => {
    const { p, seen } = wait(6);
    expect([swept(seen), dodged(seen)]).toEqual([1, 0]);
    expect(p.aksi.combo).toBe(1);
  });
  it.each(["motor", "suv", "gerobak", "perahu"] as const)("%s yang pelan lolos dan mendapat poin", (pick) => {
    const { seen } = wait(0, pick);
    expect([swept(seen), dodged(seen)]).toEqual([0, 1]);
  });
  it("menunggu ombak berikutnya di tempat yang sama tidak memberi poin lagi", () => {
    const { sim, p } = wait(0);
    const had = p.aksi.points;
    const seen = run(sim, 40, () => put(p, 720, 0));
    expect([swept(seen), dodged(seen)]).toEqual([0, 0]);
    expect(p.aksi.points).toBe(had);
  });
  it.each(["motor", "suv", "gerobak", "perahu"] as const)("peringatannya cukup untuk %s mengerem dari laju penuh", (pick) => {
    const { sim, p: [a] } = game([pick]);
    sim.holes = [];
    put(a, 720, 0);
    a.speed = VEHICLES[pick].deep;
    // Setengah detik pertama habis untuk membaca peringatannya.
    run(sim, OMBAK.warn, (t) => gas(sim, a, t < 15 ? 1 : -1));
    expect(Math.abs(a.speed)).toBeLessThan(OMBAK.calm);
  });
  it("truk mendorong ke samping, tidak menembus dan tidak menjebak", () => {
    const { sim, p: [a] } = game(["suv"]);
    sim.holes = [];
    put(a, 760, LAWAN!.lane);
    let least = Infinity;
    run(sim, 60, () => {
      const r = toRoute(a.x, a.z);
      for (const t of trucksAt(sim.elapsedMs)) if (t.onRoad && Math.abs(t.s - r.s) < TRUK.halfL) least = Math.min(least, Math.abs(t.d - r.d));
    });
    expect(least).toBeGreaterThan(TRUK.halfW + VEHICLES.suv.halfW - 0.2);
    expect(least).toBeLessThan(20);
  });
  it("truk tidak melewati rintangan mana pun", () => {
    for (let ms = 0; ms < 90_000; ms += 200) for (const t of trucksAt(ms)) for (const b of OBSTACLE_BOXES) expect(distanceToBox(b, t.x, t.z)).toBeGreaterThan(TRUK.halfW);
  });
  it("tidak ada ombak di luar Jalan Rasuna Said", () => {
    for (let ms = 0; ms < 120_000; ms += 500) expect(waveIn(300, 0, 5, ms)).toBe(Infinity);
  });
});

describe("input", () => {
  it("input lama dan input ulang diabaikan", () => {
    const { sim, p: [a] } = game(["motor"]);
    sim.input(a.id, { seq: 10, throttle: 1, steer: 0 });
    sim.input(a.id, { seq: 9, throttle: -1, steer: 1 });
    expect(a.input.throttle).toBe(1);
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
