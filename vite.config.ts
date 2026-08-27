import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vite';
import manaParcelPlugin from '@ighx/vite-plugin-mana-parcel';

export default defineConfig({
  plugins: [manaParcelPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
});
