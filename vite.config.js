import { defineConfig } from 'vite';
import { CONTACT } from './src/config.js';

// Só o index.html vai para o build: a abertura animada (/intro/) é ferramenta interna e abre com o npm run dev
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
  // em desenvolvimento, o formulário precisa do servidor ao lado: node servidor.mjs
  server: { proxy: { '/api': 'http://127.0.0.1:8765' } },
});
