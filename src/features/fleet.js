import { FLEET_STATUS } from '../content.js';

// Filtro da frota demonstrativa da Sala de Situação.
export function initFleetFilter() {
  const fleet = document.querySelector('[data-fleet]');
  const status = document.querySelector('[data-fleet-status]');
  const buttons = [...document.querySelectorAll('[data-fleet-filter]')];
  if (!fleet) return;
  const total = fleet.children.length;
  const idle = status.textContent;
  let active = null;

  buttons.forEach((b) => b.addEventListener('click', () => {
    active = active === b.dataset.fleetFilter ? null : b.dataset.fleetFilter;
    buttons.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.fleetFilter === active)));
    if (active) fleet.dataset.filter = active; else delete fleet.dataset.filter;
    const n = active ? fleet.querySelectorAll(`.cell--${active}`).length : total;
    status.textContent = active ? `${FLEET_STATUS[active].label}: ${n} de ${total} ativos (demonstrativo)` : idle;
  }));
}
