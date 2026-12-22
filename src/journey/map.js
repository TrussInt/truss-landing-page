// Cena 3 — a operação vista de cima: baía, floresta, cidade, porto e rodovias (inspirado na região de Barcarena, PA).
// O terreno é calculado uma única vez numa textura; a cada quadro só entram os pulsos nas ruas, os veículos e as nuvens.
import * as THREE from 'three';
import { NOISE } from '../cinema/glsl.js';
import { buildNode } from './device.js';
import { backdrop, ease, easeInOut, easeOut, lerp, panelEnv, sceneColor, seeded, span } from './util.js';

const SIZE = 260; // metros de cena
const GRID = 0.0235; // quadra (em fração do mapa)
const ROT = 0.09;

const SHARED = /* glsl */ `
  ${NOISE}
  mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  // limites da cidade (0..1)
  float cityMask(vec2 p) {
    float n = fbm3(p * 9.0 + 4.0) - 0.5;
    float a = 1.0 - smoothstep(0.155, 0.18, length((p - vec2(0.5, 0.5)) * vec2(0.92, 1.18)) + n * 0.09);
    float b = 1.0 - smoothstep(0.045, 0.06, length((p - vec2(0.36, 0.33)) * vec2(1.0, 1.1)) + n * 0.05);
    return max(a, b);
  }
  // distância à quadra mais próxima, em quadras
  vec2 cityGrid(vec2 p) { vec2 w = vec2(sin(p.y * 13.0 + 0.7), sin(p.x * 11.0 + 2.1)) * 0.0045 + vec2(sin(p.y * 31.0), sin(p.x * 27.0)) * 0.0012; return rot(${ROT.toFixed(3)}) * (p - 0.5 + w) / ${GRID.toFixed(4)}; }
`;

