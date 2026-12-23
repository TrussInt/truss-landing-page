// Conferências do portão contra o contêiner no ar: node ferramentas/gate-http.mjs http://127.0.0.1:PORTA
import http from 'node:http';
import assert from 'node:assert/strict';

const alvo = new URL(process.argv[2]);
const TETO_VISITA = 700_000;                   // bytes da primeira visita, como passam no fio
const VISITANTES = 100, TETO_SEGUNDOS = 60;
// pedido cru: o caminho vai como está escrito, conta os bytes comprimidos e não segue redirecionamento
function pede(caminho, { agente, metodo = 'GET', corpo, cabecalhos } = {}) {
  return new Promise((ok, erro) => {
    const r = http.request({ host: alvo.hostname, port: alvo.port, path: caminho, method: metodo, agent: agente, headers: { 'Accept-Encoding': 'gzip', ...cabecalhos } }, (res) => {
      const partes = [];
      res.on('data', (p) => partes.push(p));
      res.on('end', () => { const b = Buffer.concat(partes); ok({ status: res.statusCode, h: res.headers, bytes: b.length, texto: b.toString('utf8') }); });
      res.on('error', erro);
    });
    r.on('error', erro);
    r.setTimeout(TETO_SEGUNDOS * 1000, () => r.destroy(new Error('sem resposta: ' + caminho)));
    r.end(corpo);
  });
}
const status = async (caminho, opcoes) => (await pede(caminho, opcoes)).status;
const envia = (ip, extra = {}) => pede('/api/contato', { metodo: 'POST', corpo: JSON.stringify({ nome: 'Portão', empresa: 'Portão', email: 'portao@exemplo.invalid' }),
  cabecalhos: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...extra } });

for (let i = 0; ; i++) {
  try { if (await status('/health') === 200 && await status('/api/contato', { metodo: 'POST' }) === 415) break; } catch {}
  if (i > 40) throw new Error('o contêiner não respondeu em 20 s');
  await new Promise((r) => setTimeout(r, 500));
}

// ---------- segurança
const pagina = await pede('/');
assert.equal(pagina.h['content-encoding'], 'gzip', 'a página saiu sem compressão');
const html = (await pede('/', { cabecalhos: { 'Accept-Encoding': 'identity' } })).texto;
const citados = (texto) => texto.match(/\/assets\/[\w.-]+/g) || [];
const arquivos = [...new Set(citados(html))];
// o logo da cena só aparece dentro do script
for (const a of arquivos.filter((c) => c.endsWith('.js'))) for (const c of citados((await pede(a, { cabecalhos: { 'Accept-Encoding': 'identity' } })).texto)) if (!arquivos.includes(c)) arquivos.push(c);
assert.ok(arquivos.some((a) => a.endsWith('.js')) && html.includes('<style>') && !/rel="stylesheet"[^>]*\/assets\//.test(html), 'não achei o script da página, ou o CSS não está dentro dela');
const naoEhErro = await pede(arquivos[0]);
assert.match(naoEhErro.h['cache-control'], /immutable/);
assert.equal(pagina.h['cache-control'], 'no-cache');
for (const r of [pagina, naoEhErro, await pede('/nada')]) {
  for (const c of ['content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy']) assert.ok(r.h[c], 'falta o cabeçalho ' + c);
  assert.match(r.h['strict-transport-security'], /^max-age=31536000$/);
  assert.match(r.h['content-security-policy'], /frame-ancestors 'none'/);
  assert.ok(!r.h.server && !r.h['x-powered-by'], 'a resposta diz o software');
}
for (const c of ['/.env', '/.git/config', '/.dockerignore', '/servidor.mjs', '/nginx.conf', '/Dockerfile', '/README.md', '/package.json', '/package-lock.json',
  '/vite.config.js', '/src/config.js', '/src/main.js', '/node_modules/three/package.json', '/deploy/landing.yaml', '/docs/release.md', '/erro.html', '/intro/', '/api/nada',
  ...arquivos.filter((a) => a.endsWith('.js')).map((a) => a + '.map'), '/assets/..%2f..%2f..%2fapp/servidor.mjs', '/api/contato/../../servidor.mjs']) {
  const r = await pede(c, { cabecalhos: { 'Accept-Encoding': 'identity' } });
  assert.ok(r.status === 404 || (r.status === 400 && c.includes('..')), c + ' respondeu ' + r.status);
  assert.ok(!/nginx|\/srv\/|node:/i.test(r.texto), c + ': o erro diz o servidor ou o caminho');
}
assert.equal(await status('/assets/'), 403, 'a pasta /assets/ não pode ser listada');
const json = { 'Content-Type': 'application/json' };
const canais = await pede('/api/canais');
assert.equal(canais.status, 200); assert.equal(canais.h['cache-control'], 'no-store'); assert.equal(canais.h['content-type'], 'application/json; charset=utf-8');
assert.deepEqual(JSON.parse(canais.texto), { email: 'gate@exemplo.invalid', telefone: '551130000000', whatsapp: '', instagram: '', facebook: '', linkedin: 'company/gate' });
assert.deepEqual(JSON.parse(html.match(/id="canais">(.*?)<\/script>/)?.[1]), JSON.parse(canais.texto), 'a página não traz os canais do ambiente');
assert.equal(await status('/api/contato', { metodo: 'POST', corpo: '{}', cabecalhos: json }), 422);
assert.equal(await status('/api/contato', { metodo: 'POST', corpo: 'x'.repeat(9000), cabecalhos: json }), 413);
// 502 = passou no limite e o envio falhou no MailerSend de mentira; 429 = barrado
for (let i = 0; i < 5; i++) { const r = await envia('203.0.113.7'); assert.equal(r.status, 502); assert.equal(r.texto, '{"erro":"envio"}'); }
assert.equal((await envia('203.0.113.7')).status, 429, 'o sexto envio do mesmo visitante devia ser barrado');
assert.equal((await envia('203.0.113.7', { 'X-Forwarded-For': '198.51.100.9', 'X-Real-IP': '198.51.100.9' })).status, 429, 'um endereço inventado tirou o visitante do limite');
assert.equal((await envia('203.0.113.8')).status, 502, 'outro visitante foi barrado junto');
console.log('segurança: cabeçalhos, arquivos fora do ar, erros e limite do formulário conferidos');

// ---------- desempenho: 100 visitantes de uma vez
const visita = async () => {
  const agente = new http.Agent({ keepAlive: true, maxSockets: 6 });     // o navegador abre até 6 conexões por site
  try {
    let soma = 0;
    for (const r of await Promise.all(['/', ...arquivos].map((c) => pede(c, { agente })))) {
      assert.equal(r.status, 200); assert.equal(r.bytes, +r.h['content-length'], 'veio cortado');
      soma += r.bytes;
    }
    return soma;
  } finally { agente.destroy(); }
};
const peso = await visita();
assert.ok(peso <= TETO_VISITA, `a primeira visita pesa ${peso} bytes, acima do teto de ${TETO_VISITA}`);
const inicio = Date.now();
await Promise.all(Array.from({ length: VISITANTES }, visita));
const s = (Date.now() - inicio) / 1000;
assert.ok(s <= TETO_SEGUNDOS, `${VISITANTES} visitas levaram ${s} s`);
console.log(`desempenho: primeira visita com ${arquivos.length + 1} arquivos e ${peso} bytes; ${VISITANTES} ao mesmo tempo em ${s.toFixed(1)} s, sem erro`);
