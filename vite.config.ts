import { fileURLToPath, URL } from "node:url";

import { mana } from "@mana-js/mana/vite";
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
