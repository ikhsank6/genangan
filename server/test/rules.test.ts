import { describe, expect, it } from "vitest";
import { HOLES, ITEMS, POINTS, SHIELD, STYLES, styleFor, VEHICLE_TYPES, VEHICLES, WET } from "../../shared/config.ts";
import {
  BUMPS, depthAt, FINISH_S, headingAt, OBSTACLES, RAMPS, rampAt, roadEdge, sectorAt, shallowLane, toRoute, toWorld, TUNNEL
} from "../../shared/map.ts";
import { crank, depthUnder, newRide, stepRide, topSpeed, type RideBody, type RideInput, type RideWorld } from "../../shared/ride.ts";
import { pointsFor, starsFor } from "../../shared/score.ts";
import type { RideEvent } from "../../shared/state.ts";
import type { VehicleType } from "../../shared/config.ts";

const at = (s: number, d: number): RideBody => { const p = toWorld(s, d); return newRide(p.x, p.z, headingAt(s)); };
const calm = (over: Partial<RideWorld> = {}): RideWorld => ({ elapsedMs: 0, holes: [], trash: [], others: [], ...over });
const GAS: RideInput = { throttle: 1, steer: 0, jump: false };
const STILL: RideInput = { throttle: 0, steer: 0, jump: false };
function run(b: RideBody, type: VehicleType, seconds: number, input: RideInput | ((t: number) => RideInput) = GAS, w = calm()): RideEvent[] {
  const seen: RideEvent[] = [];
  for (let i = 0; i < seconds * 30; i++) stepRide(b, type, typeof input === "function" ? input(i) : input, w, (e) => seen.push(e));
  return seen;
}
/** Air sekitar 65 cm di Jalan Rasuna Said, jauh dari rintangan, papan, dan jalur dangkal. */
const DEEP = { s: 655, d: 0 };

describe("peta", () => {
  it("mengubah koordinat jalan ke dunia dan kembali", () => {
    for (const [s, d] of [[5, 2], [180, -3], [440, 1], [700, -5], [1000, 4]] as const) {
      const p = toWorld(s, d);
      const r = toRoute(p.x, p.z);
      expect(r.s).toBeCloseTo(s, 1);
      expect(r.d).toBeCloseTo(d, 1);
    }
  });
  it("punya jalur dangkal yang aman untuk motor di seluruh rute pada menit ke-0", () => {
    for (let s = 5; s < FINISH_S; s += 2) {
      let best = 9;
      for (let d = -roadEdge(s, -1) + 0.6; d < roadEdge(s, 1) - 0.6; d += 0.3) best = Math.min(best, depthAt(s, d, 0));
      expect(best, `s ${s}`).toBeLessThan(VEHICLES.motor.limit!);
    }
    expect(Math.abs(shallowLane(700))).toBeLessThan(roadEdge(700, 1));
  });
  it("mengenali ruas jalannya", () => {
    expect(sectorAt(100).id).toBe(1);
    expect(sectorAt(440).id).toBe(2);
    expect(sectorAt(800).id).toBe(3);
  });
  it("menaruh papan di tempat yang kosong dan terbuka", () => {
    for (const r of RAMPS) {
      expect(rampAt(r.s + r.len - 0.05, r.d)).toBeGreaterThan(r.h * 0.9);
      expect(rampAt(r.s - 0.5, r.d)).toBe(0);
      expect(r.s > TUNNEL.from - 10 && r.s < TUNNEL.to + 5).toBe(false);
      for (const o of OBSTACLES) expect(Math.abs(o.d - r.d) < o.halfW + r.halfW && o.s - o.halfL < r.s + r.len && o.s + o.halfL > r.s).toBe(false);
    }
  });
});

describe("laju", () => {
  it("motor lebih cepat di air dangkal, perahu di air dalam", () => {
    expect(topSpeed("motor", 0.2)).toBeGreaterThan(topSpeed("motor", 0.6));
    expect(topSpeed("perahu", 0.6)).toBeGreaterThan(topSpeed("perahu", 0.2));
    expect(topSpeed("perahu", 0.6)).toBeGreaterThan(topSpeed("motor", 0.6));
  });
  it.each(VEHICLE_TYPES)("%s mencapai laju tertingginya dan berhenti saat gas dilepas", (type) => {
    const b = at(30, 0);
    run(b, type, 2.5);
    expect(b.speed).toBeGreaterThan(topSpeed(type, 0.2) * 0.8);
    run(b, type, 4, STILL);
    expect(Math.abs(b.speed)).toBeLessThan(0.05);
  });
  it("belok kanan mengurangi yaw", () => {
    const b = at(30, 0);
    run(b, "motor", 1);
    const yaw = b.yaw;
    run(b, "motor", 0.4, { throttle: 1, steer: 1, jump: false });
    expect(b.yaw).toBeLessThan(yaw - 0.2);
  });
  it("sampah memperlambat", () => {
    const free = at(30, 0);
    const slow = at(30, 0);
    const trash = Array.from({ length: 30 }, (_, i) => toWorld(30 + i, 0));
    run(free, "motor", 2);
    const seen = run(slow, "motor", 2, GAS, calm({ trash: trash.slice(4) }));
    expect(seen.filter((e) => e === "sampah")).toHaveLength(1);
    expect(slow.speed).toBeLessThan(free.speed * 0.75);
  });
  it("tidak pernah keluar dari jalan", () => {
    for (const steer of [-1, 1]) {
      const b = at(210, 0);
      run(b, "suv", 6, { throttle: 1, steer, jump: false });
      const r = toRoute(b.x, b.z);
      expect(Math.abs(r.d)).toBeLessThan(roadEdge(r.s, steer < 0 ? -1 : 1));
    }
  });
});

