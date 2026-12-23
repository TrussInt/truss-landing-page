// Teste de carga (k6). Quem roda é o ferramentas/carga.sh; os números medidos estão em docs/release.md.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const BASE = __ENV.BASE, N = +(__ENV.VISITANTES || 100), D = __ENV.DURACAO || '15m';
const etapas = __ENV.TIPO === 'pico'          // salto de 10 s para 5 vezes a carga, e volta
  ? [['30s', N / 10], ['10s', N * 5], ['2m', N * 5], ['10s', N / 10], ['1m', N / 10]]
  : [['2m', N], [D, N], ['1m', 0]];
export const options = {
  scenarios: { visitas: { executor: 'ramping-vus', startVUs: 0, stages: etapas.map(([duration, target]) => ({ duration, target })) } },
  noVUConnectionReuse: true,                  // cada visita abre conexões novas, como um visitante novo
  batchPerHost: 6,
  thresholds: {
    'http_req_duration{pedido:arquivo}': ['p(95)<500'], visita_ms: ['p(95)<3000'], formulario_ms: ['p(95)<3000'],
    http_req_failed: ['rate<0.01'], checks: ['rate>0.99'], 'checks{parte:formulario}': ['rate>0.99'],
  },
};
const visita = new Trend('visita_ms', true), envio = new Trend('formulario_ms', true);

// o nome dos arquivos muda a cada build: a lista sai da própria página
export const setup = () => ['/', ...new Set(http.get(BASE + '/').body.match(/\/assets\/[\w.-]+/g)), '/api/canais'];
export default function (arquivos) {
  const inicio = Date.now();
  const r = http.batch(arquivos.map((c) => ['GET', BASE + c, null, { responseType: 'none', headers: { 'Accept-Encoding': 'gzip' }, tags: { pedido: 'arquivo' } }]));
  visita.add(Date.now() - inicio);
  check(r, { 'todos com 200': (rs) => rs.every((x) => x.status === 200), 'comprimida': (rs) => rs[0].headers['Content-Encoding'] === 'gzip' });
  if (Math.random() < 0.02) {                 // 1 visita em 50 manda o formulário
    // 502 {"erro":"envio"} (o MailerSend do teste é uma porta fechada) ou 429 {"erro":"limite"}: os dois vêm do servidor.mjs
    const f = http.post(BASE + '/api/contato', JSON.stringify({ nome: 'Carga', empresa: 'Carga', email: 'carga@exemplo.invalid' }),
      { headers: { 'Content-Type': 'application/json' }, responseCallback: http.expectedStatuses(429, 502) });
    envio.add(f.timings.duration);
    check(f, { 'o servidor do formulário respondeu': (x) => /"(envio|limite)"/.test(x.body) }, { parte: 'formulario' });
  }
  sleep(30 * (0.5 + Math.random()));          // lê de 15 a 45 s
}
