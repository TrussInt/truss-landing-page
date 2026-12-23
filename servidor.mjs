// Recebe o formulário de contato e manda por e-mail (MailerSend), e diz à página quais canais mostrar.
// Os arquivos da página são do nginx (ou do Vite, em dev). uso: node servidor.mjs   (variáveis do ambiente: .env.example)
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';

const E = process.env;
const PORTA = +E.PORTA || 8765;
const MAILERSEND = E.MAILERSEND_URL || 'https://api.mailersend.com/v1/email';   // só o teste troca este endereço
const MAX = 8192;
const configurado = !!(E.MAILERSEND_API_KEY && E.CONTATO_EMAIL && E.CONTATO_REMETENTE);
// O que a página mostra (GET /api/canais). Valor torto não vai para a página: some e fica no registro
function canal(nome, le) {
  const v = (E[nome] || '').trim(), certo = v && le(v);
  if (v && !certo) console.error(`${nome}: valor inválido, o canal não aparece na página`);
  return certo || '';
}
const numero = (v) => { const n = v.replace(/\D/g, ''); return n.length > 11 && n.length < 16 && n; };   // com DDI e DDD
const canais = {
  email: canal('SITE_EMAIL', (v) => /^[^\s@<>?&]+@[^\s@<>?&]+\.[^\s@<>?&]{2,}$/.test(v) && v),
  telefone: canal('SITE_TELEFONE', numero),
  whatsapp: canal('SITE_WHATSAPP', numero),
  instagram: canal('SITE_INSTAGRAM', (v) => v.match(/^(?:(?:https?:\/\/)?(?:www\.)?instagram\.com\/|@)?([\w.]{1,30})\/?(?:\?.*)?$/)?.[1]),
  facebook: canal('SITE_FACEBOOK', (v) => v.match(/^(?:(?:https?:\/\/)?(?:www\.)?facebook\.com\/|@)?([\w.-]{2,100})\/?(?:\?.*)?$/)?.[1]),
  // @nome é a página da empresa; perfil de pessoa só pelo endereço completo
  linkedin: canal('SITE_LINKEDIN', (v) => { const m = v.match(/^(?:(?:https?:\/\/)?(?:[a-z]+\.)?linkedin\.com\/(company|in)\/|@)?([\w-]{2,100})\/?(?:\?.*)?$/); return m && `${m[1] || 'company'}/${m[2]}`; }),
};
// no contêiner, grava ao subir a página já com os canais e o nginx entrega: um pedido a menos por visita.
// O .gz vai antes: o nginx só usa a cópia depois que o index.html existe
if (E.PAGINA && E.PAGINA_PRONTA) {
  const dados = JSON.stringify(canais).replace(/</g, '\\u003c');
  const pagina = readFileSync(E.PAGINA, 'utf8').replace('</head>', () => `<script type="application/json" id="canais">${dados}</script></head>`);
  writeFileSync(E.PAGINA_PRONTA + '.gz', gzipSync(pagina, { level: 9 }));
  writeFileSync(E.PAGINA_PRONTA, pagina);
}
// no contêiner (node --expose-gc): com o Node quase parado o V8 adia a coleta por horas e a memória sobe sem ser vazamento
if (globalThis.gc) setInterval(() => globalThis.gc(), 60e3).unref();

const responde = (res, status, corpo) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(corpo)); };
const limpa = (v, max) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);

// freio de abuso: 5 envios por hora por visitante e 30 por dia no total. A chave do MailerSend tem de ser de uma conta
// só desta página: com conta dividida, abuso aqui gastaria a cota de e-mail do produto
const porIp = new Map(); let hoje = '', noDia = 0;
function liberado(ip) {
  const agora = Date.now(), dia = new Date().toISOString().slice(0, 10);
  if (dia !== hoje) { hoje = dia; noDia = 0; porIp.clear(); }
  const vezes = (porIp.get(ip) || []).filter((t) => agora - t < 3600e3);
  if (vezes.length >= 5 || noDia >= 30) return false;
  vezes.push(agora); porIp.set(ip, vezes); noDia++;
  return true;
}

async function contato(req, res) {
  if (!/^application\/json/i.test(req.headers['content-type'] || '')) return responde(res, 415, { erro: 'formato' });
  const partes = []; let bytes = 0;
  for await (const p of req) { bytes += p.length; if (bytes > MAX) return responde(res, 413, { erro: 'tamanho' }); partes.push(p); }
  let d; try { d = JSON.parse(Buffer.concat(partes).toString('utf8')); } catch { return responde(res, 400, { erro: 'formato' }); }
  if (!d || typeof d !== 'object') return responde(res, 400, { erro: 'formato' });

  // as mesmas regras do formulário (src/ui/contact.js), conferidas de novo aqui
  const nome = limpa(d.nome, 120), empresa = limpa(d.empresa, 120), email = limpa(d.email, 254), telefone = limpa(d.telefone, 40);
  const frota = limpa(d.frota, 40), desafio = limpa(d.desafio, 2000);
  if (nome.length < 2 || empresa.length < 2 || (!email && !telefone)
    || (email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email))
    || (telefone && telefone.replace(/\D/g, '').length < 10)) return responde(res, 422, { erro: 'dados' });
  if (limpa(d.site, 10)) return responde(res, 200, { ok: true });            // campo-isca preenchido: é robô, não envia
  if (!configurado) return responde(res, 503, { erro: 'configuracao' });
  if (!liberado(req.headers['x-real-ip'] || req.socket.remoteAddress)) return responde(res, 429, { erro: 'limite' });
  try {
    const r = await fetch(MAILERSEND, {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${E.MAILERSEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: { email: E.CONTATO_REMETENTE, name: 'Site Truss Intelligence' }, to: [{ email: E.CONTATO_EMAIL }],
        ...(email && { reply_to: { email, name: nome } }),
        subject: `Pedido de apresentação: ${nome} (${empresa})`,
        text: `Nome: ${nome}\nEmpresa: ${empresa}\nE-mail: ${email || 'não informado'}\nTelefone: ${telefone || 'não informado'}\nFrota: ${frota || 'não informada'}\nProblema: ${desafio || 'não informado'}`,
      }),
    });
    if (!r.ok) throw new Error(`MailerSend ${r.status}`);   // sem o corpo: ele pode repetir dados do visitante no registro
    responde(res, 200, { ok: true });
  } catch (e) { console.error('contato:', e.message); responde(res, 502, { erro: 'envio' }); }
}

createServer((req, res) => {
  if (req.url === '/api/contato' && req.method === 'POST') return contato(req, res).catch(() => res.headersSent || responde(res, 500, { erro: 'interno' }));
  if (req.url === '/api/canais' && req.method === 'GET') return responde(res, 200, canais);
  responde(res, 404, { erro: 'rota' });
}).listen(PORTA, '127.0.0.1', () => {
  console.log(`formulário em http://127.0.0.1:${PORTA}/api/contato`);
  if (!configurado) console.error('contato: faltam MAILERSEND_API_KEY, CONTATO_EMAIL ou CONTATO_REMETENTE; o formulário responde 503');
});
