// Cenário: céu de pôr do sol, cordilheiras em camadas, terreno e estrada que "correm"
// sob o caminhão (o veículo fica parado na origem; o mundo se move por deslocamento de textura
// e de terreno), marcos de beira de estrada, poeira em suspensão e a grade técnica do raio-X.
import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { XRAY_LAYER, xrayUniforms } from './xray.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Direção do sol: baixo no horizonte, acima e à esquerda do caminhão na tomada principal. */
export const SUN_DIR = V(0.24, 0.05, -0.97).normalize();

export const ROAD = {
  laneOffset: 1.8, // o caminhão roda na faixa da direita (centro da pista em x = +1.8)
  halfWidth: 5.1,
  zMin: -1300,
  zMax: 200,
};

// Mapa da frota no capítulo "Inteligência de frota" (camada técnica), em metros no mundo da cena.
// nodes: cidades e saídas pelas bordas · junctions: entroncamentos na estrada do caminhão (distância à frente dele na via)
// roads: [origem, destino, nível] — 1 = rodovia (mais clara), 2 = estrada secundária
const FLEET_MAP = {
  nodes: {
    A: [-160, -170], B: [140, -430], C: [-230, -720], D: [150, -120], E: [300, -520], F: [-20, -900], G: [90, 40], H: [-400, -560], I: [-620, -1000],
    oE1: [480, -90], oE2: [850, -480], oN1: [600, -1250], oN2: [-380, -1650], oW1: [-900, -900], oW2: [-950, -1700], oS1: [170, 160], oS2: [-200, 80],
  },
  junctions: { J0: -40, J1: 345, J2: 760, J3: 1200 },
  roads: [
    // rodovia leste-oeste que cruza a estrada principal no entroncamento J1
    ['oW1', 'H', 1], ['H', 'J1', 1], ['J1', 'B', 1], ['B', 'E', 1], ['E', 'oE2', 1],
    // rodovia que sai da principal em J2 para os dois lados
    ['oN2', 'C', 1], ['C', 'J2', 1], ['J2', 'oN1', 1],
    // estradas secundárias ligando as cidades
    ['A', 'H', 2], ['A', 'oS2', 2], ['A', 'J1', 2], ['D', 'B', 2], ['D', 'G', 2], ['G', 'oS1', 2], ['D', 'oE1', 2], ['J0', 'G', 2],
    ['F', 'J3', 2], ['F', 'C', 2], ['I', 'H', 2], ['I', 'oW2', 2], ['E', 'D', 2],
  ],
  speed: [5, 8], // m/s no mapa: movimento calmo na visão aérea
  fade: 0.0009, // queda de brilho com a distância (pontos e vias)
};

const SKY_GLSL = /* glsl */ `
  uniform vec3 uSunDir;
  vec3 skyColor(vec3 dir) {
    float h = dir.y;
    float sun = max(dot(dir, uSunDir), 0.0);
    vec3 zenith = vec3(0.018, 0.03, 0.062);
    vec3 upper = vec3(0.07, 0.095, 0.15);
    vec3 horizonCool = vec3(0.30, 0.31, 0.36);
    vec3 horizonWarm = vec3(0.95, 0.5, 0.26);
    float warm = pow(sun, 3.0);
    vec3 horizon = mix(horizonCool, horizonWarm, warm);
    vec3 col = mix(horizon, upper, smoothstep(0.0, 0.22, h));
    col = mix(col, zenith, smoothstep(0.18, 0.75, h));
    // névoa luminosa junto ao horizonte
    col += vec3(1.0, 0.55, 0.28) * pow(sun, 18.0) * 0.2 * (1.0 - smoothstep(0.0, 0.35, h));
    // halo e disco solar (HDR — alimenta o bloom)
    col += vec3(1.0, 0.72, 0.45) * (pow(sun, 160.0) * 1.1 + pow(sun, 1200.0) * 2.5);
    col += vec3(1.0, 0.9, 0.75) * smoothstep(0.99965, 0.99985, sun) * 9.0;
    // abaixo do horizonte: solo escuro (para os reflexos do mapa de ambiente)
    col = mix(col, vec3(0.03, 0.03, 0.034) + horizon * 0.05, smoothstep(0.0, -0.06, h));
    return col;
  }
`;

