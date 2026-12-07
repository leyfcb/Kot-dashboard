// Champ « Icône » d'une fenêtre de saisie (0.17.0) : l'icône actuelle, « Choisir » et « Retirer ».
// Le sélecteur s'ouvre par-dessus la fenêtre sans la fermer. onPick(icône ou null).
import { h, fill } from '../core/dom.js';
import { glyph } from './glyph.js';
import { button } from './page.js';

export function glyphField(current, onPick, { label = 'Icône', title = 'Choisir une icône', color = '' } = {}) {
  let value = current || null;
  const box = h('div', { class: 'field glyph-field' });
  const paint = () => fill(box, h('span', null, label), h('div', { class: 'style-row' },
    value ? glyph({ ...value, color: value.color || color }, { label: 'Icône choisie' }) : h('span', { class: 'hint' }, 'Aucune'),
    button(value ? 'Changer' : 'Choisir', async () => {
      const { openGlyphPicker } = await import('./glyph-picker.js');
      const picked = await openGlyphPicker({ title, current: value });
      if (picked === undefined) return;
      value = picked;
      onPick(value);
      paint();
    }, { kind: 'secondary', 'data-action': 'pick-glyph' }),
    value ? button('Retirer', () => { value = null; onPick(null); paint(); }, { kind: 'secondary', 'data-action': 'clear-glyph' }) : null));
  paint();
  return box;
}
