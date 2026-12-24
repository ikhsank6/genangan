// Menjalankan server game dan klien sekaligus. `npm run dev -- --lan` membuka akses dari HP di Wi-Fi yang sama.
import { spawn } from "node:child_process";
import { networkInterfaces } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const lan = process.argv.includes("--lan");
const address = lan && Object.values(networkInterfaces()).flat().find((n) => n && n.family === "IPv4" && !n.internal)?.address;
if (lan && !address) {
  console.error("Tidak ada jaringan lokal yang aktif.");
  process.exit(1);
}
const url = `http://${address || "localhost"}:5173`;
const env = {
  ...process.env,
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL ?? url,
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173",
  ARMADA_MIN_PLAYERS: process.env.ARMADA_MIN_PLAYERS ?? "1",
  ROOMS_PER_IP: process.env.ROOMS_PER_IP ?? "10"
};

const run = (args) => spawn("npm", args, { cwd: root, env, stdio: ["ignore", "inherit", "inherit"] });
const children = [run(["run", "dev:server"]), run(["run", "dev:client", "--", ...(lan ? ["--host", "0.0.0.0"] : [])])];

let closing = false;
function close(code) {
  if (closing) return;
  closing = true;
  for (const child of children) child.kill("SIGTERM");
  process.exitCode = code;
}
for (const child of children) child.on("exit", (code) => close(code ?? 0));
process.on("SIGINT", () => close(0));
process.on("SIGTERM", () => close(0));
console.log(`Buka ${url}`);
