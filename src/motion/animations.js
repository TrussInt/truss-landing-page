import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const q = (sel, root = document) => root.querySelector(sel);
/**
 * Revela uma vez, de forma robusta:
 * - não usa `once: true`, que mata o gatilho durante o refresh quando a página carrega já rolada
 *   (link com âncora, restauração do navegador) e quebra a criação dos gatilhos seguintes;
 * - toca ao entrar por baixo ou por cima, e no refresh conclui o que já ficou para trás,
 *   para que nenhum conteúdo permaneça escondido.
 */
function playOnce(trigger, tl, start = 'top 85%') {
  tl.pause();
  ScrollTrigger.create({
    trigger, start, end: 'bottom top',
    onEnter: () => tl.play(),
    onEnterBack: () => tl.play(),
    onRefresh: (self) => {
      if (tl.progress() > 0 || self.scroll() <= self.start) return;
      if (self.progress >= 1) tl.progress(1); else tl.play();
    },
  });
  return tl;
}
const qa = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- Entrada do hero (uma vez, fora do matchMedia) ---------- */
function heroIntro() {
  const root = document.documentElement;
  if (!root.classList.contains('motion')) return;
  root.classList.add('hero-ready');
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.fromTo('[data-hero-truck]', { opacity: 0, x: 90 }, { opacity: 1, x: 0, duration: 2.4, ease: 'power2.out' }, 0)
    .fromTo('[data-hero-line]', { yPercent: 110 }, { yPercent: 0, duration: 1.25, stagger: 0.14, ease: 'expo.out' }, 0.35)
    .fromTo('[data-hero-in]', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 1, stagger: 0.1 }, 0.95)
    .fromTo('[data-hero-tline]', { scaleX: 0 }, { scaleX: 1, duration: 1.6, ease: 'expo.inOut' }, 1.1);
}

/* ---------- Helpers ---------- */
// Divide os títulos nas quebras <br> para o mesmo revelar por máscara usado no hero
function splitHeadings() {
  qa('[data-split]').forEach((h) => {
    if (h.dataset.splitDone) return;
    h.innerHTML = h.innerHTML
      .split(/<br\s*\/?>/i)
      .map((part) => `<span class="line"><span class="line__in">${part.trim()}</span></span>`)
      .join('');
    h.dataset.splitDone = '1';
  });
}

function revealHeadings(root = document) {
  qa('[data-split]', root).forEach((h) => {
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    const kicker = h.parentElement.querySelector('.kicker');
    const lead = h.parentElement.querySelector('.lead');
    if (kicker) tl.from(kicker, { opacity: 0, x: -24, duration: 0.9 }, 0);
    tl.from(qa('.line__in', h), { yPercent: 112, duration: 1.25, stagger: 0.12 }, 0.08);
    if (lead) tl.from(lead, { y: 24, opacity: 0, duration: 1, ease: 'power3.out' }, 0.35);
    playOnce(h, tl);
  });
}

function simScene(y = 40) {
  const tl = gsap.timeline()
    .from('.simrow, .sim__volume, .sim__actions', { opacity: 0, y: y / 2, stagger: 0.06, duration: 0.8, ease: 'power3.out' }, 0)
    .from('.sim__out', { opacity: 0, y, duration: 1.1, ease: 'expo.out' }, 0.1);
  playOnce('[data-slot="sim"]', tl, 'top 80%');
}

function diagScene(y = 40) {
  const tl = gsap.timeline().from('.diag__panel', { opacity: 0, y, clipPath: 'inset(0 0 100% 0)', duration: 1.3, ease: 'expo.inOut' });
  playOnce('.diag__panel', tl, 'top 82%');
}

function finalScene() {
  gsap.fromTo('.final__glow', { scale: 0.6, opacity: 0.2 }, {
    scale: 1, opacity: 1, ease: 'none',
    scrollTrigger: { trigger: '#contato', start: 'top bottom', end: 'center center', scrub: true },
  });
}

function counter(tl, el, at) {
  const end = Number(el.dataset.count);
  const o = { v: 0 };
  tl.fromTo(o, { v: 0 }, { v: end, duration: 0.6, ease: 'power1.out', onUpdate: () => (el.textContent = String(Math.round(o.v)).padStart(String(end).length > 1 ? 2 : 1, '0')) }, at);
}

