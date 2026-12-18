// Actions du tableau de bord : déplacer, redimensionner, masquer, remettre par défaut.
// Chacune est inscrite à l'historique des réglages et annulable.
import { defineAction } from './actions.js';
import { widgetById } from './widgets.js';
import { getSetting, setSetting } from '../data/settings.js';
import { SIZES, SIZE_LABELS, ORIENTATIONS, defaultLayout, layoutFor, settingId, place, resize, setHidden } from '../modules/dashboard/layout.js';
import { cleanStyle, settingKey } from '../modules/dashboard/style.js';

const where = ({ orientation }) => ORIENTATIONS[orientation];
const name = ({ id }) => `« ${widgetById(id).label} »`;

function known(params) {
  if (!ORIENTATIONS[params.orientation]) throw new Error('Disposition inconnue.');
  return params.orientation;
}

function block(params) {
  known(params);
  if (!widgetById(params.id)) throw new Error('Bloc inconnu.');
}

function board(label, check, describe, change) {
  defineAction(label, {
    check,
    key: ({ orientation }) => settingId(orientation),
    current: ({ orientation }) => ({ widgets: layoutFor(orientation) }),
    describe,
    async run(params) {
      const now = layoutFor(params.orientation);
      const next = change(now, params);
      if (JSON.stringify(next) === JSON.stringify(now)) return false;
      await setSetting(settingId(params.orientation), { ...getSetting(settingId(params.orientation), {}), widgets: next });
      return true;
    },
    revert: (previous, key) => setSetting(key, previous),
  });
}

// Style d'un bloc (0.17.0) : un réglage par bloc, commun aux deux orientations. null = style du thème.
function registerStyleAction() {
  defineAction('widget.style', {
    check({ id, style }) {
      if (!widgetById(id)) throw new Error('Bloc inconnu.');
      return { id, style: style === null ? null : cleanStyle(style, id) };
    },
    key: ({ id }) => settingKey(id),
    current: ({ id }) => getSetting(settingKey(id), null),
    describe: ({ id, style }) => `Bloc ${name({ id })} : ${style ? 'style modifié' : 'style du thème rétabli'}`,
    async run({ id, style }) {
      if (JSON.stringify(getSetting(settingKey(id), null)) === JSON.stringify(style)) return false;
      await setSetting(settingKey(id), style);
      return true;
    },
    revert: (previous, key) => setSetting(key, previous),
  });
}

export function registerBoardActions() {
  registerStyleAction();
  board('dashboard.move', (p) => {
    block(p);
    if (!widgetById(p.target) || !['before', 'after'].includes(p.side)) throw new Error('Place inconnue.');
    return p;
  }, (p) => `Bloc ${name(p)} déplacé (${where(p)})`, (list, p) => place(list, p.id, p.target, p.side));

  board('dashboard.resize', (p) => {
    block(p);
    if (!SIZES.includes(p.size)) throw new Error('Taille inconnue.');
    return p;
  }, (p) => `Bloc ${name(p)} : taille ${SIZE_LABELS[p.size].toLowerCase()} (${where(p)})`, (list, p) => resize(list, p.id, p.size));

  board('dashboard.setHidden', (p) => {
    block(p);
    return { ...p, hidden: p.hidden === true };
  }, (p) => `Bloc ${name(p)} ${p.hidden ? 'masqué' : 'affiché'} (${where(p)})`, (list, p) => setHidden(list, p.id, p.hidden));

  board('dashboard.reset', (p) => {
    known(p);
    return p;
  }, (p) => `Disposition ${where(p)} remise par défaut`, (list, p) => defaultLayout(p.orientation));
}
