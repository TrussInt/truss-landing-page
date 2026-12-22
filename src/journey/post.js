// Acabamento da jornada: brilho, curva de tons, aberração cromática, reflexos de lente, grão
// e a dissolução granulada que troca uma cena pela outra.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { NOISE } from '../cinema/glsl.js';

const FINAL = {
  name: 'JourneyFinal',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 }, uAspect: { value: 1.78 },
    uCA: { value: 0.6 }, uVig: { value: 0.35 }, uGrain: { value: 0.035 },
    uBlur: { value: 0 }, // desfoque do convite final (feito aqui: o filter do CSS travava celulares)
    uDis: { value: 0 }, uDisColor: { value: new THREE.Color(0, 0, 0) },
    uFlare: { value: new THREE.Vector4(0.3, 0.86, 0, 0) }, // x, y, brilho quente, arco-íris
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uAspect, uCA, uVig, uGrain, uDis, uBlur; uniform vec3 uDisColor; uniform vec4 uFlare;
    varying vec2 vUv;
    ${NOISE}
    vec3 curve(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main() {
      vec2 d = vUv - 0.5;
      vec2 da = d * vec2(uAspect, 1.0);
      float r2 = dot(da, da);
      vec2 px = floor(gl_FragCoord.xy / 1.5);
      vec2 nv = vec2(hash12(px + fract(uTime) * 61.0), hash12(px.yx + 37.0 + fract(uTime) * 53.0)) - 0.5;
      float n = fbm3(vUv * vec2(uAspect, 1.0) * 5.0 + uTime * 0.12);
      // dissolução: a imagem se espalha em grãos, com as cores se separando
      vec2 off = nv * uDis * uDis * 0.16 + d * uDis * 0.12 * (n - 0.3);
      vec2 ca = d * (r2 * 0.02 * uCA + uDis * 0.045);
      vec3 col = vec3(texture2D(tDiffuse, vUv + off + ca).r, texture2D(tDiffuse, vUv + off).g, texture2D(tDiffuse, vUv + off - ca).b);

      if (uBlur > 0.002) {
        vec3 sum = col; float a = hash12(gl_FragCoord.xy) * 1.2;
        for (int i = 1; i < 28; i++) {
          float k = float(i), g = a + k * 2.39996;
          sum += min(texture2D(tDiffuse, vUv + vec2(cos(g) / uAspect, sin(g)) * sqrt(k / 28.0) * 0.027 * uBlur).rgb, 4.0);
        }
        col = sum / 28.0;
      }

      // reflexos de lente: mancha quente e meia-lua de arco-íris
      vec2 fa = (vUv - uFlare.xy) * vec2(uAspect, 1.0);
      col += vec3(0.3, 0.14, 0.06) * exp(-dot(fa, fa) * 11.0) * uFlare.z;
      vec2 fb = (vUv - (1.0 - uFlare.xy) * vec2(1.12, 1.9) - vec2(0.02, 0.18)) * vec2(uAspect * 1.9, 0.92);
      float rb = length(fb);
      vec3 rainbow = vec3(exp(-pow((rb - 0.17) / 0.035, 2.0)), exp(-pow((rb - 0.145) / 0.03, 2.0)), exp(-pow((rb - 0.115) / 0.035, 2.0)));
      col += rainbow * smoothstep(-0.02, 0.14, fb.x) * 0.16 * uFlare.w;

      col = toSRGB(curve(max(col, 0.0)));
      col *= 1.0 - uVig * smoothstep(0.25, 1.15, r2);
      col += (hash12(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * uGrain;
      col = mix(col, uDisColor + nv.x * 0.02, smoothstep(0.32, 0.86, uDis + (n - 0.5) * 0.34 * step(0.001, uDis)));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export function createPost(renderer, { samples = 4, bloom = true } = {}) {
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }));
  const render = new RenderPass(new THREE.Scene(), new THREE.Camera());
  composer.addPass(render);
  const glow = bloom ? new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.6, 1.0) : null;
  if (glow) composer.addPass(glow);
  const final = new ShaderPass(FINAL);
  composer.addPass(final);
  return {
    u: final.uniforms,
    setBloom(strength, threshold = 1) { if (glow) { glow.strength = strength; glow.threshold = threshold; glow.enabled = strength > 0.01; } },
    setSize(w, h, pr) { composer.setPixelRatio(pr); composer.setSize(w, h); final.uniforms.uAspect.value = w / h; },
    render(scene, camera) { render.scene = scene; render.camera = camera; composer.render(); },
  };
}
