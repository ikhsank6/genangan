import { randomUUID } from "node:crypto";
import { createEndpoint, createRouter, matchMaker } from "@colyseus/core";
import { z } from "zod";
import { CODE_ALPHABET, CODE_LENGTH, COLORS, MAP_ID, MAX_PLAYERS, PROTOCOL_VERSION, TOOLS, VEHICLES } from "../../shared/config.ts";
import type { SeatAuth } from "./ArmadaRoom.ts";
import type { PlayerRow } from "./db.ts";
import { RateLimiter } from "./limits.ts";
import type { Registry } from "./registry.ts";
import { checkName } from "./text.ts";

/** Diisi index.ts dari soket atau dari header proxy tepercaya. Nilai dari klien selalu ditimpa. */
export const IP_HEADER = "x-armada-client-ip";
const BASE = "/api/v1";
const MINUTE = 60_000;

class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}
const invalid = (message: string): ApiError => new ApiError(400, "INVALID_INPUT", message);

const reply = (body: unknown, status = 200): Response =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

interface Ctx { request?: Request; body?: unknown; params?: Record<string, string> }
interface Call { ctx: Ctx; ip: string }

const color = z.enum(COLORS.map((c) => c.id) as [string, ...string[]], "Warna tidak dikenal");
const NewSession = z.object({ name: z.string().max(100), color });
const EditMe = z.object({ name: z.string().max(100).optional(), color: color.optional() });
const NewRoom = z.object({ name: z.string().max(100).optional(), visibility: z.enum(["private", "public"]).default("private"), mapId: z.literal(MAP_ID).default(MAP_ID) });
const CODE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body ?? {});
  if (!r.success) throw invalid(r.error.issues[0]?.message ?? "Isian tidak valid");
  return r.data;
}

