import { defineConfig } from "vite";

const server = process.env.ARMADA_SERVER ?? "http://127.0.0.1:2567";

export default defineConfig({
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
