import { HOLES, ITEMS, MOTOR_STYLES } from "../../shared/config.ts";
import { FINISH_S, headingAt, pakaiRute, toRoute, toWorld, type RoutePoint } from "../../shared/map.ts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KICKED } from "../src/ArmadaRoom.ts";
import { depart, Harness, me, ORIGIN, sleep, until, type ArmadaClientRoom } from "./helpers/net.ts";
import type { PlayerSim, Simulation } from "../src/sim/Simulation.ts";
import { matchMaker } from "@colyseus/core";

let h: Harness;
beforeAll(async () => { h = await Harness.start(); });
afterAll(async () => { await h.server.stop(); });

const simOf = (room: ArmadaClientRoom): Simulation => (matchMaker.getLocalRoomById(room.roomId) as unknown as { sim: Simulation }).sim;
/** Tes berjalan di proses yang sama dengan server, jadi rutenya dipasang lagi dulu: ruang lain bisa sedang memakai rute lain. */
const put = (p: PlayerSim, s: number, d: number): PlayerSim => {
  pakaiRute("mampang");
  return Object.assign(p, toWorld(s, d), { yaw: headingAt(s), speed: 0 });
};
const letak = (x: number, z: number): RoutePoint => {
  pakaiRute("mampang");
  return toRoute(x, z);
};
/** Kode penutup saat klien langsung membuka soket lagi, seperti sambung ulang otomatis SDK. */
const closeCode = (room: ArmadaClientRoom, token: string): Promise<number> => new Promise((resolve, reject) => {
  const url = `${h.url.replace("http", "ws")}/x/${room.roomId}?sessionId=${room.sessionId}&reconnectionToken=${token.split(":")[1]}&skipHandshake=1`;
  const socket = new WebSocket(url, { headers: { origin: ORIGIN } } as never);
  socket.addEventListener("close", (e) => resolve(e.code));
  setTimeout(() => reject(new Error("soket tidak ditutup")), 3000).unref();
});
const crew = async (n: number, visibility = "private") => {
  const guests = await Promise.all(Array.from({ length: n }, (_, i) => h.guest(`Tamu ${i + 1}`)));
  const { code, room } = await h.create(guests[0], visibility);
  const rooms = [room];
  for (const g of guests.slice(1)) rooms.push(await h.join(g, code));
  return { guests, code, rooms };
};

