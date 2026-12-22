// Cena 1 — a unidade de telemetria (GNSS, rede CAN, 4G) flutuando sobre uma malha técnica;
// Cena 2 — o sinal desce em fibras de luz até o nó central, a Sala de Situação.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { NOISE } from '../cinema/glsl.js';
import { backdrop, canvasTexture, drawEmblem, ease, easeInOut, easeOut, lerp, panelEnv, sceneColor, seeded, span } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- placa de circuito ---------- */
function boardTextures() {
  const rnd = seeded(29);
  const traces = [];
  for (let i = 0; i < 150; i++) {
    let x = Math.round(rnd() * 64) * 16, y = Math.round(rnd() * 40) * 16;
    const pts = [[x, y]];
    const dir = rnd() < 0.5 ? 1 : -1;
    for (let k = 0; k < 3; k++) {
      const l = 32 + rnd() * 150;
      if (k % 2) { x += l * 0.4 * dir; y += l * 0.4; } else if (rnd() < 0.6) x += l * dir; else y += l * dir;
      pts.push([x, y]);
    }
    traces.push(pts);
  }
  const paint = (bg, line, pad) => (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.lineWidth = 3; g.strokeStyle = line; g.fillStyle = pad; g.lineJoin = 'round';
    traces.forEach((p) => {
      g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      [p[0], p[p.length - 1]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); });
    });
  };
  return {
    map: canvasTexture(1024, 640, paint('#0a1a2c', '#2a4d6e', '#d8b06a')),
    metal: canvasTexture(1024, 640, paint('#000', '#666', '#fff'), { srgb: false }),
  };
}