/* ---------- Cenas desktop ---------- */
function heroScroll(intensity = 1) {
  const st = { trigger: '#topo', start: 'top top', end: 'bottom top', scrub: true };
  // O veículo avança para fora do quadro enquanto a narrativa começa
  gsap.to('[data-hero-stage]', { scale: 1 + 0.14 * intensity, xPercent: -8 * intensity, yPercent: 8 * intensity, ease: 'none', scrollTrigger: st });
  gsap.to('[data-hero-content]', { y: -140 * intensity, opacity: 0, ease: 'none', scrollTrigger: { ...st, end: '80% top' } });
  gsap.to('.hero__vignette', { opacity: 1, ease: 'none', scrollTrigger: st });
}

function problemScene() {
  const pin = q('[data-problem-pin]');
  const board = q('[data-slot="problem-board"]');
  const frags = qa('[data-frag]', board);
  const scatter = [[-60, -40, -9], [40, 70, 6], [-90, 30, -5], [110, -60, 8], [-30, 90, -7], [80, 40, 5]];
  board.classList.add('is-scene');

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: pin, start: 'top top', end: '+=150%', pin: true, scrub: 0.8,
      onUpdate: (s) => board.classList.toggle('is-linked', s.progress > 0.82),
    },
  });
  tl.from(frags, {
    x: (i) => scatter[i][0], y: (i) => scatter[i][1], rotation: (i) => scatter[i][2],
    opacity: 0.35, duration: 1, stagger: 0.04, ease: 'power2.inOut',
  })
    .from('[data-hub]', { scale: 0.3, opacity: 0, duration: 0.35 }, '-=0.25')
    .from('[data-route]', { strokeDashoffset: 1, duration: 0.5, stagger: 0.05, ease: 'none' }, '-=0.1')
    .fromTo('[data-state-off]', { opacity: 1 }, { opacity: 0.25, duration: 0.2 }, '<')
    .fromTo('[data-state-on]', { opacity: 0.25 }, { opacity: 1, duration: 0.2 }, '<')
    .to({}, { duration: 0.25 });
  return () => board.classList.remove('is-scene', 'is-linked');
}

function mmoScene() {
  const pin = q('[data-mmo-pin]');
  const dash = q('[data-slot="mmo-dash"]');
  const steps = qa('[data-mmo-steps] li');
  dash.classList.add('is-scene');
  const setStep = (i) => steps.forEach((s, k) => s.classList.toggle('is-active', k === i));

  const tl = gsap.timeline({
    defaults: { ease: 'power2.out' },
    scrollTrigger: {
      trigger: pin, start: 'top top', end: '+=260%', pin: true, scrub: 0.8,
      onUpdate: (s) => setStep(s.progress < 0.3 ? 0 : s.progress < 0.58 ? 1 : 2),
    },
  });
  tl.from('[data-mmo-frame]', { rotationX: 24, rotationY: -10, scale: 0.84, y: 90, opacity: 0, duration: 1 })
    .from('[data-mmo-kpi]', { opacity: 0, y: 14, stagger: 0.08, duration: 0.4 }, '-=0.3')
    .from('[data-mmo-mod]', { opacity: 0, x: -18, stagger: 0.07, duration: 0.35 })
    .from('[data-mmo-mini]', { opacity: 0, y: 18, stagger: 0.1, duration: 0.4 }, '<0.2')
    .from('[data-mmo-row]', { opacity: 0, y: 16, stagger: 0.08, duration: 0.35 })
    .to({}, { duration: 0.3 })
    .to('[data-mmo-table]', { opacity: 0, y: -24, duration: 0.5 })
    .fromTo('[data-mmo-gantt]', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.5 }, '<0.15')
    .from('[data-gantt-row]', { opacity: 0, x: -12, stagger: 0.06, duration: 0.3 }, '<0.1')
    .from('[data-gantt-bar]', { scaleX: 0, stagger: 0.12, duration: 0.4, ease: 'power1.inOut' }, '<0.1')
    .to('[data-mmo-frame]', { rotationY: 5, rotationX: 4, scale: 1.02, duration: 0.8, ease: 'sine.inOut' }, '<')
    .to({}, { duration: 0.3 });
  return () => dash.classList.remove('is-scene');
}

