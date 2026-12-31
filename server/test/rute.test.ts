import { afterEach, describe, expect, it } from "vitest";
import { TRUK, VEHICLES } from "../../shared/config.ts";
import {
  arahJalan, asCabang, CABANG, CANAL, distanceToBox, FINISH_S, headingAt, jalanAt, jalurCabang, lebarCabang, MISI, MISI_IDS, OBSTACLE_BOXES, OBSTACLES, pakaiRute,
  roadEdge, ruasAt, RUTE, S_MAX, S_MIN, SAFE_POSTS, safeBlend, shallowLane, tahanDiJalan, toRoute, toWorld, TUNNEL
} from "../../shared/map.ts";
import { trucksAt } from "../../shared/ombak.ts";
import { blockedAt, generateHoles, jalurDangkal, safePath } from "../src/sim/holes.ts";
import { Simulation } from "../src/sim/Simulation.ts";
import { playAll } from "./helpers/bots.ts";

afterEach(() => pakaiRute("mampang"));

describe.each(MISI_IDS)("rute %s", (id) => {
  it("satu tujuan, dan semua jalan menuju ke sana", () => {
    pakaiRute(id);
    expect(RUTE.id).toBe(id);
    expect(SAFE_POSTS[SAFE_POSTS.length - 1].name).toBe(RUTE.tujuan);
    expect(CABANG.length).toBeGreaterThanOrEqual(4);
    for (const c of CABANG) expect(c.to).toBeLessThan(FINISH_S - 30);
    expect(RUTE.sectors[RUTE.sectors.length - 1].to).toBe(FINISH_S);
  });
  it("titik di setiap jalan kembali ke koordinat yang sama", () => {
    pakaiRute(id);
    for (let s = S_MIN + 1; s < S_MAX - 1; s += 1.7) for (const b of jalanAt(s)) for (const d of [b.lo, (b.lo + b.hi) / 2, b.hi]) {
      const p = toWorld(s, d);
      const r = toRoute(p.x, p.z);
      expect(Math.abs(r.s - s), `s=${s} d=${d}`).toBeLessThan(0.6);
      expect(Math.abs(r.d - d), `s=${s} d=${d}`).toBeLessThan(0.4);
    }
  });
  it("cabang keluar dari jalan utama lalu menyambung lagi, tanpa menabrak petak aman atau terowongan", () => {
    pakaiRute(id);
    CABANG.forEach((c, i) => {
      expect(jalanAt(c.from + 1).some((b) => b.ruas === i + 1), c.nama).toBe(false);
      expect(jalanAt(c.to - 1).some((b) => b.ruas === i + 1), c.nama).toBe(false);
      const tengah = (c.from + c.to) / 2;
      expect(ruasAt(tengah, asCabang(c, tengah)), c.nama).toBe(i + 1);
      for (let s = c.from; s <= c.to; s++) {
        const as = asCabang(c, s), w = lebarCabang(c, s);
        for (const d of [as - w, as, as + w]) if (Math.abs(d) > roadEdge(s, c.sisi)) expect(safeBlend(s, d), `${c.nama} s=${s}`).toBe(0);
        // Mulutnya di luar terowongan: di dalamnya cabang harus sudah lepas dari dindingnya.
        if (s > TUNNEL.from && s < TUNNEL.to) expect(Math.abs(as) - w, `${c.nama} s=${s}`).toBeGreaterThan(roadEdge(s, c.sisi) + 0.5);
      }
      // Dua cabang di sisi yang sama tidak berebut tempat.
      for (const q of CABANG) if (q !== c && q.sisi === c.sisi) expect(q.to < c.from || q.from > c.to, `${c.nama} dan ${q.nama}`).toBe(true);
    });
  });
  it("menahan kendaraan di jalan yang sedang dilaluinya, tanpa meloncat ke jalan sebelah", () => {
    pakaiRute(id);
    for (let s = 0; s < FINISH_S; s += 0.5) for (const b of jalanAt(s)) {
      const w = b.hi - b.lo;
      for (const d of [b.lo - 0.4, b.lo + w / 2, b.hi + 0.4]) {
        const at = tahanDiJalan(s, d, 0.95);
        expect(jalanAt(s).some((q) => at >= q.lo && at <= q.hi), `s=${s}`).toBe(true);
        expect(Math.abs(at - d), `s=${s} d=${d}`).toBeLessThan(1.4);
      }
    }
    for (const c of CABANG) for (let s = c.from; s < c.to; s++) expect(Math.abs(arahJalan(s, asCabang(c, s)) - headingAt(s))).toBeLessThan(0.85);
  });
  it("jalan utama dan setiap cabang selalu bisa dilewati mobil, apa pun lubangnya", { timeout: 60_000 }, () => {
    pakaiRute(id);
    let fewest = Infinity;
    for (let seed = 1; seed <= 150; seed++) {
      const holes = generateHoles(seed);
      fewest = Math.min(fewest, holes.length);
      expect(blockedAt(holes), `seed ${seed}`).toBe(-1);
      CABANG.forEach((c, i) => expect(blockedAt(holes, [i + 1]), `seed ${seed}, ${c.nama}`).toBe(-1));
    }
    expect(fewest).toBeGreaterThan(30);
  });
  it("macet menyisakan celah selebar mobil di jalan utama dan di cabang", () => {
    pakaiRute(id);
    for (const o of OBSTACLES) {
      const c = o.ruas ? CABANG[o.ruas - 1] : null;
      const lo = c ? asCabang(c, o.s) - lebarCabang(c, o.s) : -roadEdge(o.s, -1);
      const hi = c ? asCabang(c, o.s) + lebarCabang(c, o.s) : roadEdge(o.s, 1);
      expect(o.d - o.halfW, `${o.kind} s=${o.s}`).toBeGreaterThan(lo - 0.1);
      expect(o.d + o.halfW, `${o.kind} s=${o.s}`).toBeLessThan(hi + 0.1);
      const taken = OBSTACLES.filter((r) => r.ruas === o.ruas && Math.abs(r.s - o.s) < r.halfL + 0.3).map((r) => [r.d - r.halfW, r.d + r.halfW] as const).sort((a, b) => a[0] - b[0]);
      let from = lo, widest = 0;
      for (const [a, b] of [...taken, [hi, 99] as const]) {
        widest = Math.max(widest, a - from);
        from = Math.max(from, b);
      }
      expect(widest, `${o.kind} s=${o.s} ruas ${o.ruas}`).toBeGreaterThan(VEHICLES.suv.halfW * 2 + (o.ruas ? 0.6 : 1.5));
      // Yang mengantre tidak menutup jalur dangkal.
      if (o.macet && o.kind !== "motor" && Math.abs(shallowLane(o.s)) > 1.2 && !c) expect(Math.abs(o.d - shallowLane(o.s)) - o.halfW, `s=${o.s}`).toBeGreaterThan(VEHICLES.suv.halfW + 0.2);
      for (const x of [-1, 1]) for (const z of [-1, 1]) expect(safeBlend(o.s + z * o.halfL, o.d + x * o.halfW), `${o.kind} s=${o.s}`).toBeLessThan(0.6);
    }
  });
  it("tidak ada kendaraan macet di dalam mulut cabang", () => {
    pakaiRute(id);
    CABANG.forEach((c, i) => {
      const jalur = safePath([], jalurDangkal, [i + 1])!;
      for (let s = c.from; s <= c.to; s++) expect(Math.abs(jalur[s] - asCabang(c, s)), `${c.nama} s=${s}`).toBeLessThanOrEqual(lebarCabang(c, s));
      expect(Math.abs(jalurCabang(c, c.from + c.landai) - asCabang(c, c.from + c.landai))).toBeLessThan(1);
    });
  });
  it("truknya tidak melewati rintangan dan ombaknya punya saluran", () => {
    pakaiRute(id);
    if (!RUTE.truk) return void expect(trucksAt(30_000)).toEqual([]);
    expect(CANAL.from).toBeLessThan(CANAL.to);
    for (let ms = 0; ms < 90_000; ms += 200) for (const t of trucksAt(ms)) for (const b of OBSTACLE_BOXES) expect(distanceToBox(b, t.x, t.z), `ms=${ms}`).toBeGreaterThan(TRUK.halfW);
  });
  it("titipan ada di jalan utama dan di setiap cabang, semuanya di dalam jalan", () => {
    const sim = new Simulation(id);
    const jumlah = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      sim.begin(seed, seed * 3);
      jumlah.add(sim.items.size);
      const ruas = new Set<number>();
      for (const i of sim.items.values()) {
        const r = toRoute(i.x, i.z);
        if (i.kind === "kucing") continue;
        ruas.add(ruasAt(r.s, r.d));
        expect(Math.abs(tahanDiJalan(r.s, r.d, 0.5) - r.d), `${i.kind} s=${r.s}`).toBeLessThan(0.3);
      }
      expect(ruas.size).toBe(CABANG.length + 1);
      sim.running = false;
    }
    expect(jumlah.size).toBe(1);
  });
  it("sampai ke tujuan lewat jalan utama", { timeout: 60_000 }, () => {
    for (const pick of ["motor", "suv"] as const) {
      const { sim, ms } = playAll([pick], 41, 720, [], 0, id);
      expect(sim.outcome, pick).toBe("menang");
      expect(ms / 1000).toBeGreaterThan(100);
      expect(ms / 1000).toBeLessThan(260);
    }
  });
});

