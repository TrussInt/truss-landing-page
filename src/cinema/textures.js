// Texturas procedurais e "desgaste de estrada" para dar realismo ao caminhão sem arquivos externos.
import * as THREE from 'three';
import { NOISE } from './glsl.js';

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
};

/** Pneu: banda de rodagem com blocos e sulcos + flancos com anéis concêntricos (invariantes à rotação). */
export function tireTexture() {
  const [c, g] = canvas(1024, 256);
  g.fillStyle = '#2a2b2e';
  g.fillRect(0, 0, c.width, c.height);
  // flancos: anéis finos (linhas horizontais = mesmo raio)
  for (let y = 0; y < c.height; y++) {
    const v = y / c.height;
    const inTread = v > 0.42 && v < 0.6;
    if (inTread) continue;
    const l = 36 + Math.sin(y * 0.9) * 6 + (Math.random() - 0.5) * 6;
    g.fillStyle = `rgb(${l},${l},${l + 2})`;
    g.fillRect(0, y, c.width, 1);
  }
  // banda de rodagem: sulcos circunferenciais + blocos transversais em zigue-zague
  const y0 = c.height * 0.42, y1 = c.height * 0.6;
  g.fillStyle = '#1b1c1e';
  g.fillRect(0, y0, c.width, y1 - y0);
  g.fillStyle = '#0c0c0d';
  [0.25, 0.5, 0.75].forEach((f) => g.fillRect(0, y0 + (y1 - y0) * f - 2, c.width, 4));
  for (let x = 0; x < c.width; x += 14) {
    g.beginPath();
    g.moveTo(x, y0); g.lineTo(x + 5, y0 + (y1 - y0) * 0.5); g.lineTo(x, y1);
    g.lineWidth = 2.5; g.strokeStyle = '#0a0a0b'; g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Alumínio escovado: estrias finas ao longo do comprimento do tanque. */
export function brushedTexture() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 512;
    const l = 110 + Math.random() * 60;
    g.fillStyle = `rgba(${l},${l},${l},${(0.05 + Math.random() * 0.12).toFixed(3)})`;
    g.fillRect(x, 0, 1 + Math.random(), 512);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  t.anisotropy = 8;
  return t;
}

/** Ruído fino para variação de rugosidade (verniz com micro-imperfeições). */
export function noiseTexture(size = 256) {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = 110 + Math.random() * 40;
    img.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}

/** Sujeira da lona: escorridos verticais e pó acumulado junto ao chassi. */
export function paintCurtainDirt(g, w, h) {
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * w;
    const len = h * (0.08 + Math.random() * 0.35);
    const grad = g.createLinearGradient(0, h, 0, h - len);
    const a = 0.05 + Math.random() * 0.1;
    grad.addColorStop(0, `rgba(58,48,38,${a})`);
    grad.addColorStop(1, 'rgba(58,48,38,0)');
    g.fillStyle = grad;
    g.fillRect(x, h - len, 1 + Math.random() * 3, len);
  }
  const dust = g.createLinearGradient(0, h, 0, h * 0.62);
  dust.addColorStop(0, 'rgba(70,58,46,0.35)');
  dust.addColorStop(1, 'rgba(70,58,46,0)');
  g.fillStyle = dust;
  g.fillRect(0, h * 0.62, w, h * 0.38);
  // leve desbotamento no topo (sol)
  const fade = g.createLinearGradient(0, 0, 0, h * 0.25);
  fade.addColorStop(0, 'rgba(255,250,240,0.07)');
  fade.addColorStop(1, 'rgba(255,250,240,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h * 0.25);
}

/**
 * Desgaste de estrada em qualquer MeshStandard/Physical: respingos e pó que aumentam
 * perto do solo, escorridos verticais e micro-variação de rugosidade.
 * @param {THREE.Material} m
 * @param {{amount?:number, top?:number, dirt?:number[], micro?:number}} o
 */
export function addRoadWear(m, { amount = 0.6, top = 1.6, dirt = [0.11, 0.095, 0.08], micro = 0.06 } = {}) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    s.uniforms.uWear = { value: amount };
    s.uniforms.uWearTop = { value: top };
    s.uniforms.uDirt = { value: new THREE.Color(...dirt) };
    s.uniforms.uMicro = { value: micro };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWearW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWearW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWearW; uniform float uWear; uniform float uWearTop; uniform vec3 uDirt; uniform float uMicro;
        ${NOISE}
        float wearAmt;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float h = 1.0 - smoothstep(0.12, uWearTop, vWearW.y);
          vec2 p = vec2(vWearW.x + vWearW.z, vWearW.y);
          float blot = fbm3(p * vec2(2.2, 3.0));
          float streak = vnoise(vec2((vWearW.x + vWearW.z) * 9.0, vWearW.y * 0.7));
          wearAmt = clamp(h * (0.35 + 0.75 * blot) + streak * 0.25 * h, 0.0, 1.0) * uWear;
          if (!(wearAmt >= 0.0 && wearAmt <= 1.0)) wearAmt = 0.0; // proteção contra NaN em algumas GPUs
          diffuseColor.rgb = mix(diffuseColor.rgb, uDirt, wearAmt);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(roughnessFactor, 0.9, wearAmt * 0.85) + (vnoise(vWearW.xy * 38.0 + vWearW.z * 17.0) - 0.5) * uMicro, 0.02, 1.0);`);
  };
  m.customProgramCacheKey = () => `wear-${amount}-${top}-${micro}`;
  m.needsUpdate = true;
  return m;
}
