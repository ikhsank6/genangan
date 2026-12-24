import { describe, expect, it } from "vitest";
import { DT, EVACUATION_MS, KMH, VEHICLES } from "../../shared/config.ts";
import { effortPoints, canFree, canPushAt, pushSpeed } from "../../shared/effort.ts";
import { canStart, effectiveDepth, stepEngine, tryStart, type EngineBody } from "../../shared/engine.ts";
import {
  baseDepth, currentAt, depthAt, FINISH_S, roadEdge, S_MAX, S_MIN, SAFE_POSTS, safeBlend, SHALLOW_HALF_WIDTH, shallowLane, toRoute, toWorld
} from "../../shared/map.ts";
import { scoreFor, starsFor } from "../../shared/score.ts";
import { stepWalker, walkSpeed } from "../../shared/walker.ts";

const engine = (over: Partial<EngineBody> = {}): EngineBody => ({ engine: "hidup", wet: 0, damage: 0, filterFor: 0, ...over });
const motor = VEHICLES.motor;
const MIN = 60_000;

function secondsToStall(throttle: number): number {
  const v = engine();
  for (let i = 1; i < 30 * 200; i++) if (stepEngine(v, motor, { depth: 0.45, throttle, dryers: 0 }, DT) === "stalled") return i * DT;
  return Infinity;
}

describe("mesin dan air (PRD 5.2)", () => {
  it("bertahan sekitar 67 detik saat gas ditahan dan 8 detik saat dilepas", () => {
    expect(secondsToStall(0.45)).toBeCloseTo(66.7, 0);
    expect(secondsToStall(0)).toBeCloseTo(8.3, 0);
    expect(secondsToStall(0.34)).toBeCloseTo(8.3, 0);
    expect(secondsToStall(0.35)).toBeCloseTo(66.7, 0);
  });
  it("batuk mulai 60 dan pulih di bawah 60", () => {
    const v = engine({ wet: 60.5 });
    stepEngine(v, motor, { depth: 0.1, throttle: 0, dryers: 0 }, DT);
    expect(v.engine).toBe("batuk");
    for (let i = 0; i < 10; i++) stepEngine(v, motor, { depth: 0.1, throttle: 0, dryers: 0 }, DT);
    expect(v.engine).toBe("hidup");
  });
  it("mogok setelah filter udara terendam lebih dari 1 detik", () => {
    const v = engine();
    let t = 0;
    while (v.engine !== "mogok" && t < 5) { stepEngine(v, motor, { depth: 0.46, throttle: 1, dryers: 0 }, DT); t += DT; }
    expect(t).toBeGreaterThan(1);
    expect(t).toBeLessThan(1.1);
  });
  it("satu orang butuh 12 detik mengeringkan dari 100 ke 40", () => {
    const v = engine({ engine: "mogok", wet: 100 });
    let t = 0;
    while (v.wet > 40) { stepEngine(v, motor, { depth: 0.1, throttle: 0, dryers: 1 }, DT); t += DT; }
    expect(t).toBeCloseTo(12, 0);
  });
  it("ngebut dan ombak SUV menaikkan air", () => {
    expect(effectiveDepth(0.3, 15 * KMH, false)).toBeCloseTo(0.405, 3);
    expect(effectiveDepth(0.3, 8 * KMH, false)).toBeCloseTo(0.3, 3);
    expect(effectiveDepth(0.3, 0, true)).toBeCloseTo(0.4, 3);
  });
  it("tiga kali memaksa starter berarti mati total", () => {
    const v = engine({ engine: "mogok", wet: 80 });
    expect([1, 2, 3].map(() => tryStart(v, 0.1, motor))).toEqual(["forced", "forced", "dead"]);
    expect(tryStart(v, 0, motor)).toBe("ignored");
  });
  it("starter butuh knalpot di atas air dan basah di bawah 40", () => {
    expect(canStart({ engine: "mogok", wet: 39 }, 0.3, motor)).toBe(true);
    expect(canStart({ engine: "mogok", wet: 40 }, 0.3, motor)).toBe(false);
    expect(canStart({ engine: "mogok", wet: 10 }, 0.31, motor)).toBe(false);
  });
});

describe("tenaga dorong (PRD 5.1 dan 5.3)", () => {
  it("memakai laju dorong dari tabel kendaraan", () => {
    expect([1, 2, 3].map((n) => pushSpeed("motor", n))).toEqual([1.0, 1.6, 1.6]);
    expect([1, 2, 3].map((n) => pushSpeed("suv", n))).toEqual([0.25, 0.6, 1.0]);
    expect([1, 2, 3].map((n) => pushSpeed("gerobak", n))).toEqual([1.0, 1.4, 1.4]);
  });
  it("tim dua orang tidak pernah buntu", () => {
    const none = { pushers: 0, driverGas: false, towed: false, solo: false };
    expect(canFree({ ...none, pushers: 1 })).toBe(false);
    expect(canFree({ ...none, pushers: 1, driverGas: true })).toBe(true);
    expect(canFree({ ...none, pushers: 2 })).toBe(true);
    expect(canFree({ ...none, towed: true })).toBe(true);
    expect(effortPoints({ ...none, pushers: 1, solo: true })).toBe(2);
  });
  it("hanya bisa mendorong sampai kedalaman 0,90 m", () => {
    expect(canPushAt(0.9)).toBe(true);
    expect(canPushAt(0.91)).toBe(false);
  });
});