describe("basah", () => {
  const limit = VEHICLES.motor.limit!;
  it("naik di air dalam sampai mogok, lalu kering di air dangkal", () => {
    const b = at(DEEP.s, DEEP.d);
    const seen = run(b, "motor", 14, STILL);
    expect(seen).toContain("mogok");
    const fresh = at(30, 0);
    fresh.wet = 60;
    run(fresh, "motor", 3, STILL);
    expect(fresh.wet).toBeLessThan(20);
  });
  it("tidak naik tepat di bawah batas", () => {
    const b = at(DEEP.s, DEEP.d);
    const depth = depthAt(DEEP.s, DEEP.d, 0);
    b.y = depth - limit + 0.05;
    stepRide(b, "motor", STILL, calm());
    expect(b.wet).toBe(0);
    const c = at(DEEP.s, DEEP.d);
    expect(depth).toBeGreaterThan(limit + 0.2);
    stepRide(c, "motor", STILL, calm());
    expect(c.wet).toBeGreaterThan(0);
  });
  it("melompat mengangkat knalpot dari air", () => {
    const b = at(DEEP.s, DEEP.d);
    run(b, "motor", 0.3, { throttle: 0, steer: 0, jump: true });
    expect(b.y).toBeGreaterThan(0.4);
    expect(depthUnder(b, 0)).toBeLessThan(limit);
  });
  it("gerobak dan perahu tidak pernah mogok", () => {
    for (const type of ["gerobak", "perahu"] as const) {
      const b = at(DEEP.s, DEEP.d);
      run(b, type, 20, STILL);
      expect(b.mode).toBe("jalan");
      expect(b.wet).toBe(0);
    }
  });
  it("yang mogok tetap bisa didorong, dan mesinnya hidup setelah diketuk", () => {
    const b = at(30, 0);
    Object.assign(b, { mode: "mogok", wet: 100 });
    run(b, "motor", 1);
    expect(b.speed).toBeGreaterThan(0.8);
    expect(b.speed).toBeLessThanOrEqual(VEHICLES.motor.push + 0.01);
    let taps = 0;
    while (b.mode === "mogok" && taps < 40) { taps++; crank(b); }
    expect(taps).toBeLessThanOrEqual(Math.ceil((100 - WET.startBelow) / WET.tap));
    expect(b.shield).toBe(SHIELD.started);
  });
  it("yang mogok hidup sendiri walau tidak diketuk, jadi permainan tidak pernah buntu", () => {
    const b = at(DEEP.s, DEEP.d);
    Object.assign(b, { mode: "mogok", wet: 100 });
    let t = 0;
    while (b.mode === "mogok" && t < 60) { run(b, "motor", 1, STILL); t++; }
    expect(t).toBeLessThan(25);
  });
  it("kresek knalpot menahan air selama kebalnya ada", () => {
    const b = at(DEEP.s, DEEP.d);
    b.shield = SHIELD.kresek;
    run(b, "motor", SHIELD.kresek - 1, STILL);
    expect(b.wet).toBe(0);
  });
});

describe("lubang", () => {
  const hole = toWorld(50, 0);
  it("menahan sebentar lalu melemparkan keluar", () => {
    const b = at(44, 0);
    const seen = run(b, "motor", 5, GAS, calm({ holes: [hole] }));
    expect(seen.filter((e) => e === "lubang")).toHaveLength(1);
    expect(seen).toContain("lepas");
    expect(toRoute(b.x, b.z).s).toBeGreaterThan(51);
  });
  it("bisa dilompati", () => {
    const b = at(42, 0);
    const seen = run(b, "motor", 4, () => ({ throttle: 1, steer: 0, jump: toRoute(b.x, b.z).s > 47.4 && toRoute(b.x, b.z).s < 50 }), calm({ holes: [hole] }));
    expect(seen).toContain("lompat");
    expect(seen).not.toContain("lubang");
  });
  it("tidak menjebak yang diam di atasnya", () => {
    const b = at(50, 0);
    run(b, "motor", HOLES.seconds + 1, STILL, calm({ holes: [hole] }));
    run(b, "motor", 3, GAS, calm({ holes: [hole] }));
    expect(toRoute(b.x, b.z).s).toBeGreaterThan(52);
  });
});

