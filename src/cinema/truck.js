// Caminhão procedural (cavalo mecânico + carreta sider) em escala real (metros).
// Frente do veículo = +Z. Lado visível na tomada principal = -X.
// Cada peça externa tem uma "cópia fantasma" e arestas na camada de raio-X (mesma geometria,
// mesmo pai, mesmo movimento) e os componentes internos existem apenas nessa camada.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tireTexture, brushedTexture, paintCurtainDirt, addRoadWear } from './textures.js';
import {
  XRAY_LAYER, ghostMaterial, techMaterial, edgeMaterial, fuelMaterial, busMaterial, glowLineMaterial, glowMeshMaterial,
} from './xray.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const edgeCache = new WeakMap();
const edgesOf = (geo, thr = 30) => {
  let e = edgeCache.get(geo);
  if (!e) { e = new THREE.EdgesGeometry(geo, thr); edgeCache.set(geo, e); }
  return e;
};

/* ---------------- texturas geradas ---------------- */
function curtainTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c3c8cd';
  g.fillRect(0, 0, c.width, c.height);
  // dobras verticais da lona
  for (let x = 0; x < c.width; x++) {
    const v = Math.sin(x * 0.075) * 0.5 + Math.sin(x * 0.021 + 1.7) * 0.35 + Math.sin(x * 0.31) * 0.15;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${(v * 0.06).toFixed(3)})` : `rgba(20,24,28,${(-v * 0.09).toFixed(3)})`;
    g.fillRect(x, 0, 1, c.height);
  }
  // sombreamento superior/inferior e faixa das fivelas
  const grad = g.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, 'rgba(0,0,0,0.18)');
  grad.addColorStop(0.12, 'rgba(0,0,0,0)');
  grad.addColorStop(0.86, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  for (let x = 12; x < c.width; x += 52) {
    g.fillStyle = 'rgba(30,34,38,0.55)';
    g.fillRect(x, c.height - 46, 5, 40);
  }
  paintCurtainDirt(g, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(5, 1);
  t.anisotropy = 8;
  return t;
}

/** Logo oficial convertida em silhueta (adesivo na lona). */
function logoDecal(src, color = '#3a4148') {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const img = new Image();
  img.onload = () => {
    const g = c.getContext('2d');
    const s = Math.min(c.width / img.width, c.height / img.height) * 0.92;
    const w = img.width * s, h = img.height * s;
    g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    t.needsUpdate = true;
  };
  img.src = src;
  return t;
}

/* ---------------- materiais ---------------- */
function makeMaterials() {
  const rimBlur = { value: 0 };
  const rim = new THREE.MeshStandardMaterial({ color: 0xd9dee3, metalness: 1, roughness: 0.2 });
  rim.onBeforeCompile = (s) => {
    s.uniforms.uBlur = rimBlur;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRim;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = uv - 0.5;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vRim; uniform float uBlur;
        // Desfoque de movimento rotacional analítico: média do padrão sobre o arco varrido no quadro
        float rimPat(float th, float n, float a, float b, float duty) {
          float x = n * uBlur * 0.5;
          float k = x < 1e-3 ? 1.0 : abs(sin(x) / x);
          return mix(duty, smoothstep(a, b, cos(n * th)), k);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rr = length(vRim) * 2.0;
        float th = atan(vRim.y, vRim.x);
        float holes = rimPat(th, 8.0, 0.3, 0.7, 0.28) * smoothstep(0.5, 0.56, rr) * (1.0 - smoothstep(0.74, 0.8, rr));
        float nuts = rimPat(th, 10.0, 0.55, 0.9, 0.22) * smoothstep(0.25, 0.28, rr) * (1.0 - smoothstep(0.33, 0.36, rr));
        float hub = 1.0 - smoothstep(0.2, 0.23, rr);
        float lip = smoothstep(0.9, 0.96, rr);
        vec3 c = diffuseColor.rgb;
        c = mix(c, vec3(0.015), holes * 0.95);
        c = mix(c, vec3(0.32), hub * 0.7);
        c = mix(c, vec3(0.95), nuts * 0.85);
        c *= 0.7 + 0.3 * smoothstep(0.3, 1.0, rr) + lip * 0.25;
        diffuseColor.rgb = c;`);
  };

  return {
    rimBlur,
    rim,
    // pintura metálica prata com verniz: os reflexos vêm do mapa de ambiente "estúdio ao pôr do sol" (setEnvironment)
    paint: new THREE.MeshPhysicalMaterial({ color: 0xaeb5bc, metalness: 0.8, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1.35 }),
    paintDark: new THREE.MeshPhysicalMaterial({ color: 0x262b31, metalness: 0.6, roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 1.2 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.5, metalness: 0.2, envMapIntensity: 0.9 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xeef2f6, metalness: 1, roughness: 0.06, envMapIntensity: 2.2 }),
    alu: (() => {
      const b = brushedTexture();
      return new THREE.MeshStandardMaterial({ color: 0xc4cbd1, metalness: 1, roughness: 0.32, roughnessMap: b, bumpMap: b, bumpScale: 0.25, envMapIntensity: 1.6 });
    })(),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x04070b, metalness: 0.3, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.6 }),
    curtain: (() => {
      const map = curtainTexture();
      return new THREE.MeshStandardMaterial({ color: 0xffffff, map, bumpMap: map, bumpScale: 1.6, roughness: 0.42, metalness: 0.3, envMapIntensity: 1.1 });
    })(),
    seam: new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.8, metalness: 0.2 }),
    plate: new THREE.MeshStandardMaterial({ color: 0xd9dcdf, roughness: 0.4, metalness: 0.3 }),
    fog: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2dc, emissiveIntensity: 3 }),
    chassis: new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.58, metalness: 0.55 }),
    rubber: (() => {
      const tt = tireTexture();
      return new THREE.MeshStandardMaterial({ color: 0xffffff, map: tt, bumpMap: tt, bumpScale: 2.2, roughness: 0.82, metalness: 0 });
    })(),
    grille: new THREE.MeshStandardMaterial({ color: 0x0b0d0f, roughness: 0.45, metalness: 0.7 }),
    headlight: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xeef6ff, emissiveIntensity: 14 }),
    drl: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdcecff, emissiveIntensity: 7 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xffa23a, emissive: 0xff9a2e, emissiveIntensity: 5 }),
    red: new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff2414, emissiveIntensity: 4 }),
    decal: new THREE.MeshStandardMaterial({ map: logoDecal(new URL('../../assets/Logo-PNG.png', import.meta.url).href), transparent: true, roughness: 0.55, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
}

/* ---------------- fábrica de peças ---------------- */
function createBuilder() {
  const ghostShell = ghostMaterial({ color: 0x9fd2ff, rim: 0.32, fill: 0.003, power: 3.2 });
  const ghostGlass = ghostMaterial({ color: 0xc8ecff, rim: 0.22, fill: 0.002, power: 3.5 });
  const internals = [];

  /** Peça externa: visual normal (layer 0) + fantasma e arestas (layer 2). */
  function part(parent, geo, mat, o = {}) {
    const m = new THREE.Mesh(geo, mat);
    if (o.p) m.position.set(...o.p);
    if (o.r) m.rotation.set(...o.r);
    m.castShadow = o.cast !== false;
    m.receiveShadow = !!o.receive;
    parent.add(m);
    if (o.ghost !== false) {
      const g = new THREE.Mesh(geo, o.glass ? ghostGlass : ghostShell);
      g.layers.set(XRAY_LAYER);
      m.add(g);
    }
    if (o.edges !== false) {
      const e = new THREE.LineSegments(edgesOf(geo, o.thr ?? 30), edgeMaterial(o.edgeOpacity ?? 0.2));
      e.layers.set(XRAY_LAYER);
      m.add(e);
    }
    return m;
  }

  /** Componente interno: existe apenas na camada de raio-X. */
  function internal(parent, geo, category, o = {}) {
    const m = new THREE.Mesh(geo, o.material ?? techMaterial(category));
    m.layers.set(XRAY_LAYER);
    if (o.p) m.position.set(...o.p);
    if (o.r) m.rotation.set(...o.r);
    if (o.label) m.userData.label = o.label;
    parent.add(m);
    if (o.edges !== false && !o.material) {
      const e = new THREE.LineSegments(edgesOf(geo, o.thr ?? 32), edgeMaterial(category === 'cargo' ? 0.2 : 0.5));
      e.layers.set(XRAY_LAYER);
      m.add(e);
    }
    internals.push(m);
    return m;
  }

  return { part, internal, internals };
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rbox = (w, h, d, r = 0.08, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, r);
const cylZ = (r1, r2, len, seg = 24) => new THREE.CylinderGeometry(r1, r2, len, seg).rotateX(Math.PI / 2);
const cylX = (r1, r2, len, seg = 24) => new THREE.CylinderGeometry(r1, r2, len, seg).rotateZ(Math.PI / 2);

function tireGeometry(r, w) {
  const ri = 0.31, hw = w / 2, c = 0.06;
  const pts = [
    [ri, -hw + 0.02], [ri + 0.04, -hw], [r - c, -hw], [r - c * 0.3, -hw + c * 0.3], [r, -hw + c],
    [r, hw - c], [r - c * 0.3, hw - c * 0.3], [r - c, hw], [ri + 0.04, hw], [ri, hw - 0.02],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 44).rotateZ(Math.PI / 2);
}

/* ---------------- modelo ---------------- */
export function buildTruck() {
  const M = makeMaterials();
  // desgaste de estrada: respingos e pó concentrados na parte baixa, mais fortes no chassi e nos para-lamas
  addRoadWear(M.paint, { amount: 0.5, top: 1.9 });
  addRoadWear(M.paintDark, { amount: 0.6, top: 1.4 });
  addRoadWear(M.plastic, { amount: 0.55, top: 1.3, dirt: [0.07, 0.062, 0.055] });
  addRoadWear(M.chassis, { amount: 0.75, top: 1.4, dirt: [0.06, 0.052, 0.045] });
  addRoadWear(M.alu, { amount: 0.35, top: 1.25, micro: 0.04 });
  addRoadWear(M.curtain, { amount: 0.3, top: 1.9, micro: 0.03 });
  addRoadWear(M.rubber, { amount: 0.4, top: 1.1, dirt: [0.075, 0.068, 0.06], micro: 0.02 });
  addRoadWear(M.glass, { amount: 0.12, top: 2.6, dirt: [0.05, 0.048, 0.045], micro: 0.01 });
  const B = createBuilder();
  const { part, internal } = B;

  const root = new THREE.Group();
  root.name = 'truck';

  // Corpos suspensos (pivôs para arfagem/rolagem)
  const tractorPivot = new THREE.Group();
  tractorPivot.position.set(0, 0, 0.9);
  const tractor = new THREE.Group();
  tractor.position.set(0, 0, -0.9);
  tractorPivot.add(tractor);
  root.add(tractorPivot);

  const trailerPivot = new THREE.Group();
  trailerPivot.position.set(0, 1.25, -0.9); // pino-rei
  const trailer = new THREE.Group();
  trailer.position.set(0, -1.25, 0.9);
  trailerPivot.add(trailer);
  root.add(trailerPivot);

  const anchors = {};
  const anchor = (name, parent, x, y, z) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent.add(o);
    anchors[name] = o;
    return o;
  };

  /* ===== Eixos e rodas (massa não suspensa) ===== */
  const axles = [];
  const wheels = [];
  const spinners = []; // cardã, ventoinha, turbina

  function makeWheel(side, r, w) {
    const g = new THREE.Group();
    const tire = part(g, tireGeometry(r, w), M.rubber, { thr: 40, edgeOpacity: 0.3 });
    tire.castShadow = true;
    const disc = new THREE.CircleGeometry(0.31, 56).rotateY(side * Math.PI / 2);
    part(g, disc, M.rim, { p: [side * (w / 2 - 0.05), 0, 0], cast: false, ghost: false, edges: false });
    part(g, new THREE.CircleGeometry(0.31, 24).rotateY(-side * Math.PI / 2), M.chassis, { p: [-side * (w / 2 - 0.03), 0, 0], cast: false, ghost: false, edges: false });
    // Camada técnica: tambor de freio, cubo e raios (giram junto)
    internal(g, cylX(0.21, 0.21, 0.24, 28), 'brakes', { p: [-side * 0.04, 0, 0], label: 'TAMBOR DE FREIO · SENSOR DE DESGASTE' });
    internal(g, cylX(0.09, 0.09, w + 0.02, 16), 'wheel', { label: 'CUBO DE RODA' });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const s = internal(g, box(0.03, 0.24, 0.05), 'wheel', { edges: false });
      s.position.set(side * (w / 2 - 0.06), Math.sin(a) * 0.17, Math.cos(a) * 0.17);
      s.rotation.x = -a;
    }
    wheels.push({ group: g, r });
    return g;
  }

  function makeAxle(parent, z, { r = 0.53, w = 0.36, track = 1.04, drive = false, name }) {
    const a = new THREE.Group();
    a.position.set(0, r, z);
    parent.add(a);
    const wl = makeWheel(1, r, w); wl.position.x = track; a.add(wl);
    const wr = makeWheel(-1, r, w); wr.position.x = -track; a.add(wr);
    internal(a, cylX(0.065, 0.065, track * 2 - 0.2, 14), 'drivetrain', { label: drive ? 'EIXO DE TRAÇÃO' : 'EIXO' });
    if (drive) internal(a, new THREE.SphereGeometry(0.22, 20, 14), 'drivetrain', { label: 'DIFERENCIAL' });
    axles.push({ group: a, z, r, name });
    return a;
  }

  makeAxle(root, 2.25, { w: 0.34, track: 1.04, name: 'front' });
  makeAxle(root, -0.35, { w: 0.46, track: 1.0, drive: true, name: 'drive1' });
  makeAxle(root, -1.7, { w: 0.46, track: 1.0, drive: true, name: 'drive2' });
  makeAxle(root, -9.7, { w: 0.46, track: 1.02, name: 'trailer1' });
  makeAxle(root, -11.05, { w: 0.46, track: 1.02, name: 'trailer2' });
  makeAxle(root, -12.4, { w: 0.46, track: 1.02, name: 'trailer3' });
  anchor('wheelF', axles[0].group, -1.22, 0, 0);
  anchor('wheelR', axles[1].group, -1.25, 0, -0.65);
  anchor('trailerAxle', axles[4].group, -1.28, 0, 0);

  /* ===== Cavalo mecânico ===== */
  const T = tractor;
  // chassi
  part(T, box(0.1, 0.3, 5.75), M.chassis, { p: [0.45, 0.93, 0.12] });
  part(T, box(0.1, 0.3, 5.75), M.chassis, { p: [-0.45, 0.93, 0.12] });
  part(T, new THREE.CylinderGeometry(0.56, 0.56, 0.12, 32), M.chassis, { p: [0, 1.14, -0.95] });

  // cabine
  part(T, rbox(2.5, 2.2, 2.3, 0.14, 4), M.paint, { p: [0, 2.45, 1.8] });
  part(T, rbox(2.42, 0.6, 1.9, 0.2, 3), M.paint, { p: [0, 3.78, 1.55], r: [0.1, 0, 0] });
  part(T, rbox(2.5, 0.42, 0.42, 0.06), M.paint, { p: [0, 1.17, 2.84] });
  part(T, rbox(2.5, 0.55, 0.46, 0.08), M.paintDark, { p: [0, 0.72, 2.86] });
  part(T, box(2.4, 0.6, 0.95), M.paintDark, { p: [0, 1.05, 1.12] });
  // degraus no lado visível e no oposto
  [-1, 1].forEach((sd) => {
    part(T, box(0.06, 0.08, 0.5), M.alu, { p: [sd * 1.21, 0.86, 1.1], ghost: false });
    part(T, box(0.06, 0.08, 0.5), M.alu, { p: [sd * 1.21, 1.18, 1.1], ghost: false });
  });

  // grade frontal
  part(T, box(1.75, 1.05, 0.06), M.grille, { p: [0, 1.9, 2.955] });
  for (let i = 0; i < 5; i++) part(T, box(1.8, 0.05, 0.05), M.chrome, { p: [0, 1.48 + i * 0.2, 2.995], ghost: false, cast: false });
  part(T, new THREE.CircleGeometry(0.1, 24), M.chrome, { p: [0, 2.48, 2.97], ghost: false, edges: false, cast: false });

  // para-brisa, moldura e quebra-sol
  part(T, box(2.36, 1.06, 0.03), M.plastic, { p: [0, 2.98, 2.945], r: [-0.1, 0, 0], edges: false });
  part(T, box(2.24, 0.96, 0.04), M.glass, { p: [0, 2.98, 2.965], r: [-0.1, 0, 0], glass: true });
  part(T, box(2.44, 0.07, 0.44), M.paint, { p: [0, 3.53, 2.98], r: [0.18, 0, 0] });
  for (let i = 0; i < 5; i++) part(T, box(0.12, 0.04, 0.05), M.amber, { p: [-0.6 + i * 0.3, 3.58, 3.17], ghost: false, edges: false, cast: false });

  // vidros laterais, retrovisores, maçanetas, defletores
  [-1, 1].forEach((sd) => {
    part(T, box(0.03, 0.72, 0.95), M.glass, { p: [sd * 1.262, 2.98, 2.27], glass: true });
    part(T, box(0.03, 0.45, 0.4), M.glass, { p: [sd * 1.262, 2.92, 1.45], glass: true });
    part(T, box(0.28, 0.04, 0.04), M.plastic, { p: [sd * 1.38, 3.22, 2.8] });
    part(T, rbox(0.11, 0.52, 0.24, 0.04, 2), M.plastic, { p: [sd * 1.52, 2.95, 2.82] });
    part(T, box(0.04, 0.03, 0.18), M.chrome, { p: [sd * 1.262, 2.42, 1.62], ghost: false, edges: false });
    part(T, box(0.04, 2.15, 0.5), M.paint, { p: [sd * 1.23, 2.65, 0.45] });
    // para-lamas dianteiros
    const arc = new THREE.CylinderGeometry(0.64, 0.64, 0.44, 30, 1, true, -0.35, Math.PI + 0.7).rotateZ(Math.PI / 2);
    part(T, arc, M.plastic, { p: [sd * 1.04, 0.53, 2.25] });
    // para-lamas traseiros e lameiros
    part(T, box(0.52, 0.04, 2.3), M.plastic, { p: [sd * 1.0, 1.16, -1.02] });
    part(T, box(0.5, 0.62, 0.02), M.rubber, { p: [sd * 1.0, 0.76, -2.36] });
  });

  // faróis
  [-1, 1].forEach((sd) => {
    part(T, box(0.64, 0.26, 0.06), M.plastic, { p: [sd * 0.9, 1.13, 3.06], edges: false });
    part(T, rbox(0.5, 0.15, 0.08, 0.03, 2), M.headlight, { p: [sd * 0.9, 1.13, 3.08], ghost: false, cast: false });
    part(T, box(0.5, 0.025, 0.03), M.drl, { p: [sd * 0.9, 1.25, 3.1], ghost: false, edges: false, cast: false });
    part(T, box(0.18, 0.08, 0.04), M.drl, { p: [sd * 0.95, 0.63, 3.1], ghost: false, edges: false, cast: false });
    anchor(sd < 0 ? 'headR' : 'headL', T, sd * 0.9, 1.13, 3.14);
  });

  // tanque de combustível (lado visível) e caixa de pós-tratamento/baterias (lado oposto)
  const tankGeo = cylZ(0.33, 0.33, 1.25, 36);
  part(T, tankGeo, M.alu, { p: [-0.98, 0.78, 0.95] });
  [0.5, 1.4].forEach((z) => part(T, cylZ(0.34, 0.34, 0.05, 36), M.chassis, { p: [-0.98, 0.78, z], ghost: false }));
  part(T, box(0.5, 0.56, 1.1), M.paintDark, { p: [0.98, 0.8, 0.95] });

  /* ----- detalhes de acabamento (realismo) ----- */
  const deco = { ghost: false, edges: false, cast: false };
  [-1, 1].forEach((sd) => {
    const x = sd * 1.253;
    // vincos da porta e do painel do leito
    part(T, box(0.012, 1.95, 0.018), M.seam, { ...deco, p: [x, 2.42, 2.76] });
    part(T, box(0.012, 1.95, 0.018), M.seam, { ...deco, p: [x, 2.42, 1.74] });
    part(T, box(0.012, 0.018, 1.02), M.seam, { ...deco, p: [x, 2.58, 2.25] });
    part(T, box(0.012, 0.018, 0.95), M.seam, { ...deco, p: [x, 1.62, 1.2] });
    part(T, box(0.012, 0.55, 0.018), M.seam, { ...deco, p: [x, 1.9, 0.75] });
    // espelho cromado na face traseira do retrovisor e lanterna de canto
    part(T, box(0.02, 0.46, 0.2), M.chrome, { ...deco, p: [sd * 1.52, 2.95, 2.69] });
    part(T, box(0.03, 0.12, 0.14), M.amber, { ...deco, p: [sd * 1.255, 1.3, 2.86] });
    // aro cromado dos faróis e farol de neblina
    part(T, box(0.66, 0.025, 0.07), M.chrome, { ...deco, p: [sd * 0.9, 1.27, 3.07] });
    part(T, box(0.66, 0.025, 0.07), M.chrome, { ...deco, p: [sd * 0.9, 0.99, 3.07] });
    part(T, new THREE.CircleGeometry(0.06, 20), M.fog, { ...deco, p: [sd * 0.72, 0.6, 3.095] });
    // buzinas a ar no teto
    part(T, cylZ(0.035, 0.05, 0.42, 12), M.chrome, { ...deco, p: [sd * 0.3, 4.16, 1.4], cast: true });
  });
  // palhetas, placa e entradas de ar do para-choque
  [-0.48, 0.42].forEach((x) => part(T, box(0.9, 0.022, 0.03), M.plastic, { ...deco, p: [x, 2.55, 3.02], r: [0, 0, x < 0 ? 0.12 : -0.08] }));
  part(T, box(0.52, 0.13, 0.015), M.plate, { ...deco, p: [0, 0.72, 3.095] });
  [-0.45, 0, 0.45].forEach((x) => part(T, box(0.32, 0.07, 0.02), M.seam, { ...deco, p: [x, 0.55, 3.09] }));
  part(T, box(2.2, 0.03, 0.03), M.chrome, { ...deco, p: [0, 2.42, 2.99] });

  // sombra de contato (oclusão suave sob o veículo, acompanha a suspensão de cada corpo)
  {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    const g = c.getContext('2d');
    const img = g.createImageData(64, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 64; x++) {
        const u = Math.abs(x / 63 - 0.5) * 2, v = Math.abs(y / 255 - 0.5) * 2;
        const d = Math.max(u ** 2.2, v ** 8);
        const a = Math.max(0, 1 - d) ** 1.6;
        img.data.set([0, 0, 0, Math.round(a * 255)], (y * 64 + x) * 4);
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.85, toneMapped: false });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 17.8).rotateX(-Math.PI / 2), mat);
    shadow.position.set(0, 0.035, -5.2);
    shadow.renderOrder = -1;
    root.add(shadow);
  }

  /* ===== Componentes internos do cavalo ===== */
  internal(T, box(0.8, 0.72, 1.3), 'engine', { p: [0, 1.3, 2.0], label: 'MOTOR · DIESEL 6 CILINDROS EM LINHA · 13 L' });
  for (let i = 0; i < 6; i++) internal(T, new THREE.CylinderGeometry(0.075, 0.075, 0.22, 16), 'engine', { p: [0, 1.75, 1.45 + i * 0.22], label: `CILINDRO ${i + 1}` });
  internal(T, box(0.42, 0.1, 1.32), 'engine', { p: [0, 1.9, 2.0], label: 'TAMPA DE VÁLVULAS' });
  internal(T, box(0.6, 0.18, 1.0), 'engine', { p: [0, 0.87, 2.0], label: 'CÁRTER · SENSOR DE NÍVEL' });
  internal(T, new THREE.TorusGeometry(0.13, 0.055, 10, 26), 'engine', { p: [0.52, 1.45, 1.55], r: [0, Math.PI / 2, 0], label: 'TURBOCOMPRESSOR' });
  const turbo = new THREE.Group();
  turbo.position.set(0.52, 1.45, 1.55);
  T.add(turbo);
  for (let i = 0; i < 6; i++) {
    const b = internal(turbo, box(0.02, 0.1, 0.012), 'engine', { edges: false });
    b.rotation.x = (i / 6) * Math.PI * 2;
    b.position.set(0, Math.sin(b.rotation.x) * 0.05, Math.cos(b.rotation.x) * 0.05);
  }
  spinners.push({ obj: turbo, axis: 'x', rate: 2.2 });

  internal(T, box(1.45, 1.05, 0.07), 'structure', { p: [0, 1.85, 2.82], label: 'RADIADOR · TEMPERATURA DO ARREFECIMENTO' });
  {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const y = 1.35 + i * (1.0 / 12); pts.push(V(-0.7, y, 2.86), V(0.7, y, 2.86)); }
    const fins = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), edgeMaterial(0.4));
    fins.layers.set(XRAY_LAYER);
    T.add(fins);
  }
  const fan = new THREE.Group();
  fan.position.set(0, 1.78, 2.7);
  T.add(fan);
  for (let i = 0; i < 7; i++) {
    const piv = new THREE.Group();
    piv.rotation.z = (i / 7) * Math.PI * 2;
    fan.add(piv);
    internal(piv, box(0.09, 0.34, 0.015), 'engine', { p: [0, 0.2, 0], r: [0, 0.35, 0], edges: false });
  }
  internal(fan, new THREE.CylinderGeometry(0.06, 0.06, 0.06, 14).rotateX(Math.PI / 2), 'engine', { edges: false });
  spinners.push({ obj: fan, axis: 'z', rate: 0.45 });

  internal(T, cylZ(0.25, 0.32, 0.32), 'drivetrain', { p: [0, 1.15, 1.2], label: 'CAIXA DA EMBREAGEM' });
  internal(T, cylZ(0.17, 0.24, 0.95), 'drivetrain', { p: [0, 1.08, 0.58], label: 'TRANSMISSÃO AUTOMATIZADA · 12 MARCHAS' });

  // cardã (gira sobre o próprio eixo)
  function shaft(a, b, r = 0.05) {
    const g = new THREE.Group();
    T.add(g); // orientação definida após a montagem (ver "pivôs dos cardãs")
    const len = a.distanceTo(b);
    const s = new THREE.Group();
    g.add(s);
    internal(s, cylZ(r, r, len, 12), 'drivetrain', { p: [0, 0, len / 2], label: 'EIXO CARDÃ' });
    internal(s, box(0.16, 0.03, 0.03), 'drivetrain', { p: [0, 0, 0.06], edges: false });
    internal(s, box(0.16, 0.03, 0.03), 'drivetrain', { p: [0, 0, len - 0.06], edges: false });
    spinners.push({ obj: s, axis: 'z', rate: 4.1 });
    return { g, a, b };
  }
  const shafts = [shaft(V(0, 1.0, 0.1), V(0, 0.55, -0.32)), shaft(V(0, 0.55, -0.4), V(0, 0.55, -1.66))];

  // tanque de combustível — nível e sonda
  const fuel = fuelMaterial();
  internal(T, cylZ(0.31, 0.31, 1.2, 36), 'fuel', { p: [-0.98, 0.78, 0.95], material: fuel, label: 'TANQUE DE COMBUSTÍVEL · 600 L' });
  internal(T, new THREE.CylinderGeometry(0.012, 0.012, 0.62, 8), 'tele', { p: [-0.98, 0.78, 1.25], label: 'SONDA DE NÍVEL DE COMBUSTÍVEL' });

  internal(T, box(0.44, 0.46, 0.95), 'engine', { p: [0.98, 0.8, 0.95], label: 'PÓS-TRATAMENTO DO ESCAPE · SCR' });
  {
    const curve = new THREE.CatmullRomCurve3([V(0.52, 1.38, 1.5), V(0.72, 1.05, 1.45), V(0.95, 0.95, 1.38)]);
    internal(T, new THREE.TubeGeometry(curve, 24, 0.05, 10), 'engine', { edges: false, label: 'LINHA DE ESCAPE' });
  }
  [-2.05, -2.45].forEach((z) => internal(T, cylX(0.14, 0.14, 0.95, 18), 'structure', { p: [0, 0.74, z], label: 'RESERVATÓRIO DE AR DO FREIO' }));
  [2.6, 1.3, 0.2, -1.0, -2.55].forEach((z) => internal(T, box(0.9, 0.16, 0.09), 'structure', { p: [0, 0.93, z], label: 'TRAVESSA DO CHASSI' }));

  // interior da cabine
  [-0.6, 0.6].forEach((x) => {
    internal(T, box(0.5, 0.12, 0.5), 'interior', { p: [x, 1.86, 2.1], label: 'BANCO' });
    internal(T, box(0.5, 0.75, 0.1), 'interior', { p: [x, 2.28, 1.82], r: [-0.12, 0, 0], label: 'BANCO' });
  });
  internal(T, new THREE.TorusGeometry(0.21, 0.022, 8, 28), 'interior', { p: [0.6, 2.55, 2.5], r: [-1.05, 0, 0], label: 'DIREÇÃO' });
  internal(T, box(2.2, 0.3, 0.32), 'interior', { p: [0, 2.32, 2.72], label: 'PAINEL' });
  internal(T, box(2.2, 0.1, 0.75), 'interior', { p: [0, 1.85, 1.08], label: 'CAMA DA CABINE' });

  // telemática
  internal(T, box(0.3, 0.07, 0.2), 'tele', { p: [0, 2.52, 2.7], label: 'TELEMETRIA TRUSS INTELLIGENCE · CAN / GNSS / 4G' });
  internal(T, new THREE.CylinderGeometry(0.02, 0.025, 0.28, 8), 'tele', { p: [0, 4.22, 1.0], label: 'ANTENA GNSS / LTE' });
  anchor('ecu', T, 0, 2.52, 2.7);
  anchor('antenna', T, 0, 4.3, 1.0);
  anchor('engine', T, 0, 1.55, 2.0);
  anchor('gearbox', T, 0, 1.08, 0.58);
  anchor('fuel', T, -1.3, 0.78, 0.95);
  anchor('cabTop', T, -1.25, 3.62, 2.75);
  anchor('mirror', T, -1.58, 3.2, 2.82);
  anchor('bumper', T, -1.25, 0.6, 3.05);
  anchor('scr', T, 1.2, 0.8, 0.95);

  // anéis de sinal da antena
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const mat = glowMeshMaterial(0x8be6f2, 0.4);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 64), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 4.36, 1.0);
    ring.layers.set(XRAY_LAYER);
    T.add(ring);
    rings.push(ring);
  }

  // câmeras de videotelemetria e seus cones de visão
  const camGroups = [];
  function camera(x, y, z, yaw, len, hx, hy, label, { pitch = 0, body = true, view = true } = {}) {
    if (body) internal(T, box(0.1, 0.07, 0.12), 'camera', { p: [x, y, z], label });
    if (!view) return; // só o corpo da câmera, sem o campo de visão desenhado
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(pitch, yaw, 0, 'YXZ');
    T.add(g);
    const ex = len * hx, ey = len * hy;
    const c = [V(-ex, -ey, len), V(ex, -ey, len), V(ex, ey, len), V(-ex, ey, len)];
    const o = V(0, 0, 0);
    const linePts = [o, c[0], o, c[1], o, c[2], o, c[3], c[0], c[1], c[1], c[2], c[2], c[3], c[3], c[0]];
    const lineMat = glowLineMaterial(0xbff4ff, 0.5);
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(linePts), lineMat);
    lines.layers.set(XRAY_LAYER);
    g.add(lines);
    const coneGeo = new THREE.BufferGeometry().setFromPoints([o, c[0], c[1], o, c[1], c[2], o, c[2], c[3], o, c[3], c[0]]);
    const coneMat = glowMeshMaterial(0x9fe8ff, 0.035);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.layers.set(XRAY_LAYER);
    g.add(cone);
    camGroups.push({ lineMat, coneMat });
  }
  camera(0, 3.32, 2.88, 0, 11, 0.55, 0.3, 'CÂMERA FRONTAL COM IA · ADAS', { view: false });
  camera(-1.52, 2.66, 2.84, Math.PI - 0.35, 7, 0.45, 0.32, 'CÂMERA LATERAL · PONTO CEGO');
  camera(1.52, 2.66, 2.84, Math.PI + 0.35, 7, 0.45, 0.32, 'CÂMERA LATERAL · PONTO CEGO');
  // dashcam interna: logo acima do retrovisor interno, no alto do para-brisa, apontada para o motorista
  {
    const at = V(0.05, 3.22, 2.74);
    const head = V(0.6, 2.75, 1.95); // cabeça do motorista (banco do lado do volante)
    const d = head.clone().sub(at);
    const yaw = Math.atan2(d.x, d.z);
    const pitch = Math.atan2(-d.y, Math.hypot(d.x, d.z));
    internal(T, box(0.3, 0.07, 0.035), 'interior', { p: [0.05, 3.03, 2.8], label: 'RETROVISOR INTERNO' });
    internal(T, box(0.03, 0.09, 0.03), 'interior', { p: [0.05, 3.1, 2.82] });
    const dc = new THREE.Group();
    dc.position.copy(at);
    dc.rotation.set(pitch, yaw, 0, 'YXZ');
    T.add(dc);
    const label = 'DASHCAM COM IA · MONITORAMENTO DO MOTORISTA';
    // um pouco maior que o real, como numa ilustração técnica, para ser lida no enquadramento do capítulo
    internal(dc, box(0.34, 0.18, 0.13), 'dashcam', { label });
    internal(dc, new THREE.CylinderGeometry(0.05, 0.058, 0.07, 24).rotateX(Math.PI / 2), 'dashcam', { p: [0.06, 0, 0.095], label });
    internal(dc, box(0.1, 0.06, 0.08), 'dashcam', { p: [0, 0.12, -0.03], label }); // suporte colado ao vidro
    camera(at.x, at.y, at.z, yaw, 1.5, 0.6, 0.45, label, { pitch, body: false });
  }
  anchor('cam', T, 0, 3.34, 2.92);

  // barramento CAN
  const bus = busMaterial();
  [
    [V(0, 2.5, 2.68), V(0.3, 2.15, 2.6), V(0.32, 1.95, 2.2), V(0.3, 1.3, 1.1), V(0.4, 1.12, 0.3), V(0.45, 1.12, -0.6), V(0.2, 1.3, -0.4), V(0, 1.45, 0.2)],
    [V(0.3, 1.3, 1.1), V(-0.2, 1.1, 1.0), V(-0.7, 1.12, 0.95), V(-0.98, 1.1, 1.0)],
    [V(0.45, 1.12, -0.6), V(0.45, 0.9, -1.2), V(0.2, 0.62, -1.7)],
  ].forEach((pts) => internal(T, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.016, 6), 'tele', { material: bus, label: 'REDE CAN · J1939' }));

  /* ===== Carreta ===== */
  const R = trailer;
  part(R, box(2.55, 2.85, 13.6), M.curtain, { p: [0, 2.6, -6.6], thr: 20 });
  part(R, box(2.57, 2.86, 0.05), M.paint, { p: [0, 2.6, 0.22] });
  part(R, box(2.6, 0.1, 13.64), M.alu, { p: [0, 4.04, -6.6] });
  part(R, box(2.6, 0.24, 13.64), M.alu, { p: [0, 1.16, -6.6] });
  [0.18, -13.38].forEach((z) => [-1, 1].forEach((sd) => part(R, box(0.08, 2.86, 0.08), M.alu, { p: [sd * 1.28, 2.6, z], ghost: false })));
  [-1, 1].forEach((sd) => {
    part(R, box(0.6, 0.6, 0.02), M.rubber, { p: [sd * 1.02, 0.72, -13.05] });
    part(R, box(0.04, 0.07, 6.2), M.alu, { p: [sd * 1.18, 0.62, -5.3] });
    part(R, box(0.04, 0.07, 6.2), M.alu, { p: [sd * 1.18, 0.88, -5.3] });
    part(R, box(0.12, 0.92, 0.12), M.chassis, { p: [sd * 0.75, 0.6, -2.2] });
    part(R, box(0.25, 0.04, 0.25), M.chassis, { p: [sd * 0.75, 0.16, -2.2], ghost: false });
    part(R, box(0.12, 0.34, 13.1), M.chassis, { p: [sd * 0.5, 0.88, -6.85] });
    part(R, box(0.38, 0.14, 0.04), M.red, { p: [sd * 0.95, 0.88, -13.43], ghost: false, edges: false, cast: false });
  });
  part(R, box(2.5, 2.74, 0.05), M.alu, { p: [0, 2.6, -13.42] });
  part(R, box(0.02, 2.7, 0.06), M.chassis, { p: [0, 2.6, -13.45], ghost: false });
  [-0.85, -0.35, 0.35, 0.85].forEach((x) => part(R, new THREE.CylinderGeometry(0.02, 0.02, 2.6, 8), M.chrome, { p: [x, 2.6, -13.47], ghost: false, edges: false }));
  part(R, box(2.3, 0.12, 0.12), M.chassis, { p: [0, 0.6, -13.3] });

  // fivelas da lona e lanternas laterais (instanciadas)
  {
    const buckles = new THREE.InstancedMesh(box(0.03, 0.2, 0.05), M.chassis, 52);
    const lamps = new THREE.InstancedMesh(box(0.03, 0.06, 0.12), M.amber, 16);
    const m4 = new THREE.Matrix4();
    let bi = 0, li = 0;
    [-1, 1].forEach((sd) => {
      for (let i = 0; i < 26; i++) buckles.setMatrixAt(bi++, m4.makeTranslation(sd * 1.288, 1.4, 0.0 - i * 0.52));
      for (let i = 0; i < 8; i++) lamps.setMatrixAt(li++, m4.makeTranslation(sd * 1.305, 1.13, -0.8 - i * 1.65));
    });
    buckles.castShadow = true;
    R.add(buckles, lamps);
  }

  // marca na lona (lado visível, -X)
  {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.5), M.decal);
    decal.position.set(-1.282, 2.75, -4.6);
    decal.rotation.y = -Math.PI / 2;
    R.add(decal);
  }

  // internos da carreta: carga paletizada com etiquetas rastreáveis
  internal(R, box(2.4, 0.05, 13.4), 'structure', { p: [0, 1.32, -6.6], label: 'ASSOALHO DA CARRETA' });
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let pallet = 1;
  for (let row = 0; row < 10; row++) {
    const z = -0.75 - row * 1.27;
    [-0.6, 0.6].forEach((x) => {
      const levels = rnd() > 0.35 ? 2 : 1;
      for (let l = 0; l < levels; l++) {
        const id = String(pallet++).padStart(3, '0');
        internal(R, box(1.1, 1.18, 1.12), 'cargo', { p: [x, 1.94 + l * 1.24, z], label: `CARGA · PALETE ${id} · ETIQUETA RFID` });
        internal(R, new THREE.SphereGeometry(0.035, 8, 6), 'tele', { p: [x - 0.56, 1.94 + l * 1.24, z], edges: false });
      }
    });
  }
  internal(R, cylX(0.14, 0.14, 0.9, 18), 'structure', { p: [0, 0.82, -8.4], label: 'RESERVATÓRIO DE AR DA CARRETA' });
  internal(R, box(0.32, 0.18, 0.26), 'brakes', { p: [0.3, 0.9, -10.4], label: 'MÓDULO EBS · FREIOS DA CARRETA' });
  internal(R, new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10), 'structure', { p: [0, 1.08, -0.9], label: 'PINO-REI' });
  internal(R, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 1.5, 0.15), V(0.4, 1.0, -0.6), V(0.5, 1.0, -6), V(0.4, 0.95, -10.3)]), 80, 0.016, 6), 'tele', { material: bus, label: 'LINHA EBS DA CARRETA' });
  anchor('trailerTop', R, -1.28, 4.05, -0.4);
  anchor('trailerMid', R, -1.28, 1.2, -7.2);
  anchor('trailerRear', R, -1.28, 4.05, -13.4);
  anchor('cargo', R, -1.28, 2.6, -5.0);

  /* ===== Simulação de movimento ===== */
  const susp = {
    tractor: { y: 0, vy: 0, p: 0, vp: 0, r: 0, vr: 0 },
    trailer: { p: 0, vp: 0, r: 0, vr: 0 },
  };
  const JOINT = 47; // juntas de dilatação do pavimento a cada 47 m
  const roadHeight = (s) =>
    0.006 * Math.sin(s * 1.7) + 0.004 * Math.sin(s * 3.1 + 1.3) + 0.003 * Math.sin(s * 7.3) +
    0.02 * Math.exp(-((((s % JOINT) + JOINT) % JOINT) ** 2) / 0.03);
  const lastJoint = axles.map(() => 0);

  // pivôs dos cardãs ajustados após o modelo existir (lookAt em coordenadas locais)
  shafts.forEach(({ g, a, b }) => {
    g.position.copy(a);
    const dir = b.clone().sub(a).normalize();
    g.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
  });

  let rpmPhase = 0;
  /**
   * @param {number} dt
   * @param {number} t
   * @param {number} D distância percorrida (m)
   * @param {number} speed m/s
   * @param {{rpm:number, fuelLevel:number, accel:number, onBump?:Function}} s
   */
  function update(dt, t, D, speed, s) {
    const step = Math.min(dt, 1 / 30);
    // rodas
    wheels.forEach((w) => { w.group.rotation.x = D / w.r; });
    M.rimBlur.value = (speed / 0.53) * (1 / 60) * 0.85;

    // eixos acompanham o pavimento; juntas disparam o "tum-tum" do áudio
    const h = axles.map((a, i) => {
      const sPos = -(D + a.z); // o eixo dianteiro encontra cada junta primeiro
      const hh = roadHeight(sPos);
      a.group.position.y = a.r + hh * 0.8;
      const j = Math.floor(sPos / JOINT);
      if (j !== lastJoint[i]) { lastJoint[i] = j; s.onBump?.(a.name, i); }
      return hh;
    });

    // cavalo: mola-amortecedor em altura, arfagem e rolagem
    const tr = susp.tractor;
    const tgtY = (h[0] + (h[1] + h[2]) / 2) / 2;
    const tgtP = -Math.atan2(h[0] - (h[1] + h[2]) / 2, 2.6) - s.accel * 0.004;
    const tgtR = Math.sin(t * 0.7) * 0.0025 + Math.sin(t * 1.9) * 0.0012;
    tr.vy += ((tgtY - tr.y) * 160 - tr.vy * 11) * step; tr.y += tr.vy * step;
    tr.vp += ((tgtP - tr.p) * 120 - tr.vp * 9) * step; tr.p += tr.vp * step;
    tr.vr += ((tgtR - tr.r) * 60 - tr.vr * 6) * step; tr.r += tr.vr * step;
    // vibração do motor (baixa amplitude, frequência ligada à rotação)
    rpmPhase += step * (s.rpm / 60) * 3;
    const vib = Math.sin(rpmPhase * Math.PI * 2) * 0.0009 + Math.sin(t * 23.0) * 0.0005;
    tractorPivot.position.y = tr.y + vib;
    tractorPivot.rotation.x = tr.p;
    tractorPivot.rotation.z = tr.r;

    // carreta: arfagem em torno do pino-rei, rolagem própria levemente atrasada
    const rt = susp.trailer;
    const kingY = tr.y - tr.p * 1.8;
    const rearH = (h[3] + h[4] + h[5]) / 3;
    const tgtTP = -Math.atan2(kingY - rearH, 10.1) * 0.6;
    rt.vp += ((tgtTP - rt.p) * 90 - rt.vp * 8) * step; rt.p += rt.vp * step;
    rt.vr += ((tgtR * 1.3 - rt.r) * 40 - rt.vr * 5) * step; rt.r += rt.vr * step;
    trailerPivot.position.y = 1.25 + kingY;
    trailerPivot.rotation.x = rt.p;
    trailerPivot.rotation.z = rt.r;

    // peças rotativas
    const wheelAngle = D / 0.53;
    spinners.forEach((sp) => {
      if (sp.rate === 4.1) sp.obj.rotation.z = wheelAngle * 4.1;
      else sp.obj.rotation[sp.axis] += step * (s.rpm / 60) * Math.PI * 2 * sp.rate;
    });

    // combustível: nível + balanço com a aceleração e a arfagem
    fuel.uniforms.uLevel.value = -0.31 + 0.62 * s.fuelLevel;
    fuel.uniforms.uTilt.value = THREE.MathUtils.clamp(-s.accel * 0.05 - tr.p * 6, -0.12, 0.12);

    // anéis de sinal
    rings.forEach((ring, i) => {
      const k = (t * 0.45 + i / 3) % 1;
      const sc = 0.2 + k * 2.4;
      ring.scale.set(sc, sc, sc);
      ring.material.opacity = (1 - k) * 0.55;
    });
  }

  function setCameraFocus(v) {
    camGroups.forEach(({ lineMat, coneMat }) => {
      lineMat.opacity = 0.28 + v * 0.6;
      coneMat.opacity = 0.02 + v * 0.07;
    });
  }

  /** Aplica um mapa de ambiente próprio às peças visíveis (não afeta o cenário). */
  function setEnvironment(tex) {
    root.traverse((o) => {
      if (!o.isMesh || !o.layers.isEnabled(0)) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach((m) => { if (m.isMeshStandardMaterial) { m.envMap = tex; m.needsUpdate = true; } });
    });
  }

  return {
    root, tractor, trailer, tractorPivot, trailerPivot, anchors, internals: B.internals, update, setCameraFocus, setEnvironment, materials: M,
  };
}
