// Ilustração vetorial original de um cavalo mecânico com semirreboque, vista lateral.
// Silhueta iluminada por recorte (rim light), pensada para fundos escuros.
// variant: 'hero' (materiais, luz e reflexo) | 'wire' (desenho técnico em linhas)

const WHEELS = [330, 760, 892, 1380, 1512];
const WHEEL_Y = 544;

function wheel(cx, p, wire) {
  const lugs = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return `<circle cx="${(cx + Math.cos(a) * 18).toFixed(1)}" cy="${(WHEEL_Y + Math.sin(a) * 18).toFixed(1)}" r="2.2"/>`;
  }).join('');
  if (wire) {
    return `<g class="tw-wheel">
      <circle cx="${cx}" cy="${WHEEL_Y}" r="56"/><circle cx="${cx}" cy="${WHEEL_Y}" r="30"/><circle cx="${cx}" cy="${WHEEL_Y}" r="9"/>
    </g>`;
  }
  return `<g>
    <circle cx="${cx}" cy="${WHEEL_Y}" r="56" fill="#040506" stroke="url(#${p}-rim)" stroke-width="1.2"/>
    <circle cx="${cx}" cy="${WHEEL_Y}" r="45" fill="none" stroke="rgba(255,255,255,.05)"/>
    <circle cx="${cx}" cy="${WHEEL_Y}" r="30" fill="url(#${p}-hub)"/>
    <circle cx="${cx}" cy="${WHEEL_Y}" r="30" fill="none" stroke="rgba(200,230,238,.28)" stroke-width=".8"/>
    <g fill="rgba(210,235,240,.35)">${lugs}</g>
    <circle cx="${cx}" cy="${WHEEL_Y}" r="8" fill="#0b0f11" stroke="rgba(220,240,245,.4)" stroke-width=".8"/>
    <path d="M${cx - 42} ${WHEEL_Y - 37} A56 56 0 0 1 ${cx + 42} ${WHEEL_Y - 37}" fill="none" stroke="rgba(225,245,250,.55)" stroke-width="1.4"/>
  </g>`;
}

const CAB = 'M196 512 L190 330 Q190 300 200 284 L236 178 Q244 160 266 158 L540 152 Q560 152 562 172 L566 470 L566 512 L404 512 A74 74 0 0 0 256 512 Z';
const FAIRING = 'M292 158 C322 122 382 110 452 108 L548 106 Q562 106 562 122 L562 160 Z';
const TRAILER = 'M612 96 L1720 96 L1720 452 L604 452 L604 104 Q604 96 612 96 Z';
const WINDOW = 'M252 196 L390 192 L392 276 L222 276 Q232 232 252 196 Z';

// Chamadas conceituais: onde cada camada de gestão "lê" o veículo (sem afirmar sensores específicos)
const BLUEPRINT_CALLOUTS = [
  { x: 238, y: 190, lx: 40, ly: 74, label: 'Videotelemetria', side: 'start' },
  { x: 470, y: 108, lx: 560, ly: 66, label: 'Telemetria', side: 'start' },
  { x: 610, y: 498, lx: 470, ly: 662, label: 'Manutenção · MMO', side: 'end' },
  { x: 892, y: 590, lx: 960, ly: 662, label: 'Pneus', side: 'start' },
];

function callout({ x, y, lx, ly, label, side }) {
  const tx = side === 'start' ? lx + 12 : lx - 12;
  return `<g class="bp-callout">
    <circle cx="${x}" cy="${y}" r="7" fill="none" stroke="currentColor" stroke-width="1.4"/>
    <circle cx="${x}" cy="${y}" r="2.4" fill="currentColor"/>
    <path d="M${x} ${y} L${lx} ${ly}" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="4 4"/>
    <path d="M${lx} ${ly} H${side === 'start' ? lx + 6 : lx - 6}" stroke="currentColor" stroke-width="1.4"/>
    <text x="${tx}" y="${ly + 6}" text-anchor="${side}" fill="currentColor" font-family="IBM Plex Mono, monospace" font-size="17" letter-spacing="2">${label.toUpperCase()}</text>
  </g>`;
}

