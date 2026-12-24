import { FINISH_S, toWorld } from "../../shared/map.ts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KICKED } from "../src/ArmadaRoom.ts";
import { depart, Harness, me, ORIGIN, sleep, until, type ArmadaClientRoom } from "./helpers/net.ts";
import { ITEMS, UPGRADES, WIN_BONUS } from "../../shared/config.ts";
import type { MatchResult } from "../../shared/state.ts";
import { Simulation } from "../src/sim/Simulation.ts";
import { matchMaker } from "@colyseus/core";

let h: Harness;
beforeAll(async () => { h = await Harness.start(); });
afterAll(async () => { await h.server.stop(); });

const simOf = (room: ArmadaClientRoom): Simulation => (matchMaker.getLocalRoomById(room.roomId) as unknown as { sim: Simulation }).sim;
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
    Object.assign(sim.players.get(a.sessionId)!, toWorld(hole.s + 60, 0));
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

  it("syarat berangkat diperiksa server", async () => {
    const { rooms: [a, b] } = await crew(2);
    const notices: string[] = [];
    a.onMessage("notice", (m: any) => notices.push(m.text));
    a.send("start", {});
    await until(() => notices.length === 1);
    expect(notices[0]).toBe("Pilih minimal satu motor atau mobil");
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

  it("gaya kendaraan disimpan per jenis dan ikut ke kendaraan yang terparkir", async () => {
    const { rooms: [a, b] } = await crew(2);
    const choose = async (type: string, style: number | undefined, saved: number) => {
      a.send("selectVehicle", { type, style });
      await until(() => b.state.players.get(a.sessionId)!.pick === type && b.state.players.get(a.sessionId)!.style === saved);
      let parked = -1;
      b.state.vehicles.forEach((v) => { if (v.type === type) parked = v.style; });
      return parked;
    };
    expect(await choose("suv", 4, 4)).toBe(4);
    expect(await choose("gerobak", 3, 0)).toBe(0);
    expect(await choose("motor", 3, 3)).toBe(3);
    expect(await choose("motor", 4, 0)).toBe(0);
    a.send("selectVehicle", { type: "suv", style: 99 });
    a.send("selectVehicle", { type: "suv", style: -1 });
    a.send("selectVehicle", { type: "suv", style: 1.5 });
    await sleep(150);
    expect([me(a).pick, me(a).style, me(a).status]).toEqual(["motor", 0, "lobi"]);
    expect(await choose("suv", undefined, 0)).toBe(0);
    await choose("", 4, 0);
    expect(b.state.vehicles.size).toBe(0);
  });

  it("titipan terlihat semua pemain, digendong, diantar, dan dibayar ke kas yang bertahan setelah main lagi", async () => {
    const { rooms: [a, b] } = await crew(2);
    const events: string[] = [];
    let result: MatchResult | undefined;
    for (const type of ["itemTaken", "itemDropped", "itemDelivered", "upgradeBought"]) b.onMessage(type, (m: any) => events.push(`${type}:${m.itemId ?? m.id}`));
    b.onMessage("matchEnded", (m: any) => { result = m; });
    a.send("buyUpgrade", { id: "dayung" });
    await depart(a, [b], ["suv"]);
    await until(() => b.state.items.size === 7);
    const sim = simOf(a);
    sim.holes.length = 0;
    const cat = [...sim.items.values()].find((i) => i.kind === "kucing")!;
    const pa = sim.players.get(a.sessionId)!;
    a.send("tap", { action: "take", targetId: cat.id });
    await sleep(100);
    expect(cat.holderId).toBe("");
    Object.assign(pa, { x: cat.x, z: cat.z });
    a.send("tap", { action: "take", targetId: cat.id });
    await until(() => b.state.players.get(a.sessionId)!.carryId === cat.id && b.state.items.get(cat.id)!.holderId === a.sessionId);
    a.send("tap", { action: "drop", targetId: cat.id });
    await until(() => b.state.items.get(cat.id)!.holderId === "" && events.includes(`itemDropped:${cat.id}`));
    a.send("tap", { action: "take", targetId: cat.id });
    await until(() => cat.holderId === a.sessionId);
    Object.assign(pa, toWorld(FINISH_S + 4, 0));
    await until(() => b.state.items.get(cat.id)!.delivered && events.includes(`itemDelivered:${cat.id}`));
    a.send("buyUpgrade", { id: "dayung" });
    const v = [...sim.vehicles.values()][0];
    v.body.setTranslation({ ...toWorld(FINISH_S + 10, 0), y: 1 }, true);
    Object.assign(sim.players.get(b.sessionId)!, toWorld(FINISH_S + 4, 2));
    await until(() => !!result);
    const earned = ITEMS.kucing.value + WIN_BONUS;
    expect(result).toMatchObject({ outcome: "menang", earned, money: earned });
    expect(result!.items).toHaveLength(7);
    expect(result!.players.find((p) => p.id === a.sessionId)!.itemsCarried).toBe(1);
    a.send("buyUpgrade", { id: "dayung" });
    a.send("again", {});
    await until(() => b.state.phase === "lobby" && b.state.items.size === 0);
    expect([b.state.money, b.state.upgrades]).toEqual([earned, ""]);
    b.send("buyUpgrade", { id: "snorkel" });
    await until(() => a.state.upgrades === "snorkel" && events.includes("upgradeBought:snorkel"));
    expect(a.state.money).toBe(earned - UPGRADES.snorkel.price);
  });

  it("belanja ditolak saat kas kurang, dan pesan titipan yang rusak atau di luar waktunya diabaikan", async () => {
    const { rooms: [a, b] } = await crew(2);
    const notices: string[] = [];
    a.onMessage("notice", (m: any) => notices.push(m.text));
    a.send("buyUpgrade", { id: "winch" });
    await until(() => notices.length === 1);
    expect(notices[0]).toBe("Kas armada belum cukup");
    simOf(a).money = 1_000_000;
    for (const m of [{ id: "nitro" }, { id: 3 }, {}, null, { id: ["winch"] }]) a.send("buyUpgrade", m as any);
    a.send("tap", { action: "take", targetId: "i0" });
    a.send("tap", { action: "steal", targetId: "i0" });
    a.send("hold", { action: "flip", targetId: "v1", active: true });
    a.send("hold", { action: "winch", targetId: 5, active: true } as any);
    await sleep(150);
    expect([a.state.money, a.state.upgrades, me(a).carryId, me(a).action, me(a).status]).toEqual([1_000_000, "", "", "", "lobi"]);
    a.send("buyUpgrade", { id: "winch" });
    b.send("buyUpgrade", { id: "winch" });
    await until(() => b.state.upgrades === "winch");
    await sleep(100);
    expect(b.state.money).toBe(1_000_000 - UPGRADES.winch.price);
    await depart(a, [b], ["suv"]);
    a.send("buyUpgrade", { id: "offroad" });
    a.send("hold", { action: "winch", targetId: "v1", active: true });
    await sleep(150);
    expect([b.state.upgrades, me(a).action]).toEqual(["winch", ""]);
  });

  it("kemiringan, terbalik, dan tergelincir sampai ke klien", async () => {
    const { rooms: [a, b] } = await crew(2);
    await depart(a, [b], ["motor", "gerobak"]);
    const all = [...simOf(a).vehicles.values()];
    const cart = all.find((v) => v.type === "gerobak")!;
    const motor = all.find((v) => v.type === "motor")!;
    cart.tilt = 0.8;
    await until(() => { const t = b.state.vehicles.get(cart.id)!.tilt; return t > 0.3 && t < 0.81; });
    cart.flipped = true;
    motor.slipping = true;
    motor.slipLeft = 5;
    await until(() => b.state.vehicles.get(cart.id)!.flipped && b.state.vehicles.get(motor.id)!.slipping);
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

