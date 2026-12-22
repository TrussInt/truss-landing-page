// Cena 6 — o estúdio claro: as fitas de luz viram a imagem de uma tela curva, a tela mostra a estrada
// e o caminhão atravessa a tela para o mundo real.
import * as THREE from 'three';
import { NOISE } from '../cinema/glsl.js';
import { buildEnvironment } from '../cinema/environment.js';
import { RIBBONS } from './light.js';
import { backdrop, ease, easeInOut, easeOut, lerp, panelEnv, sceneColor, span } from './util.js';

const R = 17, ARC = 1.42, SH = 7, SY = 4.1; // raio, abertura, altura e centro da tela curva

export function createStudioScene({ pano = 2048 } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1.78, 0.1, 200);
  scene.add(backdrop(`uniform vec3 uTop, uMid, uLow; uniform float uH; varying vec2 vUv; ${NOISE}
    void main() {
      vec3 c = vUv.y > uH ? mix(uMid, uTop, smoothstep(uH, 1.0, vUv.y)) : mix(uLow, uMid, smoothstep(0.0, uH, vUv.y) * 0.9);
      c *= 1.0 - 0.1 * smoothstep(0.3, 0.75, abs(vUv.x - 0.5));
      gl_FragColor = vec4(c, 1.0);
    }`, { uTop: { value: sceneColor('#eceef0') }, uMid: { value: sceneColor('#c9cbcd') }, uLow: { value: sceneColor('#efeadd') }, uH: { value: 0.42 } }));

  const rt = new THREE.WebGLRenderTarget(pano, Math.round(pano * 0.36), { type: THREE.HalfFloatType, samples: 4 });
  const U = { uMap: { value: rt.texture }, uTime: { value: 0 }, uRoad: { value: 0 }, uAspect: { value: (R * ARC) / SH } };
  const screen = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, SH, 180, 1, true, Math.PI - ARC / 2, ARC),
    new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: 'varying vec2 vUv; void main() { vUv = vec2(1.0 - uv.x, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uMap; uniform float uTime, uRoad, uAspect; varying vec2 vUv; ${NOISE} ${RIBBONS}
        void main() {
          vec3 a = uRoad < 0.999 ? ribbons(vUv, uAspect, uTime) : vec3(0.0);
          vec3 b = texture2D(uMap, vUv).rgb * 1.25;
          float n = fbm3(vUv * vec2(9.0, 4.0));
          vec3 col = mix(a, b, smoothstep(n * 0.6, n * 0.6 + 0.4, uRoad));
          float foot = smoothstep(0.0, 0.16, vUv.y) ; // a base da tela se desfaz no piso
          gl_FragColor = vec4(col, mix(1.0, foot, uRoad));
        }`,
      // desenhada antes de tudo: o caminhão vem pela estrada da tela e atravessa sem ser cortado por ela
      side: THREE.BackSide, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  screen.position.set(0, SY, R - 9.5); // o centro da tela fica em z = -9,5
  screen.renderOrder = -2;
  scene.add(screen);

  /* sombra de contato e rastros dos faróis no piso */
  const flat = (w, d, frag, uniforms, blending) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; ${NOISE} ${frag}`,
    }));
    scene.add(m);
    return m;
  };
  const shU = { uK: { value: 0 } };
  const shadow = flat(8, 24, 'uniform float uK; void main() { vec2 p = (vUv - 0.5) * vec2(8.0, 24.0); vec2 q = max(abs(p) - vec2(0.95, 7.6), 0.0); float d = length(q); gl_FragColor = vec4(0.02, 0.022, 0.03, (exp(-d * 1.5) * 0.72 + exp(-d * 6.0) * 0.2) * uK); }', shU, THREE.NormalBlending);
  const stU = { uK: { value: 0 }, uTime: U.uTime };
  const streak = flat(20, 18, `uniform float uK, uTime; void main() {
      float y = 1.0 - vUv.y, x = (vUv.x - 0.5) * 20.0, s = 0.0;
      for (int i = 0; i < 6; i++) { float k = float(i); float sd = i < 3 ? -1.0 : 1.0; float j = mod(k, 3.0);
        float c = sd * (0.95 + y * (1.7 + j * 1.5) + y * y * (1.0 + j) + 0.1 * sin(y * 7.0 + uTime * (0.8 + j * 0.3) + k)); float d = x - c;
        s += (0.02 / (abs(d) + 0.025) + exp(-d * d * 7.0) * 0.3) * (0.6 + 0.4 * sin(y * 9.0 - uTime * 3.0 + k * 1.9)); }
      gl_FragColor = vec4(vec3(1.0, 0.9, 0.62), clamp(s * smoothstep(0.0, 0.05, y) * smoothstep(0.85, 0.15, y) * uK, 0.0, 1.0)); }`, stU, THREE.NormalBlending);
  streak.material.fragmentShader = streak.material.fragmentShader.replace('vec3(1.0, 0.9, 0.62)', 'vec3(3.2, 2.7, 1.7)');

  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-6, 12, 12);
  const back = new THREE.DirectionalLight(0xffc49a, 1.6); back.position.set(3, 5, -14);
  scene.add(key, back, new THREE.HemisphereLight(0xffffff, 0xd9d2c4, 0.9));

  let truck = null;
  return {
    scene, camera,
    adopt(tr) { truck = tr; scene.add(tr.root); },
    bake(renderer) {
      scene.environment = panelEnv(renderer, 0x8f9296, [
        { size: [26, 12], color: 0xffffff, k: 2.6, pos: [0, 18, 4] },
        { size: [3, 16], color: 0xffffff, k: 3.2, pos: [-16, 4, 8] },
        { size: [3, 16], color: 0xffffff, k: 3.2, pos: [16, 4, 8] },
        { size: [16, 3], color: 0x10141c, k: 1, pos: [0, -3, 17] },
        { size: [20, 5], color: 0xffb98a, k: 1.6, pos: [0, 4, -18] },
      ]);
      // a estrada do hero, fotografada uma única vez para a tela
      const env = buildEnvironment({ terrainSegments: 150 });
      const s = new THREE.Scene();
      s.fog = new THREE.FogExp2(0x1c212a, 0.00115);
      s.environment = env.makeEnvMap(renderer);
      s.environmentIntensity = 0.9;
      s.add(env.group);
      env.update(0, 0, { fleet: 0 });
      env.sun.castShadow = false;
      const cam = new THREE.PerspectiveCamera(30, rt.width / rt.height, 0.3, 6000);
      cam.position.set(0, 3.1, 34); cam.lookAt(0, 6.2, -40);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(prev);
      s.environment.dispose();
      s.traverse((o) => { o.geometry?.dispose(); if (o.material) [o.material].flat().forEach((m) => m.dispose()); });
    },
    update({ u, t, dt, aspect, pointer, still }) {
      const portrait = aspect < 0.9;
      U.uTime.value = t;
      const back1 = easeInOut(span(u, 14.75, 15.7)), come = easeOut(span(u, 15.2, 16.1));
      U.uRoad.value = ease(span(u, 14.85, 15.45));
      const near = 6.2, far = portrait ? 44 : aspect < 1.4 ? 34 : 27;
      const z = -9.5 + lerp(near, far, back1);
      camera.position.set(pointer.x * 0.8 * back1, lerp(SY, 2.5, back1), z);
      camera.lookAt(0, lerp(SY, portrait ? 3.7 : 3.75, back1), -9.5);
      camera.aspect = aspect; camera.updateProjectionMatrix();
      const tz = lerp(-85, 4.4, come);
      if (truck) {
        truck.root.visible = come > 0.001;
        truck.root.position.set(0, 0, tz); truck.root.rotation.y = 0;
        const v = still ? 0 : 9;
        truck.update(dt, t, still ? 0 : t * v + tz, v, { rpm: 1200, fuelLevel: 0.7, accel: 0 });
      }
      shadow.position.set(0, 0.012, tz - 5.3 + 0); shU.uK.value = ease(span(u, 15.6, 16.0));
      // a sombra só existe na frente da tela
      shadow.scale.z = Math.max(0.05, Math.min(1, (tz + 3.2 + 9.5) / 17)); shadow.position.z = tz + 3.4 - 8.3 * shadow.scale.z;
      streak.position.set(0, 0.02, tz + 3.2 + 9); stU.uK.value = ease(span(u, 15.7, 16.2));
    },
  };
}
