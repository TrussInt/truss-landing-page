// Materiais da camada de raio-X (layer 2). A mesma geometria do caminhão é renderizada
// uma segunda vez com estes materiais, pela mesma câmera — por isso o alinhamento é exato.
import * as THREE from 'three';

export const XRAY_LAYER = 2;

/** Uniforms compartilhados por todos os materiais técnicos. */
export const xrayUniforms = {
  uTime: { value: 0 },
};

// Cada categoria tem sua cor e um nível de destaque controlado pelos capítulos da rolagem.
const CATEGORY_COLORS = {
  structure: 0x9fd4ff,
  engine: 0xffc884,
  drivetrain: 0xa9dcff,
  fuel: 0xffb45e,
  tele: 0x8be6f2,
  camera: 0xbff4ff,
  brakes: 0xffd6a0,
  cargo: 0x4f7aa3,
  wheel: 0xc4e8ff,
  interior: 0x86b8dc,
  dashcam: 0xffb45e, // câmera interna voltada ao motorista (destaque âmbar no capítulo de videotelemetria)
};
export const focus = Object.fromEntries(Object.keys(CATEGORY_COLORS).map((k) => [k, { value: 0 }]));

const fresnelVert = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vW;
  varying vec3 vL;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vL = position;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = cameraPosition - w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

/** Carroceria "fantasma": só o contorno de Fresnel, aditivo, sem escrever profundidade. */
export function ghostMaterial({ color = 0xa8dcff, rim = 0.9, fill = 0.012, power = 2.4 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uRim: { value: rim }, uFill: { value: fill }, uPow: { value: power } },
    vertexShader: fresnelVert,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uRim; uniform float uFill; uniform float uPow;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), uPow);
        gl_FragColor = vec4(uColor * (f * uRim + uFill), 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

const techCache = new Map();
/** Componente interno sólido: preenchimento escuro + contorno luminoso + linhas de nível. */
export function techMaterial(category = 'structure') {
  if (techCache.has(category)) return techCache.get(category);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(CATEGORY_COLORS[category] ?? 0x9fd4ff) },
      uFocus: focus[category] ?? { value: 0 },
      uTime: xrayUniforms.uTime,
    },
    vertexShader: fresnelVert,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uFocus; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(vV);
        float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
        float f = pow(1.0 - ndv, 2.2);
        float contour = smoothstep(0.9, 1.0, fract(vW.y * 7.0)) * 0.22;
        float sweep = smoothstep(0.0, 0.08, 0.08 - abs(fract(vW.z * 0.08 - uTime * 0.18) - 0.5)) * 0.35;
        float pulse = 0.5 + 0.5 * sin(uTime * 3.2);
        vec3 base = uColor * (0.02 + 0.035 * max(n.y, 0.0));
        vec3 c = base + uColor * (f * 0.95 + contour + sweep * f);
        c *= 1.0 + uFocus * (1.1 + 0.9 * pulse);
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
  techCache.set(category, m);
  return m;
}

const edgeCache = new Map();
export function edgeMaterial(opacity = 0.32, color = 0xb8e4ff) {
  const key = `${opacity}-${color}`;
  if (edgeCache.has(key)) return edgeCache.get(key);
  const m = new THREE.LineBasicMaterial({
    color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  edgeCache.set(key, m);
  return m;
}

/** Combustível dentro do tanque: descarta acima do nível (com inclinação do "balanço"). */
export function fuelMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLevel: { value: 0.1 },
      uTilt: { value: 0 },
      uColor: { value: new THREE.Color(CATEGORY_COLORS.fuel) },
      uFocus: focus.fuel,
      uTime: xrayUniforms.uTime,
    },
    vertexShader: fresnelVert,
    fragmentShader: /* glsl */ `
      uniform float uLevel; uniform float uTilt; uniform vec3 uColor; uniform float uFocus; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying vec3 vL;
      void main() {
        // Geometria local: y = altura, z = comprimento do tanque
        float surface = uLevel + uTilt * vL.z + 0.012 * sin(vL.z * 9.0 + uTime * 2.6);
        if (vL.y > surface) discard;
        float f = pow(1.0 - clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.6);
        float edge = smoothstep(0.035, 0.0, surface - vL.y);
        vec3 c = uColor * (0.18 + f * 0.9 + edge * 1.6);
        c *= 1.0 + uFocus * 1.4;
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Barramento CAN: pulsos de dados percorrendo o tubo. */
export function busMaterial(color = 0x8be6f2) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: xrayUniforms.uTime, uFocus: focus.tele },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uTime; uniform float uFocus;
      varying vec2 vUv;
      void main() {
        float p = fract(vUv.x * 9.0 - uTime * 0.9);
        float pulse = smoothstep(0.86, 0.98, p) * (1.0 - smoothstep(0.98, 1.0, p));
        vec3 c = uColor * (0.18 + pulse * 2.4) * (1.0 + uFocus * 1.5);
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Linhas simples aditivas para cones de câmera, anéis de sinal etc. */
export function glowLineMaterial(color = 0xbff4ff, opacity = 0.5) {
  return new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
}

export function glowMeshMaterial(color = 0x8be6f2, opacity = 0.25) {
  return new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
}
