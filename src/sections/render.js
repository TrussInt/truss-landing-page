import { FRAGMENTS, MMO_MODULES, MMO_KPIS, WORK_ORDERS, STAGES, MODULES, VALUES, FLEET_STATUS, demoFleet } from '../content.js';
import { truckSVG } from '../components/truck.js';
import { icon } from '../components/icons.js';

const $ = (sel, root = document) => root.querySelector(sel);
const slot = (name) => $(`[data-slot="${name}"]`);
const DEMO = '<span class="demo-tag mono">Dados demonstrativos</span>';

/* ---------- 01 Hero ---------- */
function renderHero() {
  const vb = '-40 40 1680 640';
  // Assinatura da página: lente técnica que revela o desenho do veículo sob o cursor
  const el = slot('hero-truck');
  if (!el) return; // hero atual: cena 3D em src/cinema/ (o SVG segue usado nas demais seções)
  el.innerHTML = `
    ${truckSVG({ id: 'hero', viewBox: vb })}
    <div class="xray" data-xray aria-hidden="true">${truckSVG({ id: 'bp', variant: 'blueprint', viewBox: vb })}</div>
    <div class="xray__ring" data-xray-ring aria-hidden="true"><span class="mono">Visão técnica</span></div>
    <p class="xray__hint mono" data-xray-hint aria-hidden="true"><span></span>Passe o cursor sobre o veículo</p>`;
}

/* ---------- 02 Fragmentos que convergem ---------- */
function fragmentViz(type) {
  switch (type) {
    case 'bars':
      return `<svg viewBox="0 0 120 36">${[14, 22, 10, 28, 18, 24, 12, 30].map((h, i) => `<rect x="${i * 15}" y="${36 - h}" width="8" height="${h}" rx="1"/>`).join('')}</svg>`;
    case 'wave':
      return '<svg viewBox="0 0 120 36"><path d="M0 22 C12 22 14 8 26 8 S40 30 52 30 66 12 78 12 92 26 104 24 116 14 120 14" fill="none" stroke-width="1.4"/></svg>';
    case 'ring':
      return '<svg viewBox="0 0 120 36"><circle cx="18" cy="18" r="14" fill="none" stroke-width="1.2" opacity=".35"/><path d="M18 4 A14 14 0 1 1 5 23" fill="none" stroke-width="1.8"/><rect x="44" y="12" width="70" height="3" rx="1.5" opacity=".35"/><rect x="44" y="12" width="46" height="3" rx="1.5"/><rect x="44" y="22" width="70" height="3" rx="1.5" opacity=".35"/><rect x="44" y="22" width="28" height="3" rx="1.5"/></svg>';
    case 'blocks':
      return `<svg viewBox="0 0 120 36">${[[0, 34], [38, 22], [64, 40], [108, 12]].map(([x, w], i) => `<rect x="${x}" y="${i % 2 ? 20 : 8}" width="${w}" height="9" rx="1.5" ${i % 2 ? 'opacity=".45"' : ''}/>`).join('')}</svg>`;
    case 'dots':
      return `<svg viewBox="0 0 120 36">${Array.from({ length: 24 }, (_, i) => `<circle cx="${6 + (i % 12) * 10}" cy="${i < 12 ? 10 : 26}" r="3" ${[3, 9, 16, 21].includes(i) ? 'opacity=".3"' : ''}/>`).join('')}</svg>`;
    default:
      return `<svg viewBox="0 0 120 36">${[0, 1, 2].map((i) => `<rect x="0" y="${i * 13}" width="${[120, 88, 104][i]}" height="8" rx="1.5" opacity="${1 - i * 0.28}"/>`).join('')}</svg>`;
  }
}