const BAKE = /* glsl */ `
  varying vec2 vUv;
  ${SHARED}
  float segd(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
  float road(vec2 p) {
    vec2 q = p + (vec2(fbm3(p * 7.0), fbm3(p * 7.0 + 9.0)) - 0.5) * 0.035;
    float d = segd(q, vec2(0.6, 0.42), vec2(0.98, 0.2));
    d = min(d, segd(q, vec2(0.98, 0.2), vec2(1.2, 0.18)));
    d = min(d, segd(q, vec2(0.45, 0.36), vec2(0.36, 0.02)));
    d = min(d, segd(q, vec2(0.36, 0.02), vec2(0.2, -0.2)));
    d = min(d, segd(q, vec2(0.62, 0.6), vec2(0.86, 0.92)));
    d = min(d, segd(q, vec2(0.86, 0.92), vec2(0.9, 1.2)));
    d = min(d, segd(q, vec2(0.36, 0.33), vec2(0.46, 0.42)));
    return d;
  }
  // > 0 dentro d'água
  float water(vec2 p) {
    float n = fbm(p * 5.0) - 0.5, n2 = fbm(p * 17.0 + 3.0) - 0.5;
    float coast = 0.27 + 0.05 * sin(p.y * 7.0) + (p.y - 0.5) * 0.24 + n * 0.2 + n2 * 0.045;
    float bay = coast - p.x;
    // ilhas
    float isl = smoothstep(0.56, 0.62, fbm(p * vec2(7.0, 4.2) + 21.0)) * smoothstep(0.02, 0.1, bay);
    bay -= isl * 0.4;
    // rio principal, da baía para dentro, e braços
    float ry = 0.74 + 0.045 * sin(p.x * 11.0 + 0.6) + 0.03 * sin(p.x * 27.0) + n2 * 0.03;
    float riv = 0.021 - 0.014 * smoothstep(0.2, 1.0, p.x) - abs(p.y - ry);
    float rx = 0.78 + 0.05 * sin(p.y * 9.0 + 1.0) + n2 * 0.04;
    float riv2 = 0.011 - abs(p.x - rx) * 0.9 - smoothstep(0.42, 0.75, 1.0 - p.y) * 0.02;
    float creek = 0.0045 * smoothstep(0.62, 0.36, p.x) - abs(fbm(p * 4.3 + 40.0) - 0.47) * 0.09;
    return max(max(bay, riv), max(riv2, creek - cityMask(p)));
  }
  float hgt(vec2 p) { return fbm(p * 60.0) * 0.6 + vnoise(p * 330.0) * 0.32 + fbm3(p * 9.0) * 1.1; }
  void main() {
    vec2 p = vUv;
    float w = water(p), e = 0.0011;
    float h = hgt(p);
    vec2 g = vec2(hgt(p + vec2(e, 0.0)) - h, hgt(p + vec2(0.0, e)) - h) / e;
    float sh = clamp(0.62 + dot(normalize(vec3(-g * 0.012, 1.0)), normalize(vec3(-0.75, 0.5, 0.42))) * 0.75 - 0.3, 0.12, 1.6);
    float var = fbm(p * 13.0 + 7.0);
    vec3 forest = mix(vec3(0.045, 0.068, 0.03), vec3(0.115, 0.125, 0.052), smoothstep(0.3, 0.75, var));
    // áreas abertas e lavouras
    vec2 fc = rot(0.5) * p * 22.0; vec2 fi = floor(fc); float fr = hash12(fi);
    float open = smoothstep(0.52, 0.6, fbm3(p * 5.0 + 60.0) + 0.1 * smoothstep(0.3, 0.7, p.x)) * step(0.32, fr);
    vec3 field = mix(vec3(0.2, 0.16, 0.085), vec3(0.3, 0.225, 0.12), hash12(fi + 7.0)) * (0.88 + 0.12 * sin(fc.x * 90.0));
    vec3 col = mix(forest * sh * 1.7, field * mix(1.0, sh, 0.35), open * 0.85);
    // cidade: ruas, quadras, telhados e arborização
    float city = cityMask(p);
    vec2 q = cityGrid(p); vec2 cell = floor(q), f = fract(q);
    vec2 edge = min(f, 1.0 - f); float street = 1.0 - smoothstep(0.03, 0.05, min(edge.x, edge.y));
    float cut = hash12(cell + 77.0); // parte das quadras tem uma travessa no meio
    if (cut < 0.35) street = max(street, 1.0 - smoothstep(0.014, 0.03, abs(f.x - 0.5))); else if (cut < 0.62) street = max(street, 1.0 - smoothstep(0.014, 0.03, abs(f.y - 0.5)));
    float park = step(0.9, hash12(cell + 131.0)), yard = step(0.93, hash12(cell + 211.0));
    vec2 lot = f * vec2(9.0 + floor(cut * 5.0), 7.0) + vec2(0.0, 0.35 * step(1.0, mod(floor(f.x * 9.0), 2.0))); float rr = hash12(floor(lot) + cell * 11.0), rr2 = hash12(floor(lot) + cell * 7.0 + 3.0);
    vec2 le = min(fract(lot), 1.0 - fract(lot));
    vec3 roof = rr < 0.42 ? vec3(0.27, 0.14, 0.085) : rr < 0.8 ? vec3(0.25, 0.22, 0.19) : vec3(0.44, 0.41, 0.37);
    roof *= 0.65 + 0.5 * rr2; roof *= smoothstep(0.02, 0.12, min(le.x, le.y)) * 0.8 + 0.25;
    float tree = step(0.72, hash12(floor(lot) + cell * 5.0 + 19.0)) + step(0.86, hash12(cell + 31.0));
    vec3 urban = mix(roof, forest * sh * 1.8, clamp(tree + park, 0.0, 1.0) * 0.92); urban = mix(urban, vec3(0.3, 0.27, 0.23) * (0.8 + 0.4 * rr2 * step(0.6, rr)), yard);
    urban = mix(urban, vec3(0.15, 0.125, 0.1), street); urban *= 0.75 + 0.5 * fbm3(p * 24.0);
    col = mix(col, urban, city * step(w, 0.002));
    // rodovias
    float rd = road(p);
    col = mix(col, vec3(0.42, 0.34, 0.25), (1.0 - smoothstep(0.0012, 0.0021, rd)) * (1.0 - city * 0.6));
    // água: barrenta na margem, profunda na baía
    float sed = fbm(p * vec2(6.0, 16.0) + 0.6 * fbm3(p * 8.0));
    vec3 wat = mix(vec3(0.24, 0.17, 0.1), vec3(0.055, 0.09, 0.11), smoothstep(0.0, 0.14, w + (sed - 0.5) * 0.12));
    wat *= 0.8 + 0.4 * sed;
    col = mix(col, vec3(0.36, 0.28, 0.18), smoothstep(-0.0035, -0.0005, w) * (1.0 - city * 0.5) * 0.8);
    col = mix(col, wat, smoothstep(-0.0008, 0.0008, w));
    // porto: píeres e navios
    vec2 pq = p - vec2(0.262, 0.345);
    float pier = 0.0;
    for (int i = 0; i < 4; i++) { vec2 c = pq - vec2(-0.012, float(i) * 0.024 - 0.036); pier = max(pier, (1.0 - step(0.019, abs(c.x))) * (1.0 - step(0.0015, abs(c.y)))); vec2 s = c - vec2(-0.012, 0.0048); if (i != 1) col = mix(col, mix(vec3(0.34, 0.1, 0.07), vec3(0.6), step(0.3, fract(s.x * 260.0))), (1.0 - step(0.0095, abs(s.x))) * (1.0 - step(0.0021, abs(s.y)))); }
    col = mix(col, vec3(0.5, 0.46, 0.4), pier);
    col *= vec3(1.2, 1.02, 0.82); // fim de tarde
    gl_FragColor = vec4(col, smoothstep(-0.0008, 0.0008, w));
  }
`;

