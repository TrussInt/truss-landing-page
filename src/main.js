import { initContact } from './ui/contact.js';
import { icon } from './components/icons.js';
import { initExperience } from './cinema/experience.js';
import { initJourney } from './journey/index.js';

// A landing termina no capítulo de manutenção (MMO) da jornada 3D.
// As seções seguintes, o menu e o rodapé foram removidos a pedido; os módulos delas
// (sections/, features/, motion/, ui/nav.js) continuam no projeto, apenas não são carregados.
document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
initContact();

// Hero cinematográfico (Three.js): caminhão em movimento, raio-X, reflexos de lente, áudio e jornada por rolagem.
try {
  initExperience();
} catch (err) {
  document.documentElement.classList.add('no-webgl', 'cine-entered');
  document.querySelector('[data-gate]')?.remove();
  console.warn('[Truss] Experiência 3D indisponível:', err);
}

// Jornada "Toda a frota, em uma única tela": seis cenas 3D guiadas pela rolagem
try {
  initJourney();
} catch (err) {
  document.querySelector('[data-jr]')?.classList.add('is-static');
  console.warn('[Truss] Jornada 3D indisponível:', err);
}
