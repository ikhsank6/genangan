import { describe, expect, it } from "vitest";
import { VEHICLE_TYPES } from "../../shared/config.ts";
import { playAll } from "./helpers/bots.ts";

describe("satu perjalanan penuh", { timeout: 60_000 }, () => {
  it.each(VEHICLE_TYPES)("%s sendirian sampai ke flyover dalam waktu yang wajar", (type) => {
    for (const seed of [11, 12, 13]) {
      const { sim, ms } = playAll([type], seed);
      expect(sim.outcome, `seed ${seed}`).toBe("menang");
      expect(ms / 1000).toBeGreaterThan(120);
      expect(ms / 1000).toBeLessThan(360);
    }
  });
  it("berempat dengan kendaraan berbeda, sebagian menyetir ceroboh, tetap selesai", () => {
    for (const seed of [21, 22, 23]) {
      const { sim } = playAll(["motor", "suv", "gerobak", "perahu"], seed, 720, [], 3);
      expect(sim.outcome, `seed ${seed}`).toBe("menang");
      expect(sim.score / sim.total).toBeGreaterThan(0.35);
    }
  });
  it("satu orang yang diam tidak membuat yang lain gagal", () => {
    const { sim } = playAll(["motor", "motor"], 31, 720, [1]);
    expect(sim.outcome).toBe("menang");
  });
});
