import { existsSync } from 'node:fs';

// Só o index.html vai para o build: a abertura animada (/intro/) é ferramenta interna e abre com o npm run dev
export default {
  plugins: [{
    // em desenvolvimento, sobe junto o servidor do formulário e dos canais, com o .env
    name: 'servidor-do-formulario',
    apply: 'serve',
    async configureServer() {
      if (existsSync('.env')) process.loadEnvFile('.env');
      const servidor = new URL('servidor.mjs', import.meta.url).href;
      await import(servidor);
    },
  }],
  server: { proxy: { '/api': 'http://127.0.0.1:8765' } },
};
