import { describe, expect, it } from "vitest";
import { EARLY_POINTS, HOLES, ITEMS, JAM, RIDE, SHIELD, STYLES, styleFor, VEHICLE_TYPES, VEHICLES, WET } from "../../shared/config.ts";
import {
  BUMPS, depthAt, FINISH_S, headingAt, OBSTACLES, roadEdge, sectorAt, shallowLane, toRoute, toWorld
} from "../../shared/map.ts";
import { board, crank, newRide, stepRide, topSpeed, type RideBody, type RideInput, type RideWorld } from "../../shared/ride.ts";
import { clockAt, earlyPoints, starsFor } from "../../shared/score.ts";
import type { RideEvent } from "../../shared/state.ts";
import type { VehicleType } from "../../shared/config.ts";

const at = (s: number, d: number): RideBody => { const p = toWorld(s, d); return newRide(p.x, p.z, headingAt(s)); };
const calm = (over: Partial<RideWorld> = {}): RideWorld => ({ elapsedMs: 0, holes: [], trash: [], others: [], ...over });
const GAS: RideInput = { throttle: 1, steer: 0 };
const STILL: RideInput = { throttle: 0, steer: 0 };
function run(b: RideBody, type: VehicleType, seconds: number, input: RideInput | ((t: number) => RideInput) = GAS, w = calm()): RideEvent[] {
  const seen: RideEvent[] = [];
  for (let i = 0; i < seconds * 30; i++) stepRide(b, type, typeof input === "function" ? input(i) : input, w, (e) => seen.push(e));
  return seen;
}
/** Air sekitar 65 cm di Jalan Rasuna Said, jauh dari rintangan dan jalur dangkal. */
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
    run(b, "motor", 0.4, { throttle: 1, steer: 1 });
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
      run(b, "suv", 6, { throttle: 1, steer });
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
  it("bisa dihindari dengan belok sedikit", () => {
    const b = at(36, 0);
    const seen = run(b, "motor", 4, () => ({ throttle: 1, steer: toRoute(b.x, b.z).d > -0.8 ? -0.4 : 0 }), calm({ holes: [hole] }));
    expect(toRoute(b.x, b.z).s).toBeGreaterThan(52);
    expect(seen).not.toContain("lubang");
  });
  it("tidak menjebak yang diam di atasnya", () => {
    const b = at(50, 0);
    run(b, "motor", HOLES.seconds + 1, STILL, calm({ holes: [hole] }));
    run(b, "motor", 3, GAS, calm({ holes: [hole] }));
    expect(toRoute(b.x, b.z).s).toBeGreaterThan(52);
  });
});

describe("sesuai kenyataan", () => {
  it("menabrak mobil dari jalan tidak menembusnya", () => {
    const o = OBSTACLES.find((x) => x.kind === "mobil" && !x.macet)!;
    const b = at(o.s - 9, o.d);
    const seen = run(b, "suv", 4);
    expect(seen).toContain("tabrak");
    expect(toRoute(b.x, b.z).s).toBeLessThan(o.s - o.halfL);
  });
  it.each(VEHICLE_TYPES)("roda %s tidak pernah lepas jauh dari jalan", (type) => {
    const b = at(BUMPS[1] - 10, 1.5);
    const seen: RideEvent[] = [];
    let top = 0;
    for (let i = 0; i < 180; i++) {
      stepRide(b, type, GAS, calm({ holes: [toWorld(BUMPS[1] + 5, 1.5)] }), (e) => seen.push(e));
      top = Math.max(top, b.y);
    }
    expect(seen).toContain("polisiTidur");
    expect(seen).toContain("lepas");
    expect(top).toBeLessThan(0.15);
  });
  it("mengerem dari laju penuh berhenti dalam satu setengah detik, lalu mundur pelan", () => {
    const b = at(30, 0);
    run(b, "motor", 2);
    run(b, "motor", 1.5, { throttle: -1, steer: 0 });
    expect(b.speed).toBeLessThanOrEqual(0.4);
    run(b, "motor", 1, { throttle: -1, steer: 0 });
    expect(b.speed).toBeCloseTo(-RIDE.reverse, 1);
  });
  it("mengerem di atas ojek gerobak berarti turun", () => {
    const b = at(30, 0);
    board(b);
    run(b, "motor", 1);
    expect(b.haul).toBeGreaterThan(5);
    run(b, "motor", 0.1, { throttle: -1, steer: 0 });
    expect(b.haul).toBe(0);
  });
});

describe("pemain lain", () => {
  it("tidak bisa ditembus dan tidak mengunci", () => {
    const b = at(30, 0);
    const other = { ...at(34, 0), pick: "suv" as const };
    run(b, "motor", 3, GAS, calm({ others: [other] }));
    const gap = Math.hypot(b.x - other.x, b.z - other.z);
    expect(gap).toBeGreaterThan(0.9);
    run(b, "motor", 3, { throttle: 1, steer: 0.5 }, calm({ others: [other] }));
    expect(toRoute(b.x, b.z).s).toBeGreaterThan(36);
  });
});

describe("nilai", () => {
  it("memberi bintang untuk sampai, tepat waktu, dan kucing yang selamat", () => {
    expect(starsFor("evakuasi", 100_000, true)).toBe(0);
    expect(starsFor("menang", JAM.parMs, false)).toBe(1);
    expect(starsFor("menang", JAM.parMs - 1, false)).toBe(2);
    expect(starsFor("menang", JAM.parMs + 60_000, true)).toBe(2);
    expect(starsFor("menang", 100_000, true)).toBe(3);
  });
  it("menghitung sisa waktu hanya untuk yang sampai", () => {
    expect(earlyPoints("menang", JAM.parMs - 30_000)).toBe(30 * EARLY_POINTS);
    expect(earlyPoints("menang", JAM.parMs + 1)).toBe(0);
    expect(earlyPoints("evakuasi", 10_000)).toBe(0);
  });
  it("jam cerita berjalan dari 18.57 dan tepat 19.00 di batasnya", () => {
    expect(clockAt(0)).toBe("18.57.00");
    expect(clockAt(JAM.parMs)).toBe("19.00.00");
    expect(clockAt(JAM.parMs + 65_900)).toBe("19.01.05");
  });
  it("rupa yang tidak ada kembali ke rupa pertama", () => {
    expect(styleFor("perahu", 3)).toBe(0);
    expect(styleFor("suv", STYLES.suv.length - 1)).toBe(STYLES.suv.length - 1);
    expect(ITEMS.kresek.value).toBe(0);
  });
});