describe("bebas pilih jalan", () => {
  const semua = MISI.flatMap((m) => m.cabang.map((c, i) => ({ misi: m.id, nama: c.nama, ruas: i + 1 })));
  it.each(semua)("$misi lewat $nama tetap sampai", { timeout: 60_000 }, ({ misi, ruas }) => {
    const ms = [[], [ruas]].map((lewat) => {
      const g = playAll(["suv"], 52, 720, [], 0, misi, lewat);
      expect(g.sim.outcome).toBe("menang");
      return g.ms / 1000;
    });
    // Tidak ada jalan yang jauh lebih cepat atau jauh lebih lambat dari jalan utama.
    expect(Math.abs(ms[1] - ms[0]), ms.join(" ")).toBeLessThan(45);
  });
});

describe("dua ruang dengan misi berbeda di satu proses", () => {
  it("hasilnya sama seperti kalau dijalankan sendiri-sendiri", () => {
    const main = (sim: Simulation): (() => void) => {
      const p = sim.addPlayer("a", "Sari", "merah");
      p.status = "main";
      sim.begin(9);
      let seq = 0;
      return () => { sim.input("a", { seq: ++seq, throttle: 1, steer: Math.sin(seq / 40) * 0.4 }); sim.step(); };
    };
    const jejak = (s: Simulation): number[] => [...s.players.values()].flatMap((p) => [p.x, p.z, p.wet]);
    const sendiri = (["kemang", "mampang"] as const).map((id) => { const s = new Simulation(id); const maju = main(s); for (let i = 0; i < 900; i++) maju(); return jejak(s); });
    const a = new Simulation("kemang"), b = new Simulation("mampang");
    const majuA = main(a), majuB = main(b);
    for (let i = 0; i < 900; i++) { majuA(); majuB(); }
    expect([jejak(a), jejak(b)]).toEqual(sendiri);
  });
  it("misi diganti di lobi, tidak di tengah jalan", () => {
    const sim = new Simulation();
    sim.addPlayer("a", "Sari", "merah");
    sim.pilihMisi("daan-mogot");
    expect(sim.misi).toBe("daan-mogot");
    sim.begin(3);
    sim.pilihMisi("kemang");
    expect(sim.misi).toBe("daan-mogot");
    expect(sim.result("x").misi).toBe("daan-mogot");
  });
});
