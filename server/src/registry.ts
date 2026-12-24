import { randomInt } from "node:crypto";
import { CODE_ALPHABET, CODE_LENGTH, RECONNECT_SECONDS } from "../../shared/config.ts";
import type { Database } from "./db.ts";
import type { Env } from "./env.ts";

export interface RoomEntry { code: string; roomId: string; ownerIp: string; phase: string; players: number; isBanned(playerId: string): boolean }

/** Keadaan bersama antara REST API dan ruang di dalam satu proses. */
export class Registry {
  readonly rooms = new Map<string, RoomEntry>();
  draining = false;
  private ticks = new Float64Array(3000);
  private tickCount = 0;
  private dropped = 0;
  private denied = new Set<string>();

  constructor(readonly env: Env, readonly db: Database) {}

  newCode(): string {
    for (;;) {
      let code = "";
      for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  countFrom(ip: string): number {
    let n = 0;
    for (const r of this.rooms.values()) if (r.ownerIp === ip) n++;
    return n;
  }

  /** Token sambung ulang milik pemain yang dikeluarkan. Dilupakan setelah masa sambung ulangnya lewat. */
  denyReconnect(token: string): void {
    this.denied.add(token);
    setTimeout(() => this.denied.delete(token), (RECONNECT_SECONDS + 5) * 1000).unref();
  }
  isDenied(token: string): boolean {
    return this.denied.has(token);
  }

  recordTick(ms: number): void {
    this.ticks[this.tickCount++ % this.ticks.length] = ms;
  }
  recordDrop(): void {
    this.dropped++;
  }

  stats(): { rooms: number; players: number; tickP95Ms: number; drops: number } {
    const n = Math.min(this.tickCount, this.ticks.length);
    const sorted = this.ticks.slice(0, n).sort();
    let players = 0;
    for (const r of this.rooms.values()) players += r.players;
    return { rooms: this.rooms.size, players, tickP95Ms: n ? Math.round(sorted[Math.floor(n * 0.95)] * 100) / 100 : 0, drops: this.dropped };
  }
}

let current: Registry | null = null;
export const setRegistry = (r: Registry): void => { current = r; };
export function registry(): Registry {
  if (!current) throw new Error("Registry belum disiapkan");
  return current;
}
