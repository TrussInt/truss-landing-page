// Conjunto de roda detalhado (pneu, aro, disco, pinça, cubo e porcas), com vista explodida ao longo do eixo X.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from './util.js';

const TAU = Math.PI * 2;
const holes = (shape, n, r, hr) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const h = new THREE.Path(); h.absarc(Math.cos(a) * r, Math.sin(a) * r, hr, 0, TAU, true); shape.holes.push(h); } };
const ring = (R, r, depth, bevel, cut) => {
  const s = new THREE.Shape(); s.absarc(0, 0, R, 0, TAU, false);
  if (r) { const h = new THREE.Path(); h.absarc(0, 0, r, 0, TAU, true); s.holes.push(h); }
  cut?.(s);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 72 }).translate(0, 0, -depth / 2).rotateY(Math.PI / 2);
};
const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 96).rotateZ(Math.PI / 2);

export function buildWheel() {
  const root = new THREE.Group();
  const M = {
    alu: new THREE.MeshPhysicalMaterial({ color: 0xc9ced4, metalness: 1, roughness: 0.22, clearcoat: 0.5, clearcoatRoughness: 0.15 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x777c82, metalness: 1, roughness: 0.38 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1d2024, metalness: 0.7, roughness: 0.5 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd9a24e, metalness: 1, roughness: 0.26 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xf1f4f7, metalness: 1, roughness: 0.1 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.82, metalness: 0.05 }),
    sensor: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 2.4, 3.4) }),
  };
  const tread = canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000';
    [0.2, 0.4, 0.6, 0.8].forEach((k) => g.fillRect(0, h * k - 3, w, 6));
    g.lineWidth = 7; g.strokeStyle = '#000';
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 14, h / 2); g.lineTo(x, h); g.stroke(); }
  }, { srgb: false, repeat: [26, 1] });
  const treadMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.85, bumpMap: tread, bumpScale: 6 });

  const parts = [];
  const add = (x, build) => { const g = new THREE.Group(); build(g); root.add(g); parts.push({ g, x }); return g; };
  const mesh = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m; };

  // pneu
  add(-0.55, (g) => {
    mesh(g, lathe([[0.62, -0.32], [0.7, -0.38], [0.86, -0.4], [1.0, -0.375], [1.06, -0.32]]), M.rubber);
    mesh(g, lathe([[1.06, 0.32], [1.0, 0.375], [0.86, 0.4], [0.7, 0.38], [0.62, 0.32]]), M.rubber);
    const tr = new THREE.CylinderGeometry(1.065, 1.065, 0.64, 128, 1, true).rotateZ(Math.PI / 2);
    mesh(g, tr, treadMat);
    [0.73, 0.79, 0.95].forEach((r) => [-1, 1].forEach((s) => mesh(g, new THREE.TorusGeometry(r, 0.006, 6, 96).rotateY(Math.PI / 2), M.dark, s * 0.4)));
    mesh(g, lathe([[0.62, -0.32], [0.62, 0.32]]), M.dark).material.side = THREE.DoubleSide;
  });
  // aro
  add(0.62, (g) => {
    mesh(g, lathe([[0.64, -0.31], [0.6, -0.27], [0.56, -0.18], [0.54, 0.16], [0.6, 0.26], [0.645, 0.31], [0.63, 0.32], [0.59, 0.27], [0.53, 0.18]]), M.alu).material.side = THREE.DoubleSide;
    const face = ring(0.545, 0.2, 0.035, 0.012, (s) => { holes(s, 10, 0.44, 0.055); holes(s, 10, 0.28, 0.02); });
    mesh(g, face, M.alu, 0.1);
    mesh(g, new THREE.TorusGeometry(0.34, 0.02, 12, 80).rotateY(Math.PI / 2), M.alu, 0.13);
  });
  // porcas
  add(1.5, (g) => { for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; mesh(g, new THREE.CylinderGeometry(0.034, 0.038, 0.08, 6).rotateZ(Math.PI / 2), M.chrome, 0.17, Math.cos(a) * 0.28, Math.sin(a) * 0.28); } });
  // calota do cubo
  add(1.15, (g) => {
    mesh(g, new THREE.CylinderGeometry(0.15, 0.19, 0.2, 48).rotateZ(-Math.PI / 2), M.gold, 0.2);
    mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.03, 48).rotateZ(Math.PI / 2), M.dark, 0.31);
  });
  // disco de freio ventilado
  add(-1.35, (g) => {
    [-0.045, 0.045].forEach((x) => mesh(g, ring(0.47, 0.22, 0.03, 0.004, (s) => { holes(s, 24, 0.4, 0.013); holes(s, 24, 0.31, 0.013); }), M.iron, x));
    const vane = new THREE.BoxGeometry(0.06, 0.2, 0.012);
    for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; mesh(g, vane, M.dark, 0, Math.cos(a) * 0.35, Math.sin(a) * 0.35, a); }
    mesh(g, new THREE.CylinderGeometry(0.2, 0.2, 0.22, 48, 1, true).rotateZ(Math.PI / 2), M.dark, -0.05);
  });
  // cubo com prisioneiros
  add(-0.1, (g) => {
    mesh(g, new THREE.CylinderGeometry(0.33, 0.33, 0.04, 64).rotateZ(Math.PI / 2), M.iron, 0.03);
    mesh(g, new THREE.CylinderGeometry(0.15, 0.19, 0.3, 48).rotateZ(Math.PI / 2), M.dark, -0.05);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; mesh(g, new THREE.CylinderGeometry(0.014, 0.014, 0.2, 12).rotateZ(Math.PI / 2), M.gold, 0.12, Math.cos(a) * 0.28, Math.sin(a) * 0.28); }
  });
  // pinça e pastilhas
  add(-1.95, (g) => {
    const c = new THREE.Group(); c.rotation.x = 0.7; g.add(c);
    mesh(c, new RoundedBoxGeometry(0.34, 0.2, 0.44, 4, 0.05), M.gold, 0, 0.44, 0);
    mesh(c, new RoundedBoxGeometry(0.09, 0.26, 0.4, 3, 0.03), M.gold, 0.13, 0.34, 0);
    mesh(c, new RoundedBoxGeometry(0.09, 0.26, 0.4, 3, 0.03), M.gold, -0.13, 0.34, 0);
    [-0.08, 0.08].forEach((z) => mesh(c, new THREE.CylinderGeometry(0.06, 0.06, 0.1, 24).rotateZ(Math.PI / 2), M.dark, -0.2, 0.36, z));
  });
  // sensor de pressão e temperatura
  add(0.2, (g) => { mesh(g, new RoundedBoxGeometry(0.12, 0.05, 0.1, 2, 0.015), M.dark, 0.05, 0.6, 0); mesh(g, new THREE.BoxGeometry(0.05, 0.008, 0.02), M.sensor, 0.05, 0.63, 0); });

  const explode = (k) => parts.forEach((p) => { p.g.position.x = p.x * k; });
  explode(0);
  return { root, explode, materials: M };
}
