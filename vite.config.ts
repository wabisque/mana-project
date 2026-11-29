import { fileURLToPath, URL } from "node:url";

import { mana } from "@mana-js/mana/vite";
import { defineConfig } from "vite";

// Ledger's API (hex-project), which `/api/…` is passed on to while developing and previewing: on port 7777
// unless LEDGER_API says where. In production, one host serves both.
const api = process.env["LEDGER_API"] ?? "http://localhost:7777";
// Hex's WebSocket server (hex-project's `websockets:start`), which `/ws` is passed on to: on port 7778 unless LEDGER_WS says where.
const sockets = process.env["LEDGER_WS"] ?? "http://localhost:7778";

export default defineConfig({
  plugins: [
    mana(),
  ],
  server: {
    proxy: {
      "/api": api,
      "/ws": { target: sockets, ws: true },
    },
  },
  preview: {
    proxy: {
      "/api": api,
      "/ws": { target: sockets, ws: true },
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url))
    },
  },
});