describe("berjalan di air (PRD 5.5)", () => {
  it("laju mengikuti kedalaman", () => {
    expect([0.29, 0.3, 0.69, 0.7, 0.9, 1.2, 1.21].map(walkSpeed)).toEqual([4, 2, 2, 1, 1, 1, 0.8]);
  });
  it("tidak bisa keluar dari tepi jalan", () => {
    const p = { ...toWorld(60, 0), yaw: 0 };
    const w = { elapsedMs: 0, boxes: [], maxS: S_MAX, anchored: true };
    for (let i = 0; i < 600; i++) stepWalker(p, { moveX: 1, moveY: 0, yaw: p.yaw }, w);
    const r = toRoute(p.x, p.z);
    expect(Math.abs(r.d)).toBeLessThanOrEqual(roadEdge(r.s, 1) + 0.01);
  });
});

describe("peta (PRD 5.6)", () => {
  const sample = (from: number, to: number, keep: (s: number, d: number) => boolean) => {
    const out: number[] = [];
    for (let s = from; s <= to; s += 1) {
      for (let d = -roadEdge(s, -1) + 0.1; d < roadEdge(s, 1) - 0.1; d += 0.25) if (safeBlend(s, d) === 0 && keep(s, d)) out.push(baseDepth(s, d));
    }
    return { min: Math.min(...out), max: Math.max(...out) };
  };
  it("koordinat jalan bolak-balik konsisten", () => {
    for (let s = S_MIN + 2; s < S_MAX - 2; s += 7) {
      for (const d of [-5, 0, 4]) {
        const p = toWorld(s, d);
        const r = toRoute(p.x, p.z);
        expect(r.s).toBeCloseTo(s, 0);
        expect(Math.abs(r.d - d)).toBeLessThan(0.06);
      }
    }
  });
  it("kedalaman awal sesuai tabel sektor", () => {
    const k = sample(24, 338, () => true);
    expect(k.min).toBeGreaterThanOrEqual(0.149);
    expect(k.max).toBeLessThanOrEqual(0.351);
    const u = sample(360, 518, () => true);
    expect(u.max).toBeCloseTo(0.55, 2);
    const shallow = sample(605, 980, (s, d) => Math.abs(d - shallowLane(s)) < SHALLOW_HALF_WIDTH);
    expect(shallow.min).toBeGreaterThanOrEqual(0.179);
    expect(shallow.max).toBeLessThanOrEqual(0.321);
    const main = sample(605, 980, (s, d) => Math.abs(d - shallowLane(s)) > SHALLOW_HALF_WIDTH + 0.95);
    expect(main.min).toBeGreaterThanOrEqual(0.449);
    expect(main.max).toBeLessThanOrEqual(0.651);
  });
  it("underpass merendam filter SUV mulai menit ke-10", () => {
    expect(depthAt(440, 1, 9.9 * MIN)).toBeLessThan(VEHICLES.suv.filter);
    expect(depthAt(440, 1, 10.1 * MIN)).toBeGreaterThan(VEHICLES.suv.filter);
  });
  it("titik terdalam jalur dangkal merendam filter motor setelah menit ke-8,7", () => {
    let deepest = 0;
    for (let s = 605; s < 980; s++) deepest = Math.max(deepest, baseDepth(s, shallowLane(s)));
    const minutes = (VEHICLES.motor.filter - deepest) / 0.015;
    expect(minutes).toBeCloseTo(8.7, 0);
  });
  it("tempat aman tetap bisa dipakai menghidupkan motor di menit ke-15", () => {
    for (const p of SAFE_POSTS) expect(depthAt(p.s, p.d, 15 * MIN), p.name).toBeLessThan(VEHICLES.motor.exhaust);
    expect(baseDepth(FINISH_S + 5, 0)).toBeLessThan(0);
  });
  it("arus hanya ada di Jalan Protokol dan hilang di halte", () => {
    const mag = (s: number, d: number) => { const c = currentAt(s, d, 5 * MIN); return Math.hypot(c.x, c.z); };
    expect(mag(200, 0)).toBe(0);
    expect(mag(450, 0)).toBe(0);
    let max = 0;
    for (let s = 590; s < 990; s++) max = Math.max(max, mag(s, 7));
    expect(max).toBeGreaterThan(1.2);
    expect(max).toBeLessThan(1.6);
    expect(mag(690, -11)).toBeLessThan(0.05);
  });
});

describe("bintang dan skor (PRD 4)", () => {
  const win = { outcome: "menang" as const, elapsedMs: 14 * MIN, arrivedRunning: 2, engineVehicles: 2, stalls: 2, swept: 1 };
  it("memberi bintang sesuai aturan", () => {
    expect(starsFor(win)).toBe(3);
    expect(starsFor({ ...win, stalls: 3 })).toBe(2);
    expect(starsFor({ ...win, arrivedRunning: 1 })).toBe(1);
    expect(starsFor({ ...win, outcome: "evakuasi" })).toBe(0);
  });
  it("menghitung skor", () => {
    expect(scoreFor(win)).toBe(1000 + 1000 + 360 - 200 - 50);
    expect(scoreFor({ ...win, outcome: "evakuasi", elapsedMs: EVACUATION_MS, arrivedRunning: 0 })).toBe(0);
  });
});