function renderProblem() {
  // Posições finais (organizadas) em um quadro 900x700; o GSAP parte do estado disperso.
  const pos = [
    [2, 4], [2, 38], [2, 72],
    [68, 4], [68, 38], [68, 72],
  ];
  const panels = FRAGMENTS.map((f, i) => `
    <div class="frag" data-frag style="--x:${pos[i][0]}%;--y:${pos[i][1]}%">
      <div class="frag__top"><span class="frag__label">${f.label}</span><span class="frag__id mono">0${i + 1}</span></div>
      <div class="frag__viz frag__viz--${f.viz}">${fragmentViz(f.viz)}</div>
      <span class="frag__meta mono">${f.meta}</span>
    </div>`).join('');

  // Rotas ortogonais de cada painel até o núcleo (450, 350)
  const routes = [
    'M288 105 H360 V320 H418', 'M288 343 H418', 'M288 581 H360 V366 H418',
    'M612 105 H540 V320 H482', 'M612 343 H482', 'M612 581 H540 V366 H482',
  ];
  slot('problem-board').innerHTML = `
    <svg class="board__lines" viewBox="0 0 900 700" preserveAspectRatio="none" aria-hidden="true">
      ${routes.map((d) => `<path d="${d}" data-route pathLength="1"/>`).join('')}
      ${routes.map((d) => `<path class="board__pulse" d="${d}" pathLength="1"/>`).join('')}
    </svg>
    <div class="hub" data-hub aria-hidden="true">
      <span class="hub__ring"></span><span class="hub__ring hub__ring--2"></span>
      <span class="hub__core mono">TRUSS</span>
    </div>
    ${panels}`;
}

/* ---------- 03 MMO ---------- */
const TONE_LABEL = { run: 'Execução', diag: 'Diagnóstico', wait: 'Aguardando peças', insp: 'Inspeção', done: 'Liberação' };

