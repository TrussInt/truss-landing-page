// Diretor de câmera: tomadas-chave ligadas à rolagem, com transições suavizadas,
// "respiração" de drone, paralaxe do cursor e enquadramento adaptado à proporção da tela.
import * as THREE from 'three';

/**
 * Tomadas. A primeira é o hero; as seguintes acompanham os capítulos.
 * scan: 0 = cena normal, ≥1 = varredura técnica completa.
 */
export const SHOTS = [
  // lift: fração da altura da tela que o assunto sobe (o título do hero ocupa a faixa inferior)
  { id: 'hero', pos: [-11.2, 5.1, 12.8], target: [0, 2.1, -3.9], fov: 38, scan: 0, overlay: 1, lift: 0.11 },
  { id: 'intro', pos: [-9.0, 4.6, 16.5], target: [0, 2.0, -1.0], fov: 34, scan: 1.03 },
  { id: 'fleet', pos: [-170, 360, 250], target: [20, 0, -190], fov: 42, scan: 1.03, fleet: 1 },
  { id: 'tele', pos: [-5.2, 4.8, 11.5], target: [0, 2.2, 1.6], fov: 32, scan: 1.03, focus: { tele: 1, interior: 0.3 } },
  { id: 'video', pos: [-3.0, 3.5, 10.6], target: [0, 2.8, 2.6], fov: 36, scan: 1.03, focus: { camera: 1, dashcam: 1 }, cams: 1 },
  { id: 'fuel', pos: [-6.4, 1.8, 4.4], target: [-0.9, 0.85, 0.85], fov: 34, scan: 1.03, focus: { fuel: 1 } },
  { id: 'mileage', pos: [-6.4, 1.35, 5.2], target: [-0.6, 0.75, -4.8], fov: 38, scan: 1.03, focus: { wheel: 1, brakes: 0.4, drivetrain: 0.5 } },
  { id: 'maint', pos: [-6.4, 3.6, 13.2], target: [0, 1.4, 1.0], fov: 34, scan: 1.03, focus: { engine: 1, brakes: 0.8 } },
  // a jornada (e a página) termina aqui, com a tomada da manutenção mantida
];

const FOCUS_KEYS = ['structure', 'engine', 'drivetrain', 'fuel', 'tele', 'camera', 'brakes', 'cargo', 'wheel', 'interior', 'dashcam'];
const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const lerp = THREE.MathUtils.lerp;

