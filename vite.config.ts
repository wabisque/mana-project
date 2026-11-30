import { fileURLToPath, URL } from "node:url";

import { mana } from "@mana-js/mana/vite";
import { defineConfig } from "vite";

// The API, which `/api/…` is passed on to while developing and previewing: on port 3000 (the Coven starter's) unless API_URL says where. In production, one host serves both.
const api = process.env["API_URL"] ?? "http://localhost:3000";

export default defineConfig({
  plugins: [
    mana(),
  ],
  server: {
    port: 5173,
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
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
