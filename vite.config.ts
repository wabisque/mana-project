import { fileURLToPath, URL } from "node:url";

import { mana } from "@ighx/mana/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    mana(),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url))
    },
  },
});
