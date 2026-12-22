// Truss Intelligence — abertura "Linha de carga"
//
// Conceito: o símbolo da Truss é, literalmente, um caminho de carga. As duas vigas recebem a força
// pelas pontas, as curvas a conduzem para o centro e os dois pilares a descem até se tornarem o "U".
// A luz faz esse percurso pela geometria real da logo (campo de distância calculado a partir do PNG
// original); quando chega ao apoio, a reação volta como uma onda que solidifica a marca inteira.
//
// Expectativa (0–1.9s)  escuro, ar, guias de medição e duas linhas de carga entrando pelas bordas
// Construção  (1.9–3.3s) a luz percorre vigas → curvas → pilares; as letras sobem a partir da base
// Assinatura  (3.3–8.0s) onda de reação a partir do apoio, brilho especular, contemplação, saída
//
// Tudo é determinístico em função do tempo: render(t) desenha qualquer quadro, o que permite exportar.

const W = 1920;
const H = 1080;
const DURATION = 8;
const HOLD_AT = 7.15;

const LOGO_URL = new URL('../assets/Logo-PNG.png', import.meta.url).href;
const WHITE = [243, 245, 245];
const LIGHT = [214, 243, 250]; // branco frio puxado para o acento da marca (#8bd9e8)

// ---------- utilidades de tempo ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (t, a, b) => clamp((t - a) / (b - a));
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -9 * x));
const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
const lerp = (a, b, k) => a + (b - a) * k;

// ---------- preparação da logo ----------
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Busca em largura sobre os pixels da logo (8 vizinhos), a partir de várias sementes
function geodesic(mask, w, h, seeds, allowed) {
  const dist = new Int32Array(w * h).fill(-1);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  for (const i of seeds) { if (dist[i] < 0) { dist[i] = 0; queue[tail++] = i; } }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    const y = (i - x) / w;
    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= h) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        if ((!dx && !dy) || nx < 0 || nx >= w) continue;
        const j = ny * w + nx;
        if (dist[j] >= 0 || !mask[j] || (allowed && !allowed(j, nx, ny))) continue;
        dist[j] = dist[i] + 1;
        queue[tail++] = j;
      }
    }
  }
  return dist;
}