const label = (w, h, lines, { bg = '#15181c', fg = '#aeb6bf', size = 30 } = {}) => canvasTexture(w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = `600 ${size}px "JetBrains Mono", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.35));
});

export function buildDevice() {
  const root = new THREE.Group();
  const M = {
    shell: new THREE.MeshPhysicalMaterial({ color: 0x5f7596, metalness: 0.92, roughness: 0.34, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x14181e, metalness: 0.5, roughness: 0.55 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd9a760, metalness: 1, roughness: 0.28 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xcfd6de, metalness: 1, roughness: 0.24 }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0xc9b08a, metalness: 0.05, roughness: 0.6 }),
    chip: new THREE.MeshStandardMaterial({ color: 0x0c0e11, metalness: 0.2, roughness: 0.42 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 2.6, 3.6) }),
  };
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };
  const W = 5.2, D = 3.3;

  /* base: bandeja com abas de fixação */
  const base = new THREE.Group();
  root.add(base);
  add(base, new RoundedBoxGeometry(W, 0.16, D, 4, 0.07), M.shell, 0, -0.42, 0);
  [[0, D / 2 - 0.07, W, 0.14], [0, -D / 2 + 0.07, W, 0.14], [W / 2 - 0.07, 0, 0.14, D], [-W / 2 + 0.07, 0, 0.14, D]].forEach(([x, z, w, d]) => add(base, new RoundedBoxGeometry(w, 0.6, d, 3, 0.05), M.shell, x, -0.16, z));
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
    add(base, new RoundedBoxGeometry(0.75, 0.12, 0.7, 3, 0.05), M.shell, sx * (W / 2 + 0.24), -0.44, sz * 1.05);
    add(base, new THREE.TorusGeometry(0.17, 0.05, 12, 28), M.gold, sx * (W / 2 + 0.36), -0.38, sz * 1.05, Math.PI / 2);
  }));
  // conectores circulares (rede CAN, alimentação, câmeras)
  [-1.6, -0.55, 0.5].forEach((x, i) => {
    const c = new THREE.Group();
    c.position.set(x, -0.14, D / 2);
    base.add(c);
    add(c, new THREE.CylinderGeometry(0.27, 0.27, 0.34, 32, 1, true), M.steel, 0, 0, 0.16, Math.PI / 2);
    add(c, new THREE.TorusGeometry(0.27, 0.045, 12, 36), M.gold, 0, 0, 0.33);
    add(c, new THREE.CylinderGeometry(0.23, 0.23, 0.2, 32), M.dark, 0, 0, 0.1, Math.PI / 2);
    for (let k = 0; k < 4 + i; k++) { const a = (k / (4 + i)) * Math.PI * 2; add(c, new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), M.gold, Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.2, Math.PI / 2); }
  });
  add(base, new RoundedBoxGeometry(1.1, 0.36, 0.3, 3, 0.05), M.dark, 1.75, -0.14, D / 2 + 0.06);
  for (let k = 0; k < 10; k++) add(base, new THREE.BoxGeometry(0.045, 0.045, 0.3), M.gold, 1.32 + (k % 5) * 0.21, -0.07 - Math.floor(k / 5) * 0.14, D / 2 + 0.1);

  /* placa */
  const board = new THREE.Group();
  root.add(board);
  const tx = boardTextures();
  const pcb = new THREE.MeshPhysicalMaterial({ map: tx.map, metalnessMap: tx.metal, metalness: 1, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const slab = add(board, new THREE.PlaneGeometry(W - 0.36, D - 0.36), pcb, 0, 0.031, 0, -Math.PI / 2);
  slab.name = 'pcb';
  add(board, new THREE.BoxGeometry(W - 0.36, 0.06, D - 0.36), M.dark);
  const chipTop = (w, d, h, tex, x, z, mat = M.chip) => {
    add(board, new RoundedBoxGeometry(w, h, d, 2, 0.02), mat, x, 0.03 + h / 2, z);
    add(board, new THREE.PlaneGeometry(w * 0.94, d * 0.94), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: mat === M.steel ? 0.9 : 0.2 }), x, 0.035 + h, z, -Math.PI / 2);
  };
  // GNSS: antena cerâmica
  add(board, new RoundedBoxGeometry(1.05, 0.2, 1.05, 3, 0.03), M.ceramic, -1.65, 0.13, -0.65);
  add(board, new THREE.PlaneGeometry(0.8, 0.8), M.steel, -1.65, 0.235, -0.65, -Math.PI / 2);
  add(board, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), M.gold, -1.58, 0.25, -0.58);
  // processador, rede CAN, modem
  chipTop(0.95, 0.95, 0.12, label(256, 256, ['TRUSS', 'T-CORE'], { size: 38 }), 0.05, 0.05);
  for (let i = 0; i < 44; i++) { const s = Math.floor(i / 11), k = -0.42 + (i % 11) * 0.084; const [x, z] = [[k, 0.53], [k, -0.53], [0.53, k], [-0.53, k]][s]; add(board, new THREE.BoxGeometry(s < 2 ? 0.035 : 0.12, 0.02, s < 2 ? 0.12 : 0.035), M.steel, 0.05 + x, 0.05, 0.05 + z); }
  [-1.95, -1.45, -0.95].forEach((x) => chipTop(0.34, 0.5, 0.1, label(128, 192, ['CAN'], { size: 40 }), x, 0.72));
  chipTop(1.3, 1.05, 0.2, label(420, 340, ['LTE · 4G', 'BR'], { bg: '#c4ccd4', fg: '#39434e', size: 46 }), 1.6, -0.6, M.steel);
  add(board, new RoundedBoxGeometry(0.62, 0.06, 0.4, 2, 0.02), M.steel, 1.35, 0.08, 0.62);
  const rnd = seeded(11);
  const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.07, 0.055), M.ceramic, 70);
  const mm = new THREE.Matrix4();
  for (let i = 0; i < 70; i++) {
    const x = (rnd() - 0.5) * 4.4, z = (rnd() - 0.5) * 2.6;
    mm.makeRotationY(rnd() < 0.5 ? 0 : Math.PI / 2).setPosition(x, 0.06, z);
    caps.setMatrixAt(i, mm);
  }
  board.add(caps);
  [[0.95, 0.75], [2.1, 0.45], [2.1, 0.8], [-0.75, -1.1], [-0.4, -1.1]].forEach(([x, z]) => { add(board, new THREE.CylinderGeometry(0.13, 0.13, 0.26, 24), M.steel, x, 0.16, z); add(board, new THREE.CylinderGeometry(0.115, 0.115, 0.005, 24), M.chip, x, 0.292, z); });
  add(board, new THREE.BoxGeometry(0.08, 0.05, 0.05), M.led, 0.72, 0.07, 1.2);

  /* tampa com aletas e emblema */
  const lid = new THREE.Group();
  root.add(lid);
  add(lid, new RoundedBoxGeometry(W, 0.2, D, 4, 0.08), M.shell, 0, 0.1, 0);
  const finGeo = new RoundedBoxGeometry(1.7, 0.17, 0.06, 2, 0.02);
  for (let i = 0; i < 17; i++) add(lid, finGeo, M.shell, -1.42, 0.27, -1.28 + i * 0.16);
  const plateTex = canvasTexture(1024, 768, (g, w, h, t) => {
    g.fillStyle = '#23272d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 3; g.strokeRect(26, 26, w - 52, h - 52);
    g.fillStyle = '#cfd6de'; g.font = '500 34px "JetBrains Mono", monospace';
    g.fillText('UNIDADE DE TELEMETRIA', 80, 600); g.fillStyle = '#7f8b98'; g.font = '400 28px "JetBrains Mono", monospace'; g.fillText('GNSS · CAN · 4G', 80, 650);
    drawEmblem(g, 190, 190, 640, '#dfe6ee', t);
  });
  add(lid, new RoundedBoxGeometry(2.35, 0.05, 1.8, 3, 0.03), M.dark, 1.05, 0.215, 0);
  add(lid, new THREE.PlaneGeometry(2.25, 1.69), new THREE.MeshPhysicalMaterial({ map: plateTex, metalness: 0.35, roughness: 0.38, clearcoat: 0.5 }), 1.05, 0.243, 0, -Math.PI / 2);
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => { add(lid, new THREE.CylinderGeometry(0.11, 0.11, 0.06, 24), M.steel, sx * (W / 2 - 0.24), 0.22, sz * (D / 2 - 0.22)); add(lid, new THREE.CylinderGeometry(0.055, 0.055, 0.01, 6), M.dark, sx * (W / 2 - 0.24), 0.252, sz * (D / 2 - 0.22)); }));
  // antenas
  [-1.9, -0.95].forEach((x) => { add(base, new THREE.CylinderGeometry(0.12, 0.12, 0.26, 24), M.gold, x, -0.12, -D / 2 - 0.1, Math.PI / 2); add(base, new THREE.CapsuleGeometry(0.1, 1.5, 8, 20), M.dark, x, 0.72, -D / 2 - 0.27); });

  const anchors = {};
  Object.entries({ gnss: [-1.65, 0.24, -0.65], can: [-1.45, 0.14, 0.72], lte: [1.6, 0.24, -0.6] }).forEach(([k, p]) => { const o = new THREE.Object3D(); o.position.set(...p); board.add(o); anchors[k] = o; });
  /** 0 = fechada, 1 = vista explodida */
  const open = (k) => { lid.position.set(0.5 * k, 0.16 + 2.0 * k, -0.5 * k); lid.rotation.set(-0.32 * k, 0, 0.12 * k); board.position.y = -0.2 + 0.72 * k; base.position.y = -0.45 * k; };
  open(0);
  return { root, open, anchors, materials: M };
}

/* ---------- malha de linhas com cruzes ---------- */
function buildMesh() {
  const rnd = seeded(97);
  const pts = Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2 * 2.6, r = 3.4 + rnd() * 5.4;
    return V(Math.cos(a) * r * 1.35, (rnd() - 0.5) * 9, Math.sin(a) * r * 0.8);
  });
  const seg = [];
  pts.forEach((p, i) => {
    pts.map((q, j) => [p.distanceTo(q), j]).filter(([, j]) => j > i).sort((a, b) => a[0] - b[0]).slice(0, 2).forEach(([, j]) => seg.push(p, pts[j]));
  });
  const g = new THREE.Group();
  const line = new THREE.LineBasicMaterial({ color: 0xcfe0f5, transparent: true, opacity: 0.32, depthWrite: false });
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), line));
  const cross = new THREE.PointsMaterial({
    map: canvasTexture(64, 64, (c) => { c.fillStyle = '#fff'; c.fillRect(30, 6, 4, 52); c.fillRect(6, 30, 52, 4); }),
    size: 0.42, transparent: true, depthWrite: false, sizeAttenuation: true,
  });
  g.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(pts), cross));
  return { group: g, fade: (k) => { line.opacity = 0.32 * k; cross.opacity = k; g.visible = k > 0.01; } };
}

/* ---------- fibras: do equipamento ao nó ---------- */
function buildFibers(from, to) {
  const rnd = seeded(53);
  const group = new THREE.Group();
  const uTime = { value: 0 }, uK = { value: 0 };
  const COUNT = 22;
  for (let i = 0; i < COUNT; i++) {
    const a = (i / COUNT) * Math.PI * 2, r = 0.7 + rnd() * 1.9, tw = 0.8 + rnd() * 1.4;
    const pts = [from.clone()];
    [0.22, 0.5, 0.78].forEach((k) => {
      const w = Math.sin(k * Math.PI) * r;
      pts.push(from.clone().lerp(to, k).add(V(Math.cos(a + k * tw) * w * 1.5, 0, Math.sin(a + k * tw) * w)));
    });
    pts.push(to.clone().add(V(Math.cos(a) * 0.35, 0.25, 0)));
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.011 + rnd() * 0.012, 5);
    group.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTime, uK, uPh: { value: rnd() }, uSp: { value: 0.12 + rnd() * 0.2 } },
      vertexShader: 'varying float vS; void main() { vS = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime, uK, uPh, uSp; varying float vS;
        void main() {
          float head = smoothstep(uK * 1.15, uK * 1.15 - 0.12, vS);
          float p = fract(vS * 1.4 - uTime * uSp - uPh);
          float pulse = pow(smoothstep(0.55, 1.0, p), 3.0);
          float k = (0.32 + pulse * 5.0) * head * smoothstep(0.0, 0.06, vS);
          gl_FragColor = vec4(vec3(1.0, 0.95, 0.84) * k, 1.0);
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    })));
  }
  return { group, set: (t, k) => { uTime.value = t; uK.value = k; group.visible = k > 0.002; } };
}

/* ---------- nó central: placa branca com o emblema da Truss ---------- */
export function buildNode() {
  const g = new THREE.Group();
  const oct = (r, c) => { const s = new THREE.Shape(); [[r - c, r], [r, r - c], [r, -r + c], [r - c, -r], [-r + c, -r], [-r, -r + c], [-r, r - c], [-r + c, r]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  const ext = (r, c, d, b) => new THREE.ExtrudeGeometry(oct(r, c), { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4 });
  const plate = new THREE.Group();
  plate.rotation.z = Math.PI / 4;
  g.add(plate);
  plate.add(new THREE.Mesh(ext(1.36, 0.34, 0.16, 0.05), new THREE.MeshPhysicalMaterial({ color: 0xeceae4, roughness: 0.42, metalness: 0.08, clearcoat: 0.4 })));
  const inlay = new THREE.Mesh(ext(1.13, 0.24, 0.05, 0.02), new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.5, metalness: 0.4 }));
  inlay.position.z = 0.19;
  plate.add(inlay);
  const screw = new THREE.MeshStandardMaterial({ color: 0x8d9298, metalness: 1, roughness: 0.3 });
  [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([x, y]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 20), screw); m.rotation.x = Math.PI / 2; m.position.set(x * 1.23, y * 1.23, 0.22); plate.add(m); });
  // face: circuito fino + emblema (sem girar com a placa)
  const face = canvasTexture(1024, 1024, (c, w, h, t) => {
    c.translate(w / 2, h / 2);
    c.strokeStyle = 'rgba(236,234,228,.26)'; c.lineWidth = 4;
    for (let i = -5; i <= 5; i++) {
      const y = i * 62, half = 455 - Math.abs(y);
      if (Math.abs(i) < 3) { c.beginPath(); c.moveTo(-half, y); c.lineTo(-330, y); c.lineTo(-300, y + (i < 0 ? 26 : -26)); c.stroke(); c.beginPath(); c.moveTo(half, y); c.lineTo(330, y); c.lineTo(300, y + (i < 0 ? 26 : -26)); c.stroke(); } else { c.beginPath(); c.moveTo(-half + 20, y); c.lineTo(half - 20, y); c.stroke(); }
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    drawEmblem(c, 232, 440, 560, '#f3f1ec', t);
  });
  const f = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: face, transparent: true }));
  f.position.z = 0.27;
  g.add(f);
  return g;
}

export function createDeviceScene() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1.78, 0.1, 100);
  camera.position.set(0, 0, 14);
  const U = { uTime: { value: 0 }, uSky: { value: 0 }, uAspect: { value: 1.78 },
    uNavy: { value: sceneColor('#010a1a') }, uNavy2: { value: sceneColor('#0b1a33') }, uDusk: { value: sceneColor('#1d437c') }, uCloudA: { value: sceneColor('#6f7fa3') }, uCloudB: { value: sceneColor('#b4bfd6') } };
  scene.add(backdrop(`
    uniform float uTime, uSky, uAspect; uniform vec3 uNavy, uNavy2, uDusk, uCloudA, uCloudB; varying vec2 vUv;
    ${NOISE}
    void main() {
      vec2 p = vUv * vec2(uAspect, 1.0);
      float r = length((vUv - vec2(0.5, 0.52)) * vec2(uAspect, 1.0));
      vec3 night = mix(uNavy2, uNavy, smoothstep(0.0, 0.85, r));
      // anoitecer: a claridade sobe de baixo
      float rise = smoothstep(1.0 - uSky * 1.7, 1.35 - uSky * 1.7, 1.0 - vUv.y);
      vec3 col = mix(night, uDusk, rise * smoothstep(0.02, 0.5, uSky));
      vec2 q = p * 1.6 + vec2(uTime * 0.012, -uSky * 1.4);
      float n = fbm(q + 0.8 * fbm(q * 1.4 + 3.1));
      vec3 cloud = mix(uCloudA, uCloudB, smoothstep(0.28, 0.78, n));
      col = mix(col, cloud, smoothstep(0.42, 0.95, uSky + (1.0 - vUv.y) * 0.2 - 0.1));
      gl_FragColor = vec4(col, 1.0);
    }`, U));

  const device = buildDevice();
  scene.add(device.root);
  const mesh = buildMesh();
  scene.add(mesh.group);
  const HIGH = V(0, 2.75, 0), LOW = V(0, 0.4, 0);
  const fibers = buildFibers(HIGH, LOW);
  scene.add(fibers.group);
  const node = buildNode();
  scene.add(node);

  const key = new THREE.DirectionalLight(0xdfeaff, 3.2); key.position.set(4, 7, 6);
  const rim = new THREE.DirectionalLight(0x3f7dff, 4.0); rim.position.set(-7, 1, -5);
  const warm = new THREE.PointLight(0xffa866, 30, 20); warm.position.set(-5, 3, 5);
  scene.add(key, rim, warm);

  return {
    scene, camera, device, node,
    bake(renderer) {
      scene.environment = panelEnv(renderer, 0x05080f, [
        { size: [16, 7], color: 0xdbe8ff, k: 3.2, pos: [4, 13, 6] },
        { size: [5, 14], color: 0x4f86ff, k: 5, pos: [-14, 1, -3] },
        { size: [3, 10], color: 0xffffff, k: 3, pos: [13, 2, 6] },
        { size: [10, 2], color: 0xffb074, k: 3, pos: [-6, -8, 9] },
      ]);
    },
    /** u: posição na jornada (em telas) */
    update({ u, t, aspect, pointer, still }) {
      const portrait = aspect < 0.9;
      const s = portrait ? 0.52 : aspect < 1.4 ? 0.8 : 1;
      U.uTime.value = t; U.uAspect.value = aspect;
      const sky = span(u, 3.15, 4.35);
      U.uSky.value = sky;
      const intro = span(u, 0, 0.95), turn = span(u, 0.55, 3.2), out = easeInOut(span(u, 3.15, 4.05));
      const d = device.root;
      device.open(easeInOut(span(u, 0.35, 1.15)) * (1 - easeInOut(span(u, 3.0, 3.5))));
      const fl = still ? 0 : 1;
      d.position.set(lerp(lerp(1.5, -1.55, ease(intro)) * (portrait ? 0 : 1), 0, out), lerp(portrait ? 1.1 : lerp(0.85, -0.25, ease(intro)), HIGH.y - 0.1, out) + Math.sin(t * 0.7) * 0.06 * fl, 0);
      d.rotation.set(
        lerp(lerp(0.62, 0.82, ease(intro)), 0.22, out) + pointer.y * 0.08,
        lerp(lerp(-0.75, 0.05, ease(intro)) + turn * 0.85, 0.35, out) + pointer.x * 0.16,
        lerp(0.36, -0.06, ease(intro)) * (1 - out) + Math.sin(t * 0.5) * 0.015 * fl,
      );
      d.scale.setScalar(s * lerp(lerp(0.98, 1.12, ease(intro)), 0.24, out));
      d.visible = u < 5.6;
      mesh.group.rotation.set(u * 0.16 + pointer.y * 0.05, t * 0.012 * fl + u * 0.42 + pointer.x * 0.08, u * 0.05);
      mesh.group.position.y = u * 0.5;
      mesh.group.scale.setScalar(portrait ? 0.6 : 1);
      mesh.fade(ease(span(u, -0.4, 0.2)) * (1 - ease(span(u, 3.0, 3.8))));
      warm.intensity = 30 * (1 - sky); rim.intensity = 4 * (1 - out * 0.85); scene.environmentIntensity = 1 - out * 0.35;
      key.intensity = 3.2 + sky * 1.4;
      const arrive = easeOut(span(u, 3.75, 4.5));
      const drop = easeInOut(span(u, 5.15, 5.75));
      fibers.set(t, ease(span(u, 3.7, 4.5)) * (1 - drop));
      fibers.group.position.y = drop * 5;
      d.position.y += drop * 4;
      node.visible = u > 3.7;
      node.position.set(0, lerp(-6.5, LOW.y - 0.55, arrive), 0);
      node.rotation.set(-0.12 * (1 - drop) + pointer.y * 0.12, pointer.x * 0.2 + (1 - arrive) * 0.9, 0);
      node.scale.setScalar((portrait ? 0.62 : 0.95) * lerp(1, 0.82, drop));
      camera.position.y = portrait ? -0.5 * ease(span(u, 3.6, 4.4)) * (1 - drop) : 0; // em pé, o nó sobe e dá lugar ao texto
      camera.aspect = aspect; camera.updateProjectionMatrix();
    },
  };
}
