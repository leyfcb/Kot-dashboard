// Structure de l'application : barre de navigation (à gauche en paysage, en bas en portrait).
import { h, fill } from '../core/dom.js';
import { on } from '../core/bus.js';
import { visible, moduleById, isEnabled } from '../core/modules.js';
import { icon } from './icons.js';
import { openNoteEditor } from './note-editor.js';
import { openModesMenu } from './modes-menu.js';

export function buildShell(root) {
  const list = h('div', { class: 'nav-list' });
  const add = h('button', { type: 'button', class: 'nav-add', 'aria-label': 'Nouvelle note', onClick: () => openNoteEditor() }, icon('plus'));
  const modes = h('button', { type: 'button', class: 'nav-modes', onClick: openModesMenu }, icon('modes'), h('span', null, 'Modes'));
  const nav = h('nav', { class: 'nav', 'aria-label': 'Rubriques' }, list, modes, add);
  const outlet = h('main', { class: 'content' });
  let active = 'home';

  function paint() {
    fill(list, visible((m) => m.nav).map((module) => {
      const link = h('a', {
        class: module.milestone ? 'nav-item soon' : 'nav-item',
        href: `#/${module.path}`,
        'aria-current': module.id === active ? 'page' : false,
        'aria-label': module.milestone ? `${module.label} (pas encore disponible)` : false,
      }, icon(module.icon), h('span', null, module.label));
      link.style.setProperty('--module', module.color);
      return link;
    }));
    add.hidden = !isEnabled(moduleById('notes'));
  }

  // Les pages absentes de la barre sont rattachées à « Plus ».
  function select(id) {
    const module = moduleById(id);
    active = module && module.nav && isEnabled(module) ? id : 'more';
    paint();
  }

  on('settings', (id) => { if (id.startsWith('module:')) paint(); });
  fill(root, nav, outlet);
  paint();
  return { outlet, select };
}
