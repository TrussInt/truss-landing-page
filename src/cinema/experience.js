// Orquestra a experiência cinematográfica do hero + jornada por rolagem.
import * as THREE from 'three';
import { buildEnvironment, SUN_DIR } from './environment.js';
import { buildTruck } from './truck.js';
import { createPost } from './post.js';
import { createDirector, SHOTS } from './director.js';
import { createOverlay } from './overlay.js';
import { CinemaAudio } from './audio.js';
import { XRAY_LAYER, xrayUniforms, focus } from './xray.js';
import { PERF, perfTier } from './perf.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = THREE.MathUtils.clamp;
const nf = (n, d = 0) => n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

/* ---------- simulação (valores demonstrativos, mas coerentes com a cena) ---------- */
function createSim() {
  const s = {
    D: 0, speed: 18, rpm: 1350, accel: 0, fuelLevel: 0.74,
    odoBase: 284512.3, engineHoursBase: 9821.4, rec: 0, wander: 0, swellT: 0,
  };
  let lastSpeed = s.speed;
  s.step = (dt, t, moving) => {
    if (!moving) { s.accel = 0; return; }
    // leves variações de rotação e "retomadas" periódicas (aceleração sutil)
    s.wander += ((Math.random() - 0.5) * 40 - s.wander) * dt * 0.8;
    const cyc = (t % 26) / 26;
    const swell = cyc > 0.62 && cyc < 0.86 ? Math.sin(((cyc - 0.62) / 0.24) * Math.PI) : 0;
    const target = 17.6 + swell * 1.6;
    s.speed += (target - s.speed) * dt * 0.6;
    s.accel = (s.speed - lastSpeed) / Math.max(dt, 1e-3);
    lastSpeed = s.speed;
    s.rpm = 1320 + (s.speed - 17.6) * 95 + swell * 120 + s.wander;
    s.D += s.speed * dt;
    s.fuelLevel = Math.max(0.05, 0.74 - (s.D / 1000) * (1 / 2.9) / 600);
    s.rec += dt;
  };
  return s;
}

