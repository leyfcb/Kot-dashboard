// Bloc « Raccourcis » : accès direct à chaque rubrique. Celles pas encore développées sont en pointillés.
import { h } from '../../core/dom.js';
import { visible } from '../../core/modules.js';
import { icon } from '../../ui/icons.js';

export function render(body) {
  const tiles = visible((m) => m.id !== 'home' && m.id !== 'more').map((module) => {
    const link = h('a', {
      class: module.milestone ? 'shortcut soon' : 'shortcut', href: `#/${module.path}`,
      'aria-label': module.milestone ? `${module.label} (pas encore disponible)` : false,
    }, icon(module.icon), h('span', null, module.label));
    link.style.setProperty('--module', module.color);
    return link;
  });
  body.append(h('h2', null, 'Raccourcis'), h('div', { class: 'shortcuts' }, tiles));
}
