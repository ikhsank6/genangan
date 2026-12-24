import { MAX_PLAYERS } from "../../shared/config.ts";

const int = (name: string, fallback: number, min: number, max: number): number => {
  const v = Number(process.env[name]);
  return Number.isInteger(v) && v >= min && v <= max ? v : fallback;
};

export interface Env {
  port: number;
  host: string;
  publicBaseUrl: string;
  allowedOrigins: ReadonlySet<string>;
  dbPath: string;
  maxRooms: number;
  roomsPerIp: number;
  minPlayers: number;
  /** Header alamat klien yang DITIMPA oleh reverse proxy, misalnya "x-real-ip". Kosong = alamat soket. */
  clientIpHeader: string;
  turnUrl: string;
  turnSecret: string;
}

export function readEnv(): Env {
  const publicBaseUrl = (process.env.PUBLIC_BASE_URL ?? "http://localhost:5173").replace(/\/+$/, "");
  const extra = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return {
    port: int("PORT", 2567, 0, 65535),
    host: process.env.HOST ?? "127.0.0.1",
    publicBaseUrl,
    allowedOrigins: new Set([new URL(publicBaseUrl).origin, ...extra]),
    dbPath: process.env.DB_PATH ?? "armada.db",
    maxRooms: int("MAX_ROOMS", 10, 1, 500),
    roomsPerIp: int("ROOMS_PER_IP", 4, 1, 500),
    minPlayers: int("ARMADA_MIN_PLAYERS", 2, 1, MAX_PLAYERS),
    clientIpHeader: (process.env.CLIENT_IP_HEADER ?? "").toLowerCase(),
    turnUrl: process.env.TURN_URL ?? "",
    turnSecret: process.env.TURN_SECRET ?? ""
  };
}
