// Cena 5 — a camada de inteligência: um campo de luz dourada que encolhe até caber no primeiro cartão,
// sobre fitas de luz que atravessam a tela.
import * as THREE from 'three';
import { NOISE } from '../cinema/glsl.js';
import { backdrop } from './util.js';

export const RIBBONS = /* glsl */ `
  // fitas de luz: poucas curvas largas, com o brilho concentrado onde elas se cruzam
  vec3 ribbons(vec2 uv, float asp, float t) {
    vec2 p = vec2((uv.x - 0.5) * asp, uv.y - 0.5);
    vec3 col = mix(vec3(0.026, 0.019, 0.012), vec3(0.0075, 0.0068, 0.006), smoothstep(-0.2, 0.75, length(p * vec2(0.8, 1.0) - vec2(0.55, 0.35)) - 0.2));
    float sum = 0.0;
    for (int i = 0; i < 5; i++) {
      float k = float(i);
      float s = i < 3 ? 1.0 : -1.0;
      float y = -0.36 + 0.2 * p.x * p.x * (1.0 + 0.16 * k) + s * p.x * (0.16 + 0.05 * k) + 0.035 * sin(p.x * (1.5 + k * 0.3) + t * (0.16 + 0.03 * k) + k * 1.7) + 0.02 * k;
      float d = p.y - y;
      float along = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(p.x * 1.4 - t * 0.3 + k * 2.2), 2.0);
      sum += (0.0016 / (abs(d) + 0.0022) + exp(-d * d * 420.0) * 0.18 + exp(-abs(d) * 9.0) * 0.045) * along;
    }
    return col + vec3(1.0, 0.7, 0.36) * sum * 0.42;
  }
`;

const FIELD = /* glsl */ `
  // campo de dados: névoa quente, filamentos e pontos vindo do centro
  vec3 field(vec2 uv, float asp, float t, float burst) {
    vec2 p = vec2((uv.x - 0.5) * asp, uv.y - 0.5);
    float r = length(p), a = atan(p.y, p.x);
    vec2 q = p * 2.2 + vec2(t * 0.02, -t * 0.03);
    vec2 w = vec2(fbm3(q + t * 0.03), fbm3(q + 5.2 - t * 0.025));
    float n = fbm(q * 1.2 + w * 1.7);
    vec3 col = mix(vec3(0.008, 0.009, 0.012), vec3(0.1, 0.062, 0.028), smoothstep(0.3, 0.8, n));
    col += vec3(0.02, 0.045, 0.075) * smoothstep(0.52, 0.8, fbm3(q * 1.4 + 11.0 + w));
    float fil = 1.0 - abs(2.0 * fbm3(p * 3.1 + w * 2.0 + 3.0) - 1.0);
    float fil2 = 1.0 - abs(2.0 * fbm3(p * 5.3 - w * 1.6 + 17.0) - 1.0);
    col += vec3(1.0, 0.66, 0.32) * (pow(fil, 60.0) * 0.34 + pow(fil2, 80.0) * 0.4 + pow(fil, 9.0) * 0.05) * smoothstep(0.3, 0.6, n);
    col += vec3(1.0, 0.5, 0.18) * (exp(-r * r * 26.0) * 0.7 + exp(-r * 4.5) * 0.12) * (0.85 + 0.15 * sin(t * 1.3));
    // pontos em raios, acima e abaixo
    float sec = 46.0, ai = floor(a / 6.28318 * sec), af = fract(a / 6.28318 * sec) - 0.5;
    float lr = log(r + 0.02) * 9.0 - t * 0.55; float ri = floor(lr), rf = fract(lr) - 0.5;
    float on = step(0.35, hash12(vec2(ai, 1.0))) * step(0.25, hash12(vec2(ai, ri))) * smoothstep(0.35, 0.8, abs(sin(a)));
    float arc = af * 6.28318 / sec * r, rad = rf * (r + 0.02) / 9.0; float sz = 0.0011 + r * 0.0035;
    col += vec3(1.0, 0.88, 0.66) * exp(-(arc * arc + rad * rad) / (sz * sz)) * on * smoothstep(0.05, 0.16, r) * 0.95;
    col += vec3(1.0, 0.72, 0.4) * burst * exp(-r * 1.6) * 1.6;
    return col;
  }
`;

export function createLightScene() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const U = {
    uTime: { value: 0 }, uAspect: { value: 1.78 }, uBurst: { value: 0 },
    uRect: { value: new THREE.Vector4(0.5, 0.5, 0.5, 0.5) }, // centro e meia-medida do cartão, em fração da tela
    uPx: { value: new THREE.Vector2(1440, 810) }, uRad: { value: 0 }, uField: { value: 1 }, uShade: { value: 1 },
  };
  scene.add(backdrop(`
    uniform float uTime, uAspect, uBurst, uRad, uField, uShade; uniform vec4 uRect; uniform vec2 uPx; varying vec2 vUv;
    ${NOISE} ${RIBBONS} ${FIELD}
    float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
    void main() {
      float d = box((vUv - uRect.xy) * uPx, uRect.zw * uPx, uRad);
      float inside = smoothstep(0.75, -0.75, d) * uField;
      vec3 col = vec3(0.0);
      if (inside < 0.999) col = ribbons(vUv, uAspect, uTime);
      if (inside > 0.001) col = mix(col, field((vUv - uRect.xy) / (uRect.zw * 2.0) + 0.5, uRect.z * uPx.x / (uRect.w * uPx.y), uTime, uBurst) * uShade, inside);
      gl_FragColor = vec4(col, 1.0);
    }`, U));
  return { scene, camera, U };
}
