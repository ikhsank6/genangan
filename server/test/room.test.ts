import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { depart, Harness, me, sleep, until, type ArmadaClientRoom } from "./helpers/net.ts";
import { Simulation } from "../src/sim/Simulation.ts";
import { matchMaker } from "@colyseus/core";

let h: Harness;
beforeAll(async () => { h = await Harness.start(); });
afterAll(async () => { await h.server.stop(); });

const simOf = (room: ArmadaClientRoom): Simulation => (matchMaker.getLocalRoomById(room.roomId) as unknown as { sim: Simulation }).sim;
const crew = async (n: number, visibility = "private") => {
  const guests = await Promise.all(Array.from({ length: n }, (_, i) => h.guest(`Tamu ${i + 1}`)));
  const { code, room } = await h.create(guests[0], visibility);
  const rooms = [room];
  for (const g of guests.slice(1)) rooms.push(await h.join(g, code));
  return { guests, code, rooms };
};

describe.concurrent("ruang armada", { timeout: 20_000 }, () => {
  it("MP-1: pemain B terlihat di layar A dalam 1 detik", async () => {
    const [a, b] = await Promise.all([h.guest("Sari"), h.guest("Budi")]);
    const { code, room } = await h.create(a);
    const rb = await h.join(b, code);
    const ms = await until(() => room.state.players.get(rb.sessionId)?.name === "Budi" && room.state.players.get(rb.sessionId)?.status === "lobi", 1000);
    expect(ms).toBeLessThan(1000);
  });

  it("MP-2: pemain yang masuk belakangan melihat pemain, kendaraan, dan kode yang sama", async () => {
    const { rooms: [a], code } = await crew(1);
    a.send("selectVehicle", { type: "suv" });
    await until(() => a.state.vehicles.size === 1);
    const b = await h.join(await h.guest("Telat"), code);
    await until(() => b.state.vehicles.size === 1 && a.state.players.size === 2);
    const dump = (r: ArmadaClientRoom) => {
      const out: unknown[] = [r.state.code, r.state.hostId, r.state.phase];
      r.state.vehicles.forEach((v) => out.push([v.id, v.type, v.x, v.z, v.engine]));
      r.state.players.forEach((p) => out.push([p.id, p.name, p.pick, p.x, p.z]));
      return out;
    };
    await until(() => JSON.stringify(dump(a)) === JSON.stringify(dump(b)));
  });

  it("MP-4: dua orang mendorong motor, posisi di kedua layar selisih ≤ 0,5 m", async () => {
    const { rooms: [a, b] } = await crew(2);
    await depart(a, [b], ["motor"]);
    const sim = simOf(a);
    const v = [...sim.vehicles.values()][0];
    const ids = [a.sessionId, b.sessionId];
    ids.forEach((id, i) => Object.assign(sim.players.get(id)!, { x: v.x + (i ? 0.25 : -0.25), z: v.z - 1.3 }));
    a.send("hold", { action: "push", targetId: v.id, active: true });
    b.send("hold", { action: "push", targetId: v.id, active: true });
    await until(() => a.state.vehicles.get(v.id)!.pushers === 2);
    const from = a.state.vehicles.get(v.id)!.z;
    await sleep(1500);
    const [va, vb] = [a, b].map((r) => r.state.vehicles.get(v.id)!);
    expect(va.z - from).toBeGreaterThan(1);
    expect(Math.hypot(va.x - vb.x, va.z - vb.z)).toBeLessThanOrEqual(0.5);
    expect(Math.hypot(va.x - v.x, va.z - v.z)).toBeLessThanOrEqual(0.5);
  });

  it("MP-5: menyambung lagi kembali ke karakter dan alat yang sama, kursi pengemudi kosong", async () => {
    const { rooms: [a, b] } = await crew(2);
    b.send("selectTools", { a: "tali", b: "senter" });
    await until(() => me(b).toolA === "tali");
    await depart(a, [b], ["motor"]);
    const sim = simOf(a);
    const v = [...sim.vehicles.values()][0];
    Object.assign(sim.players.get(b.sessionId)!, { x: v.x + 0.8, z: v.z });
    b.send("tap", { action: "enter", targetId: v.id });
    await until(() => a.state.vehicles.get(v.id)!.driverId === b.sessionId);
    const token = b.reconnectionToken;
    b.connection.close();
    await until(() => a.state.players.get(b.sessionId)?.status === "putus");
    expect(a.state.players.get(b.sessionId)!.timer).toBeGreaterThan(55);
    await until(() => a.state.vehicles.get(v.id)!.driverId === "");
    const again = (await h.client().reconnect(token)) as ArmadaClientRoom;
    again.onMessage("*", () => undefined);
    await until(() => !!again.state?.players?.get(again.sessionId));
    again.send("loaded", { pct: 100 });
    expect(again.sessionId).toBe(b.sessionId);
    await until(() => a.state.players.get(b.sessionId)?.status === "main");
    expect(me(again).toolA).toBe("tali");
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
    await depart(a, [b, c], ["motor"]);
    expect(b.state.hostId).toBe(a.sessionId);
    await a.leave();
    await until(() => b.state.hostId === b.sessionId && b.state.players.size === 2);
    const t = b.state.elapsedMs;
    await until(() => b.state.elapsedMs > t + 200);
    expect(b.state.phase).toBe("playing");
  });

  it("posisi lubang hanya dikirim ke pejalan kaki yang dekat atau setelah terungkap", async () => {
    const { rooms: [a, b] } = await crew(2);
    await depart(a, [b], ["motor"]);
    const sim = simOf(a);
    expect(sim.holes.length).toBeGreaterThan(20);
    await sleep(150);
    expect(a.state.hazards?.size ?? 0).toBe(0);
    const hole = sim.holes[3];
    Object.assign(sim.players.get(a.sessionId)!, { x: hole.x + 4, z: hole.z });
    await until(() => (a.state.hazards?.size ?? 0) >= 1);
    a.state.hazards!.forEach((z) => expect(Math.hypot(z.x - hole.x, z.z - hole.z)).toBeLessThan(14));
    expect(b.state.hazards?.size ?? 0).toBe(0);
    Object.assign(sim.players.get(a.sessionId)!, { x: hole.x + 60, z: hole.z });
    await until(() => !a.state.hazards?.get(hole.id));
    hole.revealed = true;
    await until(() => !!b.state.hazards?.get(hole.id)?.revealed);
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

  it("syarat berangkat diperiksa server", async () => {
    const { rooms: [a, b] } = await crew(2);
    const notices: string[] = [];
    a.onMessage("notice", (m: any) => notices.push(m.text));
    a.send("start", {});
    await until(() => notices.length === 1);
    expect(notices[0]).toBe("Pilih minimal satu motor atau SUV");
    a.send("selectVehicle", { type: "motor" });
    await until(() => me(a).pick === "motor");
    b.send("start", {});
    a.send("start", {});
    await until(() => notices.length === 2);
    expect(notices[1]).toContain("belum siap");
    expect(a.state.phase).toBe("lobby");
  });

  it("ruang yang sudah berangkat menolak pemain baru, lalu selesai, tersimpan, dan bisa main lagi", async () => {
    const { rooms: [a, b], code, guests } = await crew(2);
    await depart(a, [b], ["motor"]);
    const late = await h.api("POST", `/rooms/${code}/join`, { token: (await h.guest("Telat")).token });
    expect(late.body.error.code).toBe("ROOM_CLOSED");
    let result: any;
    b.onMessage("matchEnded", (m: any) => { result = m; });
    const sim = simOf(a);
    [...sim.vehicles.values()][0].engine = "mati";
    await until(() => !!result);
    expect(result.outcome).toBe("armada_habis");
    const saved = await h.api("GET", `/runs/${result.runId}`);
    expect(saved.body).toMatchObject({ outcome: "armada_habis", teamSize: 2, stars: 0 });
    expect(JSON.stringify(saved.body)).not.toContain(guests[0].id);
    expect((await h.api("GET", "/me", { token: guests[0].token })).body.played).toBe(1);
    b.send("again", {});
    await sleep(120);
    expect(a.state.phase).toBe("results");
    a.send("again", {});
    await until(() => a.state.phase === "lobby" && me(b).status === "lobi");
    await h.join(await h.guest("Baru"), code);
    await until(() => a.state.players.size === 3);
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

  it("pesan rusak diabaikan dan pembanjir diputus tanpa mengganggu yang lain", async () => {
    const { rooms: [a, b] } = await crew(2);
    b.send("input", { seq: "x", moveX: 99 } as any);
    b.send("selectVehicle", { type: "tank" });
    b.send("phrase", { index: 99, at: null });
    b.send("hold", null as any);
    await sleep(150);
    expect(a.state.players.get(b.sessionId)?.status).toBe("lobi");
    for (let i = 0; i < 200; i++) b.send("horn", {});
    await until(() => a.state.players.get(b.sessionId)?.status === "putus");
    const t = a.state.tick;
    await until(() => a.state.tick > t + 5);
  });
});

