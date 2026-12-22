import { STAGES } from '../content.js';
import { openContact } from '../ui/contact.js';
import { icon } from '../components/icons.js';

// Simulador de etapas: o visitante informa os tempos típicos da própria oficina e vê onde o tempo se concentra.
// Todo o cálculo acontece no navegador, com os números informados — nada é enviado nem comparado a dados reais.

const MAX = 48 * 60;
// Escala quadrática: mais precisão nos tempos curtos, alcance até 48 h
const POS = 1000;
const toMin = (p) => Math.round((MAX * (p / POS) ** 2) / 5) * 5;
const toPos = (m) => Math.round(Math.sqrt(Math.min(MAX, Math.max(0, m)) / MAX) * POS);
const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export function fmt(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m}min`;
  return m ? `${h}h ${String(m).padStart(2, '0')}min` : `${h}h`;
}

export function initSimulator() {
  const root = document.querySelector('[data-slot="sim"]');
  if (!root) return;

  const rows = STAGES.map((s, i) => `
    <div class="simrow ${s.optional ? 'simrow--opt' : ''}" data-row="${i}">
      <div class="simrow__head">
        <label for="sim-${i}"><span class="mono">${s.n}</span>${s.title}</label>
        <output class="simrow__val mono" for="sim-${i}" data-val="${i}">${fmt(s.min)}</output>
      </div>
      <input class="range" id="sim-${i}" type="range" min="0" max="${POS}" step="1" value="${toPos(s.min)}" data-stage="${i}" data-min="${s.min}" aria-valuetext="${fmt(s.min)}" />
      ${s.optional ? `<label class="check"><input type="checkbox" checked data-opt="${i}" /> <span>Incluir esta etapa (nem toda OS aguarda peças)</span></label>` : ''}
    </div>`).join('');

  root.innerHTML = `
    <form class="sim__form" data-sim-form novalidate>
      <fieldset>
        <legend class="mono">Tempo típico por etapa · uma ordem de serviço</legend>
        ${rows}
      </fieldset>
      <div class="sim__volume">
        <label for="sim-os">Ordens de serviço por mês</label>
        <input id="sim-os" type="number" inputmode="numeric" min="1" max="99999" step="1" value="40" data-os />
        <em class="field__err" data-os-err aria-live="polite"></em>
      </div>
      <div class="sim__actions">
        <button class="btn btn--ghost" type="button" data-sim-reset>Restaurar exemplo</button>
      </div>
    </form>
    <div class="sim__out" aria-live="polite" data-sim-out>
      <p class="mono sim__k">Tempo total por OS</p>
      <p class="sim__total" data-total>—</p>
      <div class="sim__bar" data-bar role="img" aria-label="Distribuição do tempo por etapa"></div>
      <ul class="sim__legend" data-legend></ul>
      <div class="sim__insight" data-insight></div>
      <div class="sim__month" data-month></div>
      <p class="sim__note">Estimativa calculada apenas com os valores informados acima. Nada é enviado.</p>
      <button class="btn btn--primary" type="button" data-sim-cta><span>Levar este cenário para a conversa</span><span class="btn__arrow">${icon('arrow')}</span></button>
    </div>`;

  const form = root.querySelector('[data-sim-form]');
  const ranges = [...root.querySelectorAll('[data-stage]')];
  const optBox = root.querySelector('[data-opt]');
  const osInput = root.querySelector('[data-os]');
  const out = {
    total: root.querySelector('[data-total]'),
    bar: root.querySelector('[data-bar]'),
    legend: root.querySelector('[data-legend]'),
    insight: root.querySelector('[data-insight]'),
    month: root.querySelector('[data-month]'),
    osErr: root.querySelector('[data-os-err]'),
    cta: root.querySelector('[data-sim-cta]'),
  };
  let last = null;

  const compute = () => {
    const values = ranges.map((r, i) => {
      const off = STAGES[i].optional && optBox && !optBox.checked;
      return off ? 0 : Number(r.dataset.min);
    });
    const total = values.reduce((a, b) => a + b, 0);
    const osRaw = osInput.value.trim();
    const os = Number(osRaw);
    const osValid = osRaw !== '' && Number.isInteger(os) && os >= 1 && os <= 99999;
    return { values, total, os, osRaw, osValid };
  };

  const render = () => {
    const { values, total, os, osRaw, osValid } = compute();
    last = { values, total, os: osValid ? os : null };

    ranges.forEach((r, i) => {
      const v = Number(r.dataset.min);
      root.querySelector(`[data-val="${i}"]`).textContent = fmt(v);
      r.setAttribute('aria-valuetext', fmt(v));
      r.style.setProperty('--p', `${(Number(r.value) / POS) * 100}%`);
    });
    if (optBox) root.querySelector('.simrow--opt').classList.toggle('is-off', !optBox.checked);

    // Estado vazio: nenhuma etapa com tempo
    if (!total) {
      out.total.textContent = '0min';
      out.bar.innerHTML = '<span class="sim__empty">Ajuste ao menos uma etapa para ver a distribuição.</span>';
      out.legend.innerHTML = '';
      out.insight.innerHTML = '';
      out.month.innerHTML = '';
      out.cta.disabled = true;
      return;
    }
    out.cta.disabled = false;

    const max = Math.max(...values);
    const hot = values.indexOf(max);
    out.total.textContent = fmt(total);
    out.bar.innerHTML = values.map((v, i) => v
      ? `<span class="sim__seg ${i === hot ? 'is-hot' : ''}" style="flex-grow:${v}" title="${STAGES[i].title}: ${fmt(v)}"><em class="mono">${STAGES[i].n}</em></span>`
      : '').join('');
    out.legend.innerHTML = values.map((v, i) => `<li class="${!v ? 'is-zero' : ''} ${i === hot ? 'is-hot' : ''}"><span class="mono">${STAGES[i].n}</span>${STAGES[i].short}<b class="mono">${Math.round((v / total) * 100)}%</b></li>`).join('');
    out.insight.innerHTML = `<span class="hot-dot"></span><p><strong>${STAGES[hot].title}</strong> concentra <strong>${Math.round((max / total) * 100)}%</strong> do tempo de cada OS neste cenário. É aqui que acompanhar a etapa traz mais visibilidade.</p>`;

    // Validação do volume mensal
    if (osRaw === '') {
      out.osErr.textContent = '';
      out.month.innerHTML = '<p class="sim__hint">Informe as OS por mês para estimar as horas mensais de ativos em manutenção.</p>';
    } else if (!osValid) {
      out.osErr.textContent = 'Use um número inteiro entre 1 e 99.999.';
      osInput.setAttribute('aria-invalid', 'true');
      out.month.innerHTML = '';
    } else {
      out.osErr.textContent = '';
      osInput.setAttribute('aria-invalid', 'false');
      const hours = (total * os) / 60;
      out.month.innerHTML = `<p class="mono sim__k">Com ${nf.format(os)} OS por mês</p><p class="sim__big">≈ ${nf.format(hours)} h<span> de ativos em manutenção por mês</span></p>`;
    }
  };

  form.addEventListener('input', (e) => {
    if (e.target.matches('[data-stage]')) e.target.dataset.min = toMin(Number(e.target.value));
    render();
  });
  // Teclado: passos exatos de 10 min (Shift ou PageUp/PageDown: 1 h)
  form.addEventListener('keydown', (e) => {
    const r = e.target.closest('[data-stage]');
    if (!r) return;
    const keys = { ArrowUp: 10, ArrowRight: 10, ArrowDown: -10, ArrowLeft: -10, PageUp: 60, PageDown: -60, Home: -MAX, End: MAX };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const delta = keys[e.key] * (e.shiftKey && Math.abs(keys[e.key]) === 10 ? 6 : 1);
    const next = Math.min(MAX, Math.max(0, Number(r.dataset.min) + delta));
    r.dataset.min = next;
    r.value = toPos(next);
    render();
  });
  form.addEventListener('submit', (e) => e.preventDefault());
  root.querySelector('[data-sim-reset]').addEventListener('click', () => {
    ranges.forEach((r, i) => { r.dataset.min = STAGES[i].min; r.value = toPos(STAGES[i].min); });
    if (optBox) optBox.checked = true;
    osInput.value = '40';
    osInput.setAttribute('aria-invalid', 'false');
    render();
  });
  out.cta.addEventListener('click', () => {
    if (!last?.total) return;
    const lines = last.values.map((v, i) => `${STAGES[i].short}: ${fmt(v)}`).join(' · ');
    const hot = last.values.indexOf(Math.max(...last.values));
    openContact({
      desafio: `Cenário do simulador de etapas — total por OS: ${fmt(last.total)} (${lines}). Etapa com mais tempo: ${STAGES[hot].title}.${last.os ? ` Volume: ${last.os} OS/mês.` : ''}`,
    });
  });

  render();
}
