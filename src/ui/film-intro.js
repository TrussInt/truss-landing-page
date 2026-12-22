// Abertura em vídeo: toca uma vez por sessão, antes da entrada do hero.
// Qualquer falha (arquivo ausente, autoplay bloqueado, rede lenta) encerra a abertura sem travar a página.
export function playFilmIntro() {
  const root = document.documentElement;
  const el = document.querySelector('[data-film-intro]');
  if (!el) return Promise.resolve();
  if (!root.classList.contains('intro-film')) { el.remove(); return Promise.resolve(); }

  const video = el.querySelector('[data-film-video]');
  const sources = video.querySelectorAll('source');

  return new Promise((resolve) => {
    let done = false;
    let startTimer = 0;
    let capTimer = 0;
    const onKey = (e) => { if (e.key === 'Escape') finish(); };
    function finish() {
      if (done) return;
      done = true;
      clearTimeout(startTimer);
      clearTimeout(capTimer);
      document.removeEventListener('keydown', onKey);
      try { sessionStorage.setItem('truss-film-seen', '1'); } catch { /* armazenamento indisponível */ }
      el.classList.add('is-done');
      root.classList.remove('intro-film');
      setTimeout(() => { video.pause(); el.remove(); }, 800);
      resolve();
    }

    // Não começou em 3 s → segue para o site; teto de 12 s caso a reprodução trave no meio
    startTimer = setTimeout(finish, 3000);
    capTimer = setTimeout(finish, 12000);
    video.addEventListener('playing', () => clearTimeout(startTimer), { once: true });
    video.addEventListener('ended', finish);
    // Só desiste quando a última fonte falhar (o navegador tenta as anteriores antes)
    sources[sources.length - 1]?.addEventListener('error', finish);
    video.addEventListener('error', finish);
    document.addEventListener('keydown', onKey);

    video.preload = 'auto';
    video.load();
    video.play().catch(finish);
  });
}