export function truckSVG({ id = 'tk', variant = 'hero', viewBox = '0 0 1600 760', className = '', label } = {}) {
  const p = id;
  const wire = variant === 'wire' || variant === 'blueprint';
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true" focusable="false"';

  if (wire) {
    // 'blueprint' = desenho técnico + chamadas que relacionam o veículo às camadas de gestão
    const callouts = variant === 'blueprint' ? BLUEPRINT_CALLOUTS.map(callout).join('') : '';
    return `<svg class="truck truck--wire ${className}" viewBox="${viewBox}" ${a11y} xmlns="http://www.w3.org/2000/svg">
      ${callouts}
      <g class="tw" fill="none" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke" stroke-linejoin="round">
        <path d="${TRAILER}"/>
        ${Array.from({ length: 11 }, (_, i) => `<path d="M${700 + i * 92} 104 V444" opacity=".35"/>`).join('')}
        <path d="M604 470 H1720" opacity=".6"/>
        <path d="${CAB}"/><path d="${FAIRING}"/><path d="${WINDOW}"/>
        <path d="M404 186 L406 486 M214 296 H404" opacity=".6"/>
        <rect x="430" y="474" width="220" height="50" rx="22"/>
        <rect x="572" y="140" width="12" height="340" rx="6"/>
        <path d="M566 494 H1080" opacity=".6"/>
        ${WHEELS.map((x) => wheel(x, p, true)).join('')}
      </g>
    </svg>`;
  }

  const ribs = Array.from({ length: 11 }, (_, i) => {
    const x = 700 + i * 92;
    return `<path d="M${x} 104 V444" stroke="rgba(160,190,200,.07)" stroke-width="1"/><path d="M${x + 2} 104 V444" stroke="rgba(0,0,0,.35)" stroke-width="1"/>`;
  }).join('');
  const markers = [314, 360, 406, 452, 498, 540].map((x) => `<circle cx="${x}" cy="104" r="2.2"/>`).join('');
  const trailerMarkers = [700, 900, 1100, 1300, 1500].map((x) => `<rect x="${x}" y="456" width="10" height="4" rx="2"/>`).join('');

  const body = `
    <g id="${p}-body">
      <!-- semirreboque -->
      <path d="${TRAILER}" fill="url(#${p}-paint)"/>
      <path d="${TRAILER}" fill="url(#${p}-sheen)" opacity=".7"/>
      ${ribs}
      <path d="${TRAILER}" fill="none" stroke="url(#${p}-rim)" stroke-width="1.3"/>
      <path d="M614 97.5 H1720" stroke="rgba(235,250,252,.75)" stroke-width="1.2"/>
      <rect x="604" y="452" width="1116" height="18" fill="#07090a"/>
      <path d="M604 452.5 H1720" stroke="rgba(180,215,225,.22)"/>
      <g fill="rgba(215,240,245,.55)">${trailerMarkers}</g>
      <rect x="1040" y="470" width="10" height="84" fill="#0c1012" stroke="rgba(170,200,210,.2)"/>
      <rect x="1026" y="552" width="38" height="6" rx="2" fill="#0c1012"/>
      <path d="M1110 486 H1318 M1110 506 H1318" stroke="rgba(170,200,210,.22)" stroke-width="3"/>
      <path d="M1318 476 Q1324 470 1446 470 Q1572 470 1578 478" fill="none" stroke="rgba(180,215,225,.25)" stroke-width="2"/>

      <!-- chassi e conjunto traseiro -->
      <rect x="560" y="484" width="560" height="22" fill="#06080a"/>
      <path d="M690 478 H962" stroke="#0c1113" stroke-width="14" stroke-linecap="round"/>
      <path d="M690 471.5 H962" stroke="rgba(190,225,235,.3)" stroke-linecap="round"/>
      <rect x="620" y="440" width="80" height="28" rx="4" fill="#0b0f11" stroke="rgba(170,200,210,.18)"/>

      <!-- escapamento -->
      <rect x="572" y="140" width="12" height="340" rx="6" fill="url(#${p}-chrome)"/>

      <!-- cabine -->
      <path d="${FAIRING}" fill="url(#${p}-paint)"/>
      <path d="${FAIRING}" fill="none" stroke="url(#${p}-rim)" stroke-width="1.3"/>
      <path d="${CAB}" fill="url(#${p}-paint)"/>
      <path d="${CAB}" fill="url(#${p}-cabsheen)"/>
      <path d="${CAB}" fill="none" stroke="url(#${p}-rim)" stroke-width="1.4"/>
      <path d="${WINDOW}" fill="url(#${p}-glass)"/>
      <path d="M262 200 L300 199 L252 274 L226 274 Z" fill="rgba(200,235,245,.06)"/>
      <path d="${WINDOW}" fill="none" stroke="rgba(190,225,235,.35)" stroke-width=".9"/>
      <path d="M201 283 L237 179" stroke="rgba(240,252,255,.8)" stroke-width="1.4"/>
      <path d="M404 186 L406 486 M214 296 H404" stroke="rgba(0,0,0,.6)" stroke-width="1.4" fill="none"/>
      <path d="M405.5 186 L407.5 486" stroke="rgba(170,205,215,.12)"/>
      <rect x="378" y="310" width="18" height="4" rx="2" fill="rgba(200,230,238,.45)"/>
      <path d="M193 334 V440" stroke="rgba(235,250,252,.5)" stroke-width="1.2"/>
      <rect x="430" y="474" width="220" height="50" rx="22" fill="url(#${p}-chrome)" opacity=".55"/>
      <path d="M452 478 H628" stroke="rgba(235,250,252,.55)"/>
      <path d="M412 470 H470 M412 494 H470" stroke="rgba(180,210,220,.35)" stroke-width="3"/>
      <path d="M216 214 L178 206" stroke="#0b0f11" stroke-width="4"/>
      <rect x="160" y="196" width="18" height="74" rx="4" fill="#0b0f11" stroke="rgba(200,230,238,.45)"/>
      <path d="M186 470 L252 470 L252 516 L192 518 Z" fill="#06080a" stroke="rgba(170,205,215,.25)"/>
      <g class="truck-lamp" fill="rgba(225,248,252,.95)">
        <path d="M190 446 L216 444 L216 462 L192 464 Z"/>
        <path d="M196 438 H226" stroke="rgba(225,248,252,.9)" stroke-width="2"/>
      </g>
      <g class="truck-markers" fill="rgba(225,248,252,.85)">${markers}</g>
    </g>
    <g id="${p}-wheels">${WHEELS.map((x) => wheel(x, p)).join('')}</g>`;

  return `<svg class="truck truck--hero ${className}" viewBox="${viewBox}" ${a11y} xmlns="http://www.w3.org/2000/svg" overflow="visible">
    <defs>
      <linearGradient id="${p}-paint" x1="0" y1="90" x2="0" y2="520" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#20272b"/><stop offset=".45" stop-color="#11161a"/><stop offset="1" stop-color="#07090a"/>
      </linearGradient>
      <linearGradient id="${p}-sheen" x1="600" y1="0" x2="1720" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#8bd9e8" stop-opacity=".10"/><stop offset=".35" stop-color="#8bd9e8" stop-opacity="0"/>
        <stop offset=".7" stop-color="#ffffff" stop-opacity=".04"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="${p}-cabsheen" x1="190" y1="0" x2="566" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#cdeff6" stop-opacity=".16"/><stop offset=".22" stop-color="#cdeff6" stop-opacity="0"/>
        <stop offset=".8" stop-color="#cdeff6" stop-opacity="0"/><stop offset="1" stop-color="#cdeff6" stop-opacity=".08"/>
      </linearGradient>
      <linearGradient id="${p}-rim" x1="0" y1="90" x2="0" y2="620" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#eefbfd" stop-opacity=".95"/><stop offset=".35" stop-color="#8bd9e8" stop-opacity=".35"/>
        <stop offset=".8" stop-color="#8bd9e8" stop-opacity=".06"/><stop offset="1" stop-color="#8bd9e8" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="${p}-glass" x1="0" y1="190" x2="0" y2="280" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#1d2c33"/><stop offset="1" stop-color="#060a0c"/>
      </linearGradient>
      <linearGradient id="${p}-chrome" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#0c1012"/><stop offset=".45" stop-color="#8b979d"/><stop offset=".6" stop-color="#2b3236"/><stop offset="1" stop-color="#0a0d0f"/>
      </linearGradient>
      <radialGradient id="${p}-hub" cx=".4" cy=".35" r=".7">
        <stop offset="0" stop-color="#4b565c"/><stop offset=".6" stop-color="#1a2024"/><stop offset="1" stop-color="#0b0e10"/>
      </radialGradient>
      <linearGradient id="${p}-beam" x1="200" y1="0" x2="-260" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#d8f4fa" stop-opacity=".30"/><stop offset="1" stop-color="#d8f4fa" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="${p}-floor" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#8bd9e8" stop-opacity=".16"/><stop offset="1" stop-color="#8bd9e8" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${p}-fade" x1="0" y1="600" x2="0" y2="760" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <filter id="${p}-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>
      <mask id="${p}-reflect-mask" maskUnits="userSpaceOnUse" x="-400" y="600" width="2400" height="200">
        <rect x="-400" y="600" width="2400" height="200" fill="url(#${p}-fade)"/>
      </mask>
    </defs>
    <ellipse cx="860" cy="602" rx="900" ry="70" fill="url(#${p}-floor)"/>
    <path class="truck-beam" d="M196 452 L-260 360 L-260 600 Z" fill="url(#${p}-beam)" filter="url(#${p}-soft)" opacity=".8"/>
    <g mask="url(#${p}-reflect-mask)" opacity=".22">
      <g transform="translate(0 1200) scale(1 -1)"><use href="#${p}-body"/><use href="#${p}-wheels"/></g>
    </g>
    ${body}
    <path d="M-200 600.5 H1800" stroke="url(#${p}-rim)" stroke-opacity=".5"/>
  </svg>`;
}
