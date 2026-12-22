// Pipeline de pós-processamento:
//  1. cena normal  → rtScene (HDR, MSAA)
//  2. camada raio-X → rtXray  (mesma câmera, mesma geometria → alinhamento exato)
//  3. composição: máscara orgânica do cursor + varredura global + reflexos de lente
//  4. bloom → tone mapping (ACES) → grão, aberração cromática e vinheta
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { NOISE } from './glsl.js';
import { XRAY_LAYER } from './xray.js';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const CompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tScene: { value: null },
    tXray: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uPR: { value: 1 },
    uTime: { value: 0 },
    uLens: { value: new THREE.Vector3(-1000, -1000, 0) },
    uLensAmt: { value: 0 },
    uVel: { value: new THREE.Vector2() },
    uScan: { value: 0 },
    uScanAmt: { value: 0 },
    uSun: { value: new THREE.Vector2(0.1, 0.9) },
    uSunVis: { value: 1 },
    uHalo: { value: new THREE.Vector3(0.3, 1, 0) },
    uHeadA: { value: new THREE.Vector3() },
    uHeadB: { value: new THREE.Vector3() },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tScene, tXray;
    uniform vec2 uRes; uniform float uPR; uniform float uTime;
    uniform vec3 uLens; uniform float uLensAmt; uniform vec2 uVel;
    uniform float uScan; uniform float uScanAmt;
    uniform vec2 uSun; uniform float uSunVis; uniform vec3 uHalo;
    uniform vec3 uHeadA, uHeadB;
    varying vec2 vUv;
    ${NOISE}

    vec3 spectrum(float t) {
      t = clamp(t, 0.0, 1.0);
      return clamp(vec3(abs(t * 6.0 - 3.0) - 1.0, 2.0 - abs(t * 6.0 - 2.0), 2.0 - abs(t * 6.0 - 4.0)), 0.0, 1.0);
    }

    vec3 headFlare(vec3 h, vec2 uv, float asp) {
      if (h.z <= 0.001) return vec3(0.0);
      vec2 th = (uv - h.xy) * vec2(asp, 1.0);
      float dh = length(th);
      vec3 c = vec3(0.85, 0.92, 1.0) * exp(-dh * 55.0) * 0.9;
      c += vec3(0.45, 0.66, 1.0) * exp(-abs(th.y) * 240.0) * exp(-abs(th.x) * 6.0) * 0.55;
      float rr = (dh - 0.045) / 0.01;
      c += spectrum(0.5 + rr * 0.18) * exp(-rr * rr) * 0.07;
      return c * h.z;
    }

    void main() {
      vec2 uv = vUv;
      vec2 px = uv * uRes;
      float asp = uRes.x / uRes.y;

      /* ---- máscara da lente (segue o cursor, deforma-se com a velocidade) ---- */
      vec2 d = px - uLens.xy;
      float vl = length(uVel);
      if (vl > 0.5) {
        vec2 vn = uVel / vl;
        float al = dot(d, vn);
        vec2 pp = d - vn * al;
        al /= 1.0 + min(vl * 0.012, 0.45);
        d = vn * al + pp;
      }
      float ang = atan(d.y, d.x);
      float wob = (vnoise(vec2(ang * 1.3 + 10.0, uTime * 0.5)) - 0.5) * 0.14 + sin(ang * 3.0 + uTime * 1.1) * 0.02;
      float R = max(uLens.z * (1.0 + wob), 1.0);
      float dist = length(d);
      float lens = (1.0 - smoothstep(R - 10.0 * uPR, R, dist)) * uLensAmt;

      /* ---- varredura global (capítulos técnicos) ---- */
      float scanEdge = uScan + (vnoise(vec2(uv.y * 14.0, uTime * 0.8)) - 0.5) * 0.012;
      float scan = (1.0 - smoothstep(scanEdge - 0.004, scanEdge, uv.x)) * uScanAmt;
      float m = max(lens, scan);

      /* ---- refração na borda da lente ---- */
      float edgeK = smoothstep(R * 0.55, R, dist) * lens;
      vec2 refr = (dist > 0.0 ? d / dist : vec2(0.0)) * edgeK * 9.0 * uPR / uRes;
      vec3 base = texture2D(tScene, uv).rgb;
      vec3 baseR = texture2D(tScene, uv - refr).rgb;
      vec3 xr = vec3(texture2D(tXray, uv - refr).r, texture2D(tXray, uv - refr * 1.25).g, texture2D(tXray, uv - refr * 1.5).b);

      float lum = dot(baseR, vec3(0.3, 0.55, 0.15));
      vec3 blueprint = vec3(0.035, 0.07, 0.13) * pow(max(lum, 0.0), 0.8) * 1.15 + baseR * 0.025;
      float sl = 0.5 + 0.5 * sin(px.y * 3.14159 / (1.5 * uPR));
      vec3 xv = blueprint * (0.85 + 0.15 * sl) + xr;
      vec3 col = mix(base, xv, m);

      /* ---- anel, marcações e brilho interno da lente ---- */
      float ring = exp(-pow((dist - R) / (1.1 * uPR), 2.0)) * uLensAmt;
      float a01 = fract((ang + uTime * 0.12) / 6.28318 + 1.0);
      float tk = smoothstep(0.84, 0.94, abs(fract(a01 * 72.0) - 0.5) * 2.0);
      float maj = smoothstep(0.97, 0.995, abs(fract(a01 * 8.0) - 0.5) * 2.0);
      float tickLen = mix(4.0, 9.0, maj) * uPR;
      float band = step(R + 6.0 * uPR, dist) * (1.0 - step(R + 6.0 * uPR + tickLen, dist));
      float ticks = max(tk * 0.6, maj) * band * uLensAmt;
      float inner = smoothstep(R * 0.5, R, dist) * lens;
      col += vec3(0.55, 0.86, 1.0) * (ring * 1.3 + ticks * 0.5) + vec3(0.25, 0.55, 1.0) * inner * 0.05;
      // linha da varredura
      float scanLine = exp(-pow((uv.x - scanEdge) * uRes.x / (2.2 * uPR), 2.0)) * uScanAmt * step(0.002, uScan) * step(uScan, 0.998);
      col += vec3(0.6, 0.9, 1.0) * scanLine * 2.2;

      /* ---- reflexos de lente do sol ---- */
      vec2 toS = (uv - uSun) * vec2(asp, 1.0);
      float ds = length(toS);
      vec3 fl = vec3(1.0, 0.6, 0.32) * (0.02 * exp(-ds * 4.0) + 0.2 * exp(-ds * 20.0));
      fl += vec3(0.45, 0.62, 1.0) * exp(-abs(toS.y) * 120.0) * exp(-abs(toS.x) * 2.0) * 0.32;
      vec2 axis = vec2(0.5) - uSun;
      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float k = 0.55 + fi * 0.42;
        vec2 gp = uSun + axis * k;
        float sz = 0.018 + 0.035 * fract(fi * 0.618 + 0.31);
        float gd = length((uv - gp) * vec2(asp, 1.0));
        float disc = smoothstep(sz, sz * 0.55, gd);
        float rim = exp(-pow((gd - sz) / (sz * 0.12), 2.0));
        fl += spectrum(fract(fi * 0.27 + 0.12)) * (disc * 0.02 + rim * 0.03);
      }
      // halo de arco-íris que viaja em direção ao caminhão
      vec2 hc = vec2(0.5) + axis * uHalo.x;
      vec2 hv = (uv - hc) * vec2(asp, 1.0);
      float hd = length(hv);
      float hr = 0.44;
      float tt = (hd - hr) / 0.045;
      float bandH = exp(-tt * tt * 0.8);
      float axAng = atan(axis.y, axis.x * asp);
      float ha = atan(hv.y, hv.x);
      float arc = pow(max(cos(ha - axAng - uHalo.z), 0.0), 2.5);
      float shimmer = 0.75 + 0.25 * vnoise(vec2(ha * 3.0, uTime * 0.4));
      fl += spectrum(0.5 + tt * 0.21) * bandH * arc * shimmer * uHalo.y * 0.2;
      col += fl * uSunVis;

      /* ---- faróis ---- */
      col += headFlare(uHeadA, uv, asp) + headFlare(uHeadB, uv, asp);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uCA: { value: 0.012 },
    uGrain: { value: 0.045 },
    uVig: { value: 0.6 },
    uFade: { value: 0 },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTime;
    uniform float uCA; uniform float uGrain; uniform float uVig; uniform float uFade;
    varying vec2 vUv;
    float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main() {
      vec2 uv = vUv;
      vec2 d = uv - 0.5;
      vec2 off = d * dot(d, d) * uCA * 4.0;
      vec3 c;
      c.r = texture2D(tDiffuse, uv - off).r;
      c.g = texture2D(tDiffuse, uv).g;
      c.b = texture2D(tDiffuse, uv + off).b;
      float v = smoothstep(1.0, 0.25, length(d * vec2(1.0, 1.2)));
      c *= mix(1.0, v, uVig);
      c += (h12(uv * uRes + fract(uTime * 7.31) * 311.0) - 0.5) * uGrain;
      c = mix(c, vec3(0.043, 0.071, 0.125), uFade); // fundo principal #0B1220
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

export function createPost(renderer, { samples = 4, bloom = true } = {}) {
  const size = new THREE.Vector2();
  const mk = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
  const rtScene = mk();
  const rtXray = mk();

  const composer = new EffectComposer(renderer);
  const composite = new ShaderPass(CompositeShader);
  composite.uniforms.tScene.value = rtScene.texture;
  composite.uniforms.tXray.value = rtXray.texture;
  composer.addPass(composite);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.12, 3.0);
  bloomPass.enabled = bloom;
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  const final = new ShaderPass(FinalShader);
  composer.addPass(final);

  let xrayCleared = false;

  function setSize(w, h, pr) {
    renderer.getDrawingBufferSize(size);
    rtScene.setSize(size.x, size.y);
    rtXray.setSize(size.x, size.y);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    composite.uniforms.uRes.value.set(size.x, size.y);
    composite.uniforms.uPR.value = pr;
    final.uniforms.uRes.value.set(size.x, size.y);
  }

  function render(scene, camera, { xray }) {
    const prevBg = scene.background;
    renderer.setRenderTarget(rtScene);
    renderer.clear();
    camera.layers.set(0);
    renderer.render(scene, camera);

    if (xray) {
      renderer.setRenderTarget(rtXray);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      camera.layers.set(XRAY_LAYER);
      scene.background = null;
      renderer.render(scene, camera);
      scene.background = prevBg;
      camera.layers.set(0);
      xrayCleared = false;
    } else if (!xrayCleared) {
      renderer.setRenderTarget(rtXray);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      xrayCleared = true;
    }
    renderer.setRenderTarget(null);
    composer.render();
  }

  return { composer, composite: composite.uniforms, final: final.uniforms, bloom: bloomPass, setSize, render };
}
