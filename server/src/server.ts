import type { IncomingMessage, ServerResponse } from "node:http";
import { defineRoom, defineServer, matchMaker } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { createApi, IP_HEADER } from "./api.ts";
import { ArmadaRoom, KICKED, KICKED_TEXT } from "./ArmadaRoom.ts";
import { Database } from "./db.ts";
import type { Env } from "./env.ts";
import { Registry, registry, setRegistry } from "./registry.ts";
import { siapkanRute } from "./sim/holes.ts";

const MAX_BODY = 4096;
const MAX_WS_FRAME = 16 * 1024;

/** Colyseus selalu menutup sambung ulang yang gagal dengan 4003. Pemain yang dikeluarkan harus menerima KICKED. */
class ArmadaTransport extends WebSocketTransport {
  protected override async onConnection(...args: Parameters<WebSocketTransport["onConnection"]>): Promise<void> {
    const [socket, req] = args;
    const token = new URL(req.url ?? "/", "http://localhost").searchParams.get("reconnectionToken");
    if (token && registry().isDenied(token)) return socket.close(KICKED, KICKED_TEXT);
    return super.onConnection(...args);
  }
}

export interface ArmadaServer { registry: Registry; port: number; stop(): Promise<void> }

function deny(res: ServerResponse, status: number, code: string, message: string): void {
  res.writeHead(status, { "Content-Type": "application/json", Connection: "close" });
  res.end(JSON.stringify({ error: { code, message } }));
}

export async function startServer(env: Env): Promise<ArmadaServer> {
  const db = new Database(env.dbPath);
  const reg = new Registry(env, db);
  setRegistry(reg);
  siapkanRute();
  db.purgeInactive();
  const purge = setInterval(() => db.purgeInactive(), 86_400_000);
  purge.unref();

  // Ruang hanya bisa dimasuki lewat REST API yang memeriksa token. Dari luar, matchmaking hanya melayani sambung ulang.
  matchMaker.controller.exposedMethods = ["reconnect"];
  matchMaker.controller.standardHttpStatus = true;
  const origin = new URL(env.publicBaseUrl).origin;
  Object.assign(matchMaker.controller.DEFAULT_CORS_HEADERS, { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "false" });
  matchMaker.controller.getCorsHeaders = () => ({ "Access-Control-Allow-Origin": origin });

  const transport = new ArmadaTransport({
    maxPayload: MAX_WS_FRAME,
    pingInterval: 4000,
    pingMaxRetries: 2,
    beforeUpgrade: (request) => {
      const from = request.headers.get("origin");
      return from && env.allowedOrigins.has(from) ? undefined : new Response("Origin ditolak", { status: 403 });
    }
  });
  const server = defineServer({ transport, greet: false, gracefullyShutdown: false, rooms: { armada: defineRoom(ArmadaRoom) }, routes: createApi(reg) });
  await server.listen(env.port, env.host);

  const http = transport.server!;
  const next = http.listeners("request") as ((req: IncomingMessage, res: ServerResponse) => void)[];
  http.removeAllListeners("request");
  http.on("request", (req: IncomingMessage, res: ServerResponse) => {
    const forwarded = env.clientIpHeader ? req.headers[env.clientIpHeader] : undefined;
    req.headers[IP_HEADER] = (typeof forwarded === "string" && forwarded.slice(0, 64)) || req.socket.remoteAddress || "unknown";
    if (req.headers["transfer-encoding"]) return deny(res, 411, "INVALID_INPUT", "Ukuran isi permintaan harus disebutkan");
    if (Number(req.headers["content-length"] ?? 0) > MAX_BODY) return deny(res, 413, "INVALID_INPUT", "Isi permintaan terlalu besar");
    for (const listener of next) listener.call(http, req, res);
  });
  http.requestTimeout = 15_000;
  http.headersTimeout = 10_000;

  const address = http.address();
  return {
    registry: reg,
    port: typeof address === "object" && address ? address.port : env.port,
    async stop() {
      clearInterval(purge);
      await server.gracefullyShutdown(false);
      db.close();
    }
  };
}
