// Icône et couleur choisies pour une rubrique (0.17.0) : barre de raccourcis, écran Rubriques, bloc Raccourcis.
// Réglage « look:modules » : { idRubrique: { icon, color } } ; sans choix, l'icône et la couleur d'origine.
import { getSetting } from '../data/settings.js';
import { cleanGlyph, cleanColor, glyph } from './glyph.js';
import { icon } from './icons.js';

export const LOOK_KEY = 'look:modules';

export function cleanLooks(value) {
  const result = {};
  if (!value || typeof value !== 'object') return result;
  Object.keys(value).slice(0, 40).forEach((id) => {
    if (!/^[a-z]{2,20}$/.test(id)) return;
    const look = { icon: cleanGlyph(value[id] && value[id].icon), color: cleanColor(value[id] && value[id].color) };
    if (look.icon || look.color) result[id] = look;
  });
  return result;
}

export function moduleLook(module) {
  const look = cleanLooks(getSetting(LOOK_KEY, {}))[module.id] || {};
  return { color: look.color || module.color, icon: look.icon || null, custom: Boolean(look.icon || look.color) };
}

// Icône de la rubrique : celle choisie (dans la couleur de la rubrique si aucune n'est donnée), sinon l'icône d'origine.
export function moduleIcon(module, size) {
  const look = moduleLook(module);
  const chosen = look.icon ? glyph({ ...look.icon, color: look.icon.color || look.color, shape: '' }, { size }) : null;
  return chosen || icon(module.icon);
}

export function moduleChip(module) {
  const el = document.createElement('span');
  el.className = 'chip';
  el.style.setProperty('--chip', moduleLook(module).color);
  el.append(moduleIcon(module, 22));
  return el;
}
