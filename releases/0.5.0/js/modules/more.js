// Page « Plus » : les rubriques absentes de la barre de navigation.
import { h } from '../core/dom.js';
import { MODULES, moduleById, visible, isEnabled } from '../core/modules.js';
import { pageHeader, linkRow, hint } from '../ui/page.js';

const DETAILS = { notes: 'Une idée à ne pas oublier', settings: 'Apparence, sauvegarde, versions' };

export function render(page) {
  const rows = visible((m) => !m.nav && m.id !== 'settings').concat(moduleById('settings'));
  const hidden = MODULES.filter((m) => !isEnabled(m));
  page.append(pageHeader('Plus'),
    h('div', { class: 'list' }, rows.map((m) => linkRow({
      href: `#/${m.path}`, symbol: m.icon, color: m.color, title: m.label,
      detail: DETAILS[m.id] || m.plan, tag: m.milestone ? `Bientôt · ${m.milestone}` : null,
    }))));
  if (hidden.length) page.append(hint(`Rubriques masquées : ${hidden.map((m) => m.label).join(', ')} (Réglages > Rubriques).`));
}