function renderMMO() {
  const modules = MMO_MODULES.map((m, i) => `<li data-mmo-mod><span class="mono">${String(i + 1).padStart(2, '0')}</span>${m}</li>`).join('');
  const kpis = MMO_KPIS.map((k) => `<div class="kpi" data-mmo-kpi><span class="kpi__v">${k.value}</span><span class="kpi__l">${k.label}</span></div>`).join('');
  const rows = WORK_ORDERS.map((o) => `
    <tr data-mmo-row>
      <td class="mono">${o.id}</td><td>${o.asset}</td><td>${o.type}</td><td>${o.shop}</td>
      <td><span class="pill pill--${o.tone}">${TONE_LABEL[o.tone]}</span></td>
    </tr>`).join('');

  // Linha do tempo (Gantt) da OS-1044 — exemplo ilustrativo
  let acc = 0;
  const gantt = STAGES.map((s) => {
    const start = acc;
    acc += s.share;
    return `<div class="gantt__row" data-gantt-row>
      <span class="gantt__name"><span class="mono">${s.n}</span>${s.short}</span>
      <span class="gantt__track"><span class="gantt__bar ${s.bottleneck ? 'is-hot' : ''}" data-gantt-bar style="--s:${start}%;--w:${s.share}%"></span></span>
      <span class="gantt__time mono">${s.time}</span>
    </div>`;
  }).join('');

  slot('mmo-dash').innerHTML = `
    <div class="dash__frame" data-mmo-frame>
      <div class="dash__bar">
        <div class="dash__brand"><span class="dash__mark">MMO</span><span class="mono">Maintenance Module One</span></div>
        <div class="dash__crumb mono">Oficinas / Oficina 01 / Ordens de serviço</div>
        ${DEMO}
      </div>
      <div class="dash__body">
        <aside class="dash__side" aria-label="Módulos do MMO (ilustração)">
          <p class="dash__side-title mono">Módulos</p>
          <ul>${modules}</ul>
          <div class="dash__tele" data-mmo-mod>
            <span class="live-dot"></span><span>Telemetria vinculada</span>
          </div>
        </aside>
        <div class="dash__main">
          <div class="dash__kpis">${kpis}</div>
          <div class="dash__views">
            <div class="dash__view dash__view--table" data-mmo-table>
              <div class="dash__view-head"><span>Ordens de serviço</span><span class="mono">5 de 24</span></div>
              <table class="otable">
                <thead><tr><th>OS</th><th>Ativo</th><th>Tipo</th><th>Oficina</th><th>Etapa</th></tr></thead>
                <tbody>${rows}</tbody>
              </table>
            </div>
            <div class="dash__view dash__view--gantt" data-mmo-gantt>
              <div class="dash__view-head"><span>OS-1044 · Linha do tempo da manutenção</span><span class="mono">Tempo por etapa</span></div>
              <div class="gantt">${gantt}</div>
            </div>
          </div>
          <div class="dash__lower">
            <div class="mini" data-mmo-mini>
              <span class="mini__t">Plano preventivo</span>
              <div class="mini__cal">${Array.from({ length: 14 }, (_, i) => `<i class="${[2, 6, 9, 13].includes(i) ? 'on' : ''}"></i>`).join('')}</div>
            </div>
            <div class="mini" data-mmo-mini>
              <span class="mini__t">Checklist digital</span>
              <ul class="mini__check"><li class="ok">Freios</li><li class="ok">Iluminação</li><li>Suspensão</li></ul>
            </div>
            <div class="mini" data-mmo-mini>
              <span class="mini__t">Peças · Almoxarifado 02</span>
              <div class="mini__stock"><span style="--v:72%"></span><span style="--v:38%"></span><span style="--v:56%"></span></div>
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

/* ---------- 04 Etapas ---------- */
function renderProcess() {
  const stages = STAGES.map((s, i) => `
    <li class="stage ${s.optional ? 'stage--opt' : ''}" data-stage>
      <div class="stage__node"><span class="mono">${s.n}</span></div>
      <h3 class="stage__title">${s.title}${s.optional ? '<span class="stage__flag mono">quando aplicável</span>' : ''}</h3>
      <div class="stage__more">
        <div>
          <p>${s.text}</p>
          <div class="stage__time">
            <span class="mono">Tempo na etapa</span>
            <strong>${s.time}</strong>
            <span class="stage__meter"><span style="--w:${s.share * 2.6}%"></span></span>
          </div>
        </div>
      </div>
      ${i < STAGES.length - 1 ? '<span class="stage__link" aria-hidden="true"></span>' : ''}
    </li>`).join('');

  slot('process-rail').innerHTML = `
    <div class="rail" data-rail>
      <div class="rail__line" aria-hidden="true"><span class="rail__fill" data-rail-fill></span></div>
      <ol class="rail__stages" data-rail-track>${stages}</ol>
    </div>`;

  slot('process-elapsed').innerHTML = `
    <div class="elapsed__head">
      <span class="mono">Distribuição do tempo · OS ilustrativa</span>
      <span class="demo-tag mono">Exemplo ilustrativo — os fluxos variam por operação</span>
    </div>
    <div class="elapsed__bar" data-elapsed>
      ${STAGES.map((s) => `<span class="elapsed__seg ${s.bottleneck ? 'is-hot' : ''}" style="--w:${s.share}" title="${s.title}: ${s.time}"><em class="mono">${s.n}</em></span>`).join('')}
    </div>
    <p class="elapsed__note"><span class="hot-dot"></span>Em destaque, a etapa que concentrou mais tempo de espera neste exemplo — onde um gargalo se torna visível.</p>`;
}

/* ---------- 05 Ecossistema ---------- */
function renderEcosystem() {
  const R = 41; // raio em % do quadro
  const nodes = MODULES.map((m, i) => {
    const a = (-90 + i * 60) * (Math.PI / 180);
    const x = 50 + Math.cos(a) * R;
    const y = 50 + Math.sin(a) * R;
    return { ...m, x, y, ix: 50 + Math.cos(a) * 27, iy: 50 + Math.sin(a) * 27 };
  });
  // As conexões partem do anel interno, sem atravessar o veículo central
  const links = nodes.map((n) => `<line x1="${n.ix.toFixed(2)}" y1="${n.iy.toFixed(2)}" x2="${n.x.toFixed(2)}" y2="${n.y.toFixed(2)}" data-eco-link="${n.key}" pathLength="1"/>`).join('');
  const ring = nodes.map((n, i) => {
    const b = nodes[(i + 1) % nodes.length];
    return `<line x1="${n.x.toFixed(2)}" y1="${n.y.toFixed(2)}" x2="${b.x.toFixed(2)}" y2="${b.y.toFixed(2)}" class="orbit__chord" data-eco-chord pathLength="1"/>`;
  }).join('');

  slot('eco-orbit').innerHTML = `
    <div class="orbit__field" aria-hidden="true">
      <svg class="orbit__svg" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="41" class="orbit__ring" data-eco-ring pathLength="1"/>
        <circle cx="50" cy="50" r="27" class="orbit__ring orbit__ring--in" data-eco-ring pathLength="1"/>
        ${ring}${links}
      </svg>
      <div class="orbit__core" data-eco-core>
        ${truckSVG({ id: 'eco', variant: 'wire', viewBox: '140 80 1600 560' })}
        <span class="orbit__core-label mono" data-eco-core-label>Visão integrada</span>
      </div>
    </div>
    <ul class="orbit__nodes">
      ${nodes.map((n) => `
        <li class="onode" data-eco-node data-key="${n.key}" style="--x:${n.x}%;--y:${n.y}%">
          <button class="onode__btn" type="button" aria-pressed="false" aria-controls="eco-detail" data-eco-btn="${n.key}">
            <span class="onode__icon">${icon(n.icon)}</span>
            <span class="onode__body">
              <span class="onode__n mono">${n.n} · ${n.tag}</span>
              <strong>${n.title}</strong>
              <span class="onode__t">${n.text}</span>
            </span>
          </button>
        </li>`).join('')}
    </ul>`;
}

/* ---------- 06 Estrada ---------- */
function renderRoad() {
  slot('road-scene').innerHTML = `
    <div class="road__bg" data-road-bg aria-hidden="true">
      <div class="road__sky"></div>
      <div class="road__lines"></div>
    </div>
    <div class="road__truck" data-road-truck aria-hidden="true">${truckSVG({ id: 'road', viewBox: '40 60 1560 620' })}</div>
    <div class="container road__overlay">
      <div class="tcard tcard--id" data-road-card>
        <span class="mono tcard__k">Veículo</span>
        <strong>TRK-00 · Cavalo mecânico</strong>
        <span class="tcard__row"><span class="live-dot"></span>Conectado <em class="mono">· exemplo</em></span>
      </div>
      <div class="tcard tcard--signal" data-road-card>
        <span class="mono tcard__k">Sinal de telemetria</span>
        <svg viewBox="0 0 200 48" class="tcard__wave" aria-hidden="true"><path d="M0 30 C18 30 22 12 40 12 S62 40 80 40 102 16 120 16 142 34 160 30 182 18 200 20" data-road-wave pathLength="1"/></svg>
        <span class="tcard__row mono">Visualização ilustrativa</span>
      </div>
      <div class="tcard tcard--map" data-road-card>
        <span class="mono tcard__k">Deslocamento</span>
        <svg viewBox="0 0 220 120" class="tcard__map" aria-hidden="true">
          <g class="tcard__grid">${Array.from({ length: 6 }, (_, i) => `<path d="M${i * 44} 0 V120"/>`).join('')}${Array.from({ length: 4 }, (_, i) => `<path d="M0 ${i * 40} H220"/>`).join('')}</g>
          <path class="tcard__route-bg" d="M14 100 C50 96 52 60 92 58 S150 30 206 18"/>
          <path class="tcard__route" d="M14 100 C50 96 52 60 92 58 S150 30 206 18" data-road-route pathLength="1"/>
          <circle cx="14" cy="100" r="3.5" class="tcard__pin"/>
          <circle cx="206" cy="18" r="4" class="tcard__pin tcard__pin--end"/>
        </svg>
        <span class="tcard__row mono">Localização ilustrativa · sem dados reais</span>
      </div>
      <figure class="cam" data-road-cam>
        <div class="cam__view" aria-hidden="true">
          <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="cam-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2428"/><stop offset=".55" stop-color="#0e1416"/><stop offset="1" stop-color="#07090a"/></linearGradient>
            </defs>
            <rect width="320" height="180" fill="url(#cam-sky)"/>
            <path d="M0 98 Q80 90 160 92 T320 96 V180 H0Z" fill="#0b1012"/>
            <path d="M118 180 L156 94 L164 94 L202 180Z" fill="#141b1e"/>
            <path class="cam__lane" d="M160 180 L160 96"/>
            <path d="M118 180 L156 94 M202 180 L164 94" stroke="rgba(220,240,245,.25)" stroke-width=".8"/>
            <circle cx="160" cy="92" r="26" fill="rgba(139,217,232,.05)"/>
          </svg>
        </div>
        <figcaption class="cam__bar mono"><span class="rec"></span>Câmera frontal · CAM 01<span class="cam__demo">Interface demonstrativa</span></figcaption>
      </figure>
    </div>`;
}

/* ---------- 07 Sala de Situação ---------- */
function renderSala() {
  const fleet = demoFleet(60);
  const counts = fleet.reduce((acc, v) => ((acc[v.status] = (acc[v.status] || 0) + 1), acc), {});
  const available = Math.round(((counts.op || 0) + (counts.rel || 0)) / fleet.length * 100);
  const legend = Object.entries(FLEET_STATUS).map(([k, s]) => `<li><button class="legend__btn" type="button" aria-pressed="false" data-fleet-filter="${k}"><span class="sdot sdot--${k}"></span>${s.label}<b class="mono" data-count="${counts[k] || 0}">${counts[k] || 0}</b></button></li>`).join('');
  const cells = fleet.map((v) => `<span class="cell cell--${v.status}" title="${v.id} · ${FLEET_STATUS[v.status].label}"></span>`).join('');
  const workshops = [['Oficina 01', 78], ['Oficina 02', 54], ['Oficina 03', 36]];
  const C = 2 * Math.PI * 42;

  slot('sala-command').innerHTML = `
    <div class="command__zoom" data-sala-zoom>
      <div class="command__bar">
        <div class="command__title"><span class="live-dot"></span>Sala de Situação<span class="mono">Visão consolidada</span></div>
        <ul class="command__mods" aria-label="Módulos conectados (ilustração)">
          ${MODULES.map((m) => `<li data-sala-mod>${icon(m.icon)}<span>${m.tag}</span></li>`).join('')}
        </ul>
        ${DEMO}
      </div>
      <div class="command__grid">
        <section class="cpanel cpanel--fleet" data-sala-panel aria-label="Visão geral da frota (ilustração)">
          <header><span>Visão geral da frota</span><span class="mono">${fleet.length} ativos</span></header>
          <div class="fleet" data-fleet>${cells}</div>
          <ul class="legend" aria-label="Filtrar a frota por status">${legend}</ul>
          <p class="fleet__status mono" data-fleet-status aria-live="polite">Selecione um status para filtrar a frota</p>
        </section>
        <section class="cpanel cpanel--avail" data-sala-panel aria-label="Disponibilidade operacional (ilustração)">
          <header><span>Disponibilidade operacional</span></header>
          <div class="gauge">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="42" class="gauge__bg"/>
              <circle cx="50" cy="50" r="42" class="gauge__v" data-gauge style="stroke-dasharray:${C};stroke-dashoffset:${C * (1 - available / 100)}"/>
            </svg>
            <div class="gauge__label"><strong data-count="${available}">${available}</strong><span>%</span></div>
          </div>
          <p class="cpanel__foot mono">Ativos em operação ou liberados</p>
        </section>
        <section class="cpanel cpanel--mnt" data-sala-panel aria-label="Progresso da manutenção (ilustração)">
          <header><span>Manutenção em andamento</span><span class="mono">MMO</span></header>
          <ul class="mprog">
            ${WORK_ORDERS.slice(0, 4).map((o, i) => `<li><span class="mono">${o.id}</span><span class="mprog__track"><span style="--w:${[62, 28, 46, 84][i]}%"></span></span><span class="pill pill--${o.tone}">${TONE_LABEL[o.tone]}</span></li>`).join('')}
          </ul>
        </section>
        <section class="cpanel cpanel--shop" data-sala-panel aria-label="Atividade das oficinas (ilustração)">
          <header><span>Atividade das oficinas</span></header>
          <ul class="shops">
            ${workshops.map(([n, v]) => `<li><span>${n}</span><span class="shops__bar"><span style="--w:${v}%"></span></span><b class="mono">${v}%</b></li>`).join('')}
          </ul>
          <p class="cpanel__foot mono">Ocupação das baias</p>
        </section>
        <section class="cpanel cpanel--tele" data-sala-panel aria-label="Telemetria (ilustração)">
          <header><span>Telemetria</span><span class="mono">Veículos conectados</span></header>
          <svg viewBox="0 0 300 80" class="tele" aria-hidden="true">
            ${Array.from({ length: 30 }, (_, i) => { const h = 14 + Math.round(Math.abs(Math.sin(i * 0.7) * 38 + Math.cos(i * 1.3) * 12)); return `<rect x="${i * 10}" y="${80 - h}" width="5" height="${h}" rx="1"/>`; }).join('')}
          </svg>
          <p class="cpanel__foot mono">Volume de eventos recebidos · ilustrativo</p>
        </section>
      </div>
    </div>`;
}

/* ---------- 08 Valor ---------- */
function renderValues() {
  slot('value-list').innerHTML = VALUES.map((v, i) => `
    <li class="vrow" data-vrow>
      <span class="vrow__n">${String(i + 1).padStart(2, '0')}</span>
      <h3 class="vrow__t">${v.title}</h3>
      <p class="vrow__p">${v.text}</p>
      <span class="vrow__line" aria-hidden="true"></span>
    </li>`).join('');
}

export function renderAll() {
  renderHero();
  renderProblem();
  renderMMO();
  renderProcess();
  renderEcosystem();
  renderRoad();
  renderSala();
  renderValues();
  document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
}
