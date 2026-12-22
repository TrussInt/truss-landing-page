import { NAV } from '../content.js';

export function initNav() {
  const nav = document.querySelector('[data-nav]');
  const burger = nav.querySelector('[data-burger]');
  const panel = nav.querySelector('[data-panel]');
  const linkHTML = NAV.map((l) => `<a href="${l.href}" data-nav-link><span>${l.label}</span></a>`).join('');
  nav.querySelector('[data-nav-links]').innerHTML = linkHTML;
  nav.querySelector('[data-panel-links]').innerHTML = linkHTML;
  document.querySelector('[data-footer-links]').innerHTML = NAV.map((l) => `<a href="${l.href}">${l.label}</a>`).join('');

  // Fundo translúcido ao rolar
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Menu móvel
  let lastFocus = null;
  const setOpen = (open, restoreFocus = true) => {
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    nav.classList.toggle('is-open', open);
    document.body.classList.toggle('no-scroll', open);
    if (open) {
      lastFocus = document.activeElement;
      panel.hidden = false;
      requestAnimationFrame(() => panel.classList.add('is-visible'));
      panel.querySelector('a')?.focus();
    } else {
      panel.classList.remove('is-visible');
      const done = () => { if (!nav.classList.contains('is-open')) panel.hidden = true; };
      panel.addEventListener('transitionend', done, { once: true });
      setTimeout(done, 450);
      // preventScroll: devolver o foco não pode interromper a rolagem suave da âncora
      if (restoreFocus) lastFocus?.focus?.({ preventScroll: true });
    }
  };
  burger.addEventListener('click', () => setOpen(burger.getAttribute('aria-expanded') !== 'true'));
  panel.addEventListener('click', (e) => { if (e.target.closest('a, button')) setOpen(false, false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('is-open')) setOpen(false); });
  window.matchMedia('(min-width: 1024px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });

  // Link ativo conforme a seção visível
  const links = [...document.querySelectorAll('[data-nav-link]')];
  // Todas as seções são observadas: as que não estão no menu limpam o destaque
  const targets = [...document.querySelectorAll('main > section[id]')];
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const href = `#${en.target.id}`;
      links.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === href));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  targets.forEach((t) => io.observe(t));
}