function analyseLogo(img) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const src = g.getImageData(0, 0, w, h).data; // falha em file:// (canvas contaminado)

  const alpha = new Float32Array(w * h);
  const mask = new Uint8Array(w * h);
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let i = 0; i < w * h; i++) {
    const a = src[i * 4 + 3] / 255;
    alpha[i] = a;
    if (a > 0.24) {
      mask[i] = 1;
      const x = i % w;
      const y = (i - x) / w;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }

  // Bandas horizontais: símbolo (vigas + pilares + U), palavra TRUSS e "intelligence"
  const rows = new Int32Array(h);
  for (let i = 0; i < w * h; i++) if (mask[i]) rows[(i / w) | 0]++;
  const bands = [];
  for (let y = 0, s = -1; y <= h; y++) {
    const on = y < h && rows[y] > 0;
    if (on && s < 0) s = y;
    if (!on && s >= 0) { bands.push([s, y - 1]); s = -1; }
  }
  const [symBand, wordBand, tagBand] = bands.length >= 3 ? bands.slice(-3) : [[minY, maxY], [minY, maxY], [maxY, maxY]];

  // Pontas das vigas: os pixels mais externos de cada linha na faixa superior do símbolo
  const seeds = [];
  const ends = { left: [], right: [] };
  const beamTop = symBand[0];
  const beamLimit = beamTop + (symBand[1] - beamTop) * 0.5;
  for (let y = beamTop; y < beamLimit; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (l < 0) l = x; r = x; }
    if (l < 0 || l > minX + 40) continue; // só as pontas externas, não as curvas centrais
    for (let k = 0; k < 3; k++) { seeds.push(y * w + l + k, y * w + r - k); }
    ends.left.push([y, l]);
    ends.right.push([y, r]);
  }
  const runs = (list) => {
    const out = [];
    for (const [y, x] of list) {
      const last = out[out.length - 1];
      if (last && y - last.y1 <= 1) { last.y1 = y; last.x = Math.min(last.x, x); last.xr = Math.max(last.xr, x); }
      else out.push({ y0: y, y1: y, x, xr: x });
    }
    return out.map((r) => ({ y: (r.y0 + r.y1 + 1) / 2, x: r.x, xr: r.xr }));
  };
  const beamsLeft = runs(ends.left);
  const beamsRight = runs(ends.right);

  const sym = geodesic(mask, w, h, seeds);

  // Letras: sobem a partir da linha de base da palavra
  const letterSeeds = [];
  for (let i = 0; i < w * h; i++) {
    const y = (i / w) | 0;
    if (mask[i] && sym[i] < 0 && y >= wordBand[1] - 6 && y <= wordBand[1]) letterSeeds.push(i);
  }
  const let_ = geodesic(mask, w, h, letterSeeds, (j, x, y) => sym[j] < 0 && y >= wordBand[0] && y <= wordBand[1]);

  // Apoio: base do "U" no eixo dos pilares
  let axisSum = 0, axisN = 0;
  const probe = Math.round(lerp(wordBand[0], wordBand[1], 0.5));
  for (let x = 0; x < w; x++) if (sym[probe * w + x] >= 0) { axisSum += x; axisN++; }
  const node = { x: axisN ? axisSum / axisN : (minX + maxX) / 2, y: wordBand[1] };

  let maxSym = 1, maxLet = 1, maxR = 1;
  const idx = [];
  for (let i = 0; i < w * h; i++) {
    if (alpha[i] <= 0.004) continue;
    idx.push(i);
    if (sym[i] > maxSym) maxSym = sym[i];
    if (let_[i] > maxLet) maxLet = let_[i];
  }
  const R = new Float32Array(w * h);
  const P = new Float32Array(w * h);
  const DS = new Float32Array(w * h).fill(-1);
  const DL = new Float32Array(w * h).fill(-1);
  for (const i of idx) {
    const x = i % w;
    const y = (i - x) / w;
    R[i] = Math.hypot(x - node.x, (y - node.y) * 1.15);
    if (R[i] > maxR) maxR = R[i];
  }
  // Pixels de borda (antialias) herdam a distância do vizinho mais próximo dentro da máscara
  const nearest = (field, i) => {
    if (field[i] >= 0) return field[i];
    const x = i % w;
    for (let r = 1; r <= 2; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        const j = i + dy * w + dx;
        if (nx >= 0 && nx < w && j >= 0 && j < w * h && field[j] >= 0) return field[j];
      }
    }
    return -1;
  };
  for (const i of idx) {
    const x = i % w;
    const y = (i - x) / w;
    R[i] /= maxR;
    P[i] = (x / w) * 0.78 + (y / h) * 0.42; // eixo diagonal do brilho especular
    const s = nearest(sym, i);
    if (s >= 0) DS[i] = s / maxSym;
    else {
      const l = nearest(let_, i);
      if (l >= 0) DL[i] = l / maxLet;
    }
  }

  // Versão branca e íntegra da logo para o quadro final (mesmo desenho, mesma proporção)
  const white = document.createElement('canvas');
  white.width = w;
  white.height = h;
  const wg = white.getContext('2d');
  wg.drawImage(img, 0, 0);
  wg.globalCompositeOperation = 'source-in';
  wg.fillStyle = `rgb(${WHITE})`;
  wg.fillRect(0, 0, w, h);

  return {
    w, h, alpha, idx: Int32Array.from(idx), R, P, DS, DL, node, white,
    bbox: { minX, minY, maxX, maxY }, symBand, wordBand, tagBand, beamsLeft, beamsRight,
  };
}

