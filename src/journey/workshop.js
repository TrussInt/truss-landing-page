// Cena 4 — a oficina digital: almoxarifado dos dois lados, caminhão sob o cone de luz
// e o conjunto de roda que sai dele, se abre em peças e vira a ficha da ordem de serviço.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { NOISE } from '../cinema/glsl.js';
import { buildWheel } from './wheel.js';
import { clamp, ease, easeInOut, easeOut, lerp, panelEnv, seeded, span } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- prateleiras do almoxarifado ---------- */
function buildShelves() {
  const rnd = seeded(17);
  const g = new THREE.Group();
  const frame = [], boxes = [], strips = [], tires = [], tubes = [], leds = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const mat = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => m4.clone().compose(V(x, y, z), q.clone().setFromEuler(e.set(rx, ry, rz)), V(sx, sy, sz));
  const W = 3.6, H = 5.6, D = 1.5, LV = 6;
  const unit = (cx, cz) => {
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => frame.push(mat(cx + sx * W / 2, H / 2, cz + sz * D / 2, 0.09, H, 0.09))));
    frame.push(mat(cx, H / 2, cz - D / 2, W, H, 0.03));
    [-1, 1].forEach((sx) => frame.push(mat(cx + sx * W / 2, H / 2, cz, 0.03, H, D)));
    for (let l = 0; l <= LV; l++) {
      const y = 0.18 + l * ((H - 0.3) / LV);
      frame.push(mat(cx, y, cz, W, 0.06, D));
      if (l === LV) continue;
      if (l) strips.push(mat(cx, y - 0.05, cz + D / 2 - 0.06, W - 0.2, 0.018, 0.02));
      leds.push([cx - W / 2 + 0.12, y + 0.02, cz + D / 2 + 0.06], [cx - W / 2 + 0.2, y + 0.02, cz + D / 2 + 0.06]);
      const kind = rnd();
      let x = cx - W / 2 + 0.22;
      if (kind < 0.24 && l < 4) { while (x < cx + W / 2 - 0.4) { tires.push(mat(x + 0.14, y + 0.42, cz + 0.1, 1, 1, 1, 0, Math.PI / 2)); x += 0.3; } continue; }
      while (x < cx + W / 2 - 0.3) {
        const w = 0.22 + rnd() * 0.4, h = 0.2 + rnd() * 0.46, d = 0.5 + rnd() * 0.5;
        if (x + w > cx + W / 2 - 0.1) break;
        if (rnd() < 0.2) tubes.push(mat(x + 0.13, y + 0.23, cz + 0.35, 0.13, 0.4, 0.13));
        else if (rnd() < 0.88) boxes.push(mat(x + w / 2, y + 0.03 + h / 2, cz + D / 2 - d / 2 - 0.1, w, h, d));
        x += w + 0.05 + rnd() * 0.1;
      }
    }
  };
  for (let i = 0; i < 7; i++) [-1, 1].forEach((s) => { unit(s * 5.4, 6 - i * 4.4); if (i > 1) unit(s * 9.4, 6 - i * 4.4); });
  const inst = (geo, material, list, color) => {
    const im = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((m, i) => { im.setMatrixAt(i, m); if (color) im.setColorAt(i, color()); });
    im.frustumCulled = false;
    g.add(im);
  };
  const c = new THREE.Color();
  inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x17181a, metalness: 0.75, roughness: 0.45 }), frame);
  inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.05 }), boxes, () => c.set(['#7d5a32', '#6a4b2a', '#8f6a3d', '#39342e', '#4b4f55', '#2b3440'][(rnd() * 6) | 0]));
  inst(new THREE.CylinderGeometry(1, 1, 1, 20), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.7 }), tubes, () => c.set(['#c98d3a', '#a9adb2', '#30343a'][(rnd() * 3) | 0]));
  inst(new THREE.TorusGeometry(0.29, 0.12, 12, 28), new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.85 }), tires);
  inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.0, 0.75) }), strips);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(leds.flat(), 3));
  g.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: new THREE.Color(1.6, 1.3, 0.9), size: 0.04 })));
  return g;
}

