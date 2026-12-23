// "Toda a frota, em uma única tela": jornada contínua por rolagem, em seis cenas 3D no mesmo palco.
//   1. unidade de telemetria   2. nó central (Sala de Situação)   3. frota no mapa
//   4. oficina digital e a ordem de serviço   5. camada de inteligência e os módulos   6. estúdio e convite
// A rolagem vira a coordenada u, medida em "telas" (0 = palco preso no topo, END = fim da seção).
// Cada texto declara no HTML quando entra e sai: data-in="a,b" data-out="c,d" e o efeito em data-fx.
import * as THREE from 'three';
import { perfTier, PERF } from '../cinema/perf.js';
import { buildTruck } from '../cinema/truck.js';
import { MODULES } from '../content.js';
import { ART_KEYS, photograph } from './art.js';
import { createDeviceScene } from './device.js';
import { createLightScene } from './light.js';
import { createMapScene } from './map.js';
import { createPost } from './post.js';
import { createStudioScene } from './studio.js';
import { decipher, type } from './text.js';
import { clamp, ease, easeInOut, lerp, span } from './util.js';
import { createWorkshopScene } from './workshop.js';

const END = 18;      // fim da linha do tempo
const PACE = 0.86;   // quanto de rolagem (em alturas de tela) vale 1 unidade da linha do tempo
// trocas de cena: instante, meia-duração da dissolução e a cor por trás dos grãos
const CUTS = { map: 5.6, workshop: 8.06, light: 11.7, studio: 14.75 };
const DISSOLVE = [
  { at: CUTS.map, w: 0.2, color: '#8b97b2', max: 0.75 },
  { at: CUTS.workshop, w: 0.28, color: '#050403', max: 0.9 },
  { at: CUTS.light, w: 0.34, color: '#060402', max: 1 },
];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pair = (v, d) => (v ? v.split(',').map(Number) : d);

