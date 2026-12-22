// Ilustrações dos cartões: pequenas cenas 3D fotografadas uma vez (fundo transparente) e entregues como canvas.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildDevice } from './device.js';
import { buildWheel } from './wheel.js';
import { panelEnv, seeded } from './util.js';

const TAU = Math.PI * 2;
const W = 720, H = 560;
const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
const add = (p, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); p.add(m); return m; };

const std = () => ({
  dark: new THREE.MeshPhysicalMaterial({ color: 0x15181d, metalness: 0.6, roughness: 0.35, clearcoat: 0.6 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe0a64c, metalness: 1, roughness: 0.24 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xc7cdd4, metalness: 1, roughness: 0.25 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x06101c, metalness: 0.4, roughness: 0.05, clearcoat: 1 }),
  cyan: glow(0.12, 1.9, 2.3),
  amber: glow(2.4, 1.3, 0.4),
});

const ART = {
  // manutenção: roda aberta em peças
  mmo(g) { const w = buildWheel(); w.explode(0.5); w.root.rotation.set(0.2, -0.75, -0.42); w.root.scale.setScalar(1.35); w.root.position.set(0.25, -0.25, 0); g.add(w.root); },
  // telemetria: a unidade aberta
  tel(g) { const d = buildDevice(); d.open(0.62); d.root.rotation.set(0.62, -0.62, 0.16); d.root.scale.setScalar(0.62); d.root.position.set(0.2, -0.75, 0); g.add(d.root); },
  // vídeo: câmera embarcada com o campo de visão
  vid(g) {
    const M = std(), c = new THREE.Group(); c.rotation.set(0.22, -0.62, 0.05); c.position.set(0.55, -0.1, 0); g.add(c);
    add(c, new RoundedBoxGeometry(2.3, 1.35, 1.0, 5, 0.22), M.dark);
    add(c, new RoundedBoxGeometry(1.5, 0.16, 0.7, 3, 0.06), M.dark, 0, 0.8, -0.05); add(c, new RoundedBoxGeometry(1.9, 0.08, 1.0, 3, 0.04), M.steel, 0, 0.92, -0.05);
    [[-0.42, 0.42], [0.68, 0.25]].forEach(([x, r]) => {
      add(c, new THREE.CylinderGeometry(r, r * 1.1, 0.34, 48), M.dark, x, 0, 0.6, Math.PI / 2);
      add(c, new THREE.TorusGeometry(r, 0.03, 12, 64), M.gold, x, 0, 0.78);
      add(c, new THREE.TorusGeometry(r * 0.66, 0.014, 10, 64), M.cyan, x, 0, 0.785);
      add(c, new THREE.SphereGeometry(r * 0.62, 40, 24), M.glass, x, 0, 0.62);
    });
    add(c, new THREE.BoxGeometry(0.07, 0.07, 0.02), M.amber, 0.68, 0.46, 0.5);
    for (let i = 0; i < 9; i++) { const a = -0.62 + (i / 8) * 1.24; const l = 3.6; add(c, new THREE.CylinderGeometry(0.008, 0.008, l, 6), M.cyan, -0.42 + Math.sin(a) * l / 2, 0, 0.75 + Math.cos(a) * l / 2, Math.PI / 2, 0, -a); }
    [1.6, 2.5, 3.4].forEach((r) => add(c, new THREE.TorusGeometry(r, 0.01, 8, 60, 1.24), M.cyan, -0.42, 0, 0.75, Math.PI / 2, 0, Math.PI / 2 - 0.62));
  },
  // jornada: volante com o arco das horas
  jor(g) {
    const M = std(), c = new THREE.Group(); c.rotation.set(-0.72, 0.42, 0.14); c.position.set(0.45, -0.45, 0); g.add(c);
    add(c, new THREE.TorusGeometry(1.32, 0.13, 24, 120), M.dark); add(c, new THREE.TorusGeometry(1.32, 0.02, 10, 120), M.gold, 0, 0, 0.13);
    add(c, new THREE.CylinderGeometry(0.42, 0.5, 0.22, 48), M.dark, 0, 0, -0.04, Math.PI / 2); add(c, new THREE.TorusGeometry(0.42, 0.018, 10, 60), M.gold, 0, 0, 0.09);
    [0, Math.PI, -Math.PI / 2].forEach((a) => add(c, new RoundedBoxGeometry(0.95, 0.2, 0.09, 3, 0.03), M.steel, Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0, 0, 0, a));
    for (let i = 0; i < 48; i++) { const a = TAU / 4 - (i / 48) * TAU, on = i < 22, rest = i >= 22 && i < 26; const big = i % 4 === 0; add(c, new THREE.BoxGeometry(big ? 0.24 : 0.14, 0.035, 0.03), on ? M.cyan : rest ? M.amber : M.steel, Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0.05, 0, 0, a); }
  },
  // pneus: pneu com anéis de leitura do sensor
  pne(g) {
    const M = std(), w = buildWheel(); w.root.rotation.set(0.3, -0.86, -0.2); w.root.scale.setScalar(1.55); w.root.position.set(0.55, -0.3, 0); g.add(w.root);
    [1.22, 1.36, 1.5].forEach((r, i) => add(w.root, new THREE.TorusGeometry(r, 0.01 - i * 0.002, 8, 120, Math.PI * (1.15 - i * 0.2)).rotateY(Math.PI / 2), M.cyan, 0.1, 0, 0, 0.6 + i * 0.35));
    for (let i = 0; i < 6; i++) { const a = 0.4 + i * 0.42; add(w.root, new THREE.SphereGeometry(0.03, 16, 12), i % 3 ? M.cyan : M.amber, 0.1, Math.cos(a) * 1.22, Math.sin(a) * 1.22); }
  },
  // sala de situação: telas empilhadas em vidro âmbar
  sal(g) {
    const M = std(), rnd = seeded(23), c = new THREE.Group(); c.rotation.set(0.34, -0.66, 0); c.position.set(0.5, -0.35, 0); g.add(c);
    const pane = new THREE.MeshPhysicalMaterial({ color: 0xd98a2b, metalness: 0.1, roughness: 0.12, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
    const line = new THREE.LineBasicMaterial({ color: new THREE.Color(2.2, 1.25, 0.42) });
    [[2.4, 1.5, 0, 0, 0], [1.5, 1.0, 0.75, 0.62, 0.75], [1.2, 1.25, -0.85, 0.35, 1.15], [1.7, 0.85, 0.2, -0.5, 1.6]].forEach(([w, h, x, y, z], k) => {
      const b = new THREE.BoxGeometry(w, h, 0.5); add(c, b, pane, x, y, z);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(b), line); e.position.set(x, y, z); c.add(e);
      for (let i = 0; i < 9; i++) { const bh = 0.1 + rnd() * h * 0.5; add(c, new THREE.BoxGeometry(w * 0.055, bh, 0.02), i % 4 === k ? M.cyan : M.amber, x - w * 0.4 + i * w * 0.1, y - h * 0.38 + bh / 2, z + 0.26); }
    });
  },
};

export const ART_KEYS = Object.keys(ART);

/** Fotografa uma ilustração e devolve um <canvas> com fundo transparente. */
export function photograph(renderer, key) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 50);
  camera.position.set(0, 0, 8.2);
  scene.environment = panelEnv(renderer, 0x0a0907, [
    { size: [12, 5], color: 0xfff0d8, k: 4.5, pos: [2, 13, 6] },
    { size: [3, 12], color: 0xffb565, k: 5, pos: [-13, 1, 4] },
    { size: [3, 10], color: 0x7fd4ff, k: 3, pos: [13, 0, 3] },
    { size: [8, 3], color: 0xffffff, k: 1.8, pos: [0, 2, 15] },
  ]);
  const l = new THREE.DirectionalLight(0xffedd2, 2.4); l.position.set(3, 6, 6); scene.add(l);
  const g = new THREE.Group(); scene.add(g);
  ART[key](g);

  const hdr = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
  const out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
  const prevRT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(hdr); renderer.clear(); renderer.render(scene, camera);
  // brilho das partes luminosas + curva de tons, com alfa preservado
  const pass = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: hdr.texture }, px: { value: new THREE.Vector2(1 / W, 1 / H) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      vec3 curve(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main() {
        vec4 c = texture2D(t, vUv); vec3 b = vec3(0.0);
        for (int i = 0; i < 40; i++) { float k = float(i) + 0.5, r = sqrt(k / 40.0) * 26.0, a = k * 2.39996; b += max(texture2D(t, vUv + vec2(cos(a), sin(a)) * r * px).rgb - 1.0, 0.0) * exp(-r * 0.1); }
        b *= 0.075; vec3 col = pow(curve(c.rgb + b), vec3(1.0 / 2.2));
        float al = clamp(max(c.a, max(b.r, max(b.g, b.b)) * 1.6), 0.0, 1.0);
        gl_FragColor = vec4(col, al);
      }`,
    depthTest: false, blending: THREE.NoBlending,
  }));
  pass.frustumCulled = false;
  const s2 = new THREE.Scene(); s2.add(pass);
  renderer.setRenderTarget(out); renderer.clear(); renderer.render(s2, camera);
  const px = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(out, 0, 0, W, H, px);
  renderer.setRenderTarget(prevRT); renderer.setClearColor(prevC, prevA);

  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'), img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  ctx.putImageData(img, 0, 0);
  scene.environment.dispose(); hdr.dispose(); out.dispose(); pass.material.dispose();
  scene.traverse((o) => { o.geometry?.dispose(); if (o.material) [o.material].flat().forEach((m) => m.dispose()); });
  return c;
}