const FLOOR = {
  name: 'JourneyFloor',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uDim: { value: 1 } },
  vertexShader: 'uniform mat4 textureMatrix; varying vec4 vP; varying vec3 vW; void main() { vP = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uDim; varying vec4 vP; varying vec3 vW;
    ${NOISE}
    void main() {
      vec2 uv = vP.xy / vP.w;
      float dist = length(vW - cameraPosition);
      // piso polido irregular: o reflexo escorre e se quebra na vertical
      float n = fbm3(vW.xz * vec2(1.7, 0.7)), n2 = vnoise(vW.xz * vec2(9.0, 2.2));
      vec3 r = vec3(0.0); float tw = 0.0;
      for (int i = 0; i < 7; i++) {
        float k = float(i) / 6.0 - 0.5;
        vec2 o = vec2((n - 0.5) * 0.03 + (n2 - 0.5) * 0.007, k * 0.09 + (n2 - 0.5) * 0.012) * clamp(7.0 / dist, 0.25, 1.4);
        float w = 1.0 - abs(k) * 1.4; r += texture2D(tDiffuse, uv + o).rgb * w; tw += w;
      }
      r /= tw;
      vec2 tile = abs(fract(vW.xz / vec2(3.0, 3.0) + 0.5) - 0.5) * 3.0;
      float seam = 1.0 - smoothstep(0.012, 0.03 + dist * 0.0012, min(tile.x, tile.y));
      vec3 v = normalize(cameraPosition - vW);
      float fres = 0.16 + 0.6 * pow(1.0 - max(v.y, 0.0), 4.0);
      vec3 col = vec3(0.012, 0.011, 0.01) * (0.7 + 0.6 * n) + min(r, vec3(3.0)) * fres * (0.55 + 0.45 * n2);
      // poça de luz sob o cone
      float pool = exp(-dot(vW.xz - vec2(0.0, -11.5), vW.xz - vec2(0.0, -11.5)) / 26.0);
      col += vec3(0.2, 0.125, 0.055) * pool * (0.55 + 0.45 * n);
      col = mix(col, vec3(0.0), seam * 0.75);
      col *= exp(-max(0.0, dist - 14.0) * 0.045) * uDim;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function createWorkshopScene({ low = false } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.FogExp2(0x020201, 0.032);
  const camera = new THREE.PerspectiveCamera(36, 1.78, 0.1, 120);
  const shelves = buildShelves();
  scene.add(shelves);

  const floorGeo = new THREE.PlaneGeometry(60, 70);
  let floor;
  if (low) {
    floor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ color: 0x0a0908, roughness: 0.4, metalness: 0.4 }));
  } else {
    floor = new Reflector(floorGeo, { textureWidth: 768, textureHeight: 512, multisample: 0, clipBias: 0.002, shader: FLOOR });
  }
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -12;
  scene.add(floor);

  /* cone de luz sobre o caminhão */
  const coneU = { uK: { value: 1 }, uTime: { value: 0 } };
  const cone = new THREE.Mesh(new THREE.PlaneGeometry(13, 11.5), new THREE.ShaderMaterial({
    uniforms: coneU,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uK, uTime; varying vec2 vUv; ${NOISE}
      void main() {
        float y = 1.0 - vUv.y; float hw = 0.012 + y * 0.46; float x = abs(vUv.x - 0.5);
        float body = smoothstep(hw, hw - 0.012 - y * 0.03, x);
        float core = exp(-x * x / (hw * hw) * 1.6);
        float smoke = 0.75 + 0.5 * fbm3(vUv * vec2(5.0, 3.0) + vec2(0.0, uTime * 0.05));
        float k = body * (0.35 + 0.65 * core) * smoke * (1.0 - smoothstep(0.72, 1.0, y)) * (0.35 + 0.65 * smoothstep(0.0, 0.4, y));
        gl_FragColor = vec4(vec3(1.0, 0.68, 0.32) * k * 0.3 * uK, 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  cone.position.set(0, 5.75, -15.6);
  scene.add(cone);
  const spot = new THREE.SpotLight(0xffdca6, 330, 30, 0.42, 0.7, 1.7);
  spot.position.set(0, 13, -9.5); spot.target.position.set(0, 0, -12.5);
  scene.add(spot, spot.target);
  const front = new THREE.SpotLight(0xffb878, 42, 26, 0.5, 0.9, 1.6);
  front.position.set(-3.5, 6, -2); front.target.position.set(0, 1.6, -12);
  scene.add(front, front.target);
  const sideL = new THREE.PointLight(0xffb060, 26, 13); sideL.position.set(-2.8, 3.4, 1);
  const sideR = sideL.clone(); sideR.position.x = 2.8;
  scene.add(sideL, sideR, new THREE.HemisphereLight(0x554838, 0x0a0806, 0.5));

  /* poeira na luz */
  const rnd = seeded(5), DUST = 170, dp = new Float32Array(DUST * 3), seedv = [];
  for (let i = 0; i < DUST; i++) { seedv.push([(rnd() - 0.5) * 14, rnd() * 7, -14 + rnd() * 17, rnd() * 6.28, 0.1 + rnd() * 0.2]); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dustMat = new THREE.PointsMaterial({ size: 0.055, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1.5, 1.1, 0.65), fog: false });
  dustMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5));'); };
  const dust = new THREE.Points(dg, dustMat); dust.frustumCulled = false;
  scene.add(dust);

  /* roda em primeiro plano, com luz própria */
  const wheel = buildWheel();
  const rig = new THREE.Group();
  rig.add(wheel.root);
  scene.add(rig);
  const wKey = new THREE.SpotLight(0xfff1dc, 0, 14, 0.7, 0.8, 1.5);
  const wRim = new THREE.PointLight(0xffa548, 0, 9);
  const wCool = new THREE.PointLight(0x9fc4ff, 0, 9);
  scene.add(wKey, wKey.target, wRim, wCool);

  /* véu escuro entre a roda e o fundo, para as peças e o texto lerem bem */
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), new THREE.MeshBasicMaterial({ color: 0x040302, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  shade.renderOrder = 5;
  scene.add(shade);

  const TRUCK = V(0, 0, -15.6);
  const from = V(-1.15, 0.6, -13.3);
  const at = V(0, 0, 0), cam = V(0, 0, 0);
  let spin = 0;

  return {
    scene, camera, wheel, TRUCK,
    /** o caminhão é um só, emprestado entre a oficina e o estúdio */
    adopt(truck) { scene.add(truck.root); truck.root.position.copy(TRUCK); truck.root.rotation.set(0, 0, 0); truck.root.scale.setScalar(1); },
    bake(renderer) {
      scene.environment = panelEnv(renderer, 0x050403, [
        { size: [10, 4], color: 0xffe2b8, k: 5, pos: [0, 14, 4] },
        { size: [2, 12], color: 0xffb35c, k: 4.5, pos: [-13, 3, 5] },
        { size: [2, 12], color: 0xffb35c, k: 4.5, pos: [13, 3, 5] },
        { size: [8, 3], color: 0xdfeaff, k: 1.6, pos: [3, 4, 15] },
        { size: [14, 1.2], color: 0xffd9a0, k: 2.4, pos: [0, -6, 12] },
      ]);
      scene.environmentIntensity = 0.55;
    },
    update({ u, t, dt, aspect, pointer, drag, still }) {
      const portrait = aspect < 0.9;
      const dolly = easeInOut(span(u, 8.0, 9.55)), pull = easeInOut(span(u, 9.35, 9.95));
      const second = easeInOut(span(u, 10.6, 11.0));
      cam.set(pointer.x * 0.35, lerp(2.7, 2.05, dolly) - pointer.y * 0.12, lerp(12.5, 1.6, dolly));
      camera.position.copy(cam);
      camera.lookAt(0, lerp(1.9, 2.15, dolly), -14);
      camera.fov = portrait ? 52 : 36; camera.aspect = aspect; camera.updateProjectionMatrix();

      const dim = 1 - pull * 0.72;
      coneU.uK.value = dim; coneU.uTime.value = t;
      spot.intensity = 330 * (1 - pull * 0.8); front.intensity = 42 * (1 - pull * 0.85);
      if (!low) floor.material.uniforms.uDim.value = 1 - pull * 0.55;
      for (let i = 0; i < DUST; i++) {
        const [x, y, z, ph, sp] = seedv[i];
        dp[i * 3] = x + Math.sin(t * sp + ph) * 0.4; dp[i * 3 + 1] = (y + (still ? 0 : t * sp * 0.25)) % 7; dp[i * 3 + 2] = z + Math.cos(t * sp * 0.7 + ph) * 0.4;
      }
      dg.attributes.position.needsUpdate = true;

      // a roda sai do eixo dianteiro e vem até a câmera
      rig.visible = pull > 0.001;
      at.set(portrait ? 0 : 0.1, portrait ? 2.25 : 2.02, cam.z - 6.1);
      if (second > 0) at.lerp(V(portrait ? 0 : -0.62, portrait ? 1.95 : 1.12, cam.z - (portrait ? 5.6 : 4.9)), second);
      rig.position.lerpVectors(from, at, pull);
      rig.position.y += Math.sin(pull * Math.PI) * 0.5 + (still ? 0 : Math.sin(t * 0.8) * 0.015);
      const explode = easeInOut(span(u, 9.7, 10.15)) * (1 - easeInOut(span(u, 10.55, 10.95)));
      wheel.explode(explode * (portrait ? 0.42 : 0.62));
      if (!still) spin += dt * 0.12;
      const sw = portrait ? 0.74 : 0.84;
      rig.scale.setScalar(lerp(0.5, lerp(sw, sw * 1.32, second), pull));
      rig.rotation.set(
        lerp(0, 0.42, pull) + drag.y,
        lerp(Math.PI, -1.0 + span(u, 9.9, 10.6) * 0.38, pull) + drag.x + pointer.x * 0.12,
        lerp(0, -0.5, pull), 'XYZ',
      );
      if (second > 0) { rig.rotation.set(-lerp(0, 0.92, second) + lerp(0.42, 0, second) + drag.y, lerp(-0.62, -Math.PI / 2, second) + drag.x + pointer.x * 0.1, lerp(-0.5, 0, second)); }
      wheel.root.rotation.x = spin;
      wKey.position.set(rig.position.x + 2.2, rig.position.y + 4, rig.position.z + 3.4); wKey.target.position.copy(rig.position);
      wRim.position.set(rig.position.x - 2.6, rig.position.y - 0.4, rig.position.z - 1.4);
      wCool.position.set(rig.position.x + 2.4, rig.position.y - 1.2, rig.position.z + 2.4);
      wKey.intensity = lerp(20, 40, second) * pull; wRim.intensity = 16 * pull; wCool.intensity = 5 * pull;
      shade.position.set(0, cam.y, cam.z - 7.9); shade.material.opacity = pull * ((portrait ? 0.86 : 0.72) + second * 0.08); shade.visible = pull > 0.01;
      return clamp(pull);
    },
  };
}
