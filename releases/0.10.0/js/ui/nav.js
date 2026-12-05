// Structure de l'application : une barre en haut de chaque page, puis la page.
// De gauche à droite : accueil, salutation et date, météo, Modes, Rubriques, « + ».
import { h, fill } from '../core/dom.js';
import { on } from '../core/bus.js';
import { moduleById, isEnabled } from '../core/modules.js';
import { everyMinute } from '../core/clock.js';
import { longDate, timeText } from '../core/dates.js';
import { icon } from './icons.js';
import { openNoteEditor } from './note-editor.js';
import { openModesMenu } from './modes-menu.js';
import { weatherPill } from './weather-pill.js';

// Rubriques de la barre de raccourcis, dans cet ordre (celles masquées ou pas encore prêtes n'y sont pas).
const RAIL = ['home', 'studies', 'exams', 'agenda', 'tasks', 'habits', 'notes', 'settings'];

function mark(element, current) {
  if (current) element.setAttribute('aria-current', current);
  else element.removeAttribute('aria-current');
}

export function buildShell(root) {
  const home = h('a', { class: 'bar-round bar-home', href: '#/accueil', 'aria-label': 'Accueil' }, icon('home'));
  const date = h('small', { class: 'bar-date' });
  const titles = h('div', { class: 'bar-titles' }, h('strong', null, 'Bonjour'), date);
  // Sur un écran étroit, seules les icônes restent : le nom est aussi donné en aria-label.
  const modes = h('button', { type: 'button', class: 'bar-pill bar-modes', 'aria-label': 'Modes', onClick: openModesMenu }, icon('modes'), h('span', null, 'Modes'));
  const sections = h('a', { class: 'bar-pill bar-sections', href: '#/rubriques', 'aria-label': 'Rubriques' }, icon('more'), h('span', null, 'Rubriques'));
  const add = h('button', { type: 'button', class: 'bar-round bar-add', 'aria-label': 'Nouvelle note', onClick: () => openNoteEditor() }, icon('plus'));
  const bar = h('header', { class: 'bar' },
    h('nav', { class: 'bar-inner', 'aria-label': 'Navigation' }, home, titles, weatherPill(), modes, sections, add));
  const outlet = h('main', { class: 'content' });
  // Raccourcis toujours visibles (demande du 05/12) : à gauche en paysage, en bas en portrait.
  const rail = h('nav', { class: 'rail', 'aria-label': 'Raccourcis' });
  let current = '';

  function paint() {
    add.hidden = !isEnabled(moduleById('notes'));
    const shown = RAIL.map(moduleById).filter((m) => m && !m.soon && isEnabled(m));
    fill(rail, shown.map((m) => {
      const link = h('a', { class: 'rail-item', href: `#/${m.path}`, 'data-rail': m.id }, icon(m.icon), h('span', null, m.id === 'home' ? 'Accueil' : m.label));
      link.style.setProperty('--rail', m.color);
      mark(link, m.id === current ? 'page' : null);
      return link;
    }));
  }

  // Toutes les pages autres que l'accueil sont rattachées à « Rubriques ».
  function select(id) {
    current = id;
    rail.querySelectorAll('.rail-item').forEach((link) => mark(link, link.dataset.rail === id ? 'page' : null));
    mark(home, id === 'home' ? 'page' : null);
    mark(sections, id === 'home' ? null : id === 'more' ? 'page' : 'true');
  }

  on('settings', (id) => { if (id.startsWith('module:')) paint(); });
  everyMinute((now) => { date.textContent = `${longDate(now)} · ${timeText(now)}`; });
  root.classList.add('has-rail');
  fill(root, bar, outlet, rail);
  paint();
  return { outlet, select };
}