const fmtTime = (s) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`;
};

/* ---------- efeito de texto "decodificado" ---------- */
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/_-·';
function scramble(el, dur = 900) {
  const final = el.dataset.final ?? (el.dataset.final = el.textContent);
  const start = performance.now();
  cancelAnimationFrame(el._scr);
  const tick = (now) => {
    const k = Math.min(1, (now - start) / dur);
    const n = Math.floor(final.length * k);
    let s = final.slice(0, n);
    for (let i = n; i < final.length; i++) s += final[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
    el.textContent = s;
    if (k < 1) el._scr = requestAnimationFrame(tick);
  };
  el._scr = requestAnimationFrame(tick);
}

/* ---------- detecção ---------- */
function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch { return false; }
}

export function initExperience() {
  const root = document.documentElement;
  const section = $('[data-cine]');
  if (!section) return;
  const canvas = $('[data-cine-canvas]');
  const overlayCanvas = $('[data-cine-overlay]');
  const gate = $('[data-gate]');
  const pctEl = $('[data-gate-pct]');
  const audioBtn = $('[data-audio-toggle]');
  const chapters = $$('[data-chap]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(hover: none), (pointer: coarse)').matches;

  const audio = new CinemaAudio();
  let soundOn = false;
  const setAudioUI = (on) => {
    audioBtn.setAttribute('aria-pressed', String(on));
    audioBtn.classList.toggle('is-on', on);
    audioBtn.querySelector('[data-audio-state]').textContent = on ? 'Áudio ligado' : 'Áudio desligado';
  };
  audioBtn.addEventListener('click', async () => {
    soundOn = !soundOn;
    const ok = await audio.setEnabled(soundOn);
    if (!ok) soundOn = false;
    setAudioUI(soundOn);
  });
  document.addEventListener('visibilitychange', () => audio.onVisibility(document.hidden));

  /* ---------- sem WebGL2: pôster estático + conteúdo completo ---------- */
  if (!webglOK()) {
    root.classList.add('no-webgl');
    finishGate(false);
    initScrollOnly();
    return;
  }

  /* ---------- renderer ---------- */
  const tier = perfTier();
  const P = PERF[tier];
  let pr = Math.min(window.devicePixelRatio || 1, P.pr);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  renderer.setPixelRatio(pr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // A sombra é atualizada pelo laço (não a cada render): a camada de raio-X não precisa recalculá-la,
  // e nos níveis médio/baixo ela é refeita a cada 2–3 quadros — o caminhão anda em linha reta, a diferença não aparece.
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x1c212a, 0.00115);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 6000);

  const env = buildEnvironment({ terrainSegments: P.terrain });
  scene.add(env.group);
  env.sun.shadow.mapSize.set(P.shadow, P.shadow);
  const truck = buildTruck();
  scene.add(truck.root);
  scene.environmentIntensity = 0.75;
  // Mapas de reflexo (PMREM) vivem só na GPU: se o navegador perder e restaurar o contexto WebGL
  // (pouca memória de vídeo, troca de GPU, aba em segundo plano), eles voltam vazios e o caminhão
  // — quase todo metálico — fica preto. Por isso são recriados a cada restauração.
  const buildEnvMaps = () => {
    scene.environment = env.makeEnvMap(renderer);
    truck.setEnvironment(env.makeTruckEnvMap(renderer));
  };
  buildEnvMaps();
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    buildEnvMaps();
    resize();
    needsRender = true;
  });

  // faróis reais iluminando a pista à frente
  const headLights = ['headL', 'headR'].map((name) => {
    const a = truck.anchors[name];
    const l = new THREE.SpotLight(0xe8f1ff, 60, 70, 0.42, 0.65, 1.4);
    l.position.copy(a.position);
    const tg = new THREE.Object3D();
    tg.position.set(a.position.x * 1.6, 0, a.position.z + 24);
    truck.tractor.add(l, tg);
    l.target = tg;
    return l;
  });

  const post = createPost(renderer, { samples: P.msaa, bloom: P.bloom });
  const overlay = createOverlay(overlayCanvas);
  const director = createDirector(camera, { reduced });
  const sim = createSim();

  /* ---------- tamanho ---------- */
  let W = 1, H = 1;
  const cueEl = $('[data-cine-cue]');
  const cueTitle = $('.cine-hero__title');
  const cueHome = { x: 0, y: 0, at: -1 };
  const cuePos = { x: -999, y: -999 };

  function resize() {
    cueHome.at = -1;
    const r = canvas.parentElement.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(pr);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    post.setSize(W, H, pr);
    // aberração cromática proporcional à tela: em celulares e telas estreitas ela vira franjas coloridas grosseiras
    post.final.uCA.value = W < 760 || tier !== 'alto' ? 0.0035 : 0.012;
    overlay.resize(W, H, Math.min(window.devicePixelRatio || 1, 2));
    env.setPixelRatio(pr);
    needsRender = true;
  }
  window.addEventListener('resize', resize);
  function releaseBuffers() {
    renderer.setPixelRatio(1); // resize() devolve a proporção certa ao voltar
    renderer.setSize(1, 1, false);
    post.setSize(1, 1, 1);
  }

  /* ---------- ponteiro / lente de raio-X ---------- */
  const pointer = { x: 0, y: 0, nx: 0, ny: 0, inside: false, active: false, lastMove: -10, touching: false };
  const lens = { x: -999, y: -999, r: 0, vx: 0, vy: 0, amt: 0, label: '', labelAlpha: 0 };
  const truckBox = new THREE.Box3(new THREE.Vector3(-1.7, 0, -13.6), new THREE.Vector3(1.7, 4.3, 3.3));
  const corners = Array.from({ length: 8 }, () => new THREE.Vector3());
  const screenBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  function updateScreenBox() {
    const { min, max } = truckBox;
    let i = 0;
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) corners[i++].set(x, y, z);
    screenBox.x0 = Infinity; screenBox.y0 = Infinity; screenBox.x1 = -Infinity; screenBox.y1 = -Infinity;
    corners.forEach((c) => {
      const p = overlay.project(c, camera);
      screenBox.x0 = Math.min(screenBox.x0, p.x); screenBox.x1 = Math.max(screenBox.x1, p.x);
      screenBox.y0 = Math.min(screenBox.y0, p.y); screenBox.y1 = Math.max(screenBox.y1, p.y);
    });
  }
  const stage = canvas.parentElement;
  function onPointer(e) {
    const r = stage.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    pointer.nx = (pointer.x / r.width) * 2 - 1;
    pointer.ny = (pointer.y / r.height) * 2 - 1;
    pointer.lastMove = clock.elapsedTime;
    pointer.active = true;
    needsRender = true;
  }
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && !pointer.touching) return;
    onPointer(e);
  }, { passive: true });
  stage.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { pointer.touching = true; onPointer(e); } }, { passive: true });
  window.addEventListener('pointerup', () => { pointer.touching = false; }, { passive: true });
  stage.addEventListener('pointerleave', () => { pointer.active = false; needsRender = true; });

  const raycaster = new THREE.Raycaster();
  raycaster.layers.set(XRAY_LAYER);
  let lastRay = 0;
  const ndc = new THREE.Vector2();
  function pickLabel(x, y) {
    ndc.set((x / W) * 2 - 1, -(y / H) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(truck.internals, false).find((h) => h.object.userData.label);
    return hit ? hit.object.userData.label : '';
  }

  /* ---------- rolagem ---------- */
  let progress = 0;
  let cineVisible = true;
  function readScroll() {
    const r = section.getBoundingClientRect();
    const total = section.offsetHeight - window.innerHeight;
    progress = clamp(-r.top / Math.max(1, total), 0, 1);
    root.classList.toggle('cine-past', r.bottom < window.innerHeight * 0.55);
    needsRender = true;
  }
  window.addEventListener('scroll', readScroll, { passive: true });
  new IntersectionObserver(([e]) => {
    cineVisible = e.isIntersecting;
    if (cineVisible) needsRender = true;
    // Fora da tela, nos níveis médio/baixo, as imagens intermediárias da cena encolhem e liberam memória de vídeo
    // para a vitrine de produtos (dois contextos 3D cheios ao mesmo tempo derrubam celulares mais simples).
    if (tier !== 'alto') { if (cineVisible) resize(); else releaseBuffers(); }
    if (!cineVisible) audio.update({ inScene: 0, closeness: 0.2 }); // fora da jornada: motor e estrada recuam, a trilha segue
  }, { rootMargin: '10% 0px' }).observe(section);

  /* ---------- capítulos (DOM) ---------- */
  let activeChapter = -1;
  const hud = {
    speed: $('[data-hud="speed"]'), odo: $('[data-hud="odo"]'), idx: $('[data-hud="idx"]'), bar: $('[data-hud="bar"]'),
  };
  function setChapter(i) {
    if (i === activeChapter) return;
    activeChapter = i;
    // (classe cine-hero-on controlada no laço, para sumir já no início da transição)
    chapters.forEach((c) => {
      const on = Number(c.dataset.chap) === i;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-hidden', String(!on));
      if (on && !reduced) $$('[data-scramble]', c).forEach((el) => scramble(el));
    });
    const n = chapters.length - 1; // sem contar o hero
    if (hud.idx) hud.idx.textContent = i > 0 && i <= n ? `${String(i).padStart(2, '0')} / ${String(n).padStart(2, '0')}` : '';
  }

  const liveEls = $$('[data-live]');
  function updateLive() {
    const odo = sim.odoBase + sim.D / 1000;
    const kmh = sim.speed * 3.6;
    const vals = {
      speed: `${Math.round(kmh)} km/h`,
      odo: `${nf(odo, 1)} km`,
      trip: `${nf(sim.D / 1000, 2)} km`,
      rpm: `${nf(Math.round(sim.rpm))} rpm`,
      coolant: `${nf(87 + Math.sin(clock.elapsedTime * 0.2) * 0.6, 1)} °C`,
      gnss: `${(-23.5489 - sim.D * 0.000009).toFixed(4)}, ${(-46.6388 + sim.D * 0.000004).toFixed(4)}`,
      rec: fmtTime(sim.rec),
      fuel: `${nf(sim.fuelLevel * 100, 1)}%`,
      kml: `${nf(2.9 + Math.sin(clock.elapsedTime * 0.13) * 0.06, 2)} km/L`,
      range: `${nf(Math.round(sim.fuelLevel * 600 * 2.9))} km`,
      hours: `${nf(sim.engineHoursBase + clock.elapsedTime / 3600, 2)} h`,
      service: `${nf(Math.max(0, 2340 - sim.D / 1000), 1)} km`,
    };
    liveEls.forEach((el) => { const v = vals[el.dataset.live]; if (v && el.textContent !== v) el.textContent = v; });
    if (hud.speed) hud.speed.textContent = vals.speed;
    if (hud.odo) hud.odo.textContent = vals.odo;
  }

  /* ---------- áudio: "tum-tum" das juntas sincronizado ---------- */
  const onBump = (name, i) => audio.bump(i);

  /* ---------- laço principal ---------- */
  const clock = new THREE.Clock();
  let needsRender = true;
  let running = false;
  let entered = false;
  let introSweep = -1; // varredura demonstrativa da lente após a entrada
  const sunScreen = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const camToHead = new THREE.Vector3();
  let frameAvg = 16, slowFrames = 0, frameNo = 0;
  let lastUiUpdate = 0;

  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    if (document.hidden || !cineVisible) return;
    if (reduced && !needsRender) return;
    needsRender = false;

    // resolução dinâmica: protege a fluidez em máquinas mais modestas
    frameAvg += (dt * 1000 - frameAvg) * 0.05;
    if (frameAvg > 26 && pr > P.prMin) { if (++slowFrames > 90) { pr = Math.max(P.prMin, pr - 0.2); slowFrames = 0; frameAvg = 16; resize(); } }
    else slowFrames = 0;

    sim.step(dt, t, !reduced);
    xrayUniforms.uTime.value = t;

    const shot = director.update(progress, {
      t, dt, aspect: W / H, width: W, height: H,
      pointer: { x: coarse ? 0 : pointer.nx * (pointer.active ? 1 : 0), y: coarse ? 0 : pointer.ny * (pointer.active ? 1 : 0) },
      shake: Math.sin(t * 17.0) * 0.004 + Math.sin(t * 9.3) * 0.003,
    });
    setChapter(shot.chapter);
    root.classList.toggle('cine-hero-on', shot.chapter === 0 && !(shot.segment === 0 && shot.ease > 0.12));

    truck.update(dt, t, sim.D, reduced ? 0 : sim.speed, { rpm: sim.rpm, fuelLevel: sim.fuelLevel, accel: sim.accel, onBump });
    env.update(sim.D, t, { fleet: shot.fleet });
    Object.keys(focus).forEach((k) => { focus[k].value = shot.focus[k] ?? 0; });
    truck.setCameraFocus(shot.cams);

    /* lente de raio-X */
    updateScreenBox();
    const bw = screenBox.x1 - screenBox.x0, bh = screenBox.y1 - screenBox.y0;
    const baseR = Number.isFinite(bw + bh) ? clamp(Math.min(bw, bh) * 0.21, 62, 130) : 90;
    let tx = lens.x, ty = lens.y, tr = 0;
    const heroOn = shot.segment === 0 && shot.ease < 0.35;
    const margin = 40;
    const insideTruck = pointer.x > screenBox.x0 - margin && pointer.x < screenBox.x1 + margin && pointer.y > screenBox.y0 - margin && pointer.y < screenBox.y1 + margin;
    if (introSweep >= 0) {
      // varredura demonstrativa: da traseira da carreta até a cabine
      const k = (t - introSweep) / 4.8;
      if (k >= 1 || pointer.active) introSweep = -1;
      else if (k > 0) {
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        tx = screenBox.x0 + bw * (0.12 + e * 0.78);
        ty = screenBox.y0 + bh * (0.55 - e * 0.08);
        tr = baseR * Math.sin(Math.min(1, k * 1.15) * Math.PI) ** 0.4;
      }
    } else if (coarse && heroOn && !pointer.touching) {
      // toque: a lente passeia sozinha sobre o caminhão; arrastar assume o controle
      if (t - pointer.lastMove > 2.5) {
        tx = screenBox.x0 + bw * (0.5 + Math.sin(t * 0.35) * 0.32);
        ty = screenBox.y0 + bh * (0.52 + Math.sin(t * 0.61) * 0.12);
        tr = baseR * 0.85;
      } else if (pointer.active) { tx = pointer.x; ty = pointer.y; tr = baseR; }
    } else if (pointer.active && heroOn && insideTruck) {
      tx = pointer.x; ty = pointer.y; tr = baseR;
    }
    if (!entered) tr = 0;
    const kl = reduced ? 1 : 1 - Math.exp(-dt * 11);
    const px0 = lens.x, py0 = lens.y;
    if (lens.r < 2 && tr > 0) { lens.x = tx; lens.y = ty; } else { lens.x += (tx - lens.x) * kl; lens.y += (ty - lens.y) * kl; }
    lens.r += (tr - lens.r) * (1 - Math.exp(-dt * 7));
    lens.vx += ((lens.x - px0) / Math.max(dt * 60, 0.5) - lens.vx) * 0.3;
    lens.vy += ((lens.y - py0) / Math.max(dt * 60, 0.5) - lens.vy) * 0.3;
    if (!Number.isFinite(lens.r + lens.x + lens.y + lens.vx + lens.vy)) { lens.r = 0; lens.x = lens.y = -999; lens.vx = lens.vy = 0; }
    lens.amt = clamp(lens.r / 30, 0, 1);

    if (lens.amt > 0.2 && t - lastRay > 0.12) {
      lastRay = t;
      lens.label = pickLabel(lens.x, lens.y) || lens.label;
    }
    lens.labelAlpha += ((lens.amt > 0.6 && lens.label ? 1 : 0) - lens.labelAlpha) * 0.12;

    /* reflexo do sol e halo de arco-íris em movimento */
    sunScreen.copy(camera.position).addScaledVector(SUN_DIR, 2000).project(camera);
    const sunU = sunScreen.x * 0.5 + 0.5, sunV = sunScreen.y * 0.5 + 0.5;
    const onScreen = sunScreen.z < 1 ? 1 - clamp((Math.max(Math.abs(sunU - 0.5), Math.abs(sunV - 0.5)) - 0.5) / 0.35, 0, 1) : 0;
    const cyc = (t % 24) / 24;
    const travel = cyc * cyc * (3 - 2 * cyc);
    const haloK = 0.62 - travel * 0.5;
    const haloI = Math.sin(cyc * Math.PI) ** 1.4 * (0.85 + Math.sin(t * 2.3) * 0.05 + truck.tractorPivot.position.y * 8);
    const C = post.composite;
    C.uTime.value = t;
    C.uLens.value.set(lens.x * pr, (H - lens.y) * pr, lens.r * pr);
    C.uLensAmt.value = lens.amt;
    C.uVel.value.set(lens.vx * pr, -lens.vy * pr);
    C.uScan.value = shot.scan;
    C.uScanAmt.value = shot.scanAmt;
    C.uSun.value.set(sunU, sunV);
    C.uSunVis.value = onScreen * (1 - shot.fade);
    C.uHalo.value.set(haloK, haloI * (1 - shot.scan * 0.6), Math.sin(t * 0.05) * 0.25);

    // reflexo dos faróis quando estão voltados para a câmera
    ['headL', 'headR'].forEach((name, i) => {
      const a = truck.anchors[name];
      a.getWorldPosition(tmpV);
      camToHead.copy(camera.position).sub(tmpV).normalize();
      const facing = clamp((camToHead.z - 0.15) / 0.5, 0, 1);
      tmpV.project(camera);
      const vis = tmpV.z < 1 ? facing : 0;
      (i ? C.uHeadB : C.uHeadA).value.set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5, vis * (1 - shot.fade) * 0.9);
    });

    post.final.uTime.value = t;

    /* "Role para começar" acompanha a lente (um pouco abaixo dela) e volta para cima do título */
    if (cueEl) {
      if (t - cueHome.at > 0.5) {
        const sr = stage.getBoundingClientRect();
        const tr = cueTitle.getBoundingClientRect();
        cueHome.x = sr.width / 2;
        cueHome.y = tr.top - sr.top - Math.max(26, sr.height * 0.035);
        cueHome.at = t;
      }
      const follow = clamp(lens.amt * 1.4 - 0.2, 0, 1);
      const gap = 22;
      const fx = clamp(lens.x, 90, W - 90);
      const fy = clamp(lens.y + lens.r + gap, 40, H - 30);
      const tx = cueHome.x + (fx - cueHome.x) * follow;
      const ty = cueHome.y + (fy - cueHome.y) * follow;
      const kq = reduced || cuePos.x < -900 ? 1 : 1 - Math.exp(-dt * 9);
      cuePos.x += (tx - cuePos.x) * kq;
      cuePos.y += (ty - cuePos.y) * kq;
      cueEl.style.setProperty('--cx', cuePos.x.toFixed(1));
      cueEl.style.setProperty('--cy', cuePos.y.toFixed(1));
    }
    post.final.uFade.value = THREE.MathUtils.smoothstep(shot.fade, 0.5, 1);


    const xrayOn = lens.amt > 0.005 || (shot.scanAmt > 0 && shot.scan > 0.001);
    if (frameNo++ % P.shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    post.render(scene, camera, { xray: xrayOn });

    overlay.draw({
      camera, anchors: truck.anchors, t,
      overlay: entered ? shot.overlay * (1 - lens.amt * 0.6) : 0,
      lens: { x: lens.x, y: lens.y, r: lens.r, label: lens.label, alpha: lens.labelAlpha },
    });

    if (t - lastUiUpdate > 0.1) {
      lastUiUpdate = t;
      updateLive();
      const lv = audio.levels(5);
      audioBars.forEach((b, i) => b.style.setProperty('--l', lv ? (0.25 + lv[i] * 1.5).toFixed(2) : '0.25'));
      root.style.setProperty('--cine-p', progress.toFixed(4));
      if (hud.bar) hud.bar.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    // áudio acompanha a cena
    const camDist = camera.position.distanceTo(director.target);
    audio.update({
      rpm: sim.rpm, speed: sim.speed,
      closeness: clamp(1 - (camDist - 6) / 50, 0.2, 1),
      intensity: clamp(progress * 1.4, 0, 1),
      inScene: 1 - shot.fade,
    });
    if (reduced && (lens.r > 0.5 && Math.abs(lens.r - tr) > 0.5)) needsRender = true;
  }
  const audioBars = $$('.audio-btn__bars i');

  /* ---------- carregamento e portão de entrada ---------- */
  let pct = 0;
  const setPct = (v) => { pct = Math.max(pct, v); if (pctEl) pctEl.textContent = String(Math.round(pct)); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function boot() {
    setPct(8);
    resize();
    readScroll();
    await wait(30);
    setPct(24);
    // compila os shaders das duas camadas antes de exibir (evita travadas na primeira interação)
    camera.layers.set(0);
    if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera);
    setPct(55);
    camera.layers.set(XRAY_LAYER);
    if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera);
    camera.layers.set(0);
    setPct(78);
    // primeiros quadros (aquece o pipeline de pós-processamento)
    running = true;
    clock.start();
    requestAnimationFrame(frame);
    await document.fonts?.ready;
    for (let i = 0; i < 6; i++) { await new Promise((r) => requestAnimationFrame(r)); setPct(78 + i * 3.6); }
    setPct(100);
    root.classList.add('cine-loaded');
    gate?.classList.add('is-ready');
    if (!root.classList.contains('cine-gate')) { enter(false); return; } // chegou por link interno
    const enterBtn = $('[data-gate-sound]');
    enterBtn?.focus({ preventScroll: true });
  }
  const hintText = $('[data-hint-text]');
  if (hintText && coarse) hintText.textContent = 'Toque e arraste sobre o caminhão';

  function enter(withSound) {
    if (entered) return;
    entered = true;
    finishGate(withSound);
    if (withSound) {
      soundOn = true;
      audio.setEnabled(true).then((ok) => { soundOn = ok; setAudioUI(ok); });
    }
    if (!reduced) introSweep = clock.elapsedTime + 2.2;
    needsRender = true;
  }
  $('[data-gate-sound]')?.addEventListener('click', () => enter(true));
  $('[data-gate-silent]')?.addEventListener('click', () => enter(false));
  gate?.addEventListener('keydown', (e) => { if (e.key === 'Escape') enter(false); });

  function finishGate() {
    gate?.classList.add('is-done');
    root.classList.add('cine-entered');
    document.body.classList.remove('no-scroll');
    setTimeout(() => gate?.remove(), 1400);
  }

  function initScrollOnly() {
    window.addEventListener('scroll', () => {
      const r = section.getBoundingClientRect();
      const total = section.offsetHeight - window.innerHeight;
      const p = clamp(-r.top / Math.max(1, total), 0, 1);
      const i = Math.min(chapters.length, Math.round(p * (SHOTS.length - 1) - 0.0));
      chapters.forEach((c) => c.classList.toggle('is-active', Number(c.dataset.chap) === i));
      root.classList.toggle('cine-hero-on', i === 0);
      root.classList.toggle('cine-past', r.bottom < window.innerHeight * 0.55);
    }, { passive: true });
    root.classList.add('cine-hero-on');
  }

  boot().catch((err) => {
    console.warn('[Truss] Falha ao iniciar a cena 3D:', err);
    root.classList.add('no-webgl');
    finishGate(false);
  });

  // exposto para depuração no console
  window.__truss = { renderer, scene, camera, truck, env, post, sim, audio, director, SHOTS, SUN_DIR };
}