function processScene() {
  const pin = q('[data-process-pin]');
  const rail = q('[data-rail]');
  const track = q('[data-rail-track]');
  const stages = qa('[data-stage]');
  const segs = qa('.elapsed__seg');
  rail.classList.add('is-scene');
  q('.elapsed').classList.add('is-scene');
  const distance = () => Math.max(0, track.scrollWidth - rail.clientWidth);

  let current = -1;
  const setActive = (i) => {
    if (i === current) return;
    current = i;
    stages.forEach((s, k) => { s.classList.toggle('is-active', k === i); s.classList.toggle('is-done', k < i); });
    segs.forEach((s, k) => s.classList.toggle('is-on', k <= i));
  };
  setActive(0);

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: pin, start: 'top top', end: () => `+=${distance() + window.innerHeight * 1.2}`,
      pin: true, scrub: 0.6, invalidateOnRefresh: true,
      onUpdate: (s) => setActive(Math.min(stages.length - 1, Math.floor(s.progress * stages.length * 0.999))),
    },
  });
  tl.to(track, { x: () => -distance(), ease: 'none', duration: 1 }, 0)
    .fromTo('[data-rail-fill]', { scaleX: 0 }, { scaleX: 1, ease: 'none', duration: 1 }, 0);
  return () => {
    rail.classList.remove('is-scene');
    q('.elapsed').classList.remove('is-scene');
    stages.forEach((s) => s.classList.remove('is-active', 'is-done'));
    segs.forEach((s) => s.classList.remove('is-on'));
  };
}

function ecoScene() {
  const pin = q('[data-eco-pin]');
  const orbit = q('[data-slot="eco-orbit"]');
  const nodes = qa('[data-eco-node]');
  const links = qa('[data-eco-link]');
  orbit.classList.add('is-scene');

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: pin, start: 'top top', end: '+=180%', pin: true, scrub: 0.8,
      onUpdate: (s) => orbit.classList.toggle('is-converged', s.progress > 0.88),
    },
  });
  tl.from('[data-eco-ring]', { strokeDashoffset: 1, duration: 0.6, stagger: 0.12, ease: 'none' })
    .from('[data-eco-core]', { scale: 0.7, opacity: 0, duration: 0.5, ease: 'power2.out' }, 0.1);
  nodes.forEach((n, i) => {
    tl.from(n.children, { opacity: 0, scale: 0.86, duration: 0.3, ease: 'power2.out' }, 0.5 + i * 0.22)
      .from(links[i], { strokeDashoffset: 1, duration: 0.25, ease: 'none' }, 0.58 + i * 0.22);
  });
  tl.from('[data-eco-chord]', { strokeDashoffset: 1, duration: 0.4, stagger: 0.04, ease: 'none' })
    .from('[data-eco-core-label]', { opacity: 0, y: 8, duration: 0.25 })
    .to({}, { duration: 0.3 });
  return () => orbit.classList.remove('is-scene', 'is-converged');
}

function roadScene(intensity = 1) {
  const st = { trigger: '#telemetria', start: 'top bottom', end: 'bottom top', scrub: true };
  gsap.fromTo('[data-road-truck]', { xPercent: 14 * intensity }, { xPercent: -10 * intensity, ease: 'none', scrollTrigger: st });
  gsap.fromTo('.road__lines', { backgroundPositionX: '0px' }, { backgroundPositionX: `${-600 * intensity}px`, ease: 'none', scrollTrigger: st });
  const tl = gsap.timeline()
    .from('[data-road-card]', { opacity: 0, y: 36, stagger: 0.14, duration: 1, ease: 'power3.out' }, 0)
    .from('[data-road-cam]', { opacity: 0, x: 60 * intensity, duration: 1.2, ease: 'power3.out' }, 0.25);
  playOnce('[data-slot="road-scene"]', tl, 'top 70%');
  gsap.from(['[data-road-route]', '[data-road-wave]'], {
    strokeDashoffset: 1, ease: 'none',
    scrollTrigger: { trigger: '[data-slot="road-scene"]', start: 'top 65%', end: 'center 40%', scrub: true },
  });
}

