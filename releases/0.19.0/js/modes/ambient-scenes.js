// Paysages de l'écran d'ambiance (J12) : dessins vectoriels fixes, superposés en couches.
// Seules les couches entières bougent (déplacement ou transparence) : l'iPad mini 4 les anime sans redessiner le paysage.
// Pas d'attribut « style » (interdit par la politique de sécurité) : couleurs en attributs SVG, animations en CSS (ambient.css).
import { h } from '../core/dom.js';

const VIEW = 'viewBox="0 0 1024 768" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"';

function layer(svgInner, cls = '') {
  const el = h('div', { class: `am-layer ${cls}`.trim() });
  el.innerHTML = `<svg ${VIEW}>${svgInner}</svg>`;
  return el;
}

const sky = (id, stops) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient></defs><rect width="1024" height="768" fill="url(#${id})"/>`;
const cloud = (x, y, s, fill, op) => `<g fill="${fill}" opacity="${op}"><ellipse cx="${x}" cy="${y}" rx="${70 * s}" ry="${22 * s}"/><ellipse cx="${x - 30 * s}" cy="${y - 12 * s}" rx="${38 * s}" ry="${24 * s}"/><ellipse cx="${x + 28 * s}" cy="${y - 16 * s}" rx="${44 * s}" ry="${28 * s}"/></g>`;

// Étoiles réparties sans hasard (même ciel à chaque fois), en trois groupes qui scintillent à tour de rôle.
function stars(group) {
  let out = '';
  for (let i = 0; i < 18; i += 1) {
    const n = i * 3 + group;
    const x = (n * 197) % 1024;
    const y = (n * 89) % 430;
    const r = 1 + ((n * 7) % 3) * 0.6;
    out += `<circle cx="${x}" cy="${y}" r="${r}"/>`;
  }
  return `<g fill="#fffbe6">${out}</g>`;
}

function pines(baseY, height, color, step, offset) {
  let out = '';
  for (let x = -40 + offset; x < 1080; x += step) {
    const hgt = height * (0.75 + ((x * 13) % 50) / 100);
    out += `<polygon points="${x},${baseY} ${x + step * 0.55},${baseY - hgt} ${x + step * 1.1},${baseY}"/>`;
  }
  return `<g fill="${color}">${out}<rect x="0" y="${baseY - 2}" width="1024" height="${768 - baseY + 2}"/></g>`;
}

const BUILD = {
  dawn: () => [
    layer(sky('am-dawn', [[0, '#2b2d5c'], [0.55, '#b45a7a'], [1, '#f6a96b']])),
    layer('<circle cx="610" cy="500" r="72" fill="#ffd59a" opacity="0.95"/>', 'am-rise'),
    layer(cloud(260, 210, 1.3, '#ffd1c0', 0.45) + cloud(760, 150, 1, '#ffc2b0', 0.35), 'am-drift-a'),
    layer('<path d="M0 560 L140 430 L260 520 L400 390 L520 500 L660 400 L800 520 L930 430 L1024 500 L1024 768 L0 768Z" fill="#6b4a7a"/>'
      + '<path d="M0 620 L180 520 L330 600 L470 510 L640 610 L790 520 L1024 620 L1024 768 L0 768Z" fill="#4a3560"/>'
      + '<path d="M0 690 L220 620 L420 690 L620 630 L820 700 L1024 650 L1024 768 L0 768Z" fill="#2c2145"/>'),
  ],
  day: () => [
    layer(sky('am-day', [[0, '#5fb8ff'], [1, '#c9ecff']]) + '<circle cx="860" cy="130" r="58" fill="#fff3b0"/><circle cx="860" cy="130" r="86" fill="#fff3b0" opacity="0.25"/>'),
    layer(cloud(200, 170, 1.4, '#ffffff', 0.92) + cloud(620, 110, 1, '#ffffff', 0.85), 'am-drift-a'),
    layer(cloud(420, 250, 0.9, '#ffffff', 0.7) + cloud(900, 280, 1.1, '#ffffff', 0.75), 'am-drift-b'),
    layer('<path d="M0 520 Q200 430 420 500 T820 470 T1024 490 L1024 768 L0 768Z" fill="#8fd18a"/>'
      + '<path d="M0 600 Q260 520 520 590 T1024 560 L1024 768 L0 768Z" fill="#62b665"/>'
      + '<path d="M0 680 Q300 620 600 680 T1024 660 L1024 768 L0 768Z" fill="#3f8f4a"/>'),
  ],
  sea: () => [
    layer(sky('am-sea', [[0, '#3b2a6b'], [0.5, '#e0607e'], [1, '#ffb36b']])
      + '<circle cx="512" cy="500" r="80" fill="#ffd27a"/>'
      + '<defs><linearGradient id="am-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f86"/><stop offset="1" stop-color="#151c47"/></linearGradient></defs>'
      + '<rect y="500" width="1024" height="268" fill="url(#am-water)"/>'),
    layer('<g fill="#ffd27a"><rect x="440" y="520" width="144" height="6" rx="3"/><rect x="460" y="545" width="104" height="5" rx="2.5"/><rect x="476" y="568" width="72" height="4" rx="2"/><rect x="490" y="590" width="44" height="4" rx="2"/></g>', 'am-shimmer'),
    layer('<g fill="none" stroke="#8fa2ff" stroke-width="2" opacity="0.35"><path d="M-100 620 Q-50 610 0 620 T100 620 T200 620 T300 620 T400 620 T500 620 T600 620 T700 620 T800 620 T900 620 T1000 620 T1100 620"/><path d="M-100 680 Q-50 668 0 680 T100 680 T200 680 T300 680 T400 680 T500 680 T600 680 T700 680 T800 680 T900 680 T1000 680 T1100 680"/></g>', 'am-sway'),
    layer(cloud(220, 260, 1.2, '#ffc2c8', 0.35), 'am-drift-b'),
  ],
  forest: () => [
    layer(sky('am-forest', [[0, '#9fcfc1'], [1, '#e8f3e2']]) + '<path d="M0 470 Q260 400 520 450 T1024 430 L1024 768 L0 768Z" fill="#8bbca8"/>'
      + pines(520, 150, '#5f9a80', 70, 0)),
    layer('<ellipse cx="300" cy="500" rx="420" ry="60" fill="#ffffff" opacity="0.35"/>', 'am-drift-a'),
    layer(pines(640, 200, '#3c7660', 90, 30) + pines(768, 230, '#214d3f', 110, 10)),
    layer('<ellipse cx="760" cy="640" rx="460" ry="70" fill="#ffffff" opacity="0.28"/>', 'am-drift-b'),
  ],
  night: () => [
    layer(sky('am-night', [[0, '#0b1030'], [0.6, '#1d2357'], [1, '#2e2a5c']])
      + '<circle cx="800" cy="150" r="46" fill="#f4f1d8"/><circle cx="785" cy="140" r="8" fill="#ddd8b8"/><circle cx="812" cy="165" r="5" fill="#ddd8b8"/>'),
    layer(stars(0), 'am-tw1'),
    layer(stars(1), 'am-tw2'),
    layer(stars(2), 'am-tw3'),
    layer('<path d="M0 600 L160 500 L300 570 L470 470 L640 580 L800 500 L1024 590 L1024 768 L0 768Z" fill="#1c2045"/>'
      + '<path d="M0 680 L240 610 L460 680 L700 620 L1024 690 L1024 768 L0 768Z" fill="#11142f"/>'),
  ],
};

export function sceneElement(id) {
  const build = BUILD[id] || BUILD.night;
  return h('div', { class: 'am-scene', 'data-scene': BUILD[id] ? id : 'night' }, build());
}

// Petite vignette pour choisir un paysage (couches fixes, sans animation).
export function scenePreview(id) {
  const el = sceneElement(id);
  el.classList.add('am-still');
  return el;
}