describe("papan dan atap", () => {
  const roofRamp = RAMPS[1];
  const queue = OBSTACLES.filter((o) => o.macet && Math.abs(o.d - roofRamp.d) < 0.5 && o.s > roofRamp.s && o.s < roofRamp.s + 30);
  it.each(["motor", "suv", "gerobak"] as const)("%s bisa naik ke atap antrean mobil lewat papan", (type) => {
    const b = at(roofRamp.s - 14, roofRamp.d);
    let top = 0;
    let over = 0;
    for (let i = 0; i < 30 * 9; i++) {
      stepRide(b, type, { throttle: 1, steer: 0, jump: rampAt(toRoute(b.x, b.z).s + 0.5, roofRamp.d) === 0 && b.y > 1.1 }, calm());
      top = Math.max(top, b.y);
      if (queue.some((o) => Math.abs(toRoute(b.x, b.z).s - o.s) < o.halfL) && b.y >= queue[0].h - 0.05) over++;
    }
    expect(top).toBeGreaterThan(queue[0].h);
    expect(over).toBeGreaterThan(6);
  });
  it("menabrak mobil dari jalan tidak menembusnya", () => {
    const o = OBSTACLES.find((x) => x.kind === "mobil" && !x.macet)!;
    const b = at(o.s - 9, o.d);
    const seen = run(b, "suv", 4);
    expect(seen).toContain("tabrak");
    expect(toRoute(b.x, b.z).s).toBeLessThan(o.s - o.halfL);
  });
  it("yang jatuh di antara dua mobil digeser ke samping, tidak terjepit", () => {
    const [front, back] = queue;
    for (const type of ["motor", "suv", "gerobak"] as const) for (const off of [-0.6, 0.1, 0.6]) {
      const b = at((front.s + back.s) / 2, front.d + off);
      b.y = 1.5;
      run(b, type, 2, STILL);
      expect(b.y).toBeLessThan(0.05);
      expect(Math.abs(toRoute(b.x, b.z).d - front.d), `${type} ${off}`).toBeGreaterThan(front.halfW + VEHICLES[type].halfW - 0.3);
      run(b, type, 12);
      expect(toRoute(b.x, b.z).s, `${type} ${off}`).toBeGreaterThan(front.s + front.halfL);
    }
  });
  it("polisi tidur melontarkan sedikit", () => {
    const b = at(BUMPS[1] - 10, 1.5);
    const seen = run(b, "motor", 3);
    expect(seen).toContain("polisiTidur");
  });
});

describe("pemain lain", () => {
  it("tidak bisa ditembus dan tidak mengunci", () => {
    const b = at(30, 0);
    const other = { ...at(34, 0), pick: "suv" as const };
    run(b, "motor", 3, GAS, calm({ others: [other] }));
    const gap = Math.hypot(b.x - other.x, b.z - other.z);
    expect(gap).toBeGreaterThan(0.9);
    run(b, "motor", 3, { throttle: 1, steer: 0.5, jump: false }, calm({ others: [other] }));
    expect(toRoute(b.x, b.z).s).toBeGreaterThan(36);
  });
});

describe("nilai", () => {
  it("memberi bintang untuk sampai dan untuk titipan", () => {
    expect(starsFor("evakuasi", 150, 150)).toBe(0);
    expect(starsFor("menang", 0, 150)).toBe(1);
    expect(starsFor("menang", 60, 150)).toBe(2);
    expect(starsFor("menang", 105, 150)).toBe(3);
  });
  it("menghitung titipan, bantuan, dan sisa waktu", () => {
    expect(pointsFor("menang", 10, 2, 400_000)).toBe(10 * POINTS.item + 2 * POINTS.help + 80 * POINTS.second);
    expect(pointsFor("evakuasi", 10, 0, 100_000)).toBe(10 * POINTS.item);
    expect(pointsFor("menang", 0, 0, 900_000)).toBe(0);
  });
  it("rupa yang tidak ada kembali ke rupa pertama", () => {
    expect(styleFor("perahu", 3)).toBe(0);
    expect(styleFor("suv", STYLES.suv.length - 1)).toBe(STYLES.suv.length - 1);
    expect(ITEMS.kresek.value).toBe(0);
  });
});