function salaScene() {
  const pin = q('[data-sala-pin]');
  const panels = qa('[data-sala-panel]').slice(1);
  const tl = gsap.timeline({
    scrollTrigger: { trigger: pin, start: 'top top', end: '+=190%', pin: true, scrub: 0.8 },
  });
  tl.from('[data-sala-zoom]', { scale: 1.85, xPercent: 18, yPercent: 14, duration: 1.2, ease: 'power2.inOut' })
    .from(panels, { opacity: 0, y: 30, stagger: 0.1, duration: 0.5 }, 0.45)
    .from('[data-sala-mod]', { opacity: 0, y: -60, scale: 0.6, stagger: 0.07, duration: 0.45, ease: 'back.out(1.4)' }, 0.8)
    .from('[data-gauge]', { strokeDashoffset: 2 * Math.PI * 42, duration: 0.7, ease: 'power2.out' }, 1)
    .from('.fleet .cell', { opacity: 0, scale: 0.4, stagger: { each: 0.006, from: 'random' }, duration: 0.25 }, 0.2)
    .to({}, { duration: 0.3 });
  qa('[data-sala-pin] [data-count]').forEach((el) => counter(tl, el, 1));
}

function valueScene(simple = false) {
  qa('[data-vrow]').forEach((row) => {
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.from(q('.vrow__line', row), { scaleX: 0, duration: 1.4, ease: 'expo.inOut' })
      .from(q('.vrow__n', row), { yPercent: simple ? 0 : 100, opacity: 0, duration: 1.2 }, 0.1)
      .from([q('.vrow__t', row), q('.vrow__p', row)], { y: 24, opacity: 0, stagger: 0.08, duration: 1 }, 0.25);
    playOnce(row, tl);
  });
}

function spine() {
  gsap.to('[data-spine-fill]', { scaleY: 1, ease: 'none', scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 0.3 } });
}

/* ---------- Mobile: revelações simples, sem pin ---------- */
const revealed = new WeakSet();
function mobileReveals() {
  const groups = ['[data-frag]', '[data-mmo-frame]', '[data-stage]', '[data-eco-node]', '[data-sala-panel]', '.elapsed', '[data-hub]'];
  groups.forEach((sel) => {
    ScrollTrigger.batch(sel, {
      start: 'top 90%',
      onEnter: (els) => {
        const fresh = els.filter((el) => !revealed.has(el));
        fresh.forEach((el) => revealed.add(el));
        if (fresh.length) gsap.from(fresh, { opacity: 0, y: 28, stagger: 0.08, duration: 0.9, ease: 'power3.out' });
      },
    });
  });
}

export function initMotion() {
  // A entrada do hero agora é conduzida pela experiência 3D (src/cinema/experience.js)
  splitHeadings();
  const mm = gsap.matchMedia();
  mm.add(
    {
      desktop: '(min-width: 1024px) and (prefers-reduced-motion: no-preference)',
      mobile: '(max-width: 1023.98px) and (prefers-reduced-motion: no-preference)',
    },
    (ctx) => {
      const { desktop } = ctx.conditions;
      const cleanups = [];
      if (desktop) {
        spine();

        revealHeadings(q('#solucoes'));
        cleanups.push(problemScene());
        revealHeadings(q('#mmo'));
        cleanups.push(mmoScene());
        revealHeadings(q('#diferencial'));
        cleanups.push(processScene());
        revealHeadings(q('#simulador'));
        simScene();
        revealHeadings(q('#ecossistema'));
        cleanups.push(ecoScene());
        revealHeadings(q('#telemetria'));
        roadScene(1);
        revealHeadings(q('#sala'));
        salaScene();
        revealHeadings(q('#valor'));
        valueScene();
        revealHeadings(q('#diagnostico'));
        diagScene();
        revealHeadings(q('#contato'));
        finalScene();
      } else {

        revealHeadings();
        mobileReveals();
        roadScene(0.4);
        valueScene(true);
        simScene(24);
        diagScene(24);
      }
      return () => cleanups.forEach((fn) => fn && fn());
    }
  );

  // Recalcula após o carregamento de fontes, que altera a altura do texto
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
