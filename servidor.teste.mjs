// Confere o servidor.mjs contra um MailerSend de mentira. uso: node servidor.teste.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const recebidos = [];
const falso = createServer(async (req, res) => {
  let c = ''; for await (const p of req) c += p;
  const corpo = JSON.parse(c); recebidos.push({ chave: req.headers.authorization, corpo });
  res.writeHead(corpo.subject.includes('falha') ? 500 : 202); res.end();
}).listen(0, '127.0.0.1');
await new Promise((ok) => falso.on('listening', ok));

const sobe = async (PORTA, extra) => {
  const p = spawn(process.execPath, [fileURLToPath(new URL('servidor.mjs', import.meta.url))], { stdio: ['ignore', 'pipe', 'ignore'], env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORTA, ...extra } });
  await new Promise((ok) => p.stdout.once('data', ok));
  return p;
};
const com = await sobe(18765, { MAILERSEND_URL: `http://127.0.0.1:${falso.address().port}/v1/email`, MAILERSEND_API_KEY: 'chave-de-teste', CONTATO_EMAIL: 'destino@teste.invalid', CONTATO_REMETENTE: 'remetente@teste.invalid',
  SITE_EMAIL: 'ola@teste.invalid', SITE_WHATSAPP: '+55 (11) 90000-0000', SITE_INSTAGRAM: 'https://www.instagram.com/perfil.teste/?hl=pt',
  SITE_TELEFONE: '+55 (11) 3000-0000', SITE_FACEBOOK: 'PaginaTeste', SITE_LINKEDIN: '@empresa-teste' });
const sem = await sobe(18766, { SITE_EMAIL: 'torto', SITE_WHATSAPP: '11 90000-0000', SITE_INSTAGRAM: 'https://outro.example/x',
  SITE_TELEFONE: '3000-0000', SITE_FACEBOOK: 'Página Teste', SITE_LINKEDIN: 'https://outro.example/company/x' });

const cru = (corpo, tipo = 'application/json', ip = '', porta = 18765) => fetch(`http://127.0.0.1:${porta}/api/contato`, { method: 'POST', headers: { 'Content-Type': tipo, ...(ip && { 'X-Real-IP': ip }) }, body: corpo });
const manda = (dados, ip, porta) => cru(JSON.stringify(dados), undefined, ip, porta);
const bom = { nome: 'Ana\r\nLima', email: 'ana@frota.example', empresa: 'Frota Norte', telefone: '', frota: 'Até 50 veículos', desafio: 'Pneu\nfurado', site: '' };
try {
  assert.equal((await manda(bom)).status, 200);
  const { chave, corpo } = recebidos[0];
  assert.equal(chave, 'Bearer chave-de-teste');
  assert.deepEqual(corpo.to, [{ email: 'destino@teste.invalid' }]);
  assert.deepEqual(corpo.reply_to, { email: 'ana@frota.example', name: 'Ana Lima' });
  assert.equal(corpo.subject, 'Pedido de apresentação: Ana Lima (Frota Norte)');   // quebra de linha do nome não passa
  assert.match(corpo.text, /Frota: Até 50 veículos\nProblema: Pneu furado$/);

  // entrada ruim: nada disso envia
  for (const ruim of [{ email: 'sem-arroba' }, { nome: ' ' }, { empresa: '' }, { email: '' }, { telefone: '123' }, { nome: { a: 1 } }]) assert.equal((await manda({ ...bom, ...ruim })).status, 422, JSON.stringify(ruim));
  assert.equal((await manda({ ...bom, site: 'http://spam' })).status, 200);         // campo-isca: responde ok e não envia
  assert.equal((await cru('{}', 'text/plain')).status, 415);
  for (const c of ['{', 'null', '3']) assert.equal((await cru(c)).status, 400);
  assert.equal((await manda({ ...bom, desafio: 'x'.repeat(9000) })).status, 413);
  assert.equal(recebidos.length, 1);

  // só telefone também vale, sem reply_to
  assert.equal((await manda({ ...bom, email: '', telefone: '(11) 90000-0000' })).status, 200);
  assert.equal(recebidos[1].corpo.reply_to, undefined);

  const falhou = await manda({ ...bom, nome: 'falha' });                             // MailerSend recusou
  assert.equal(falhou.status, 502); assert.equal(await falhou.text(), '{"erro":"envio"}');
  for (let i = 0; i < 2; i++) assert.equal((await manda(bom)).status, 200);          // com os 3 de antes, são 5 na hora
  assert.equal((await manda(bom)).status, 429);
  // teto do dia: 30 envios no total, mesmo com cada um vindo de um endereço diferente
  for (let i = 0; i < 25; i++) assert.equal((await manda(bom, '198.51.100.' + i)).status, 200);
  assert.equal((await manda(bom, '198.51.100.99')).status, 429);
  assert.equal(recebidos.length, 30);

  // a página só recebe os canais públicos: nem a chave, nem quem recebe o formulário
  const canais = async (porta) => (await fetch(`http://127.0.0.1:${porta}/api/canais`)).json();
  assert.deepEqual(await canais(18765), { email: 'ola@teste.invalid', telefone: '551130000000', whatsapp: '5511900000000', instagram: 'perfil.teste', facebook: 'PaginaTeste', linkedin: 'company/empresa-teste' });
  assert.deepEqual(await canais(18766), { email: '', telefone: '', whatsapp: '', instagram: '', facebook: '', linkedin: '' });  // valor torto não aparece

  assert.equal((await manda(bom, '', 18766)).status, 503);                           // sem canal, não finge envio
  assert.equal((await fetch('http://127.0.0.1:18765/api/contato')).status, 404);
  assert.equal((await fetch('http://127.0.0.1:18765/servidor.mjs')).status, 404);
  console.log('ok: servidor.mjs');
} finally { com.kill(); sem.kill(); falso.close(); }
