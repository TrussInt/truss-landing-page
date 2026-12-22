import { MODULES } from '../content.js';

// Explorador do ecossistema: cada módulo mostra o que cobre e com quais camadas se conecta.
// As conexões exibidas são apenas as descritas pela empresa (MMO ↔ telemetria, telemetria ↔ vídeo, todos → Sala).
export function initExplorer() {
  const orbit = document.querySelector('[data-slot="eco-orbit"]');
  const panel = document.querySelector('[data-eco-detail]');
  const home = panel?.parentElement;
  if (!orbit || !panel) return;

  const byKey = Object.fromEntries(MODULES.map((m) => [m.key, m]));
  const desktop = window.matchMedia('(min-width: 1024px)');
  const empty = panel.innerHTML;
  let selected = null;

  const place = () => {
    // No mobile, o detalhe aparece logo abaixo do módulo escolhido; no desktop, ao lado da órbita
    if (desktop.matches || !selected) { if (panel.parentElement !== home) home.appendChild(panel); return; }
    orbit.querySelector(`[data-eco-node][data-key="${selected}"]`).appendChild(panel);
  };

  const select = (key) => {
    selected = selected === key ? null : key;
    orbit.classList.toggle('has-selection', !!selected);
    const related = selected ? byKey[selected].links : [];
    orbit.querySelectorAll('[data-eco-btn]').forEach((b) => {
      const k = b.dataset.ecoBtn;
      b.setAttribute('aria-pressed', String(k === selected));
      b.closest('[data-eco-node]').classList.toggle('is-related', related.includes(k));
    });
    orbit.querySelectorAll('[data-eco-link]').forEach((l) => {
      const k = l.dataset.ecoLink;
      l.classList.toggle('is-hot', k === selected || related.includes(k));
    });

    if (!selected) {
      panel.innerHTML = empty;
    } else {
      const m = byKey[selected];
      panel.innerHTML = `
        <p class="eco-detail__n mono">${m.n} · ${m.tag}</p>
        <h3 class="eco-detail__t">${m.title}</h3>
        <ul class="eco-detail__list">${m.covers.map((c) => `<li>${c}</li>`).join('')}</ul>
        <p class="eco-detail__k mono">Conecta-se com</p>
        <div class="eco-detail__links">${m.links.map((k) => `<button type="button" class="chip" data-eco-jump="${k}">${byKey[k].title}</button>`).join('')}</div>`;
    }
    place();
  };

  orbit.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-eco-btn]');
    if (btn) select(btn.dataset.ecoBtn);
  });
  panel.addEventListener('click', (e) => {
    const jump = e.target.closest('[data-eco-jump]');
    if (!jump) return;
    select(jump.dataset.ecoJump);
    orbit.querySelector(`[data-eco-btn="${jump.dataset.ecoJump}"]`)?.focus({ preventScroll: desktop.matches });
  });
  desktop.addEventListener('change', place);
}
