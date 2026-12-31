import type { MatchResult } from "../../shared/state.ts";
import { Client } from "@colyseus/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Database } from "../src/db.ts";
import { checkName, cleanChat, hasProfanity } from "../src/text.ts";
import { Harness, ORIGIN } from "./helpers/net.ts";

let h: Harness;
beforeAll(async () => { h = await Harness.start({ maxRooms: 3, roomsPerIp: 2 }); });
afterAll(async () => { await h.server.stop(); });

describe("REST API", () => {
  it("memvalidasi nama dan warna", async () => {
    const bad = async (body: unknown) => (await h.api("POST", "/sessions", { body })).body.error?.code;
    expect(await bad({ name: "A", color: "merah" })).toBe("INVALID_INPUT");
    expect(await bad({ name: "Sari", color: "hitam" })).toBe("INVALID_INPUT");
    expect(await bad({ name: "bangsat", color: "merah" })).toBe("INVALID_INPUT");
    expect(await bad({})).toBe("INVALID_INPUT");
  });
  it("menolak token salah dan versi lama", async () => {
    expect((await h.api("GET", "/me")).status).toBe(401);
    expect((await h.api("GET", "/me", { token: "x".repeat(43) })).body.error.code).toBe("UNAUTHORIZED");
    const old = await h.api("POST", "/sessions", { body: { name: "Sari", color: "merah" }, version: "0" });
    expect([old.status, old.body.error.code]).toEqual([409, "VERSION_MISMATCH"]);
  });
  it("mengubah profil", async () => {
    const g = await h.guest("Sari");
    const r = await h.api("PATCH", "/me", { token: g.token, body: { name: "Sari Dua", color: "biru" } });
    expect(r.body).toEqual({ id: g.id, name: "Sari Dua", color: "biru", played: 0, stars: 0 });
  });
  it("kode salah, batas ruang per jaringan, dan server penuh", async () => {
    const g = await h.guest("Budi");
    expect((await h.api("POST", "/rooms/ZZZZZZ/join", { token: g.token })).body.error.code).toBe("ROOM_NOT_FOUND");
    expect((await h.api("POST", "/rooms/a'--/join", { token: g.token })).status).toBe(404);
    const make = (ip: string) => h.api("POST", "/rooms", { token: g.token, body: {}, ip });
    const first = await make("10.9.9.9");
    expect(first.status).toBe(201);
    expect(first.body.inviteUrl).toBe(`${ORIGIN}/?armada=${first.body.code}`);
    expect(first.body.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect((await make("10.9.9.9")).status).toBe(201);
    expect((await make("10.9.9.9")).body.error.code).toBe("RATE_LIMITED");
    expect((await make("10.9.9.8")).status).toBe(201);
    const full = await make("10.9.9.7");
    expect([full.status, full.body.error.code]).toEqual([503, "SERVER_FULL"]);
  });
  it("membatasi laju per alamat", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 22; i++) codes.push((await h.api("POST", "/sessions", { body: { name: "Bot", color: "merah" }, ip: "10.8.8.8" })).status);
    expect(codes.filter((c) => c === 429).length).toBe(2);
  });
  it("menolak isi yang terlalu besar", async () => {
    const r = await h.api("POST", "/sessions", { body: { name: "x".repeat(6000), color: "merah" } });
    expect(r.status).toBe(413);
  });
  it("jalur matchmaking langsung tertutup dan origin asing ditolak", async () => {
    for (const m of ["create", "joinOrCreate", "join"]) {
      await expect((new Client(h.url) as any)[m]("armada", {})).rejects.toThrow();
    }
    const g = await h.guest("Origin");
    h.server.registry.rooms.clear();
    const r = await h.api("POST", "/rooms", { token: g.token, body: {} });
    await expect(h.enter(r.body.reservation, h.client("https://jahat.example"))).rejects.toBeDefined();
  });
  it("status proses tidak memuat data pribadi", async () => {
    const r = await h.api("GET", "/healthz");
    expect(Object.keys(r.body).sort()).toEqual(["drops", "players", "rooms", "status", "tickP95Ms"]);
  });
});

describe("teks", () => {
  it("menyamarkan kata kasar tanpa mengganggu kata biasa", () => {
    expect(cleanChat("dasar g0bl0k banget")).toBe("dasar ****** banget");
    expect(cleanChat("kasur basah, asuransi, babinsa")).toBe("kasur basah, asuransi, babinsa");
    expect(hasProfanity("b a n g s a t")).toBe(true);
  });
  it("membuang karakter tak terlihat dari nama", () => {
    expect(checkName("  Sa\u202Eri \u0000 ")).toEqual({ ok: true, name: "Sa ri" });
    expect(checkName("\u200B\u200B\u200B").ok).toBe(false);
    expect(checkName("x".repeat(17)).ok).toBe(false);
  });
});

describe("misi", () => {
  it("armada dibuat dengan misi yang dipilih, misi yang tidak dikenal ditolak", async () => {
    const g = await h.guest("Pemilih");
    expect((await h.api("GET", "/config")).body.misi).toEqual(["mampang", "kemang", "daan-mogot"]);
    const r = await h.api("POST", "/rooms", { token: g.token, body: { misi: "kemang" } });
    expect(r.status).toBe(201);
    const room = await h.enter(r.body.reservation);
    expect(room.state.misi).toBe("kemang");
    await room.leave();
    for (const misi of ["semanggi", "", 3, null, "__proto__"]) expect((await h.api("POST", "/rooms", { token: g.token, body: { misi } })).body.error.code).toBe("INVALID_INPUT");
  });
});

describe("database", () => {
  const run = (outcome: "menang" | "evakuasi", stars: number, helped: number): MatchResult => ({
    runId: "r1", misi: "mampang", outcome, stars, cat: true, early: 0, points: 1500, durationMs: 200_000,
    players: [{ id: "s1", name: "Sari", color: "merah", pick: "motor", style: 0, arrivedMs: 200_000, reached: 1030, points: 1500, combo: 3, tricks: 6, items: 90, helped, stalls: 0 }]
  });
  it("menghapus tamu lama tetapi menyimpan riwayat permainannya", () => {
    const db = new Database(":memory:");
    const { player } = db.createPlayer("Sari", "merah");
    db.saveRun(run("menang", 3, 1), 1, new Map([["s1", player.id]]));
    expect(db.profile(player)).toMatchObject({ played: 1, stars: 3 });
    expect(db.purgeInactive(Date.now() + 179 * 86_400_000)).toBe(0);
    expect(db.purgeInactive(Date.now() + 181 * 86_400_000)).toBe(1);
    expect(db.run("r1")).toMatchObject({ sector: 3, players: [{ name: "Sari", vehicle: "motor", helped: 1 }] });
    db.close();
  });
  it("tamu yang belum pernah main dihapus setelah 7 hari, yang pernah main tidak", () => {
    const db = new Database(":memory:");
    const played = db.createPlayer("Sari", "merah");
    const idle = db.createPlayer("Budi", "biru");
    db.saveRun(run("evakuasi", 0, 0), 1, new Map([["s1", played.player.id]]));
    expect(db.purgeInactive(Date.now() + 6 * 86_400_000)).toBe(0);
    expect(db.purgeInactive(Date.now() + 8 * 86_400_000)).toBe(1);
    expect(db.byToken(idle.token)).toBeNull();
    expect(db.byToken(played.token)?.name).toBe("Sari");
    db.close();
  });
});
