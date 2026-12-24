import { describe, expect, it } from "vitest";
import { play } from "./helpers/bots.ts";

describe("rute penuh bisa diselesaikan", () => {
  it.each([[1], [2], [3]])("tim SUV menang sebelum filter udara terendam (seed %i)", (seed) => {
    const { minutes, sim } = play("suv", seed);
    expect(sim.outcome).toBe("menang");
    expect(minutes).toBeGreaterThan(5);
    expect(minutes).toBeLessThan(12);
  });
  it.each([[1], [2], [3]])("tim motor menang dengan mendorong di underpass (seed %i)", (seed) => {
    const { minutes, sim } = play("motor", seed);
    expect(sim.outcome).toBe("menang");
    expect(sim.stalls).toBeGreaterThanOrEqual(1);
    expect(minutes).toBeLessThan(18);
  });
});