export function createDirector(camera, { reduced = false } = {}) {
  const pos = new THREE.Vector3();
  const tgt = new THREE.Vector3();
  const curPos = new THREE.Vector3().fromArray(SHOTS[0].pos);
  const curTgt = new THREE.Vector3().fromArray(SHOTS[0].target);
  let curFov = SHOTS[0].fov;
  let curShift = 0;
  let curLift = SHOTS[0].lift ?? 0;
  let pSmooth = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), ta = new THREE.Vector3(), tb = new THREE.Vector3();
  const out = { chapter: 0, segment: 0, ease: 0, scan: 0, scanAmt: 0, overlay: 1, fleet: 0, cams: 0, fade: 0, focus: {}, progress: 0 };

  /**
   * @param {number} p progresso da rolagem 0..1
   * @param {object} o { t, dt, pointer:{x,y} (-1..1), aspect, shake }
   */
  function update(p, o) {
    const k = reduced ? 1 : 1 - Math.exp(-o.dt * 3.2);
    pSmooth += (p - pSmooth) * k;
    const n = SHOTS.length - 1;
    const seg = THREE.MathUtils.clamp(pSmooth * n, 0, n - 1e-4);
    const i = Math.floor(seg);
    const f = seg - i;
    // a câmera se move na primeira parte de cada trecho e "segura" a tomada no restante
    const e = reduced ? (f > 0.5 ? 1 : 0) : smoother(THREE.MathUtils.clamp(f / 0.62, 0, 1));
    const A = SHOTS[i], B = SHOTS[i + 1];

    a.fromArray(A.pos); b.fromArray(B.pos);
    ta.fromArray(A.target); tb.fromArray(B.target);
    pos.lerpVectors(a, b, e);
    tgt.lerpVectors(ta, tb, e);
    // arco suave entre tomadas (evita trajetórias retas e mecânicas)
    pos.y += Math.sin(e * Math.PI) * 1.2;
    let fov = lerp(A.fov, B.fov, e);

    // enquadramento: telas estreitas afastam a câmera para manter o caminhão inteiro e centralizado
    const asp = o.aspect;
    if (asp < 1.55) {
      const s = THREE.MathUtils.clamp(1.55 / asp, 1, 2.5);
      pos.sub(tgt).multiplyScalar(lerp(1, s, 0.82)).add(tgt);
      fov += (s - 1) * 4;
    }

    // respiração de drone + paralaxe do cursor
    if (!reduced) {
      const t = o.t;
      pos.x += Math.sin(t * 0.13) * 0.55 + o.pointer.x * 0.7;
      pos.y += Math.sin(t * 0.17 + 1.3) * 0.28 - o.pointer.y * 0.35;
      pos.z += Math.cos(t * 0.11) * 0.45;
      tgt.x += Math.sin(t * 0.19) * 0.12;
      tgt.y += Math.sin(t * 0.23) * 0.06 + (o.shake || 0);
    }

    const kc = reduced ? 1 : 1 - Math.exp(-o.dt * 5);
    curPos.lerp(pos, kc);
    curTgt.lerp(tgt, kc);
    curFov += (fov - curFov) * kc;
    camera.position.copy(curPos);
    camera.lookAt(curTgt);
    if (!reduced) camera.rotateZ(Math.sin(o.t * 0.09) * 0.004);
    if (Math.abs(camera.fov - curFov) > 1e-3) { camera.fov = curFov; camera.updateProjectionMatrix(); }

    // capítulos: o assunto desloca-se para a direita, abrindo espaço para o texto à esquerda
    const shiftOf = (S) => S.shift ?? (S.id === 'hero' ? 0 : 0.22);
    const wantShift = asp > 1.2 && o.width ? lerp(shiftOf(A), shiftOf(B), e) : 0;
    curShift += (wantShift - curShift) * kc;
    // elevação: o caminhão sobe no quadro para nunca ficar atrás dos textos da parte inferior
    // (em telas estreitas os textos dos capítulos também ficam embaixo, então todos sobem)
    const liftOf = (S) => S.lift ?? (asp > 1.2 ? 0 : 0.2);
    const wantLift = o.width ? lerp(liftOf(A), liftOf(B), e) * (asp > 1.2 ? 1 : 1.15) : 0;
    curLift += (wantLift - curLift) * kc;
    if (o.width) {
      if (Math.abs(curShift) > 1e-4 || Math.abs(curLift) > 1e-4) {
        camera.setViewOffset(o.width, o.height, -curShift * o.width, curLift * o.height, o.width, o.height);
      } else if (camera.view?.enabled) camera.clearViewOffset();
    }

    out.segment = i;
    out.ease = e;
    out.progress = pSmooth;
    out.chapter = f >= 0.5 ? i + 1 : i;
    out.scan = lerp(A.scan, B.scan, e);
    out.scanAmt = Math.max(A.scan, B.scan) > 0 ? 0.9 : 0;
    out.overlay = lerp(A.overlay ?? 0, B.overlay ?? 0, e);
    out.fleet = lerp(A.fleet ?? 0, B.fleet ?? 0, e);
    out.cams = lerp(A.cams ?? 0, B.cams ?? 0, e);
    out.fade = lerp(A.fade ?? 0, B.fade ?? 0, e);
    FOCUS_KEYS.forEach((key) => { out.focus[key] = lerp(A.focus?.[key] ?? 0, B.focus?.[key] ?? 0, e); });
    return out;
  }

  return { update, target: curTgt };
}