function buildCards(list) {
  list.innerHTML = MODULES.map((m) => `
    <li class="jr-card" data-key="${m.key}">
      <p class="jr-card__k">+ ${m.tag}</p>
      <h3 class="jr-card__h">${m.title}</h3>
      <p class="jr-card__p">${m.text}</p>
      ${m.covers.length ? `<ul class="jr-card__l">${m.covers.slice(0, 3).map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}
      <div class="jr-card__art" aria-hidden="true"></div>
      <span class="jr-card__n" aria-hidden="true">${m.n}/06</span>
    </li>`).join('');
}

export function initJourney() {
  const section = $('[data-jr]');
  if (!section) return;
  const stage = $('[data-jr-stage]', section), track = $('[data-jr-track]', section);
  const canvas = $('[data-jr-canvas]', section), list = $('[data-jr-cards]', section);
  const root = document.documentElement;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  buildCards(list);

  // atalhos: "Pular a apresentação" e "Conheça o MMO". O texto só recebe foco depois que a rolagem o torna visível.
  const jump = (link, u, target) => link?.addEventListener('click', (e) => {
    e.preventDefault();
    if (section.classList.contains('is-static')) target.scrollIntoView();
    else window.scrollTo({ top: section.offsetTop + u * unit, behavior: 'auto' });
    let tries = 90;
    const focus = () => { target.focus({ preventScroll: true }); if (document.activeElement !== target && tries--) requestAnimationFrame(focus); };
    requestAnimationFrame(focus);
  });
  const topCta = $('[data-topbar-cta]');
  jump($('[data-skip]'), END, $('[data-jr-cta] button', section));
  jump($('[data-goto-mmo]'), 10.3, $('#mmo'));

  // movimento reduzido: o mesmo conteúdo em blocos comuns, sem cena presa à rolagem
  if (still) { section.classList.add('is-static'); return; }

  const tier = perfTier(), Q = PERF[tier];
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  } catch (err) {
    section.classList.add('is-static'); // sem WebGL: o mesmo conteúdo, em blocos comuns
    console.warn('[Truss] Jornada 3D indisponível:', err);
    return;
  }
  renderer.toneMapping = THREE.NoToneMapping; // a curva de tons é do passe final
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 1);
  track.style.setProperty('--jr-len', (END * PACE).toFixed(2)); // a altura sai no CSS: --jr-len telas de rolagem + o palco

  const post = createPost(renderer, { samples: Q.msaa, bloom: Q.bloom });
  const S = {};
  let truck, holder = null, ready = false;

  /* ---------- preparação: uma etapa por vez, para não travar a página ---------- */
  const steps = [
    () => { S.device = createDeviceScene(); S.device.bake(renderer); },
    () => { S.map = createMapScene({ size: tier === 'alto' ? 2048 : 1024 }); S.map.bake(renderer); },
    () => { S.workshop = createWorkshopScene({ low: tier === 'baixo' }); S.workshop.bake(renderer); },
    () => { S.light = createLightScene(); },
    () => { truck = buildTruck(); lend('workshop'); },
    () => { S.studio = createStudioScene({ pano: tier === 'alto' ? 2048 : 1024 }); S.studio.bake(renderer); },
    ...ART_KEYS.map((k) => () => { $(`[data-key="${k}"] .jr-card__art`, list)?.append(photograph(renderer, k)); }),
    ...['device', 'map', 'workshop', 'light', 'studio'].map((k) => () => { if (k === 'workshop' || k === 'studio') lend(k); renderer.compile(S[k].scene, S[k].camera); }),
    // um quadro de cada cena antes de a pessoa chegar: nada é montado no meio da rolagem
    ...[0.5, 6.9, 10.4, 12.9, 16.4].map((u) => () => { if (!visible) draw(u, 0, 0); }),
  ];
  // o caminhão é um só: passa da oficina para o estúdio conforme a cena
  function lend(where) {
    if (holder === where || !truck) return;
    holder = where;
    S[where].adopt(truck);
  }
  let started = false;
  function prepare() {
    if (started) return;
    started = true;
    const next = () => {
      const step = steps.shift();
      if (!step) { ready = true; section.classList.add('is-ready'); return; }
      try { step(); } catch (err) { console.warn('[Truss] Jornada: etapa não carregada.', err); }
      setTimeout(next, 16);
    };
    next();
  }

  /* ---------- medidas ---------- */
  let visible = false;
  let quality = 1, slow = 0, count = 0;
  let W = 1, H = 1, unit = 1, aspect = 1, pr = 1, step = 1, cardW = 1;
  function resize() {
    W = stage.clientWidth; H = stage.clientHeight; aspect = W / H;
    unit = Math.max(1, (track.offsetHeight - H) / END);
    pr = Math.max(Math.min(window.devicePixelRatio || 1, Q.pr) * quality, Math.min(Q.prMin, window.devicePixelRatio || 1));
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    post.setSize(W, H, pr);
    const c = list.children;
    cardW = c[0].offsetWidth; step = c[1].offsetLeft - c[0].offsetLeft;
  }

  function release() { renderer.setPixelRatio(1); renderer.setSize(1, 1, false); post.setSize(1, 1, 1); }
  // nos celulares só mede com a seção na tela; o palco usa a altura fixa (lvh), então a barra do navegador não refaz nada
  new ResizeObserver(() => { if (visible || tier === 'alto') resize(); }).observe(stage);
  resize();
  if (tier !== 'alto') release();

  /* ---------- ponteiro: paralaxe e arraste da roda ---------- */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }, drag = { x: 0, y: 0, vx: 0, on: false, px: 0, py: 0 };
  let mouse = false;
  const hint = $('[data-jr-drag]', section);
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { if (!mouse) { mouse = true; section.classList.add('has-mouse'); } pointer.tx = (e.clientX / innerWidth) * 2 - 1; pointer.ty = (e.clientY / innerHeight) * 2 - 1; }
    if (drag.on) { drag.vx = (e.clientX - drag.px) * 0.008; drag.x += drag.vx; drag.y = clamp(drag.y + (e.clientY - drag.py) * 0.004, -0.6, 0.6); }
    drag.px = e.clientX; drag.py = e.clientY;
    if (hint) hint.style.translate = `${e.clientX}px ${e.clientY}px`;
  }, { passive: true });
  stage.addEventListener('pointerdown', (e) => { if (canDrag && !e.target.closest('button, a')) { drag.on = true; drag.px = e.clientX; drag.py = e.clientY; stage.classList.add('is-grabbing'); } });
  ['pointerup', 'pointercancel'].forEach((n) => window.addEventListener(n, () => { drag.on = false; stage.classList.remove('is-grabbing'); }));
  let canDrag = false;

  /* ---------- textos ---------- */
  const texts = $$('[data-in]', section).map((el) => ({ el, a: pair(el.dataset.in), b: pair(el.dataset.out, [99, 100]), fx: el.dataset.fx || 'rise', o: -1 }));
  function writeTexts(u) {
    texts.forEach((x) => {
      const i = span(u, x.a[0], x.a[1]), out = ease(span(u, x.b[0], x.b[1]));
      const o = (x.fx === 'type' || x.fx === 'decipher' ? Math.min(1, i * 8) : ease(i)) * (1 - out);
      const shown = o > 0.004;
      if (shown || x.o > 0.004) {
        x.el.style.opacity = o.toFixed(3);
        if (x.fx === 'type') type(x.el, i, still);
        else if (x.fx === 'decipher') decipher(x.el, i, still);
        else if (x.fx === 'rise' && !still) x.el.style.transform = `translate3d(0, ${((1 - ease(i)) * 28 - out * 22).toFixed(1)}px, 0)`;
        else if (x.fx === 'wipe') x.el.style.setProperty('--w', (still ? 1 : ease(i)).toFixed(3));
      }
      if (shown !== x.on) { x.on = shown; x.el.classList.toggle('is-on', shown); }
      x.o = o;
    });
  }

  /* ---------- marcadores presos a pontos da cena ---------- */
  const v3 = new THREE.Vector3();
  const place = (el, cam) => {
    v3.project(cam);
    el.style.transform = `translate3d(${((v3.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-v3.y * 0.5 + 0.5) * H).toFixed(1)}px, 0)`;
  };
  const spots = $$('[data-spot]', section), pins = $$('[data-pin]', section);

  const flare = post.u.uFlare.value;
  let current = '';
  function draw(u, t, dt) {
    const key = u < CUTS.map ? 'device' : u < CUTS.workshop ? 'map' : u < CUTS.light ? 'workshop' : u < CUTS.studio ? 'light' : 'studio';
    const A = S[key];
    if (!A) return;
    if (key === 'workshop' || key === 'studio') lend(key);
    const short = H < 500 && aspect > 1;
    const args = { u, t, short, dt, aspect, pointer, drag, pr, still };
    const portrait = aspect < 0.9;

    if (key === 'light') {
      const L = A.U, r = list.children[0].getBoundingClientRect(), s = stage.getBoundingClientRect();
      const k = easeInOut(span(u, 12.15, 12.95));
      L.uTime.value = t; L.uAspect.value = aspect; L.uPx.value.set(W, H);
      L.uRect.value.set(lerp(0.5, (r.left - s.left + r.width / 2) / W, k), lerp(0.5, 1 - (r.top - s.top + r.height / 2) / H, k), lerp(0.502, r.width / 2 / W, k), lerp(0.502, r.height / 2 / H, k));
      L.uRad.value = 26 * k; L.uShade.value = 1 - k * 0.45;
      L.uBurst.value = 1 - ease(span(u, 11.7, 12.15));
    } else A.update(args);
    if (key === 'workshop' && truck) truck.update(0, still ? 0 : t, 0, 0, { rpm: 650, fuelLevel: 0.7, accel: 0 });

    if (key === 'device') spots.forEach((el) => { A.device.anchors[el.dataset.spot].getWorldPosition(v3); place(el, A.camera); el.style.setProperty('--len', `${Math.max(60, W * 0.63 - (v3.x * 0.5 + 0.5) * W).toFixed(0)}px`); });
    if (key === 'map') A.pins.forEach((p, i) => {
      v3.copy(p.p); if (!pins[i]) return;
      place(pins[i], A.camera);
      pins[i].classList.toggle('is-flip', v3.x > (aspect < 0.9 ? 0.05 : 0.5)); // etiqueta para o lado de dentro da tela
    });

    // acabamento por cena
    const P = post.u;
    P.uTime.value = still ? 0 : t % 100;
    P.uBlur.value = ease(span(u, 16.85, 17.35));
    const d = DISSOLVE.reduce((m, c) => { const k = 1 - Math.abs(u - c.at) / c.w; if (k > 0) P.uDisColor.value.set(c.color).convertLinearToSRGB(); return Math.max(m, k > 0 ? k * c.max : 0); }, 0);
    P.uDis.value = still ? 0 : d;
    P.uCA.value = { studio: 0.2, light: 0.12, workshop: 0.45, map: 0.3, device: 0.4 }[key];
    P.uVig.value = key === 'studio' ? 0.1 : key === 'map' ? 0.42 : 0.38;
    P.uGrain.value = key === 'studio' ? 0.022 : 0.045;
    const lens = key === 'device' ? 1 - span(u, 3.2, 4) : key === 'workshop' ? span(u, 9.5, 10) * (1 - span(u, 11.2, 11.6)) * 0.7 : 0;
    flare.set(portrait ? 0.2 : 0.24 + pointer.x * 0.02, 0.9 - u * 0.05 * (key === 'device' ? 1 : 0), lens, key === 'device' ? lens : 0);
    if (key !== current) {
      current = key;
      const [b, th] = { device: [0.3, 1.2], map: [0.22, 1.2], workshop: [0.34, 1.5], light: [0.42, 0.9], studio: [0.16, 5] }[key];
      post.setBloom(b, th);
    }
    post.render(A.scene, A.camera);
  }

  /* ---------- quadro ---------- */
  let raf = 0, last = 0, su = null, light = null;
  // 1 unidade = trecho rolável / END: não depende da barra do navegador, que muda a altura da janela no celular
  const readU = () => -section.getBoundingClientRect().top / unit;
  function frame(now) {
    raf = visible ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    // aparelho sem fôlego (abaixo de ~28 quadros por segundo): baixa a resolução aos poucos
    if (ready && ++count > 30) { slow += dt; if (count === 90) { if (slow / 60 > 0.036 && quality > 0.5) { quality *= 0.84; resize(); } count = slow = 0; } }
    const target = clamp(readU(), -1.3, END);
    su = su === null || still || Math.abs(target - su) > 2.5 ? target : su + (target - su) * (1 - Math.exp(-dt * 9));
    const u = su;
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3); pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3);
    canDrag = u > 9.85 && u < 11.45;
    stage.classList.toggle('can-drag', canDrag);
    if (!drag.on) { drag.vx *= Math.exp(-dt * 3); drag.x += drag.vx; if (!canDrag) { drag.x *= Math.exp(-dt * 4); drag.y *= Math.exp(-dt * 4); } }

    // cartões: o primeiro nasce no centro; depois a fila corre na horizontal
    const go = easeInOut(span(u, 13.0, 14.55)), away = ease(span(u, 14.6, 15.1));
    list.style.transform = `translate3d(${((W - cardW) / 2 - go * step * (MODULES.length - 1)).toFixed(1)}px, 0, 0)`;
    const rest = ease(span(u, 12.75, 13.1)) * (1 - away);
    const cards = stage.style;
    cards.setProperty('--rest', rest.toFixed(3));
    cards.setProperty('--first', (ease(span(u, 12.7, 13.0)) * (1 - away)).toFixed(3));
    cards.setProperty('--away', away.toFixed(3));
    cards.setProperty('--seam', (1 - ease(span(u, -0.9, 0.05))).toFixed(3));
    cards.setProperty('--end', ease(span(u, 16.85, 17.35)).toFixed(3));
    cards.setProperty('--prog', clamp(u / END).toFixed(4));
    const isLight = (u > 3.9 && u < 5.5) || (u > 14.8 && u < 17.05);
    if (isLight !== light) { light = isLight; root.classList.toggle('jr-light', isLight); }

    // o botão da barra sai quando o do convite está na tela (sem tirar o foco de quem está nele)
    if (u < 17.4 || document.activeElement !== topCta) root.classList.toggle('jr-end', u >= 17.4);

    writeTexts(u);
    draw(u, now / 1000, dt);
  }
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    // fora da tela, em celulares, as imagens intermediárias encolhem: dois palcos 3D cheios ao mesmo tempo pesam demais
    if (tier !== 'alto') { if (visible) resize(); else release(); }
    if (visible) { prepare(); if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } } else { light = null; root.classList.remove('jr-light', 'jr-end'); }
  }).observe(section);
  // prepara com antecedência: logo após o hero carregar (aparelhos bons) ou ao chegar perto (modestos)
  if (tier === 'baixo') new IntersectionObserver(([e], o) => { if (e.isIntersecting) { prepare(); o.disconnect(); } }, { rootMargin: '250% 0px' }).observe(section);
  else {
    // espera o hero terminar de carregar para não atrasar a entrada
    const wait = () => (root.classList.contains('cine-loaded') || root.classList.contains('no-webgl') ? prepare() : setTimeout(wait, 200));
    setTimeout(wait, 600);
  }

  // quem navega por teclado chega ao botão final: leva a página até ele
  $('[data-jr-cta]', section)?.addEventListener('focusin', () => { if (readU() < 17) window.scrollTo({ top: section.offsetTop + END * unit, behavior: 'auto' }); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); visible = false; section.classList.add('is-static'); texts.forEach((x) => { if (x.fx === 'type' || x.fx === 'decipher') decipher(x.el, 1); }); root.classList.remove('jr-light', 'jr-end'); });
}
