// Écran « Rubriques » : toutes les rubriques, disponibles ou à venir.
import { h, fill } from '../core/dom.js';
import { on } from '../core/bus.js';
import { MODULES, moduleById, isEnabled } from '../core/modules.js';
import { openModesMenu } from '../ui/modes-menu.js';
import { chip, icon } from '../ui/icons.js';
import { pageHeader, hint } from '../ui/page.js';

// « modes » n'est pas une rubrique : sa carte ouvre le menu des modes, où se trouvent aussi Ambiance et Musique.
const ORDER = ['studies', 'exams', 'agenda', 'tasks', 'habits', 'kitchen', 'budget', 'time', 'notes', 'modes', 'extras', 'settings'];
const MODES_CARD = {
  id: 'modes', label: 'Modes', icon: 'modes', color: '#a5b4fc', state: 'Horloge, Étude et Cuisine disponibles',
  plan: 'Horloge et veille, Étude, Cuisine ; Ambiance et Musique à venir',
};

function card(entry) {
  const content = [chip(entry.icon, entry.color), h('strong', null, entry.label), h('small', null, entry.plan),
    h('span', { class: entry.soon ? 'state' : 'state ready' },
      entry.soon ? null : icon('check'), entry.soon ? 'Bientôt' : entry.state || 'Disponible')];
  const props = { class: entry.soon ? 'section soon' : 'section', 'data-section': entry.id };
  const el = entry === MODES_CARD
    ? h('button', { ...props, type: 'button', onClick: openModesMenu }, content)
    : h('a', { ...props, href: `#/${entry.path}` }, content);
  el.style.setProperty('--module', entry.color);
  return el;
}

export function render(page) {
  const grid = h('div', { class: 'sections' });
  const note = h('div', { class: 'stack' });
  page.append(pageHeader('Toutes les rubriques', { subtitle: 'Un toucher pour ouvrir · en pointillés : pas encore développée' }), grid, note);

  function paint() {
    const entries = ORDER.map((id) => (id === 'modes' ? MODES_CARD : moduleById(id)))
      .filter((entry) => entry === MODES_CARD || isEnabled(entry));
    fill(grid, entries.map(card));
    const hidden = MODULES.filter((m) => !isEnabled(m));
    fill(note, hidden.length ? hint(`Rubriques masquées : ${hidden.map((m) => m.label).join(', ')} (Réglages > Rubriques affichées).`) : null);
  }

  paint();
  return on('settings', (id) => { if (id.startsWith('module:')) paint(); });
}