// ---------- cena ----------
function createFilm(canvas, logo) {
  const ctx = canvas.getContext('2d');
  const { w, h } = logo;

  // Enquadramento: logo com ~48% da altura do quadro, centro óptico levemente acima do meio
  const S = (H * 0.48) / (logo.bbox.maxY - logo.bbox.minY);
  const ox = W / 2 - ((logo.bbox.minX + logo.bbox.maxX) / 2) * S;
  const oy = H * 0.475 - ((logo.bbox.minY + logo.bbox.maxY) / 2) * S;
  const X = (x) => ox + x * S;
  const Y = (y) => oy + y * S;
  const axisX = X(logo.node.x);
  const floorY = Y(logo.bbox.maxY) + 26;

  const main = document.createElement('canvas');
  main.width = w; main.height = h;
  const mg = main.getContext('2d');
  const mainImg = mg.createImageData(w, h);
  const glow = document.createElement('canvas');
  glow.width = w; glow.height = h;
  const gg = glow.getContext('2d');
  const glowImg = gg.createImageData(w, h);

  // Granulação fina, pré-calculada (deslocada a cada quadro)
  const grain = document.createElement('canvas');
  grain.width = grain.height = 256;
  const grg = grain.getContext('2d');
  const gd = grg.createImageData(256, 256);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < gd.data.length; i += 4) {
    const v = rand() * 255;
    gd.data[i] = gd.data[i + 1] = gd.data[i + 2] = v;
    gd.data[i + 3] = 255;
  }
  grg.putImageData(gd, 0, 0);
  const grainPattern = ctx.createPattern(grain, 'repeat');

  const guidesY = [logo.symBand[0], logo.wordBand[0], logo.wordBand[1], logo.tagBand[1]].map(Y);
  const loadLines = [
    ...logo.beamsLeft.map((b) => ({ y: Y(b.y), from: -40, to: X(b.x) })),
    ...logo.beamsRight.map((b) => ({ y: Y(b.y), from: W + 40, to: X(b.xr) })),
  ];

  function shade(t) {
    // Fases do campo de luz dentro da logo
    const pSym = lerp(-0.06, 1.08, easeInOutSine(span(t, 1.9, 3.25)));
    const pLet = lerp(-0.08, 1.1, easeInOut(span(t, 2.45, 3.35)));
    const wave = lerp(-0.04, 1.12, easeOutExpo(span(t, 3.28, 4.25)));
    const waveFade = 1 - span(t, 4.05, 4.5);
    const sheenPos = lerp(-0.2, 1.3, easeInOut(span(t, 4.2, 5.15)));
    const ghostLevel = 0.11 * (1 - span(t, 4.1, 4.6));

    const md = mainImg.data;
    const gl = glowImg.data;
    md.fill(0);
    gl.fill(0);
    const { idx, alpha, R, P, DS, DL } = logo;
    for (let n = 0; n < idx.length; n++) {
      const i = idx[n];
      const a = alpha[i];
      let front = 0;
      let ghost = 0;
      const d = DS[i] >= 0 ? DS[i] : DL[i];
      if (d >= 0) {
        const p = DS[i] >= 0 ? pSym : pLet;
        const wB = DS[i] >= 0 ? 0.05 : 0.07;
        const k = d <= p ? (p - d) / wB : (d - p) / (wB * 0.3);
        front = Math.exp(-k * k);
        // Rastro: mais vivo logo atrás da frente, assenta num traço tênue
        if (d < p) ghost = ghostLevel * (0.3 + 0.7 * Math.exp(-(p - d) / 0.16));
      }
      const solid = clamp((wave - R[i]) / 0.05);
      const rk = (R[i] - wave) / 0.024;
      const rim = Math.exp(-rk * rk) * waveFade;
      const sk = (P[i] - sheenPos) / 0.055;
      const sheen = Math.exp(-sk * sk) * solid;

      const m = a * Math.max(ghost, solid, front * 0.9);
      const o = i * 4;
      if (m > 0.002) {
        md[o] = WHITE[0]; md[o + 1] = WHITE[1]; md[o + 2] = WHITE[2];
        md[o + 3] = m * 255;
      }
      const gv = a * clamp(front + rim * 0.95 + sheen * 0.6);
      if (gv > 0.002) {
        gl[o] = LIGHT[0]; gl[o + 1] = LIGHT[1]; gl[o + 2] = LIGHT[2];
        gl[o + 3] = gv * 255;
      }
    }
    mg.putImageData(mainImg, 0, 0);
    gg.putImageData(glowImg, 0, 0);
    return { wave, waveFade, solidAll: span(wave, 0, 1) };
  }

  function drawGuides(t) {
    const grow = easeInOut(span(t, 0.35, 1.85));
    const retract = easeInOut(span(t, 4.35, 5.4));
    const a = 0.085 * grow * (1 - retract);
    if (a <= 0.001) return;
    ctx.lineWidth = 1;
    for (const [n, gy] of guidesY.entries()) {
      const delay = n * 0.06;
      const k = easeInOut(span(t, 0.35 + delay, 1.85 + delay));
      const hw = (W / 2) * k * (1 - retract);
      const grad = ctx.createLinearGradient(axisX - hw, 0, axisX + hw, 0);
      grad.addColorStop(0, 'rgba(243,245,245,0)');
      grad.addColorStop(0.5, `rgba(243,245,245,${a})`);
      grad.addColorStop(1, 'rgba(243,245,245,0)');
      ctx.strokeStyle = grad;
      ctx.beginPath();
      ctx.moveTo(axisX - hw, Math.round(gy) + 0.5);
      ctx.lineTo(axisX + hw, Math.round(gy) + 0.5);
      ctx.stroke();
    }
    // Eixo vertical (o eixo dos pilares)
    const vk = easeInOut(span(t, 0.55, 2.0)) * (1 - retract);
    const top = lerp(floorY, -20, vk);
    const vg = ctx.createLinearGradient(0, -20, 0, floorY);
    vg.addColorStop(0, 'rgba(243,245,245,0)');
    vg.addColorStop(0.55, `rgba(243,245,245,${a})`);
    vg.addColorStop(1, `rgba(243,245,245,${a * 0.4})`);
    ctx.strokeStyle = vg;
    ctx.beginPath();
    ctx.moveTo(Math.round(axisX) + 0.5, top);
    ctx.lineTo(Math.round(axisX) + 0.5, floorY);
    ctx.stroke();
    // Marcas de cota nos cruzamentos e nas pontas das vigas
    ctx.strokeStyle = `rgba(243,245,245,${a * 1.8})`;
    ctx.beginPath();
    const tick = 7 * grow * (1 - retract);
    for (const gy of guidesY) {
      ctx.moveTo(axisX - tick, gy + 0.5); ctx.lineTo(axisX + tick, gy + 0.5);
      ctx.moveTo(axisX + 0.5, gy - tick); ctx.lineTo(axisX + 0.5, gy + tick);
    }
    for (const l of loadLines) {
      ctx.moveTo(l.to + 0.5, l.y - tick * 1.6); ctx.lineTo(l.to + 0.5, l.y + tick * 1.6);
    }
    ctx.stroke();
  }

  function drawLoadLines(t) {
    if (t <= 0.85) return;
    const after = span(t, 1.95, 2.7);
    for (const [n, l] of loadLines.entries()) {
      const stagger = (n % 2) * 0.05;
      const kk = easeInOut(span(t, 0.85 + stagger, 1.95));
      const head = lerp(l.from, l.to, kk);
      const dir = Math.sign(l.to - l.from);
      const tail = head - dir * lerp(80, 520, Math.sin(Math.PI * Math.min(1, kk * 1.1)));
      const alpha = 0.85 * (1 - after);
      if (alpha <= 0.002) continue;
      const g = ctx.createLinearGradient(tail, 0, head, 0);
      g.addColorStop(0, 'rgba(214,243,250,0)');
      g.addColorStop(1, `rgba(214,243,250,${alpha})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tail, l.y);
      ctx.lineTo(head, l.y);
      ctx.stroke();
      // Cabeça da linha
      const rg = ctx.createRadialGradient(head, l.y, 0, head, l.y, 16);
      rg.addColorStop(0, `rgba(235,250,253,${alpha})`);
      rg.addColorStop(1, 'rgba(139,217,232,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(head - 16, l.y - 16, 32, 32);
    }
  }

  function drawFloor(t) {
    const a = 0.05 * easeInOut(span(t, 0.6, 2.4));
    if (a <= 0) return;
    const vx = axisX;
    const vy = floorY;
    ctx.lineWidth = 1;
    for (let i = -9; i <= 9; i++) {
      const bx = vx + i * 230;
      const g = ctx.createLinearGradient(0, vy, 0, H);
      g.addColorStop(0, 'rgba(243,245,245,0)');
      g.addColorStop(0.35, `rgba(243,245,245,${a * (1 - Math.abs(i) / 11)})`);
      g.addColorStop(1, 'rgba(243,245,245,0)');
      ctx.strokeStyle = g;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      ctx.lineTo(vx + (bx - vx) * 6, vy + (H - vy) * 6);
      ctx.stroke();
    }
    const hg = ctx.createLinearGradient(0, 0, W, 0);
    hg.addColorStop(0, 'rgba(243,245,245,0)');
    hg.addColorStop(0.5, `rgba(243,245,245,${a * 1.6})`);
    hg.addColorStop(1, 'rgba(243,245,245,0)');
    ctx.strokeStyle = hg;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(vy) + 0.5);
    ctx.lineTo(W, Math.round(vy) + 0.5);
    ctx.stroke();
  }

  function drawAtmosphere(t, flash) {
    const haze = easeOut(span(t, 0.0, 2.2));
    const cy = Y((logo.bbox.minY + logo.bbox.maxY) / 2);
    const g = ctx.createRadialGradient(W / 2, cy, 0, W / 2, cy, 980);
    g.addColorStop(0, `rgba(139,217,232,${0.045 * haze + 0.05 * flash})`);
    g.addColorStop(0.45, `rgba(60,80,88,${0.05 * haze + 0.02 * flash})`);
    g.addColorStop(1, 'rgba(8,10,11,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Luz de recorte vinda de cima, muito suave
    const top = ctx.createLinearGradient(0, 0, 0, H * 0.7);
    top.addColorStop(0, `rgba(243,245,245,${0.025 * haze})`);
    top.addColorStop(1, 'rgba(243,245,245,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, H);
  }

  function render(t, { hold = false } = {}) {
    const tt = hold ? Math.min(t, HOLD_AT) : t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    ctx.fillStyle = '#080a0b';
    ctx.fillRect(0, 0, W, H);

    // Câmera: aproximação lenta que assenta na revelação e respira na contemplação
    const settle = easeOut(span(tt, 0, 4.4));
    const breathe = easeInOutSine(span(tt, 4.4, DURATION));
    const zoom = lerp(1.075, 1, settle) * lerp(1, 1.018, breathe);
    const drift = lerp(14, 0, settle);
    ctx.setTransform(zoom, 0, 0, zoom, W / 2 * (1 - zoom), H / 2 * (1 - zoom) + drift);

    let state = { wave: -1, waveFade: 0, solidAll: 0 };
    const active = tt >= 1.85 && tt < 5.2;
    if (active) state = shade(tt);
    const done = tt >= 5.2;
    const flash = active ? Math.exp(-Math.pow((tt - 3.45) / 0.35, 2)) : 0;

    drawAtmosphere(tt, flash);
    drawFloor(tt);
    drawGuides(tt);
    drawLoadLines(tt);

    // Eco da onda de reação no espaço (um único anel, discreto)
    if (active && state.wave > 0 && state.wave < 1.12) {
      const r = state.wave * 1.25 * Math.hypot(w, h) * S * 0.72;
      ctx.strokeStyle = `rgba(214,243,250,${0.1 * (1 - state.wave / 1.12)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(X(logo.node.x), Y(logo.node.y), r, r / 1.15, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Pulso no apoio quando a carga chega
    const pulse = span(tt, 3.12, 3.7);
    if (pulse > 0 && pulse < 1) {
      const px = X(logo.node.x);
      const py = Y(logo.node.y);
      const pr = lerp(6, 90, easeOut(pulse));
      const pg = ctx.createRadialGradient(px, py, 0, px, py, pr);
      pg.addColorStop(0, `rgba(235,250,253,${0.55 * (1 - pulse)})`);
      pg.addColorStop(1, 'rgba(139,217,232,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }

    const source = done ? logo.white : main;
    if (active || done) {
      // Reflexo no piso
      const reflA = 0.05 * (done ? 1 : state.solidAll);
      if (reflA > 0.001) {
        ctx.save();
        ctx.globalAlpha = reflA;
        ctx.translate(0, floorY * 2 + 8);
        ctx.scale(1, -1);
        ctx.drawImage(source, ox, oy, w * S, h * S);
        ctx.restore();
        const fade = ctx.createLinearGradient(0, floorY, 0, floorY + 120);
        fade.addColorStop(0, 'rgba(8,10,11,0)');
        fade.addColorStop(1, 'rgba(8,10,11,1)');
        ctx.fillStyle = fade;
        ctx.fillRect(0, floorY + 1, W, H - floorY);
      }
      ctx.drawImage(source, ox, oy, w * S, h * S);
      if (active) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.filter = 'blur(14px)';
        ctx.globalAlpha = 0.95;
        ctx.drawImage(glow, ox, oy, w * S, h * S);
        ctx.filter = 'blur(2px)';
        ctx.globalAlpha = 0.9;
        ctx.drawImage(glow, ox, oy, w * S, h * S);
        ctx.filter = 'none';
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Vinheta
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 1.05);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    // Granulação
    ctx.globalAlpha = 0.03;
    ctx.globalCompositeOperation = 'overlay';
    const f = Math.floor(tt * 30);
    ctx.translate((f * 73) % 256, (f * 151) % 256);
    ctx.fillStyle = grainPattern;
    ctx.fillRect(-256, -256, W + 512, H + 512);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    // Entrada e saída em preto
    const black = Math.max(1 - easeOut(span(tt, 0, 0.7)), hold ? 0 : easeInOut(span(tt, 7.2, DURATION)));
    ctx.globalAlpha = black;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  return { render };
}

// ---------- reprodução e exportação ----------
async function init() {
  const stage = document.querySelector('[data-stage]');
  const canvas = document.querySelector('[data-film]');
  const status = document.querySelector('[data-status]');
  const playBtn = document.querySelector('[data-play]');
  const exportBtn = document.querySelector('[data-export]');
  const fsBtn = document.querySelector('[data-fullscreen]');
  const holdBox = document.querySelector('[data-hold]');
  const params = new URLSearchParams(location.search);
  if (params.has('hold')) holdBox.checked = true;

  let film;
  try {
    film = createFilm(canvas, analyseLogo(await loadImage(LOGO_URL)));
  } catch (err) {
    status.textContent = 'Não foi possível preparar a logo. Abra esta página por um servidor local (Live Server ou npm run dev), não direto do arquivo.';
    playBtn.disabled = exportBtn.disabled = true;
    console.error('[Truss intro]', err);
    return;
  }

  let raf = 0;
  const poster = () => film.render(6.2, { hold: true });
  poster();

  const play = ({ onEnd } = {}) => {
    cancelAnimationFrame(raf);
    stage.classList.add('is-playing');
    status.textContent = '';
    const hold = holdBox.checked;
    const t0 = performance.now();
    const tick = (now) => {
      const t = (now - t0) / 1000;
      film.render(t, { hold });
      if (t < DURATION) raf = requestAnimationFrame(tick);
      else {
        film.render(DURATION, { hold });
        stage.classList.remove('is-playing');
        onEnd?.();
      }
    };
    raf = requestAnimationFrame(tick);
  };

  playBtn.addEventListener('click', () => play());
  canvas.addEventListener('click', () => { if (stage.classList.contains('is-playing')) { cancelAnimationFrame(raf); stage.classList.remove('is-playing'); poster(); } });
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); play(); }
    if (e.key === 'Escape' && stage.classList.contains('is-playing')) { cancelAnimationFrame(raf); stage.classList.remove('is-playing'); poster(); }
  });

  fsBtn.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else stage.requestFullscreen?.().then(() => play()).catch(() => play());
  });

  // MP4 (H.264) abre em editores e no PowerPoint; WebM fica como alternativa
  const mime = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find((m) => window.MediaRecorder?.isTypeSupported?.(m));
  const ext = mime?.startsWith('video/mp4') ? 'mp4' : 'webm';
  if (!mime || !canvas.captureStream) {
    exportBtn.disabled = true;
    exportBtn.title = 'Este navegador não grava o canvas em vídeo. Use Chrome ou Edge.';
  }
  exportBtn.addEventListener('click', () => {
    const stream = canvas.captureStream(60);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 24_000_000 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const url = URL.createObjectURL(new Blob(chunks, { type: mime.split(';')[0] }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `truss-intelligence-abertura.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      status.textContent = `Vídeo exportado (1920×1080, ${ext.toUpperCase()}). Mantenha a aba visível durante a gravação para não perder quadros.`;
      exportBtn.disabled = false;
    };
    exportBtn.disabled = true;
    film.render(0);
    rec.start();
    play({ onEnd: () => setTimeout(() => rec.stop(), 250) });
  });

  // Com movimento reduzido, não reproduz sozinho; com ?autoplay, começa direto
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (params.has('autoplay') && !reduced) play();

  // Gancho de inspeção: desenha um quadro específico (usado nos testes)
  window.__trussIntro = { render: (t, hold) => film.render(t, { hold }), duration: DURATION };
}

init();
