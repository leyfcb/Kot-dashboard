// Afficher ou masquer des rubriques ; choisir leur icône et leur couleur (0.17.0).
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { MODULES, isEnabled } from '../../core/modules.js';
import { openModal } from '../../ui/modal.js';
import { colorPicker } from '../../ui/colors.js';
import { glyph } from '../../ui/glyph.js';
import { LOOK_KEY, moduleLook, moduleChip } from '../../ui/module-look.js';
import { button, card, hint, pageHeader, toggle } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';

function openLookEditor(module) {
  const start = moduleLook(module);
  let icon = start.icon;
  let color = start.custom && start.color !== module.color ? start.color : '';
  openModal(`Icône et couleur : ${module.label}`, (close) => {
    const preview = h('div', { class: 'style-row' });
    const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
    const show = () => fill(preview, moduleChip({ ...module, color: color || module.color }),
      icon ? glyph({ ...icon, color: icon.color || color || module.color, shape: '' }, { label: 'Icône choisie' }) : h('span', { class: 'hint' }, 'Icône d\'origine'));
    // Aperçu : la pastille montre l'icône choisie seulement après l'enregistrement ; l'icône seule est montrée à côté.
    show();
    const save = async (value) => {
      try {
        await dispatch('modules.look', value);
        close();
      } catch (e) {
        problem.hidden = false;
        problem.textContent = `Non enregistré : ${e.message}`;
      }
    };
    return [preview,
      h('div', { class: 'actions' },
        button('Choisir une icône', async () => {
          const { openGlyphPicker } = await import('../../ui/glyph-picker.js');
          const picked = await openGlyphPicker({ title: `Icône de « ${module.label} »`, current: icon });
          if (picked !== undefined) { icon = picked; show(); }
        }, { kind: 'secondary', 'data-action': 'look-icon' }),
        button('Icône d\'origine', () => { icon = null; show(); }, { kind: 'secondary', 'data-action': 'look-icon-reset' })),
      h('div', { class: 'field' }, h('span', null, 'Couleur'), colorPicker(color, (c) => { color = c; show(); }, { auto: 'Couleur d\'origine', label: 'Couleur de la rubrique' })),
      problem,
      h('div', { class: 'actions end' },
        button('Tout d\'origine', () => save({ id: module.id, icon: null, color: null }), { kind: 'secondary' }),
        button('Fermer', close, { kind: 'secondary' }),
        button('Enregistrer', () => save({ id: module.id, icon, color }), { 'data-action': 'look-save' }))];
  });
}

export function render(page) {
  const list = h('ul', { class: 'entries' });
  page.append(pageHeader('Rubriques affichées', { back: '#/reglages' }),
    card(null, hint('Une rubrique masquée disparaît de l\'écran Rubriques et des raccourcis. Ses données sont conservées. Accueil, Rubriques et Réglages restent toujours là. « Icône » : choisis l\'icône et la couleur de chaque rubrique.'), list));

  function paint() {
    fill(list, MODULES.filter((m) => m.id !== 'more').map((module) => h('li', { 'data-module': module.id },
      moduleChip(module),
      h('div', null, h('strong', null, module.label),
        h('small', null, module.core ? 'Toujours affichée' : module.soon ? 'Pas encore disponible' : 'Disponible')),
      h('div', { class: 'module-look' },
        button('Icône', () => openLookEditor(module), { kind: 'secondary', 'data-action': 'module-look', 'aria-label': `Icône et couleur de ${module.label}` }),
        module.core ? null : toggle(`Afficher ${module.label}`, isEnabled(module), (enabled) => dispatch('modules.setEnabled', { id: module.id, enabled }).catch(toastError))))));
  }

  paint();
  return on('settings', (id) => { if (id.startsWith('module:') || id === LOOK_KEY) paint(); });
}
