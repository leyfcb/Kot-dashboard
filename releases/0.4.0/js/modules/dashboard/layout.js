// Disposition du tableau de bord : une liste ordonnée { id, size, hidden } par orientation.
// Fonctions pures (aucune écriture) : les modifications passent par les actions.
import { getSetting } from '../../data/settings.js';
import { WIDGETS, widgetById, widgetEnabled } from '../../core/widgets.js';

export const SIZES = ['S', 'M', 'L'];
export const SIZE_LABELS = { S: 'Petit', M: 'Moyen', L: 'Grand' };
export const ORIENTATIONS = { landscape: 'paysage', portrait: 'portrait' };

const ORDER = {
  landscape: [['clock', 'M'], ['weather', 'M'], ['notes', 'M'], ['backup', 'M'], ['shortcuts', 'L']],
  portrait: [['clock', 'L'], ['weather', 'M'], ['backup', 'M'], ['notes', 'L'], ['shortcuts', 'L']],
};

export const settingId = (orientation) => `dashboard:${orientation}`;
export const orientationNow = () => (window.matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape');

export function defaultLayout(orientation) {
  const list = ORDER[orientation].map(([id, size]) => ({ id, size, hidden: false }));
  WIDGETS.forEach((w) => { if (!list.some((e) => e.id === w.id)) list.push({ id: w.id, size: w.size, hidden: false }); });
  return list;
}

// Disposition complète : enregistrée si elle existe, complétée par les nouveaux blocs.
// Les blocs inconnus (créés par une version plus récente) sont conservés tels quels.
export function layoutFor(orientation, saved = getSetting(settingId(orientation), null)) {
  const base = defaultLayout(orientation);
  if (!saved || !Array.isArray(saved.widgets)) return base;
  const list = [];
  saved.widgets.forEach((entry) => {
    if (!entry || typeof entry.id !== 'string' || list.some((e) => e.id === entry.id)) return;
    const known = widgetById(entry.id);
    list.push({ id: entry.id, size: SIZES.includes(entry.size) ? entry.size : (known ? known.size : 'M'), hidden: entry.hidden === true });
  });
  base.forEach((entry) => { if (!list.some((e) => e.id === entry.id)) list.push(entry); });
  return list;
}

// Blocs réellement affichables (connus, rubrique active), masqués ou non.
export const usable = (entry) => {
  const widget = widgetById(entry.id);
  return Boolean(widget) && widgetEnabled(widget);
};

// Place un bloc juste avant ou juste après un autre.
export function place(list, id, target, side) {
  if (id === target || !list.some((e) => e.id === id) || !list.some((e) => e.id === target)) return list;
  const moving = list.find((e) => e.id === id);
  const rest = list.filter((e) => e.id !== id);
  const at = rest.findIndex((e) => e.id === target) + (side === 'after' ? 1 : 0);
  return rest.slice(0, at).concat(moving, rest.slice(at));
}

export const resize = (list, id, size) => list.map((e) => (e.id === id ? { ...e, size } : e));
export const setHidden = (list, id, hidden) => list.map((e) => (e.id === id ? { ...e, hidden } : e));