export function makeSkyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uSunDir: { value: SUN_DIR } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w; // sempre no fundo
      }
    `,
    fragmentShader: SKY_GLSL + /* glsl */ `
      varying vec3 vDir;
      void main() { gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0); }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
}

/* ---------- cordilheiras ---------- */
function ridgeHeight(theta, seed) {
  let h = 0, norm = 0;
  for (let k = 1; k <= 8; k++) {
    const a = 1 / k ** 1.15;
    const f = k * 2.3 + seed * 0.37;
    const ph = seed * 1.7 + k * 2.1;
    h += a * (1 - Math.abs(Math.sin(theta * f + ph))) ** 2;
    norm += a;
  }
  return h / norm;
}

function makeRidge({ radius, height, seed, top, base, haze, segments = 360 }) {
  const pos = [];
  const idx = [];
  const sunAz = Math.atan2(SUN_DIR.z, SUN_DIR.x);
  for (let i = 0; i <= segments; i++) {
    const th = (i / segments) * Math.PI * 2;
    // vale mais baixo na direção do sol (o sol se põe sobre colinas suaves, como na referência)
    const dAz = Math.abs(Math.atan2(Math.sin(th - sunAz), Math.cos(th - sunAz)));
    const valley = 0.3 + 0.7 * THREE.MathUtils.smoothstep(dAz, 0.08, 0.7);
    const hh = height * valley * (0.25 + 0.95 * ridgeHeight(th, seed) ** 1.4);
    const x = Math.cos(th) * radius, z = Math.sin(th) * radius;
    pos.push(x, -40, z, x, hh, z);
    if (i < segments) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(...top) },
      uBase: { value: new THREE.Color(...base) },
      uHaze: { value: new THREE.Color(...haze) },
      uSunDir: { value: SUN_DIR },
      uMaxH: { value: height * 1.2 },
    },
    vertexShader: /* glsl */ `
      varying float vH; varying vec3 vW;
      void main() {
        vH = position.y;
        vW = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uBase, uHaze, uSunDir; uniform float uMaxH;
      varying float vH; varying vec3 vW;
      void main() {
        float hf = clamp(vH / uMaxH, 0.0, 1.0);
        vec3 d = normalize(vW - cameraPosition);
        float az = max(dot(normalize(d.xz), normalize(uSunDir.xz)), 0.0);
        vec3 col = mix(uBase, uTop, smoothstep(0.0, 0.85, hf));
        col = mix(col, uHaze, (1.0 - smoothstep(0.0, 0.55, hf)) * 0.6);
        col += vec3(1.0, 0.52, 0.26) * pow(az, 7.0) * (0.12 + 0.5 * (1.0 - hf));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.DoubleSide,
    fog: false,
  });
  return new THREE.Mesh(geo, mat);
}

/* ---------- estrada ---------- */
function makeRoadCurve() {
  const o = ROAD.laneOffset;
  const pts = [
    [0, 160], [0, 40], [0, -60], [-8, -150], [-36, -240], [-52, -340], [-30, -450],
    [28, -580], [86, -720], [150, -900], [205, -1150], [240, -1400],
  ].map(([x, z]) => V(x + o, 0, z));
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

export function buildEnvironment({ terrainSegments = 280 } = {}) {
  const group = new THREE.Group();
  const u = { uDist: { value: 0 }, uGridDist: { value: 0 }, uTime: xrayUniforms.uTime, uRoute: { value: 0 } };
  let gridD = 0, lastD = 0;

  /* céu */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), makeSkyMaterial());
  sky.frustumCulled = false;
  group.add(sky);

  /* cordilheiras em três planos (perspectiva atmosférica) */
  [
    { radius: 2600, height: 300, seed: 3, top: [0.17, 0.2, 0.27], base: [0.24, 0.25, 0.3], haze: [0.42, 0.38, 0.4] },
    { radius: 1750, height: 210, seed: 11, top: [0.095, 0.115, 0.16], base: [0.16, 0.17, 0.2], haze: [0.34, 0.3, 0.32] },
    { radius: 1100, height: 120, seed: 23, top: [0.05, 0.062, 0.085], base: [0.09, 0.095, 0.11], haze: [0.26, 0.23, 0.25] },
  ].forEach((cfg) => group.add(makeRidge(cfg)));

  /* curva da estrada e tabela x(z) para o terreno */
  const curve = makeRoadCurve();
  const L = curve.getLength();
  const SAMPLES = Math.ceil(L);
  const P = new Float32Array((SAMPLES + 1) * 2);
  const N = new Float32Array((SAMPLES + 1) * 2);
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    P[i * 2] = p.x; P[i * 2 + 1] = p.z;
    const lx = tg.z, lz = -tg.x; // lateral (cruz com o "up")
    const ln = Math.hypot(lx, lz) || 1;
    N[i * 2] = lx / ln; N[i * 2 + 1] = lz / ln;
  }
  const sTruck = 160; // a curva começa em z = +160 em linha reta → o caminhão (z = 0) está em s ≈ 160
  const pointAt = (s, out) => {
    const i = THREE.MathUtils.clamp(Math.floor(s), 0, SAMPLES - 1);
    const f = THREE.MathUtils.clamp(s - i, 0, 1);
    out.x = P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * f;
    out.z = P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * f;
    out.nx = N[i * 2]; out.nz = N[i * 2 + 1];
    return out;
  };

  const TEX = 2048;
  const roadX = new Float32Array(TEX);
  {
    let j = 0;
    for (let k = 0; k < TEX; k++) {
      const z = ROAD.zMax - (k / (TEX - 1)) * (ROAD.zMax - ROAD.zMin); // decrescente
      while (j < SAMPLES - 1 && P[(j + 1) * 2 + 1] > z) j++;
      const z0 = P[j * 2 + 1], z1 = P[(j + 1) * 2 + 1];
      const f = z0 === z1 ? 0 : THREE.MathUtils.clamp((z - z0) / (z1 - z0), 0, 1);
      roadX[TEX - 1 - k] = P[j * 2] + (P[(j + 1) * 2] - P[j * 2]) * f; // índice crescente em z
    }
  }
  const roadTex = new THREE.DataTexture(roadX, TEX, 1, THREE.RedFormat, THREE.FloatType);
  roadTex.needsUpdate = true;
  u.uRoadX = { value: roadTex };
  const ROADX_GLSL = /* glsl */ `
    uniform sampler2D uRoadX;
    float roadX(float z) { return texture2D(uRoadX, vec2(clamp((z - ${ROAD.zMin.toFixed(1)}) / ${(ROAD.zMax - ROAD.zMin).toFixed(1)}, 0.0, 1.0), 0.5)).r; }
  `;

  /* malha da estrada */
  {
    const pos = [], uv = [], idx = [];
    const step = 2;
    const n = Math.floor(L / step);
    const tmp = {};
    for (let i = 0; i <= n; i++) {
      const s = i * step;
      pointAt(s, tmp);
      const hw = ROAD.halfWidth;
      pos.push(tmp.x - tmp.nx * hw, 0.02, tmp.z - tmp.nz * hw, tmp.x + tmp.nx * hw, 0.02, tmp.z + tmp.nz * hw);
      uv.push(0, s, 1, s);
      if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // garante normais para cima independentemente da ordem dos vértices
    const nrm = geo.getAttribute('normal');
    for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);

    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.0 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uDist = u.uDist;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vRoad;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = uv;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vRoad; uniform float uDist;\n${NOISE}\nfloat roadTrack;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float sx = (vRoad.x - 0.5) * ${(ROAD.halfWidth * 2).toFixed(2)};
          float sv = vRoad.y - uDist; // marcas recuam: o caminhão avança
          float n = fbm3(vec2(sx * 2.6, sv * 0.22));
          float grain = vnoise(vec2(sx * 38.0, sv * 3.0));
          vec3 asphalt = vec3(0.05, 0.053, 0.06) * (0.7 + 0.6 * n) + grain * 0.01;
          float lane = abs(abs(sx) - 1.8);
          roadTrack = smoothstep(0.55, 0.2, abs(lane - 0.85));
          asphalt *= 1.0 - roadTrack * 0.25;
          float shoulder = smoothstep(3.65, 3.8, abs(sx));
          asphalt = mix(asphalt, vec3(0.075, 0.074, 0.075) * (0.7 + 0.6 * n), shoulder);
          float edgeLine = 1.0 - smoothstep(0.06, 0.1, abs(abs(sx) - 3.6));
          float ph = fract(sv / 12.0) * 12.0;
          float dash = (1.0 - smoothstep(0.05, 0.085, abs(sx))) * smoothstep(0.0, 0.3, ph) * (1.0 - smoothstep(4.0, 4.3, ph));
          float paint = max(edgeLine, dash) * (0.82 + 0.18 * grain);
          diffuseColor.rgb = mix(asphalt, vec3(0.72, 0.71, 0.66), paint);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(0.66, 0.42, roadTrack);`);
    };
    const road = new THREE.Mesh(geo, mat);
    road.receiveShadow = true;
    group.add(road);
  }

  /* terreno */
  {
    const geo = new THREE.PlaneGeometry(2600, 2600, terrainSegments, terrainSegments).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 });
    const TERRAIN = /* glsl */ `
      ${NOISE}
      ${ROADX_GLSL}
      uniform float uDist;
      float terrain(vec2 w) {
        float d = abs(w.x - roadX(w.y));
        float m = smoothstep(14.0, 220.0, d);
        vec2 q = w + vec2(0.0, uDist);
        float h = fbm(q * 0.0035) * 70.0 - 26.0 + fbm3(q * 0.03) * 4.0;
        // longe da câmera o relevo baixa, deixando a cordilheira e o horizonte livres
        float far = 1.0 - smoothstep(260.0, 760.0, length(w - vec2(0.0, -60.0)));
        return max(h, -3.0) * m * (0.12 + 0.88 * far);
      }
    `;
    mat.onBeforeCompile = (s) => {
      s.uniforms.uDist = u.uDist;
      s.uniforms.uRoadX = u.uRoadX;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${TERRAIN}\nvarying vec3 vGW;`)
        .replace('#include <beginnormal_vertex>', `
          vec4 wpn = modelMatrix * vec4(position, 1.0);
          float e = 3.0;
          float hL = terrain(wpn.xz - vec2(e, 0.0)), hR = terrain(wpn.xz + vec2(e, 0.0));
          float hD = terrain(wpn.xz - vec2(0.0, e)), hU = terrain(wpn.xz + vec2(0.0, e));
          vec3 objectNormal = normalize(vec3(hL - hR, 2.0 * e, hD - hU));`)
        .replace('#include <begin_vertex>', `
          vec3 transformed = vec3(position);
          float hC = terrain(wpn.xz);
          transformed.y += hC;
          vGW = vec3(wpn.x, hC, wpn.z);`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${NOISE}\n${ROADX_GLSL}\nuniform float uDist;\nvarying vec3 vGW;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 q = vGW.xz + vec2(0.0, uDist);
          float camD = length(vGW.xz - cameraPosition.xz);
          float stretch = mix(0.1, 1.0, smoothstep(12.0, 160.0, camD)); // rastro de movimento perto da câmera
          float n1 = fbm(q * vec2(0.2, 0.2 * stretch));
          float n2 = fbm3(q * vec2(1.4, 1.4 * stretch) + 4.0);
          float n3 = vnoise(q * 0.018);
          vec3 dark = vec3(0.018, 0.022, 0.028);
          vec3 scrub = vec3(0.058, 0.054, 0.052);
          vec3 sage = vec3(0.042, 0.05, 0.06);
          vec3 col = mix(dark, mix(sage, scrub, n3), smoothstep(0.32, 0.72, n1));
          col *= 0.7 + 0.6 * n2;
          float d = abs(vGW.x - roadX(vGW.z));
          col = mix(vec3(0.11, 0.105, 0.1) * (0.75 + 0.5 * n2), col, smoothstep(5.4, 8.5, d));
          diffuseColor.rgb = col;`);
    };
    const ground = new THREE.Mesh(geo, mat);
    ground.position.set(0, -0.03, -700);
    ground.receiveShadow = true;
    ground.frustumCulled = false;
    group.add(ground);
  }

  /* marcos de beira de estrada (deslizam ao longo da curva) */
  const POSTS = 56, SPACING = 25;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1.0, 0.1).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.6 }), POSTS * 2);
  const reflectors = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.12, 0.11).translate(0, 0.86, 0),
    new THREE.MeshStandardMaterial({ color: 0xff9a3a, emissive: 0xff8a2a, emissiveIntensity: 2.2 }), POSTS * 2);
  posts.castShadow = true;
  posts.frustumCulled = false;
  reflectors.frustumCulled = false;
  group.add(posts, reflectors);
  const m4 = new THREE.Matrix4();
  const tmp = {};
  function updatePosts(D) {
    const phase = D % SPACING;
    let k = 0;
    for (let i = 0; i < POSTS; i++) {
      const s = sTruck - 160 + i * SPACING + phase + 12 - SPACING;
      pointAt(Math.max(0, s), tmp);
      for (const sd of [-1, 1]) {
        const off = ROAD.halfWidth + 0.9;
        m4.makeTranslation(tmp.x + tmp.nx * off * sd, 0, tmp.z + tmp.nz * off * sd);
        posts.setMatrixAt(k, m4);
        reflectors.setMatrixAt(k, m4);
        k++;
      }
    }
    posts.instanceMatrix.needsUpdate = true;
    reflectors.instanceMatrix.needsUpdate = true;
  }

  /* poeira em suspensão iluminada pelo sol */
  const DUST = 700;
  const dustGeo = new THREE.BufferGeometry();
  {
    const a = new Float32Array(DUST * 3);
    const r = new Float32Array(DUST);
    for (let i = 0; i < DUST; i++) {
      a[i * 3] = (Math.random() - 0.5) * 90;
      a[i * 3 + 1] = Math.random() * 14;
      a[i * 3 + 2] = (Math.random() - 0.5) * 120;
      r[i] = Math.random();
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(a, 3));
    dustGeo.setAttribute('aRand', new THREE.BufferAttribute(r, 1));
  }
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    uniforms: { uDist: u.uDist, uTime: u.uTime, uSunDir: { value: SUN_DIR }, uPR: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uDist; uniform float uTime; uniform float uPR;
      attribute float aRand;
      varying float vA;
      void main() {
        vec3 p = position;
        p.z = mod(p.z - uDist * 0.9 + 60.0, 120.0) - 60.0 - 6.0;
        p.x += sin(uTime * 0.3 + aRand * 20.0) * 0.6;
        p.y += sin(uTime * 0.2 + aRand * 12.0) * 0.3;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (1.5 + aRand * 2.5) * uPR * (22.0 / -mv.z);
        vA = smoothstep(80.0, 10.0, -mv.z) * (0.35 + 0.65 * aRand);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA;
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.55) * a * 0.55, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  dust.frustumCulled = false;
  group.add(dust);

  /* ===== camada técnica do cenário (raio-X) ===== */
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uDist: u.uGridDist, uTime: u.uTime, uRoadX: u.uRoadX, uRoute: u.uRoute },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      ${ROADX_GLSL}
      uniform float uDist; uniform float uTime; uniform float uRoute;
      varying vec3 vW;
      float gridLine(vec2 g, float s) {
        vec2 c = g / s;
        vec2 f = abs(fract(c - 0.5) - 0.5) / fwidth(c);
        return 1.0 - min(min(f.x, f.y), 1.0);
      }
      void main() {
        vec2 g = vW.xz + vec2(0.0, uDist);
        float r = length(vW.xz - vec2(0.0, -5.0));
        float fade = exp(-r * mix(0.011, 0.0022, uRoute)); // na visão da frota a grade alcança mais longe
        float minor = gridLine(g, 2.5);
        float major = gridLine(g, 25.0);
        // na visão da frota a malha fina some e a grossa recua: as vias e os pontos ficam em primeiro plano
        vec3 c = vec3(0.3, 0.74, 1.0) * (minor * 0.05 * (1.0 - uRoute) + major * mix(0.2, 0.09, uRoute)) * fade;
        float d = abs(vW.x - roadX(vW.z));
        float edges = exp(-pow((d - ${ROAD.halfWidth.toFixed(1)}) / 0.09, 2.0));
        c += vec3(0.55, 0.85, 1.0) * edges * 0.55 * exp(-r * 0.004);
        // na visão da frota a estrada do caminhão aparece como as demais rodovias do mapa (linha fina, sem brilho)
        float rw = max(0.35, fwidth(d)); // ~1 px: continua visível de longe
        c += vec3(0.2, 0.74, 1.0) * exp(-pow(d / rw, 2.0)) * uRoute * 0.8 * exp(-r * 0.0009);
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  grid.position.set(0, 0.04, -600);
  grid.layers.set(XRAY_LAYER);
  grid.frustumCulled = false;
  group.add(grid);

  /* ===== frota no mapa (capítulo "Inteligência de frota") =====
     Malha viária desenhada como num mapa rodoviário: cidades ligadas por rodovias e estradas secundárias,
     entroncamentos na própria estrada do caminhão e vias que saem pelas bordas do mapa. Os demais veículos
     são pontos brilhantes: cada via tem um único sentido e uma velocidade, então os pontos não se cruzam. */
  const fleetGroup = new THREE.Group();
  fleetGroup.visible = false;
  group.add(fleetGroup);
  const fleetU = { uOpacity: { value: 0 }, uTime: u.uTime, uPR: { value: 1 } };
  const FADE_GLSL = /* glsl */ `float mapFade(vec3 w) { return exp(-length(w.xz - vec2(0.0, -5.0)) * ${FLEET_MAP.fade.toFixed(4)}); }`;
  const roadMat = new THREE.ShaderMaterial({
    uniforms: fleetU,
    vertexShader: /* glsl */ `attribute float aLevel; varying vec3 vW; varying float vL;
      void main() { vL = aLevel; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uOpacity; varying vec3 vW; varying float vL; ${FADE_GLSL}
      void main() { gl_FragColor = vec4(vec3(0.2, 0.74, 1.0) * mix(0.62, 1.05, vL) * uOpacity * mapFade(vW), 1.0); }`,
    // camada de mapa: desenhada por cima do relevo (as colinas escondiam as vias longe da estrada principal)
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const dotMat = new THREE.ShaderMaterial({
    uniforms: fleetU,
    vertexShader: /* glsl */ `
      attribute float aPhase; attribute float aEdge;
      uniform float uTime; uniform float uPR; varying float vA; ${FADE_GLSL}
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vA = mapFade(w.xyz) * aEdge;
        gl_PointSize = 20.0 * uPR * (0.88 + 0.12 * sin(uTime * 2.2 + aPhase));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = exp(-d * d * 22.0), halo = exp(-d * d * 4.0) * 0.22;
        gl_FragColor = vec4(vec3(0.55, 0.88, 1.0) * (core * 1.0 + halo) * vA * uOpacity, 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });

  // traçado orgânico (sempre o mesmo): pontos intermediários deslocados de lado e suavizados por spline
  const rand = (() => { let s = 7919; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const nodePos = (id) => {
    const j = FLEET_MAP.junctions[id];
    if (j !== undefined) { pointAt(sTruck + j, tmp); return [tmp.x, tmp.z]; } // entroncamento na estrada principal
    return FLEET_MAP.nodes[id];
  };
  const roads = FLEET_MAP.roads.map(([a, b, level]) => {
    const [ax, az] = nodePos(a), [bx, bz] = nodePos(b);
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), px = -dz / len, pz = dx / len;
    const ctrl = [V(ax, 0, az)];
    const bends = level === 1 ? 0.05 : 0.08; // rodovias mais retas, secundárias mais sinuosas
    for (let i = 1; i <= 3; i++) {
      const k = i / 4, off = (rand() - 0.5) * 2 * len * bends;
      ctrl.push(V(ax + dx * k + px * off, 0, az + dz * k + pz * off));
    }
    ctrl.push(V(bx, 0, bz));
    const pts = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal').getSpacedPoints(90).map((p) => [p.x, p.z]);
    let total = 0;
    pts.forEach((p, i) => { if (i) total += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); });
    return { pts, len: total, level };
  });
  const sample = (r, k) => {
    const f = THREE.MathUtils.clamp(k, 0, 1) * (r.pts.length - 1), i = Math.min(r.pts.length - 2, Math.floor(f)), g = f - i;
    const a = r.pts[i], b = r.pts[i + 1];
    return [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g];
  };
  const roadGeo = new THREE.BufferGeometry();
  {
    const v = [], lv = [];
    roads.forEach((r) => r.pts.forEach((p, i) => {
      if (!i) return;
      v.push(r.pts[i - 1][0], 0.06, r.pts[i - 1][1], p[0], 0.06, p[1]);
      lv.push(r.level === 1 ? 1 : 0, r.level === 1 ? 1 : 0);
    }));
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    roadGeo.setAttribute('aLevel', new THREE.Float32BufferAttribute(lv, 1));
  }
  // veículos: espaçados por igual em cada via, todos no mesmo sentido e velocidade daquela via
  const vehicles = [];
  roads.forEach((r) => {
    // poucos veículos: um nas vias longas, e só em parte das curtas
    const n = r.len > 900 ? 1 + (rand() < 0.3 ? 1 : 0) : rand() < 0.55 ? 1 : 0;
    const dir = rand() < 0.5 ? 1 : -1;
    const v = FLEET_MAP.speed[0] + rand() * (FLEET_MAP.speed[1] - FLEET_MAP.speed[0]);
    const start = rand();
    for (let j = 0; j < n; j++) vehicles.push({ r, k0: start + j / n, dir, v, phase: rand() * 6.283 });
  });
  const dotGeo = new THREE.BufferGeometry();
  const dotPos = new Float32Array(vehicles.length * 3);
  const dotEdge = new Float32Array(vehicles.length).fill(1);
  dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3));
  dotGeo.setAttribute('aEdge', new THREE.BufferAttribute(dotEdge, 1));
  dotGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(vehicles.map((h) => h.phase), 1));
  const roadLines = new THREE.LineSegments(roadGeo, roadMat);
  const dots = new THREE.Points(dotGeo, dotMat);
  roadLines.frustumCulled = false; dots.frustumCulled = false;
  roadLines.layers.set(XRAY_LAYER); dots.layers.set(XRAY_LAYER);
  fleetGroup.add(roadLines, dots);

  function updateFleet(t, fleet) {
    fleetGroup.visible = fleet > 0.002;
    if (!fleetGroup.visible) return;
    fleetU.uOpacity.value = fleet;
    vehicles.forEach((h, i) => {
      // ao chegar ao fim da via o ponto some suavemente (cidade, entroncamento ou borda) e recomeça na origem
      const k = (((h.k0 + (h.dir * h.v * t) / h.r.len) % 1) + 1) % 1;
      const [x, z] = sample(h.r, k);
      dotPos[i * 3] = x; dotPos[i * 3 + 1] = 0.6; dotPos[i * 3 + 2] = z;
      dotEdge[i] = Math.min(1, k / 0.07, (1 - k) / 0.07);
    });
    dotGeo.attributes.position.needsUpdate = true;
    dotGeo.attributes.aEdge.needsUpdate = true;
  }

  /* luzes */
  const sun = new THREE.DirectionalLight(0xffc49a, 3.6);
  sun.position.copy(SUN_DIR).multiplyScalar(80).add(V(0, 0, -5));
  sun.target.position.set(0, 0, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 20; sc.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  group.add(sun, sun.target);
  group.add(new THREE.HemisphereLight(0x5a6c90, 0x1e1a17, 0.5));
  const fill = new THREE.DirectionalLight(0x9fb4d8, 0.6);
  fill.position.set(-30, 18, 40);
  group.add(fill);

  /* mapa de ambiente (reflexos do pôr do sol na pintura) */
  function makeEnvMap(renderer) {
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), makeSkyMaterial()));
    const rt = pm.fromScene(envScene, 0.02, 0.1, 200);
    pm.dispose();
    return rt.texture;
  }

  /**
   * Mapa de ambiente exclusivo do caminhão: o céu do pôr do sol + painéis de luz HDR
   * (faixa quente no horizonte, softbox frio acima, linhas de recorte na lateral e na frente).
   * É o que desenha as linhas de brilho nítidas típicas de filmes automotivos.
   */
  function makeTruckEnvMap(renderer) {
    const pm = new THREE.PMREMGenerator(renderer);
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), makeSkyMaterial()));
    const panel = (w, h, color, k, pos) => {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      p.position.copy(pos);
      p.lookAt(0, 1.5, 0);
      s.add(p);
    };
    const sunH = V(SUN_DIR.x, 0, SUN_DIR.z).normalize();
    panel(70, 3.2, 0xffb37a, 3.2, sunH.clone().multiplyScalar(40).setY(2.5)); // horizonte quente atrás
    panel(36, 36, 0x9fb6d8, 0.55, V(0, 32, 0)); // softbox frio
    panel(34, 1.6, 0xe6eef8, 2.4, V(-26, 7, 22)); // linha de recorte no lado visível
    panel(40, 5, 0xc9d6e8, 1.0, V(4, 10, 40)); // frente (para-brisa)
    panel(24, 1.2, 0xffd2a8, 1.6, V(-30, 2.2, -8)); // reflexo baixo e quente na saia
    const rt = pm.fromScene(s, 0.012, 0.1, 200);
    pm.dispose();
    return rt.texture;
  }

  function update(D, t, { fleet = 0 } = {}) {
    u.uDist.value = D;
    updatePosts(D);
    u.uRoute.value = fleet;
    // na visão da frota a grade para de deslizar (o mapa fica parado e só os veículos andam)
    gridD += (D - lastD) * (1 - fleet);
    lastD = D;
    u.uGridDist.value = gridD;
    updateFleet(t, fleet);
  }

  function setPixelRatio(pr) { dust.material.uniforms.uPR.value = pr; fleetU.uPR.value = pr; }

  return { group, sun, update, makeEnvMap, makeTruckEnvMap, setPixelRatio, uniforms: u, curve };
}
