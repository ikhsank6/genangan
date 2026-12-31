import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const server = process.env.ARMADA_SERVER ?? "http://127.0.0.1:2567";

/** Menerima hasil dev/foto.html. Hanya ada di server pengembangan, dan hanya dari komputer ini. */
const simpanGambar: Plugin = {
  name: "simpan-gambar",
  apply: "serve",
  configureServer({ middlewares }) {
    middlewares.use("/__gambar", (req, res) => {
      const nama = (req.url ?? "").slice(1);
      const lokal = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "") && /^https?:\/\/(localhost|127\.0\.0\.1):/.test(req.headers.origin ?? "");
      if (req.method !== "PUT" || !lokal || !/^(tokoh\/)?[a-z0-9-]+\.(webp|json)$/.test(nama)) {
        res.statusCode = 403;
        return void res.end();
      }
      const isi: Buffer[] = [];
      req.on("data", (b: Buffer) => isi.push(b));
      req.on("end", () => {
        const tujuan = fileURLToPath(new URL(`./client/gambar/${nama}`, import.meta.url));
        mkdir(dirname(tujuan), { recursive: true }).then(() => writeFile(tujuan, Buffer.concat(isi))).then(() => res.end(), () => { res.statusCode = 500; res.end(); });
      });
    });
  }
};

export default defineConfig({
  plugins: [simpanGambar],
  base: process.env.BASE_PATH ?? "/",
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: server },
      "/rt": { target: server, ws: true, rewrite: (path) => path.replace(/^\/rt/, "") }
    }
  },
  preview: {
    proxy: {
      "/api": { target: server },
      "/rt": { target: server, ws: true, rewrite: (path) => path.replace(/^\/rt/, "") }
    }
  },
  build: { target: "es2022", chunkSizeWarningLimit: 900 }
});
