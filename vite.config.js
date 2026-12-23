import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { CONTACT } from './src/config.js';

// Duas páginas no build: o site e a abertura animada (/intro/)
export default defineConfig({
  plugins: [{
    // Sem canal de contato o formulário não chega a ninguém: o build para. SEM_CANAL=1 libera só para teste local.
    name: 'exige-canal-de-contato',
    apply: 'build',
    buildStart() {
      if (CONTACT.FORM_ENDPOINT || CONTACT.WHATSAPP_NUMBER) return;
      const msg = 'Defina um canal em src/config.js (FORM_ENDPOINT ou WHATSAPP_NUMBER).';
      if (process.env.SEM_CANAL) this.warn(msg); else this.error(msg);
    },
  }],
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        intro: fileURLToPath(new URL('./intro/index.html', import.meta.url)),
      },
    },
  },
});