export function createMapScene({ size = 2048 } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1.78, 0.5, 900);
  const haze = sceneColor('#6d5c4b'), sky = sceneColor('#2a2623');
  scene.add(backdrop('uniform vec3 uA, uB; varying vec2 vUv; void main() { gl_FragColor = vec4(mix(uA, uB, smoothstep(0.55, 1.0, vUv.y)), 1.0); }', { uA: { value: haze }, uB: { value: sky } }));

  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, depthBuffer: false });
  const U = { uMap: { value: rt.texture }, uTime: { value: 0 }, uPulse: { value: 0 }, uHaze: { value: haze }, uTilt: { value: 0 } };
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE, SIZE, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: `
        uniform sampler2D uMap; uniform float uTime, uPulse, uTilt; uniform vec3 uHaze; varying vec2 vUv; varying vec3 vW;
        ${SHARED}
        void main() {
          vec4 tx = texture2D(uMap, vUv);
          vec3 col = tx.rgb * 0.92;
          // sombra das nuvens correndo sobre o terreno
          float cl = fbm3(vUv * 6.0 + vec2(uTime * 0.012, 0.03 * uTime * 0.3));
          col *= 0.62 + 0.38 * smoothstep(0.62, 0.36, cl);
          // brilho do sol na água
          vec3 v = normalize(cameraPosition - vW);
          float gl = vnoise(vUv * 900.0 + uTime * 0.6) * vnoise(vUv * 420.0 - uTime * 0.4);
          col += tx.a * vec3(1.0, 0.72, 0.42) * (0.05 + pow(max(0.0, 1.0 - v.y), 2.0) * 0.8 + smoothstep(0.42, 0.7, gl) * 0.35) * 0.32;
          // pulsos de dados percorrendo as ruas, do nó para fora
          vec2 q = cityGrid(vUv); vec2 f = abs(fract(q + 0.5) - 0.5); vec2 id = floor(q + 0.5);
          float lx = exp(-f.x * f.x * 260.0) * step(0.45, hash12(vec2(id.x, 3.0))) , ly = exp(-f.y * f.y * 260.0) * step(0.45, hash12(vec2(id.y, 9.0)));
          float r = max(abs(q.x), abs(q.y));
          float wave = 0.0;
          for (int i = 0; i < 2; i++) { float c = fract(uTime * 0.16 + float(i) * 0.5) * 11.0; wave += exp(-pow((r - c) / 1.1, 2.0)) * (1.0 - c / 11.0); }
          float lines = max(lx, ly) + lx * ly * 1.6;
          col += vec3(1.0, 0.6, 0.24) * lines * cityMask(vUv) * (wave * 1.9 + 0.05) * uPulse;
          float far = smoothstep(70.0, 128.0, length(vW.xz));
          float dist = smoothstep(90.0, 230.0, length(cameraPosition - vW)) * uTilt;
          col = mix(col, uHaze, clamp(max(far, dist), 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  scene.add(ground);

  /* veículos: pontos de luz que andam pelas ruas */
  const rnd = seeded(41);
  const N = 90, cars = [];
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const axis = rnd() < 0.5;
    cars.push({ axis, lane: Math.round((rnd() - 0.5) * 11), half: 4 + rnd() * 2.6, k: rnd(), sp: (0.03 + rnd() * 0.05) * (rnd() < 0.5 ? 1 : -1) });
  }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const carU = { uK: { value: 0 }, uPx: { value: 6 } };
  const dots = new THREE.Points(cg, new THREE.ShaderMaterial({
    uniforms: carU,
    vertexShader: 'uniform float uPx; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPx; }',
    fragmentShader: 'uniform float uK; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-d * d * 7.0) * 3.4 + exp(-d * d * 2.5) * 0.25; gl_FragColor = vec4(vec3(1.0, 0.9, 0.72) * a * smoothstep(1.0, 0.7, d) * uK, 1.0); }',
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  dots.frustumCulled = false;
  scene.add(dots);
  const co = Math.cos(-ROT), si = Math.sin(-ROT);
  /** coordenadas da malha (em quadras) → posição na cena */
  const gridToWorld = (a, b, out) => {
    const x = (a * co - b * si) * GRID, y = (a * si + b * co) * GRID; // inversa da rotação aplicada em cityGrid
    return out.set(x * SIZE, 0.4, -y * SIZE);
  };

  /* nuvens em duas alturas */
  const clouds = [[16, 0.0, 0.55, 2.4], [30, 5.0, 0.42, 1.7]].map(([y, seed, amt, sc]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 1.1, SIZE * 1.1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uSeed: { value: seed }, uAmt: { value: amt }, uSc: { value: sc }, uCover: { value: 1 }, uTint: { value: sceneColor('#cfc6bd') } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime, uSeed, uAmt, uSc, uCover; uniform vec3 uTint; varying vec2 vUv; ${NOISE}
        void main() {
          vec2 q = vUv * uSc * 2.4 + uSeed + vec2(uTime * 0.008, uTime * 0.003);
          float n = fbm(q + 0.9 * fbm3(q * 1.7 + 2.0));
          float r = length(vUv - 0.5);
          float ring = mix(smoothstep(0.03, 0.4, r), 1.0, uCover); // abre um vão no centro, sobre a cidade
          float a = smoothstep(0.5 - uCover * 0.3, 0.85 - uCover * 0.25, n) * ring * mix(uAmt, 1.0, uCover) * smoothstep(0.5, 0.36, r);
          gl_FragColor = vec4(uTint * (0.75 + 0.5 * n), a);
        }`,
      transparent: true, depthWrite: false,
    }));
    m.position.y = y;
    scene.add(m);
    return m;
  });

  const node = buildNode();
  node.rotation.x = -Math.PI / 2;
  scene.add(node);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.0));
  const sun = new THREE.DirectionalLight(0xffdcb0, 2.4); sun.position.set(-40, 60, -30); scene.add(sun);

  const tmp = new THREE.Vector3();
  // posição na malha: tela larga, em pé e celular deitado (sempre longe dos textos)
  const pins = [[[-4, -1.2], [1.6, 1.6], [-0.9, 2.4]], [[4, 3.2], [-1.9, -1.8], [4.2, 1.8]], [[-1.6, -4], [1.2, -3], [-3.9, -3.2]]].map((at, i) => ({ at, i, p: new THREE.Vector3() }));

  return {
    scene, camera, pins,
    bake(renderer) {
      const cam = new THREE.Camera();
      const s = new THREE.Scene();
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BAKE, depthTest: false }));
      q.frustumCulled = false;
      s.add(q);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt); renderer.render(s, cam); renderer.setRenderTarget(prev);
      q.geometry.dispose(); q.material.dispose();
      scene.environment = panelEnv(renderer, 0x8a8076, [{ size: [30, 30], color: 0xffffff, k: 1.4, pos: [0, 20, 0] }]);
    },
    update({ u, t, aspect, pointer, pr, still, short }) {
      const portrait = aspect < 0.9;
      U.uTime.value = t;
      const land = easeOut(span(u, 5.5, 6.35)), tilt = easeInOut(span(u, 7.25, 8.1));
      U.uPulse.value = ease(span(u, 6.0, 6.5));
      U.uTilt.value = tilt;
      carU.uK.value = ease(span(u, 6.05, 6.5));
      carU.uPx.value = 9 * pr;
      const cover = 1 - ease(span(u, 5.55, 6.2));
      clouds.forEach((c) => { c.material.uniforms.uCover.value = cover; });
      const H = lerp(lerp(150, 118, land), 92, span(u, 6.3, 7.4)) * (portrait ? 1.25 : 1);
      const a = tilt * 0.95;
      camera.position.set(pointer.x * 3, H * Math.cos(a) * (1 - tilt * 0.35), H * Math.sin(a) + pointer.y * 2);
      camera.lookAt(0, 0, -tilt * 14);
      if (tilt < 0.001) camera.up.set(0, 0, -1); else camera.up.set(0, Math.sin(a), -Math.cos(a)).normalize();
      camera.lookAt(0, 0, -tilt * 14);
      camera.aspect = aspect; camera.updateProjectionMatrix();
      cars.forEach((c, i) => {
        const k = (((c.k + (still ? 0 : t) * c.sp) % 1) + 1) % 1, along = (k * 2 - 1) * c.half;
        gridToWorld(c.axis ? along : c.lane, c.axis ? c.lane : along, tmp);
        pos.set([tmp.x, tmp.y, tmp.z], i * 3);
      });
      cg.attributes.position.needsUpdate = true;
      pins.forEach((p) => { const [a, b] = p.at[portrait ? 1 : short ? 2 : 0]; gridToWorld(a + (still ? 0 : Math.sin(t * 0.05 + p.i * 2) * (portrait || short ? 0.35 : 1.4)), b, p.p); });
      node.scale.setScalar(lerp(17, 2.6, land));
      node.position.y = lerp(20, 2, land);
    },
  };
}
