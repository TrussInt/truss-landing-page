// Lente técnica do hero: revela o desenho técnico do veículo onde o cursor passa.
// Em telas de toque, faz uma varredura única após a entrada. Não depende do GSAP.
export function initXray() {
  const truck = document.querySelector('[data-hero-truck]');
  const hero = document.querySelector('#topo');
  if (!truck || !hero) return () => {};

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hint = truck.querySelector('[data-xray-hint]');
  const target = { x: 50, y: 50, r: 0 };
  const cur = { ...target };
  let raf = 0;
  let touched = false;

  const radius = () => Math.max(90, Math.min(190, truck.offsetWidth * 0.11));
  const apply = () => {
    truck.style.setProperty('--mx', `${cur.x.toFixed(2)}%`);
    truck.style.setProperty('--my', `${cur.y.toFixed(2)}%`);
    truck.style.setProperty('--r', `${cur.r.toFixed(1)}px`);
    truck.classList.toggle('is-scanning', cur.r > 4);
  };
  const tick = () => {
    const k = reduced ? 1 : 0.18;
    cur.x += (target.x - cur.x) * k;
    cur.y += (target.y - cur.y) * k;
    cur.r += (target.r - cur.r) * k;
    apply();
    const settled = Math.abs(target.x - cur.x) < 0.05 && Math.abs(target.y - cur.y) < 0.05 && Math.abs(target.r - cur.r) < 0.3;
    raf = settled ? 0 : requestAnimationFrame(tick);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

  const onMove = (e) => {
    // Coordenadas locais da camada (desconsidera o zoom aplicado pela rolagem)
    const rect = truck.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const inside = x > 2 && x < 104 && y > 4 && y < 104;
    target.x = x;
    target.y = y;
    target.r = inside ? radius() : 0;
    if (inside && !touched) { touched = true; hint?.classList.add('is-gone'); }
    kick();
  };
  const onLeave = () => { target.r = 0; kick(); };

  if (finePointer) {
    hero.addEventListener('pointermove', onMove, { passive: true });
    hero.addEventListener('pointerleave', onLeave);
  } else if (!reduced) {
    // Varredura única demonstrando a lente em dispositivos de toque
    hint?.classList.add('is-gone');
    const start = performance.now() + 2600;
    const dur = 3400;
    const sweep = (t) => {
      const p = (t - start) / dur;
      if (p < 0) { requestAnimationFrame(sweep); return; }
      const e = Math.min(1, p);
      cur.x = 18 + e * 70;
      cur.y = 52;
      cur.r = e < 0.1 ? (e / 0.1) * radius() : e > 0.85 ? ((1 - e) / 0.15) * radius() : radius();
      apply();
      if (p < 1) requestAnimationFrame(sweep);
      else { cur.r = 0; apply(); }
    };
    requestAnimationFrame(sweep);
  }

  return () => {
    cancelAnimationFrame(raf);
    hero.removeEventListener('pointermove', onMove);
    hero.removeEventListener('pointerleave', onLeave);
  };
}
