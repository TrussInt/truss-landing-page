import { DIAGNOSTIC, MODULES, recommend } from '../content.js';
import { openContact } from '../ui/contact.js';
import { icon } from '../components/icons.js';

// Diagnóstico guiado: quatro perguntas → ponto de partida sugerido entre os módulos, com os motivos.
export function initDiagnostic() {
  const root = document.querySelector('[data-slot="diag"]');
  if (!root) return;
  const byKey = Object.fromEntries(MODULES.map((m) => [m.key, m]));
  const answers = {};
  let step = 0;

  const stepHTML = (q, i) => `
    <fieldset class="diag__step" data-step="${i}" ${i ? 'hidden' : ''}>
      <legend class="diag__q"><span class="mono">${String(i + 1).padStart(2, '0')} / ${String(DIAGNOSTIC.length).padStart(2, '0')}</span>${q.q}</legend>
      <div class="diag__opts">
        ${q.options.map((o) => `
          <label class="opt">
            <input type="radio" name="${q.id}" value="${o.v}" />
            <span class="opt__box"><span class="opt__dot"></span>${o.label}</span>
          </label>`).join('')}
      </div>
    </fieldset>`;

  root.innerHTML = `
    <div class="diag__progress" aria-hidden="true"><span data-diag-bar></span></div>
    <form class="diag__form" data-diag-form novalidate>
      ${DIAGNOSTIC.map(stepHTML).join('')}
      <p class="diag__err" data-diag-err role="alert"></p>
      <div class="diag__nav">
        <button class="btn btn--ghost" type="button" data-diag-back disabled>Voltar</button>
        <button class="btn btn--primary" type="submit" data-diag-next><span data-diag-next-label>Próxima</span><span class="btn__arrow">${icon('arrow')}</span></button>
      </div>
    </form>
    <div class="diag__result" data-diag-result hidden tabindex="-1"></div>`;

  const form = root.querySelector('[data-diag-form]');
  const steps = [...root.querySelectorAll('[data-step]')];
  const bar = root.querySelector('[data-diag-bar]');
  const err = root.querySelector('[data-diag-err]');
  const back = root.querySelector('[data-diag-back]');
  const nextLabel = root.querySelector('[data-diag-next-label]');
  const result = root.querySelector('[data-diag-result]');

  const show = (i) => {
    step = i;
    steps.forEach((s, k) => (s.hidden = k !== i));
    back.disabled = i === 0;
    nextLabel.textContent = i === steps.length - 1 ? 'Ver recomendação' : 'Próxima';
    bar.style.transform = `scaleX(${(i + 1) / (steps.length + 1)})`;
    err.textContent = '';
  };

  const showResult = () => {
    const recs = recommend(answers);
    form.hidden = true;
    result.hidden = false;
    bar.style.transform = 'scaleX(1)';
    const list = recs.length
      ? recs.map((r, i) => {
        const m = byKey[r.key];
        return `<li class="rec">
          <span class="rec__i">${icon(m.icon)}</span>
          <div>
            <p class="rec__n mono">${String(i + 1).padStart(2, '0')} · ${m.tag}</p>
            <h4 class="rec__t">${m.title}</h4>
            <p class="rec__why">Porque ${r.reasons.join('; ')}.</p>
          </div>
        </li>`;
      }).join('')
      : '<li class="rec rec--empty">Suas respostas não apontaram uma prioridade clara. Uma conversa curta ajuda a definir o melhor ponto de partida.</li>';
    result.innerHTML = `
      <p class="mono diag__k">Ponto de partida sugerido</p>
      <ol class="recs">${list}</ol>
      <p class="diag__disclaimer">Sugestão orientativa a partir das suas respostas. A definição acontece na conversa com a equipe da Truss Intelligence.</p>
      <div class="diag__nav">
        <button class="btn btn--ghost" type="button" data-diag-restart>Refazer</button>
        <button class="btn btn--primary" type="button" data-diag-cta><span>Agendar apresentação com este diagnóstico</span><span class="btn__arrow">${icon('arrow')}</span></button>
      </div>`;
    result.focus({ preventScroll: true });

    result.querySelector('[data-diag-restart]').addEventListener('click', () => {
      Object.keys(answers).forEach((k) => delete answers[k]);
      form.reset();
      form.hidden = false;
      result.hidden = true;
      show(0);
      steps[0].querySelector('input')?.focus();
    });
    result.querySelector('[data-diag-cta]').addEventListener('click', () => {
      const summary = DIAGNOSTIC.map((q) => `${q.q} ${q.options.find((o) => o.v === answers[q.id])?.label}`).join(' | ');
      const mods = recs.map((r) => byKey[r.key].title).join(', ') || 'a definir';
      openContact({ desafio: `Diagnóstico do site — ${summary}. Ponto de partida sugerido: ${mods}.` });
    });
  };

  form.addEventListener('change', (e) => {
    if (e.target.type === 'radio') { answers[e.target.name] = e.target.value; err.textContent = ''; }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = DIAGNOSTIC[step];
    if (!answers[q.id]) {
      err.textContent = 'Escolha uma opção para continuar.';
      steps[step].querySelector('input')?.focus();
      return;
    }
    if (step < steps.length - 1) {
      show(step + 1);
      steps[step].querySelector('input:checked, input')?.focus({ preventScroll: true });
    } else {
      showResult();
    }
  });
  back.addEventListener('click', () => { if (step > 0) { show(step - 1); steps[step].querySelector('input:checked, input')?.focus({ preventScroll: true }); } });
  show(0);
}
