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
  }, {
    // o CSS vai dentro da página: um pedido a menos por visita, e é o pedido que custa processador (docs/release.md)
    name: 'css-na-pagina',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html, { bundle }) => html.replace(/<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)">/g, (_, arquivo) => {
        const css = bundle[arquivo].source;
        delete bundle[arquivo];
        return `<style>${css}</style>`;
      }),
    },
  }],
  server: { proxy: { '/api': 'http://127.0.0.1:8765' } },
};
