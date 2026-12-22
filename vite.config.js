import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Duas páginas no build: o site e a abertura animada (/intro/)
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        intro: fileURLToPath(new URL('./intro/index.html', import.meta.url)),
      },
    },
  },
});
