import { describe, expect, it } from "vitest";
import { VEHICLE_TYPES } from "../../shared/config.ts";
import { playAll } from "./helpers/bots.ts";

describe("satu perjalanan penuh", { timeout: 60_000 }, () => {
  it.each(VEHICLE_TYPES)("%s sendirian sampai ke flyover dalam waktu yang wajar", (type) => {
    for (const seed of [11, 12, 13]) {
      const { sim, ms } = playAll([type], seed);
      expect(sim.outcome, `seed ${seed}`).toBe("menang");
      expect(ms / 1000).toBeGreaterThan(100);
      expect(ms / 1000).toBeLessThan(240);
    }
  });
  it("berempat dengan kendaraan berbeda, sebagian menyetir ceroboh, tetap selesai", () => {
    for (const seed of [21, 22, 23]) {
      const { sim } = playAll(["motor", "suv", "gerobak", "perahu"], seed, 720, [], 3);
      expect(sim.outcome, `seed ${seed}`).toBe("menang");
      const got = [...sim.players.values()];
      expect(got.reduce((n, p) => n + p.items, 0)).toBeGreaterThan(50);
      expect(got.reduce((n, p) => n + p.aksi.count, 0)).toBeGreaterThan(8);
    }
  });
  it("satu orang yang diam tidak membuat yang lain gagal", () => {
    const { sim } = playAll(["motor", "motor"], 31, 720, [1]);
    expect(sim.outcome).toBe("menang");
  });
});
