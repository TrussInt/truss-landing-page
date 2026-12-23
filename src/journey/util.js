// Funções compartilhadas pelas cenas da jornada "Toda a frota, em uma única tela".
import * as THREE from 'three';
import LOGO from '../../assets/logo.webp?inline';   // vai dentro do script: um pedido a menos por visita

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
/** fração (0..1) de u dentro do trecho a..b */
export const span = (u, a, b) => clamp((u - a) / (b - a));
export const ease = (x) => x * x * (3 - 2 * x);
export const easeOut = (x) => 1 - (1 - x) ** 3;
export const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
/** janela: sobe em a..b, segura, desce em c..d */
export const windowed = (u, a, b, c, d) => ease(span(u, a, b)) * (1 - ease(span(u, c, d)));

/** gerador pseudoaleatório fixo: a cena é a mesma em toda visita */
export function seeded(seed = 7) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/**
 * Cor de tela → valor de cena. O passe final aplica a curva de tons (ACES); os fundos precisam sair
 * exatamente na cor desenhada, então desfazem a curva antes (mesma curva de post.js).
 */
export function sceneColor(hex, gain = 1) {
  const c = new THREE.Color(hex); // já em linear
  const inv = (y) => {
    const v = Math.min(y, 0.985);
    const a = 2.43 * v - 2.51, b = 0.59 * v - 0.03, k = 0.14 * v;
    return ((-b - Math.sqrt(Math.max(0, b * b - 4 * a * k))) / (2 * a)) * gain;
  };
  return new THREE.Color(inv(c.r), inv(c.g), inv(c.b));
}

/** Fundo de tela cheia (sempre atrás de tudo). O fragmento recebe vUv (0..1). */
export function backdrop(fragmentShader, uniforms) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader,
      depthTest: false, depthWrite: false, fog: false,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -100;
  return m;
}

/** Mapa de ambiente feito de painéis de luz: é o que desenha os reflexos nas peças. */
export function panelEnv(renderer, base, panels) {
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.background = new THREE.Color(base);
  panels.forEach(({ size: [w, h], color, k = 1, pos }) => {
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }),
    );
    p.position.set(...pos);
    p.lookAt(0, 0, 0);
    s.add(p);
  });
  const rt = pm.fromScene(s, 0.015, 0.1, 200);
  pm.dispose();
  s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return rt.texture;
}

/** Textura desenhada em canvas. */
export function canvasTexture(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  draw(c.getContext('2d'), w, h, t);
  return t;
}

let logoImg;
/** Desenha só o emblema (as duas asas) da logo oficial, na cor pedida, dentro da caixa informada. */
export function drawEmblem(g, x, y, w, color, texture) {
  logoImg ??= new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = LOGO; });
  logoImg.then((img) => {
    const sx = 44, sy = 26, sw = 554, sh = 144; // área do emblema no arquivo original (610 × 409)
    const c = document.createElement('canvas');
    c.width = sw * 2; c.height = sh * 2;
    const k = c.getContext('2d');
    k.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    k.globalCompositeOperation = 'source-in';
    k.fillStyle = color;
    k.fillRect(0, 0, c.width, c.height);
    g.drawImage(c, x, y, w, (w * sh) / sw);
    texture.needsUpdate = true;
  }).catch(() => {});
}
