// Choix d'une couleur : palette (vives, douces, sombres) et couleur libre (sélecteur de couleur de l'iPad).
import { h } from '../core/dom.js';
import { cleanColor } from './glyph.js';

export const PALETTE = [
  '#ff6b6b', '#ff9f5a', '#ffc861', '#4ade9a', '#38bdf8', '#7c8cff', '#b58cff', '#f07ac2',
  '#ffd6d6', '#ffe4cc', '#fff0c7', '#d2f2e3', '#d6ebff', '#e6deff', '#fde2f3', '#f2eee8',
  '#7a2e2e', '#7a4a16', '#4d5a14', '#145a43', '#123f63', '#2a2f6b', '#4a2563', '#0f1226', '#ffffff', '#2b2b2b',
];

// value : couleur choisie ('' = automatique si auto est donné). onPick(couleur).
// Construit une seule fois : le sélecteur de l'iPad n'est jamais refermé par un redessin.
export function colorPicker(value, onPick, { auto = '', label = 'Couleur' } = {}) {
  let current = cleanColor(value);
  const dots = [];
  const free = h('input', { type: 'color', class: 'color-free', 'aria-label': `${label} : autre couleur`, value: current || '#7c8cff' });
  const freeBox = h('label', { class: 'choice swatch free' }, free, h('span', null, 'Autre'));
  const show = () => {
    dots.forEach(([el, color]) => el.setAttribute('aria-pressed', String(current === color)));
    freeBox.classList.toggle('on', Boolean(current) && !PALETTE.includes(current));
  };
  const pick = (color) => { current = color; onPick(color); show(); };
  free.addEventListener('input', () => pick(cleanColor(free.value)));
  function dot(color, name) {
    const el = h('button', { type: 'button', class: 'choice swatch', 'aria-label': name, 'data-color': color || 'auto', onClick: () => pick(color) },
      h('i', { class: color ? 'dot' : 'dot auto' }));
    if (color) el.style.setProperty('--dot', color);
    dots.push([el, color]);
    return el;
  }
  const box = h('div', { class: 'color-pick', role: 'group', 'aria-label': label },
    auto ? dot('', auto) : null, PALETTE.map((c, i) => dot(c, `Couleur ${i + 1}`)), freeBox);
  show();
  return box;
}
