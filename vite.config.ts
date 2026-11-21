import { fileURLToPath, URL } from "node:url";

import { mana } from "@mana-js/mana/vite";
import { defineConfig } from "vite";

// Ledger's API (hex-project), which `/api/…` is passed on to while developing and previewing: on port 7777
// unless LEDGER_API says where. In production, one host serves both.
const api = process.env["LEDGER_API"] ?? "http://localhost:7777";

export default defineConfig({
  plugins: [
    mana(),
  ],
  server: {
    proxy: {
      "/api": api,
    },
  },
  preview: {
    proxy: {
      "/api": api,
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url))
    },
  },
});
