import { describe, expect, it } from "vitest";
import { SAFE_POSTS, toWorld } from "../../shared/map.ts";
import { blockedAt, generateHoles } from "../src/sim/holes.ts";

describe("lubang gorong-gorong (PRD 5.4)", () => {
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
