// Mode « Personnaliser » : barre d'outils de chaque bloc, blocs masqués, remise par défaut.
import { h } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { widgetById } from '../../core/widgets.js';
import { SIZES, SIZE_LABELS, ORIENTATIONS, usable } from './layout.js';
import { confirmModal } from '../../ui/modal.js';
import { icon } from '../../ui/icons.js';
import { toastError } from '../../ui/toast.js';
import { button, card, hint } from '../../ui/page.js';

export const act = (name, params) => dispatch(name, params).catch(toastError);

function tool(label, symbol, onClick, disabled) {
  return h('button', { type: 'button', class: 'tool', 'aria-label': label, title: label, disabled: disabled || false, onClick }, icon(symbol));
}

// Ajoute au bloc sa barre : poignée, avant / après, taille, masquer.
export function decorate(element, entry, { orientation, before, after }) {
  const move = (target, side) => () => act('dashboard.move', { orientation, id: entry.id, target: target.id, side });
  const sizes = h('div', { class: 'seg', role: 'group', 'aria-label': 'Taille du bloc' }, SIZES.map((size) => h('button', {
    type: 'button', 'aria-pressed': String(entry.size === size), 'aria-label': `Taille ${SIZE_LABELS[size].toLowerCase()}`, 'data-size': size,
    onClick: () => act('dashboard.resize', { orientation, id: entry.id, size }),
  }, size)));
  element.prepend(h('div', { class: 'widget-bar' },
    h('strong', null, widgetById(entry.id).label),
    h('button', { type: 'button', class: 'tool grip', 'aria-label': `Déplacer « ${widgetById(entry.id).label} » (glisser)`, title: 'Glisser pour déplacer' }, icon('grip')),
    tool('Placer avant', 'back', before ? move(before, 'before') : null, !before),
    tool('Placer après', 'next', after ? move(after, 'after') : null, !after),
    sizes,
    tool('Style du bloc (couleurs, icône, texte…)', 'palette', () => import('./style-editor.js').then((m) => m.openStyleEditor(entry.id)).catch(toastError)),
    tool('Masquer ce bloc', 'close', () => act('dashboard.setHidden', { orientation, id: entry.id, hidden: true }))));
}

// Blocs masqués et remise par défaut.
export function hiddenPanel(list, orientation) {
  const hidden = list.filter((entry) => usable(entry) && entry.hidden);
  return h('div', { class: 'stack' },
    card('Blocs masqués',
      hidden.length
        ? h('ul', { class: 'entries' }, hidden.map((entry) => h('li', { 'data-widget': entry.id },
          h('div', null, h('strong', null, widgetById(entry.id).label)),
          button('Afficher', () => act('dashboard.setHidden', { orientation, id: entry.id, hidden: false }), { kind: 'secondary' }))))
        : h('p', null, 'Aucun bloc masqué.')),
    hint(`Tu modifies la disposition ${ORIENTATIONS[orientation]}. L'autre est séparée : tourne l'iPad pour la modifier. Chaque changement peut être annulé dans Réglages > Historique.`),
    h('div', { class: 'actions' }, button('Remettre la disposition par défaut', async () => {
      const sure = await confirmModal({
        title: 'Remettre par défaut ?', message: `La disposition ${ORIENTATIONS[orientation]} reprend l'ordre et les tailles de départ ; tous les blocs sont affichés. Tes notes ne sont pas touchées.`,
        confirmLabel: 'Remettre',
      });
      if (sure) act('dashboard.reset', { orientation });
    }, { kind: 'secondary' })));
}
