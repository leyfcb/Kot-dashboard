// Afficher ou masquer des rubriques.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { MODULES, isEnabled } from '../../core/modules.js';
import { chip } from '../../ui/icons.js';
import { card, hint, pageHeader, toggle } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';

export function render(page) {
  const list = h('ul', { class: 'entries' });
  page.append(pageHeader('Rubriques affichées', { back: '#/reglages' }),
    card(null, hint('Une rubrique masquée disparaît de l\'écran Rubriques et des raccourcis. Ses données sont conservées. Accueil, Rubriques et Réglages restent toujours là.'), list));

  function paint() {
    fill(list, MODULES.filter((m) => !m.core).map((module) => h('li', { 'data-module': module.id },
      chip(module.icon, module.color),
      h('div', null, h('strong', null, module.label),
        h('small', null, module.soon ? 'Pas encore disponible' : 'Disponible')),
      toggle(`Afficher ${module.label}`, isEnabled(module), (enabled) => dispatch('modules.setEnabled', { id: module.id, enabled }).catch(toastError)))));
  }

  paint();
  return on('settings', (id) => { if (id.startsWith('module:')) paint(); });
}
