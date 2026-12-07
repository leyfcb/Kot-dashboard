// Bloc « Raccourcis » : accès direct à chaque rubrique. Celles pas encore développées sont en pointillés.
import { h } from '../../core/dom.js';
import { visible } from '../../core/modules.js';
import { moduleLook, moduleIcon } from '../../ui/module-look.js';

export function render(body) {
  const tiles = visible((m) => m.id !== 'home' && m.id !== 'more').map((module) => {
    const link = h('a', {
      class: module.soon ? 'shortcut soon' : 'shortcut', href: `#/${module.path}`,
      'aria-label': module.soon ? `${module.label} (pas encore disponible)` : false,
    }, moduleIcon(module, 24), h('span', null, module.label));
    link.style.setProperty('--module', moduleLook(module).color);
    return link;
  });
  body.append(h('h2', null, 'Raccourcis'), h('div', { class: 'shortcuts' }, tiles));
}