export function createApi(reg: Registry) {
  const limiter = new RateLimiter();
  const limit = (key: string, max: number, windowMs = MINUTE): void => {
    if (!limiter.allow(key, max, windowMs)) throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak permintaan. Coba lagi sebentar lagi.");
  };

  const handle = (run: (call: Call) => Promise<Response> | Response) => async (ctx: unknown): Promise<Response> => {
    try {
      const c = ctx as Ctx;
      const ip = c.request?.headers.get(IP_HEADER) ?? "unknown";
      limit(`all:${ip}`, 240);
      return await run({ ctx: c, ip });
    } catch (e) {
      if (e instanceof ApiError) return reply({ error: { code: e.code, message: e.message } }, e.status);
      const ref = randomUUID().slice(0, 8);
      console.error(`Galat API ${ref}`, e);
      return reply({ error: { code: "INTERNAL", message: `Server bermasalah (${ref}). Coba lagi.` } }, 500);
    }
  };

  const checkVersion = ({ ctx }: Call): void => {
    if (ctx.request?.headers.get("x-client-version") !== PROTOCOL_VERSION) {
      throw new ApiError(409, "VERSION_MISMATCH", "Ada versi game yang lebih baru. Muat ulang halaman.");
    }
  };
  const signedIn = ({ ctx }: Call): PlayerRow => {
    const token = /^Bearer ([\w-]{20,100})$/.exec(ctx.request?.headers.get("authorization") ?? "")?.[1];
    const player = token ? reg.db.byToken(token) : null;
    if (!player) throw new ApiError(401, "UNAUTHORIZED", "Sesi sudah berakhir. Isi nama lagi untuk masuk.");
    return player;
  };
  const nameOf = (raw: string, what?: string): string => {
    const r = checkName(raw, what);
    if (!r.ok) throw invalid(r.message);
    return r.name;
  };
  const seat = (p: PlayerRow): SeatAuth => ({ playerId: p.id, name: p.name, color: p.color });

  return createRouter({
    createSession: createEndpoint(`${BASE}/sessions`, { method: "POST" }, handle((call) => {
      checkVersion(call);
      limit(`session:${call.ip}`, 20);
      const b = parse(NewSession, call.ctx.body);
      const { player, token } = reg.db.createPlayer(nameOf(b.name), b.color);
      return reply({ token, player }, 201);
    })),
    getMe: createEndpoint(`${BASE}/me`, { method: "GET" }, handle((call) => reply(reg.db.profile(signedIn(call))))),
    patchMe: createEndpoint(`${BASE}/me`, { method: "PATCH" }, handle((call) => {
      const me = signedIn(call);
      const b = parse(EditMe, call.ctx.body);
      const next = { ...me, name: b.name === undefined ? me.name : nameOf(b.name), color: b.color ?? me.color };
      reg.db.updatePlayer(me.id, next.name, next.color);
      return reply(reg.db.profile(next));
    })),
    createRoom: createEndpoint(`${BASE}/rooms`, { method: "POST" }, handle(async (call) => {
      checkVersion(call);
      const me = signedIn(call);
      limit(`create:${me.id}`, 6, 10 * MINUTE);
      const b = parse(NewRoom, call.ctx.body);
      const name = b.name === undefined ? `Armada ${me.name}` : nameOf(b.name, "Nama armada");
      if (reg.draining || reg.rooms.size >= reg.env.maxRooms) {
        throw new ApiError(503, "SERVER_FULL", "Semua tempat sedang terpakai. Coba lagi sebentar lagi.");
      }
      if (reg.countFrom(call.ip) >= reg.env.roomsPerIp) throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak armada dari jaringan ini. Tutup salah satu dulu.");
      const code = reg.newCode();
      const room = await matchMaker.createRoom("armada", { code, name, isPrivate: b.visibility === "private", ownerIp: call.ip });
      const reservation = await matchMaker.reserveSeatFor(room, {}, seat(me));
      return reply({ code, inviteUrl: `${reg.env.publicBaseUrl}/?armada=${code}`, reservation }, 201);
    })),
    joinRoom: createEndpoint(`${BASE}/rooms/:code/join`, { method: "POST" }, handle(async (call) => {
      checkVersion(call);
      const me = signedIn(call);
      limit(`join:${call.ip}`, 30);
      const code = (call.ctx.params?.code ?? "").toUpperCase();
      const entry = CODE.test(code) ? reg.rooms.get(code) : undefined;
      if (!entry) throw new ApiError(404, "ROOM_NOT_FOUND", "Armada tidak ditemukan. Periksa lagi kodenya.");
      if (entry.isBanned(me.id)) throw new ApiError(409, "ROOM_CLOSED", "Tuan rumah mengeluarkan kamu dari armada ini.");
      const full = new ApiError(409, "ROOM_FULL", "Armada sudah penuh");
      if (entry.players >= MAX_PLAYERS) throw full;
      if (entry.phase !== "lobby") throw new ApiError(409, "ROOM_CLOSED", "Armada ini sudah berangkat. Tunggu sampai mereka kembali.");
      const [room] = await matchMaker.query({ roomId: entry.roomId });
      if (!room) throw new ApiError(404, "ROOM_NOT_FOUND", "Armada sudah bubar.");
      const reservation = await matchMaker.reserveSeatFor(room, {}, seat(me)).catch(() => { throw full; });
      return reply({ code, inviteUrl: `${reg.env.publicBaseUrl}/?armada=${code}`, reservation });
    })),
    config: createEndpoint(`${BASE}/config`, { method: "GET" }, handle(() =>
      reply({ protocol: PROTOCOL_VERSION, mapId: MAP_ID, maxPlayers: MAX_PLAYERS, vehicles: VEHICLES, tools: TOOLS }))),
    run: createEndpoint(`${BASE}/runs/:id`, { method: "GET" }, handle((call) => {
      const run = reg.db.run(call.ctx.params?.id ?? "");
      if (!run) throw new ApiError(404, "RUN_NOT_FOUND", "Hasil permainan tidak ditemukan.");
      return reply(run);
    })),
    healthz: createEndpoint(`${BASE}/healthz`, { method: "GET" }, handle(() => reply({ status: reg.draining ? "draining" : "ok", ...reg.stats() })))
  });
}
