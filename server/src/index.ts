import { EVACUATION_MS } from "../../shared/config.ts";
import { readEnv } from "./env.ts";
import { startServer } from "./server.ts";

const env = readEnv();
const app = await startServer(env);
console.log(`Server armada berjalan di http://${env.host}:${app.port} untuk ${env.publicBaseUrl} (maksimal ${env.maxRooms} ruang)`);

/** Menolak ruang baru lalu menunggu permainan aktif selesai, paling lama satu permainan penuh. */
async function shutdown(): Promise<void> {
  if (app.registry.draining) return process.exit(1);
  app.registry.draining = true;
  const until = Date.now() + EVACUATION_MS;
  const busy = (): boolean => [...app.registry.rooms.values()].some((r) => r.phase === "playing" || r.phase === "countdown");
  while (busy() && Date.now() < until) await new Promise((r) => setTimeout(r, 1000));
  await app.stop();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
