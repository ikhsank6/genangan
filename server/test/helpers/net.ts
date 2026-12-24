import { Client, type Room } from "@colyseus/sdk";
import { PROTOCOL_VERSION } from "../../../shared/config.ts";
import type { ArmadaView } from "../../../shared/state.ts";
import type { Env } from "../../src/env.ts";
import { startServer, type ArmadaServer } from "../../src/server.ts";

export const ORIGIN = "http://localhost:5173";
export const testEnv = (over: Partial<Env> = {}): Env => ({
  port: 0, host: "127.0.0.1", publicBaseUrl: ORIGIN, allowedOrigins: new Set([ORIGIN]), dbPath: ":memory:", maxRooms: 50, roomsPerIp: 50,
  minPlayers: 2, clientIpHeader: "x-real-ip", turnUrl: "", turnSecret: "", ...over
});

export type ArmadaClientRoom = Room<any, ArmadaView>;
export interface Guest { token: string; id: string; name: string }
let ipCount = 0;

export class Harness {
  constructor(readonly server: ArmadaServer) {}
  static async start(over: Partial<Env> = {}): Promise<Harness> {
    return new Harness(await startServer(testEnv(over)));
  }
  get url(): string {
    return `http://127.0.0.1:${this.server.port}`;
  }
  async api(method: string, path: string, opts: { token?: string; body?: unknown; version?: string; ip?: string } = {}): Promise<{ status: number; body: any }> {
    const res = await fetch(`${this.url}/api/v1${path}`, {
      method,
      headers: {
        "X-Client-Version": opts.version ?? PROTOCOL_VERSION,
        "x-real-ip": opts.ip ?? `10.0.0.${ipCount++ % 250}`,
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {})
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    });
    return { status: res.status, body: await res.json() };
  }
  async guest(name: string): Promise<Guest> {
    const r = await this.api("POST", "/sessions", { body: { name, color: "merah" } });
    if (r.status !== 201) throw new Error(JSON.stringify(r));
    return { token: r.body.token, id: r.body.player.id, name };
  }
  client(origin = ORIGIN): Client {
    return new Client(`ws://127.0.0.1:${this.server.port}`, { headers: { origin } });
  }
  async create(g: Guest, visibility = "private"): Promise<{ code: string; room: ArmadaClientRoom }> {
    const r = await this.api("POST", "/rooms", { token: g.token, body: { visibility } });
    if (r.status !== 201) throw new Error(JSON.stringify(r));
    return { code: r.body.code, room: await this.enter(r.body.reservation) };
  }
  async join(g: Guest, code: string): Promise<ArmadaClientRoom> {
    const r = await this.api("POST", `/rooms/${code}/join`, { token: g.token });
    if (r.status !== 200) throw new Error(r.body.error.code);
    return this.enter(r.body.reservation);
  }
  async enter(reservation: any, client = this.client()): Promise<ArmadaClientRoom> {
    const room = (await client.consumeSeatReservation(reservation)) as ArmadaClientRoom;
    room.reconnection.enabled = false;
    room.onMessage("*", () => undefined);
    await until(() => !!room.state?.players?.get(room.sessionId));
    room.send("loaded", { pct: 100 });
    return room;
  }
}

/** Batas bawaan longgar supaya komputer yang sibuk tidak menggagalkan tes. Tes latensi mengisi `ms` sendiri. */
export async function until(check: () => boolean, ms = 10_000, what = "kondisi"): Promise<number> {
  const from = performance.now();
  while (!check()) {
    if (performance.now() - from > ms) throw new Error(`Batas waktu habis menunggu ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
  return performance.now() - from;
}
export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export const me = (room: ArmadaClientRoom) => room.state.players.get(room.sessionId)!;

export async function depart(host: ArmadaClientRoom, others: ArmadaClientRoom[], picks: string[]): Promise<void> {
  const all = [host, ...others];
  all.forEach((r, i) => r.send("selectVehicle", { type: picks[i] ?? "" }));
  await until(() => all.every((r, i) => me(r).pick === (picks[i] ?? "") && me(r).status === "lobi"));
  all.forEach((r) => r.send("ready", { ready: true }));
  await until(() => all.every((r) => me(host) && host.state.players.get(r.sessionId)!.ready));
  host.send("start", {});
  await until(() => all.every((r) => r.state.phase === "playing"), 5000, "berangkat");
}
