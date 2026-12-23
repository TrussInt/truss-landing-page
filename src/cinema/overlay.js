// Camada 2D sobre o WebGL: geometria técnica do hero (linhas e marcadores "+" presos
// a pontos reais do caminhão), chamadas dos capítulos e etiqueta da lente de raio-X.
import * as THREE from 'three';

const NODES = [
  // pontos flutuantes no espaço, ao redor do caminhão (coordenadas de mundo)
  [-3.2, 8.6, -6.5],
  [-5.5, 6.2, -17.5],
  [-6.0, 0.2, -11.5],
  [6.5, 5.6, 8.0],
  [-0.5, 2.6, 9.2],
  [5.0, 0.4, 13.5],
];
// ligações: [nó, âncora do caminhão] ou [nó, nó] (prefixo "n")
const LINKS = [
  [0, 'trailerTop'], [0, 'cabTop'], [0, 'n1'], [1, 'trailerTop'], [1, 'trailerMid'], [1, 'n2'],
  [2, 'trailerMid'], [2, 'cargo'], [3, 'mirror'], [3, 'n4'], [4, 'bumper'], [4, 'n5'], [5, 'n3'], [2, 'n0'],
];

export function createOverlay(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1, H = 1, PR = 1;
  const v = new THREE.Vector3();
  const nodeWorld = NODES.map((n) => new THREE.Vector3(...n));

  function resize(w, h, pr) {
    W = w; H = h; PR = pr;
    canvas.width = Math.round(w * pr);
    canvas.height = Math.round(h * pr);
  }

  function project(p, camera, out = {}) {
    v.copy(p).project(camera);
    out.x = (v.x * 0.5 + 0.5) * W;
    out.y = (-v.y * 0.5 + 0.5) * H;
    out.ok = v.z < 1 && v.z > -1;
    return out;
  }

  const anchorPos = (anchors, name) => anchors[name].getWorldPosition(new THREE.Vector3());

  function cross(x, y, s, a) {
    ctx.strokeStyle = `rgba(235,244,250,${a})`;
    ctx.beginPath();
    ctx.moveTo(x - s, y); ctx.lineTo(x + s, y);
    ctx.moveTo(x, y - s); ctx.lineTo(x, y + s);
    ctx.stroke();
  }

  function drawConstellation(camera, anchors, t, alpha) {
    if (alpha <= 0.01) return;
    const pts = nodeWorld.map((n, i) => {
      const p = n.clone();
      p.x += Math.sin(t * 0.21 + i * 1.7) * 0.25;
      p.y += Math.sin(t * 0.17 + i * 2.3) * 0.18;
      return project(p, camera);
    });
    ctx.lineWidth = 1 * PR;
    LINKS.forEach(([a, b], k) => {
      const A = pts[a];
      const B = typeof b === 'string' && b[0] === 'n' && !anchors[b] ? pts[Number(b.slice(1))] : project(anchorPos(anchors, b), camera);
      if (!A.ok || !B.ok) return;
      const flick = 0.75 + 0.25 * Math.sin(t * 1.3 + k * 2.1);
      ctx.strokeStyle = `rgba(225,236,245,${0.34 * alpha * flick})`;
      ctx.beginPath();
      ctx.moveTo(A.x * PR, A.y * PR);
      ctx.lineTo(B.x * PR, B.y * PR);
      ctx.stroke();
      if (typeof b === 'string' && b[0] !== 'n') {
        ctx.fillStyle = `rgba(240,248,255,${0.8 * alpha})`;
        ctx.beginPath();
        ctx.arc(B.x * PR, B.y * PR, 1.6 * PR, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.lineWidth = 1.1 * PR;
    pts.forEach((p) => p.ok && cross(p.x * PR, p.y * PR, 7 * PR, 0.85 * alpha));
  }

  function label(x, y, title, value, alpha, { dir = 1, accent = false } = {}) {
    const lx = x + dir * 46 * PR, ly = y - 34 * PR;
    const col = accent ? '255,196,120' : '190,236,255';
    ctx.strokeStyle = `rgba(${col},${0.7 * alpha})`;
    ctx.lineWidth = 1 * PR;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(lx, ly);
    ctx.lineTo(lx + dir * 14 * PR, ly);
    ctx.stroke();
    ctx.fillStyle = `rgba(${col},${alpha})`;
    ctx.beginPath(); ctx.arc(x, y, 2.6 * PR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(${col},${0.45 * alpha})`;
    ctx.beginPath(); ctx.arc(x, y, 7 * PR, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = dir > 0 ? 'left' : 'right';
    ctx.textBaseline = 'alphabetic';
    const tx = lx + dir * 20 * PR;
    ctx.font = `500 ${12 * PR}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillStyle = `rgba(200,220,232,${0.85 * alpha})`;
    ctx.fillText(title, tx, ly - 3 * PR);
    if (value) {
      ctx.font = `500 ${14 * PR}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.fillStyle = `rgba(${accent ? '255,210,150' : '243,248,250'},${alpha})`;
      ctx.fillText(value, tx, ly + 15 * PR);
    }
  }

  /**
   * @param {object} s { camera, anchors, t, overlay, callouts:[{anchor,title,value,dir,accent}], calloutAlpha, lens:{x,y,r,label,alpha} }
   */
  function draw(s) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawConstellation(s.camera, s.anchors, s.t, s.overlay);

    if (s.calloutAlpha > 0.01 && s.callouts) {
      s.callouts.forEach((c, i) => {
        const p = project(anchorPos(s.anchors, c.anchor), s.camera);
        if (!p.ok || p.x < 0 || p.x > W || p.y < 0 || p.y > H) return;
        const stagger = THREE.MathUtils.clamp(s.calloutAlpha * 1.6 - i * 0.2, 0, 1);
        const dir = c.dir ?? (p.x > W * 0.62 ? -1 : 1);
        label(p.x * PR, p.y * PR, c.title, c.value, stagger, { dir, accent: c.accent });
      });
    }

    const L = s.lens;
    if (L && L.alpha > 0.02 && L.label) {
      const ang = -0.9;
      const ax = (L.x + Math.cos(ang) * L.r) * PR, ay = (L.y + Math.sin(ang) * L.r) * PR;
      // o rótulo vai para o lado com mais espaço; se não couber em nenhum, fica centrado acima da lente
      const margin = 10 * PR, reach = 50 * PR;
      const size = 12;
      ctx.font = `500 ${size * PR}px "JetBrains Mono", ui-monospace, monospace`;
      const tw = ctx.measureText(L.label).width;
      const roomR = W * PR - margin - (ax + reach), roomL = ax - reach - margin;
      const dir = roomR >= tw ? 1 : roomL >= tw ? -1 : roomR >= roomL ? 1 : -1;
      if (tw > Math.max(roomR, roomL)) {
        const half = tw / 2 + margin;
        ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(214,240,255,${L.alpha})`;
        ctx.fillText(L.label, Math.min(W * PR - half, Math.max(half, L.x * PR)), (L.y - L.r - 14) * PR);
        return;
      }
      const bx = ax + dir * 26 * PR, by = ay - 22 * PR;
      ctx.strokeStyle = `rgba(160,225,255,${0.75 * L.alpha})`;
      ctx.lineWidth = 1 * PR;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(bx + dir * 18 * PR, by); ctx.stroke();
      ctx.textAlign = dir > 0 ? 'left' : 'right';
      ctx.font = `500 ${size * PR}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.fillStyle = `rgba(214,240,255,${L.alpha})`;
      ctx.fillText(L.label, bx + dir * 24 * PR, by + 4 * PR);
    }
  }

  return { resize, draw, project };
}
