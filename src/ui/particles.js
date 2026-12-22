// Poeira atmosférica discreta no hero: poucas partículas, pausa fora da tela.
export function initParticles(canvas) {
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1, raf = 0, running = false;
  const count = window.innerWidth < 768 ? 26 : 60;
  const pts = Array.from({ length: count }, () => ({
    x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + 0.3,
    vx: (Math.random() * 0.4 + 0.1) / 1000, vy: (Math.random() - 0.5) / 4000, a: Math.random() * 0.35 + 0.08,
  }));

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const tick = () => {
    ctx.clearRect(0, 0, w, h);
    for (const p of pts) {
      p.x -= p.vx; p.y += p.vy;
      if (p.x < -0.02) { p.x = 1.02; p.y = Math.random(); }
      ctx.globalAlpha = p.a;
      ctx.fillStyle = '#cfeef5';
      ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2); ctx.fill();
    }
    raf = requestAnimationFrame(tick);
  };
  const start = () => { if (!running) { running = true; raf = requestAnimationFrame(tick); } };
  const stop = () => { running = false; cancelAnimationFrame(raf); };

  resize();
  window.addEventListener('resize', resize);
  let inView = true;
  const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; inView ? start() : stop(); });
  io.observe(canvas);
  const onVis = () => (document.hidden || !inView ? stop() : start());
  document.addEventListener('visibilitychange', onVis);

  return () => { stop(); io.disconnect(); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis); };
}
