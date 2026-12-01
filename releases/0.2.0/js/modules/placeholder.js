// Rubrique pas encore développée, ou masquée.
import { h } from '../core/dom.js';
import { isEnabled } from '../core/modules.js';
import { pageHeader, card, hint, linkButton } from '../ui/page.js';
import { chip } from '../ui/icons.js';

export function render(page, module) {
  const hidden = !isEnabled(module);
  page.append(pageHeader(module.label, { back: module.nav ? null : '#/plus' }),
    card(null, h('div', { class: 'empty' },
      chip(module.icon, module.color),
      h('h2', null, hidden ? 'Rubrique masquée' : 'Pas encore disponible'),
      hidden
        ? [h('p', null, 'Tu l\'as retirée du menu. Ses données sont conservées.'), linkButton('Gérer les rubriques', '#/reglages/rubriques')]
        : [h('p', null, module.plan), hint(`Prévu au jalon ${module.milestone}. Il n'y a rien à saisir ici pour le moment.`), linkButton('Retour à l\'accueil', '#/accueil', { kind: 'secondary' })])));
}
