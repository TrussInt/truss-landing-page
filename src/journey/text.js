// Textos da jornada: títulos que entram em foco da esquerda para a direita, linhas que se decifram e fichas digitadas.
// O texto completo fica sempre em aria-label/HTML; a animação só troca o que aparece na tela.
const GLYPHS = 'ABCDEFGHJKLMNPRSTUVXYZ0123456789/_<>+{}!';

const prep = (el) => {
  if (el._txt === undefined) {
    el._txt = el.textContent.replace(/\s*\n\s*/g, '\n').trim();
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = el._txt;
    const vis = document.createElement('span');
    vis.setAttribute('aria-hidden', 'true');
    el.textContent = '';
    el.append(sr, vis);
    el._vis = vis;
    el._k = -1;
  }
  return el;
};

/** k 0..1: caracteres resolvidos da esquerda para a direita, com uma faixa embaralhada na frente. */
export function decipher(el, k, still = false) {
  prep(el);
  const txt = el._txt, n = txt.length;
  if (still) k = k > 0.01 ? 1 : 0;
  if (k === el._k && (k === 0 || k === 1)) return;
  el._k = k;
  if (k <= 0) { el._vis.textContent = ''; return; }
  if (k >= 1) { el._vis.textContent = txt; return; }
  const head = k * (n + 10), tail = head - 10;
  let s = '';
  for (let i = 0; i < n; i++) {
    const c = txt[i];
    if (c === '\n' || c === ' ' || i < tail) s += c;
    else if (i < head) s += Math.random() < 0.35 ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
    else s += ' ';
  }
  el._vis.textContent = s;
}

/** k 0..1: máquina de escrever com cursor. */
export function type(el, k, still = false) {
  prep(el);
  if (still) k = k > 0.01 ? 1 : 0;
  const n = Math.round(el._txt.length * k);
  if (n === el._k) return;
  el._k = n;
  el._vis.textContent = el._txt.slice(0, n) + (k > 0 && k < 1 ? '_' : '');
}