describe.concurrent("ruang armada", { timeout: 60_000 }, () => {
  it("MP-1: pemain B terlihat di layar A dalam 1 detik", async () => {
    const [a, b] = await Promise.all([h.guest("Sari"), h.guest("Budi")]);
    const { code, room } = await h.create(a);
    const rb = await h.join(b, code);
    const ms = await until(() => room.state.players.get(rb.sessionId)?.name === "Budi" && room.state.players.get(rb.sessionId)?.status === "lobi", 1000);
    expect(ms).toBeLessThan(1000);
  });

  it("MP-2: pemain yang masuk belakangan melihat pemain, kendaraan, dan kode yang sama", async () => {
    const { rooms: [a], code } = await crew(1);
    a.send("pick", { type: "suv", style: 2 });
    await until(() => me(a).pick === "suv");
    const b = await h.join(await h.guest("Telat"), code);
    await until(() => b.state.players.size === 2 && a.state.players.size === 2);
    const dump = (r: ArmadaClientRoom) => {
      const out: unknown[] = [r.state.code, r.state.hostId, r.state.phase];
      r.state.players.forEach((p) => out.push([p.id, p.name, p.pick, p.style, p.x, p.z]));
      return out;
    };
    await until(() => JSON.stringify(dump(a)) === JSON.stringify(dump(b)));
  });

  it("MP-4: posisi kendaraan yang melaju di kedua layar selisih paling banyak 0,5 m", async () => {
    const { rooms: [a, b] } = await crew(2);
    await depart(a, [b], ["motor", "suv"]);
    let seq = 0;
    const timer = setInterval(() => a.send("input", { seq: ++seq, throttle: 1, steer: 0 }), 33);
    const from = me(a).z;
    await sleep(2000);
    clearInterval(timer);
    a.send("input", { seq: ++seq, throttle: 0, steer: 0 });
    await sleep(100);
    // Dibandingkan tepat saat patch tiba. Di antara dua patch servernya sudah maju lagi, dan itu bukan selisih jaringan.
    await new Promise((r) => a.onStateChange.once(r));
    const real = simOf(a).players.get(a.sessionId)!;
    const [va, vb] = [a, b].map((r) => r.state.players.get(a.sessionId)!);
    expect(Math.abs(va.z - from)).toBeGreaterThan(3);
    expect(Math.hypot(va.x - vb.x, va.z - vb.z)).toBeLessThanOrEqual(0.5);
    expect(Math.hypot(va.x - real.x, va.z - real.z)).toBeLessThanOrEqual(0.5);
    expect(va.seq).toBeGreaterThan(20);
  });

  it("misi: tuan rumah menggantinya di lobi, semua orang pindah, yang lain dan isian salah diabaikan", async () => {
    const { rooms: [a, b] } = await crew(2);
    expect(b.state.misi).toBe("mampang");
    b.send("misi", { id: "kemang" });
    for (const m of [{ id: "semanggi" }, { id: 2 }, { id: "" }, {}, null, "kemang"]) a.send("misi", m as any);
    a.send("misi", { id: "daan-mogot" });
    await until(() => a.state.misi === "daan-mogot" && b.state.misi === "daan-mogot");
    await depart(a, [b], ["motor", "motor"]);
    a.send("misi", { id: "kemang" });
    await sleep(200);
    expect(b.state.misi).toBe("daan-mogot");
    expect(simOf(a).misi).toBe("daan-mogot");
  });

  it("MP-5: menyambung lagi kembali ke kendaraan, posisi, dan titipan yang sama", async () => {
    const { rooms: [a, b] } = await crew(2);
    await depart(a, [b], ["motor", "gerobak"]);
    const pb = put(simOf(a).players.get(b.sessionId)!, 60, 0);
    pb.items = 4;
    const token = b.reconnectionToken;
    b.connection.close();
    await until(() => a.state.players.get(b.sessionId)?.status === "putus");
    expect(a.state.players.get(b.sessionId)!.timer).toBeGreaterThan(55);
    const again = (await h.client().reconnect(token)) as ArmadaClientRoom;
    again.onMessage("*", () => undefined);
    await until(() => !!again.state?.players?.get(again.sessionId));
    again.send("loaded", { pct: 100 });
    expect(again.sessionId).toBe(b.sessionId);
    await until(() => a.state.players.get(b.sessionId)?.status === "main");
    expect([me(again).pick, me(again).items >= 4]).toEqual(["gerobak", true]);
    expect(Math.abs(letak(me(again).x, me(again).z).s - 60)).toBeLessThan(3);
  });

  it("MP-6: pemain kelima ditolak", async () => {
    const { code } = await crew(4);
    const g = await h.guest("Kelima");
    const r = await h.api("POST", `/rooms/${code}/join`, { token: g.token });
    expect(r.status).toBe(409);
    expect(r.body.error).toEqual({ code: "ROOM_FULL", message: "Armada sudah penuh" });
  });

  it("MP-7: chat sampai ≤ 500 ms, tidak ke yang membisukan, kata kasar disamarkan, dibatasi 5 per 10 detik", async () => {
    const { rooms: [a, b, c] } = await crew(3);
    const got: Record<string, string[]> = { b: [], c: [] };
    const notices: string[] = [];
    b.onMessage("chat", (m: any) => got.b.push(m.text));
    c.onMessage("chat", (m: any) => got.c.push(m.text));
    a.onMessage("notice", (m: any) => notices.push(m.text));
    c.send("mute", { id: a.sessionId, muted: true });
    await sleep(80);
    a.send("chat", { text: "<b>awas</b> g0blok di depan" });
    expect(await until(() => got.b.length === 1, 500)).toBeLessThan(500);
    expect(got.b[0]).toBe("<b>awas</b> ****** di depan");
    for (let i = 0; i < 6; i++) a.send("chat", { text: `pesan ${i}` });
    await until(() => notices.length > 0);
    expect(got.b.length).toBe(5);
    expect(got.c).toEqual([]);
  });

  it("tuan rumah keluar: peran pindah dan permainan lanjut", async () => {
    const { rooms: [a, b, c] } = await crew(3);
    await depart(a, [b, c], ["motor", "motor", "motor"]);
    expect(b.state.hostId).toBe(a.sessionId);
    await a.leave();
    await until(() => b.state.hostId === b.sessionId && b.state.players.size === 2);
    const t = b.state.elapsedMs;
    await until(() => b.state.elapsedMs > t + 200);
    expect(b.state.phase).toBe("playing");
  });

  it("posisi lubang hanya dikirim ke pemain yang sudah dekat", async () => {
    const { rooms: [a, b] } = await crew(2);
    await depart(a, [b], ["motor", "motor"]);
    const sim = simOf(a);
    const total = sim.holes.length;
    expect(total).toBeGreaterThan(20);
    const near = (r: ArmadaClientRoom) => { const p = sim.players.get(r.sessionId)!; return sim.holes.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < HOLES.sight).map((q) => q.id).sort(); };
    const seen = (r: ArmadaClientRoom) => { const out: string[] = []; r.state.hazards?.forEach((z) => out.push(z.id)); return out.sort(); };
    await sleep(150);
    expect(seen(b)).toEqual(near(b));
    const hole = sim.holes.find((q) => q.s > 600)!;
    put(sim.players.get(a.sessionId)!, hole.s - 6, hole.d);
    await until(() => seen(a).includes(hole.id));
    await sleep(100);
    expect(seen(a)).toEqual(near(a));
    expect(seen(a).length).toBeLessThan(total / 3);
    expect(seen(b)).not.toContain(hole.id);
    put(sim.players.get(a.sessionId)!, 120, 0);
    await until(() => !seen(a).includes(hole.id));
    expect(JSON.stringify(b.state)).not.toContain("seed");
  });

  it("hanya tuan rumah yang bisa mengeluarkan pemain, dan yang dikeluarkan tidak bisa kembali", async () => {
    const { rooms: [a, b, c], guests, code } = await crew(3);
    b.send("kick", { id: c.sessionId });
    await sleep(150);
    expect(a.state.players.size).toBe(3);
    a.send("kick", { id: c.sessionId });
    await until(() => a.state.players.size === 2);
    const again = await h.api("POST", `/rooms/${code}/join`, { token: guests[2].token });
    expect(again.body.error.code).toBe("ROOM_CLOSED");
    expect(b.state.players.size).toBe(2);
  });

  it("pemain yang dikeluarkan saat sedang putus langsung hilang dan tidak bisa menyambung lagi", async () => {
    const { rooms: [a, b, c], guests, code } = await crew(3);
    const token = b.reconnectionToken;
    b.connection.close();
    await until(() => a.state.players.get(b.sessionId)?.status === "putus");
    a.send("kick", { id: b.sessionId });
    expect(await until(() => a.state.players.size === 2 && c.state.players.size === 2, 1000)).toBeLessThan(1000);
    await expect(h.client().reconnect(token)).rejects.toMatchObject({ code: KICKED });
    expect(await closeCode(b, token)).toBe(KICKED);
    expect((await h.api("POST", `/rooms/${code}/join`, { token: guests[1].token })).body.error.code).toBe("ROOM_CLOSED");
    // Kursinya langsung kosong untuk orang lain.
    await h.join(await h.guest("Baru"), code);
    await h.join(await h.guest("Baru2"), code);
    await until(() => a.state.players.size === 4);
  });

  it("pemain yang dikeluarkan saat tersambung ditolak dengan kode yang sama, yang tidak dikeluarkan tetap bisa menyambung", async () => {
    const { rooms: [a, b, c] } = await crew(3);
    const [tb, tc] = [b.reconnectionToken, c.reconnectionToken];
    let left = 0;
    b.onLeave((code) => { left = code; });
    a.send("kick", { id: b.sessionId });
    await until(() => left === KICKED && a.state.players.size === 2);
    await expect(h.client().reconnect(tb)).rejects.toMatchObject({ code: KICKED });
    c.connection.close();
    await until(() => a.state.players.get(c.sessionId)?.status === "putus");
    const again = (await h.client().reconnect(tc)) as ArmadaClientRoom;
    again.onMessage("*", () => undefined);
    await until(() => a.state.players.get(c.sessionId)?.status !== "putus");
    a.send("kick", { id: c.sessionId });
    await until(() => a.state.players.size === 1);
  });

  it("siapa pun bisa memulai, juga sendirian, dan yang masih memuat tidak menahan", async () => {
    const { rooms: [a] } = await crew(1);
    await until(() => me(a).status === "lobi");
    a.send("start", {});
    await until(() => a.state.phase === "playing");
    expect(a.state.players.size).toBe(1);
    const { rooms: [c, d] } = await crew(2);
    await until(() => me(d).status === "lobi");
    d.send("start", {});
    await until(() => c.state.phase === "playing" && me(c).status === "main");
  });

  it("orang lain menyusul di tengah jalan: muncul dekat rombongan, namanya terlihat, dan bisa menghidupkan mesin teman", async () => {
    const { rooms: [a], code } = await crew(1);
    await depart(a, [], ["motor"]);
    const sim = simOf(a);
    const p = put(sim.players.get(a.sessionId)!, 212, 0);
    Object.assign(p, { mode: "mogok", wet: 100 });
    await sleep(120);
    const seen: string[] = [];
    const started: any[] = [];
    a.onMessage("playerJoined", (m: any) => seen.push(m.name));
    a.onMessage("started", (m: any) => started.push(m));
    const b = await h.join(await h.guest("Sari"), code);
    await until(() => a.state.players.get(b.sessionId)?.status === "main", 1000, "Sari terlihat");
    expect(seen).toEqual(["Sari"]);
    const view = a.state.players.get(b.sessionId)!;
    expect(view.name).toBe("Sari");
    expect(Math.hypot(view.x - p.x, view.z - p.z)).toBeLessThan(26);
    put(sim.players.get(b.sessionId)!, letak(p.x, p.z).s, letak(p.x, p.z).d + 1.6);
    const timer = setInterval(() => b.send("bantu", {}), 130);
    await until(() => started.length > 0, 8000, "mesin hidup");
    clearInterval(timer);
    expect(started[0]).toEqual({ id: a.sessionId, by: b.sessionId });
    await until(() => me(a).mode === "jalan");
  });

  it("yang menyusul bisa dikeluarkan tuan rumah di tengah jalan", async () => {
    const { rooms: [a], code } = await crew(1);
    await depart(a, [], ["motor"]);
    const g = await h.guest("Usil");
    const b = await h.join(g, code);
    await until(() => a.state.players.size === 2);
    b.send("kick", { id: a.sessionId });
    a.send("kick", { id: b.sessionId });
    await until(() => a.state.players.size === 1);
    expect((await h.api("POST", `/rooms/${code}/join`, { token: g.token })).body.error.code).toBe("ROOM_CLOSED");
  });

  it("permainan selesai, tersimpan, dan bisa main lagi. Yang masuk di layar hasil menunggu putaran berikutnya", async () => {
    const { rooms: [a, b], code, guests } = await crew(2);
    await depart(a, [b], ["motor", "perahu"]);
    let result: any;
    b.onMessage("matchEnded", (m: any) => { result = m; });
    const sim = simOf(a);
    put(sim.players.get(a.sessionId)!, FINISH_S + 0.2, 0);
    put(sim.players.get(b.sessionId)!, FINISH_S + 0.2, 3);
    await until(() => !!result);
    expect(result).toMatchObject({ outcome: "menang", stars: 2, cat: false });
    expect(result.players.map((p: any) => p.pick).sort()).toEqual(["motor", "perahu"]);
    const saved = await h.api("GET", `/runs/${result.runId}`);
    expect(saved.body).toMatchObject({ outcome: "menang", teamSize: 2, stars: 2, score: result.points });
    expect(saved.body.players[0]).toMatchObject({ vehicle: "motor", stalls: 0 });
    expect(JSON.stringify(saved.body)).not.toContain(guests[0].id);
    expect((await h.api("GET", "/me", { token: guests[0].token })).body.played).toBe(1);
    const c = await h.join(await h.guest("Baru"), code);
    await until(() => a.state.players.size === 3 && me(c).status === "main");
    expect(a.state.phase).toBe("results");
    b.send("again", {});
    await until(() => a.state.phase === "lobby" && [a, b, c].every((r) => me(r).status === "lobi"));
  });

  it("sinyal suara hanya di armada privat dan hanya ke anggota yang dituju", async () => {
    const priv = await crew(3);
    const heard: string[] = [];
    priv.rooms[1].onMessage("rtcSignal", (m: any) => heard.push(`b:${m.from}:${m.data}`));
    priv.rooms[2].onMessage("rtcSignal", (m: any) => heard.push(`c:${m.data}`));
    priv.rooms[0].send("rtcSignal", { to: priv.rooms[1].sessionId, data: "halo" });
    await until(() => heard.length === 1);
    expect(heard).toEqual([`b:${priv.rooms[0].sessionId}:halo`]);
    const pub = await crew(2, "public");
    let leaked = false;
    pub.rooms[1].onMessage("rtcSignal", () => { leaked = true; });
    pub.rooms[0].send("rtcSignal", { to: pub.rooms[1].sessionId, data: "x" });
    await sleep(200);
    expect(leaked).toBe(false);
  });

  it("rupa kendaraan disimpan per jenis, dan pilihan yang tidak dikenal diabaikan", async () => {
    const { rooms: [a, b] } = await crew(2);
    const choose = async (type: string, style: number | undefined, saved: number) => {
      a.send("pick", { type, style });
      await until(() => b.state.players.get(a.sessionId)!.pick === type && b.state.players.get(a.sessionId)!.style === saved);
    };
    await choose("suv", 4, 4);
    await choose("gerobak", 3, 0);
    await choose("motor", 3, 3);
    await choose("motor", 4, 4);
    await choose("motor", MOTOR_STYLES.length, 0);
    for (const m of [{ type: "suv", style: 99 }, { type: "suv", style: -1 }, { type: "suv", style: 1.5 }, { type: "tank" }, { type: "" }, {}, null]) a.send("pick", m as any);
    await sleep(150);
    expect([me(a).pick, me(a).style, me(a).status]).toEqual(["motor", 0, "lobi"]);
    await choose("suv", undefined, 0);
    await depart(a, [b], ["suv", "motor"]);
    a.send("pick", { type: "perahu", style: 0 });
    await sleep(120);
    expect(me(a).pick).toBe("suv");
  });

  it("titipan yang diambil hilang di semua layar dan menambah poin pengambilnya", async () => {
    const { rooms: [a, b] } = await crew(2);
    const events: any[] = [];
    b.onMessage("taken", (m: any) => events.push(m));
    await depart(a, [b], ["motor", "motor"]);
    const sim = simOf(a);
    await until(() => b.state.items.size === sim.items.size);
    const semua = [...sim.items.values()];
    // Yang sendirian, supaya nasi di dekatnya tidak ikut terambil.
    const box = semua.find((i) => i.kind === "obat" && semua.every((q) => q === i || Math.hypot(q.x - i.x, q.z - i.z) > 3))!;
    const { s, d } = letak(box.x, box.z);
    put(sim.players.get(a.sessionId)!, s, d);
    await until(() => b.state.items.get(box.id)!.taken && b.state.players.get(a.sessionId)!.points >= ITEMS.obat.value);
    expect(events).toContainEqual({ id: a.sessionId, itemId: box.id, kind: "obat", points: ITEMS.obat.value });
    expect(b.state.players.get(a.sessionId)!.items).toBe(1);
  });

  it("pesan rusak diabaikan dan pembanjir diputus tanpa mengganggu yang lain", async () => {
    const { rooms: [a, b] } = await crew(2);
    for (const m of [{ seq: "x", throttle: 1 }, { seq: 1, throttle: 99, steer: 0 }, { seq: 1, throttle: 1, steer: Number.NaN }, { seq: 1, throttle: 1, steer: "kiri" }, null, [], "gas"]) b.send("input", m as any);
    b.send("phrase", { index: 99 });
    b.send("bantu", { id: { jahat: true } });
    b.send("kick", { id: 5 } as any);
    await sleep(150);
    expect(simOf(a).players.get(b.sessionId)!.seq).toBe(0);
    expect(a.state.players.get(b.sessionId)?.status).toBe("lobi");
    for (let i = 0; i < 200; i++) b.send("bantu", {});
    await until(() => a.state.players.get(b.sessionId)?.status === "putus");
    const t = a.state.tick;
    await until(() => a.state.tick > t + 5);
  });
});

