import { describe, expect, it } from "vitest";
import { VEHICLES } from "../../shared/config.ts";
import { distanceToBox, FINISH_S, OBSTACLE_BOXES, OBSTACLES as SEMUA, roadEdge, SAFE_POSTS, safeBlend, shallowLane, toWorld } from "../../shared/map.ts";
import { blockedAt, generateHoles, safePath } from "../src/sim/holes.ts";
import { Simulation } from "../src/sim/Simulation.ts";

describe("lubang gorong-gorong (docs/gameplay.md 5.4)", () => {
  it("1.000 seed selalu punya jalur selebar SUV dan jauh dari titik kembali", { timeout: 60_000 }, () => {
    let fewest = Infinity;
    for (let seed = 1; seed <= 1000; seed++) {
      const holes = generateHoles(seed);
      fewest = Math.min(fewest, holes.length);
      expect(blockedAt(holes), `seed ${seed}`).toBe(-1);
      for (const h of holes) {
        const p = toWorld(h.s, h.d);
        for (const post of SAFE_POSTS) {
          const q = toWorld(post.s, post.d);
          expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThanOrEqual(10);
        }
        expect(h.s).toBeGreaterThan(10);
      }
    }
    expect(fewest).toBeGreaterThan(25);
  });
  it("seed yang sama menghasilkan lubang yang sama, seed lain berbeda", () => {
    expect(generateHoles(7)).toEqual(generateHoles(7));
    expect(generateHoles(7)).not.toEqual(generateHoles(8));
  });
  it("mendeteksi jalan yang tertutup", () => {
    const wall = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => ({ s: 60, d }));
    expect(blockedAt(wall)).toBeGreaterThan(55);
  });
});

describe("macet", () => {
  // Cabangnya diperiksa di rute.test.ts.
  const OBSTACLES = SEMUA.filter((o) => o.ruas === 0);
  const queue = OBSTACLES.filter((o) => o.macet);
  const rows = (s: number) => OBSTACLES.filter((o) => Math.abs(o.s - s) < o.halfL + 0.3);

  it("tidak pernah menutup jalan, jalur dangkal, bahu aman, atau garis finis", () => {
    expect(queue.length).toBeGreaterThan(12);
    for (const o of queue) {
      const side = o.halfW + VEHICLES.suv.halfW;
      if (o.s > 598 && o.s < 982) for (let s = o.s - o.halfL; s <= o.s + o.halfL; s++) expect(Math.abs(o.d - shallowLane(s)), `s=${s}`).toBeGreaterThan(side + 0.3);
      for (const x of [-1, 1]) for (const z of [-1, 1]) expect(safeBlend(o.s + z * o.halfL, o.d + x * o.halfW)).toBe(0);
      expect(Math.abs(o.s - FINISH_S)).toBeGreaterThan(8);
      expect(Math.abs(o.d) + o.halfW).toBeLessThan(roadEdge(o.s, o.d < 0 ? -1 : 1));
    }
  });
  it("selalu menyisakan celah selebar mobil dengan ruang untuk membelok", () => {
    for (const o of queue) {
      const taken = rows(o.s).map((r) => [r.d - r.halfW, r.d + r.halfW] as const).sort((a, b) => a[0] - b[0]);
      let from = -roadEdge(o.s, -1);
      let widest = 0;
      for (const [a, b] of [...taken, [roadEdge(o.s, 1), 99] as const]) {
        widest = Math.max(widest, a - from);
        from = Math.max(from, b);
      }
      expect(widest, `s=${o.s}`).toBeGreaterThan(VEHICLES.suv.halfW * 2 + 1.5);
    }
    expect(safePath([], shallowLane)).not.toBeNull();
  });
  it("motor bisa menyelip di antara dua baris di Rasuna Said", () => {
    const pack = queue.filter((o) => o.s > 600 && o.s < 632);
    const gap = Math.min(...pack.filter((o) => o.d > 2).map((o) => o.d - o.halfW)) - Math.max(...pack.filter((o) => o.d < 2).map((o) => o.d + o.halfW));
    expect(gap).toBeGreaterThan(VEHICLES.motor.halfW * 2 + 0.4);
  });
  it("sampah hanyut tidak muncul di dalam mobil", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const sim = new Simulation();
      sim.begin(seed, seed);
      for (const d of sim.debris.values()) {
        const terdekat = Math.min(...OBSTACLE_BOXES.map((b) => distanceToBox(b, d.x, d.z)));
        expect(terdekat, `seed ${seed}, sampah ${d.id}`).toBeGreaterThan(0.4);
      }
    }
  });
});
