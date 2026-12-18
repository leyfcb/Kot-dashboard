// Accueil : le tableau de bord. Des blocs que l'on peut déplacer, redimensionner et masquer.
import { h, fill } from '../core/dom.js';
import { on } from '../core/bus.js';
import { widgetById } from '../core/widgets.js';
import { layoutFor, orientationNow, settingId, usable } from './dashboard/layout.js';
import { act, decorate, hiddenPanel } from './dashboard/edit.js';
import { sortable } from '../ui/drag.js';
import { icon } from '../ui/icons.js';
import { button, notice } from '../ui/page.js';
import { widgetStyle, applyStyle, decorateTitle } from './dashboard/style.js';

const call = (stop) => { try { stop(); } catch (e) { console.error(e); } };

// Un bloc en panne n'empêche pas les autres de s'afficher.
async function mount(entry, app, stops) {
  const widget = widgetById(entry.id);
  const body = h('div', { class: 'widget-body' });
  const element = h('section', { class: `card widget size-${entry.size.toLowerCase()}`, 'data-widget': entry.id, 'aria-label': widget.label }, body);
  // Style choisi dans « Personnaliser » (0.17.0) : fond, texte, icône, éléments affichés.
  const style = widgetStyle(entry.id);
  applyStyle(element, style);
  try {
    const stop = await (await widget.load()).render(body, { size: entry.size, app, options: { count: style.count } });
    if (typeof stop === 'function') stops.push(stop);
    decorateTitle(body, style);
  } catch (e) {
    console.error(e);
    fill(body, notice(`Ce bloc n'a pas pu s'afficher : ${e.message}`, 'warn'));
  }
  return element;
}

export async function render(page, app) {
  const portrait = window.matchMedia('(orientation: portrait)');
  let orientation = orientationNow();
  let editing = false;
  let stops = [];
  let turn = 0;
  const board = h('div', { class: 'board' });
  const extra = h('div', { class: 'stack' });
  const toggle = button('', () => { editing = !editing; paint().catch(console.error); }, { kind: 'secondary' });
  // « Personnaliser » reste discret, sous les blocs ; pendant la personnalisation, « Terminé » passe au-dessus.
  const above = h('div', { class: 'home-tools' });
  const below = h('div', { class: 'home-tools' });
  page.append(h('h1', { class: 'sr-only' }, 'Accueil'), above, board, extra, below);

  async function paint() {
    turn += 1;
    const mine = turn;
    const list = layoutFor(orientation);
    const shown = list.filter((entry) => usable(entry) && !entry.hidden);
    const local = [];
    const elements = await Promise.all(shown.map((entry) => mount(entry, app, local)));
    if (mine !== turn) {
      local.forEach(call);
      return;
    }
    stops.forEach(call);
    stops = local;
    shown.forEach((entry, i) => {
      if (editing) decorate(elements[i], entry, { orientation, before: shown[i - 1], after: shown[i + 1] });
    });
    board.classList.toggle('editing', editing);
    fill(board, elements);
    fill(extra, editing ? hiddenPanel(list, orientation) : null);
    fill(toggle, icon(editing ? 'close' : 'edit'), editing ? 'Terminé' : 'Personnaliser');
    toggle.setAttribute('aria-pressed', String(editing));
    fill(above, editing ? [h('strong', null, 'Personnalisation'), toggle] : null);
    fill(below, editing ? null : toggle);
  }

  const stopDrag = sortable({
    container: board, itemSelector: '.widget', handleSelector: '.grip',
    onDrop: (item, target, side) => act('dashboard.move', { orientation, id: item.dataset.widget, target: target.dataset.widget, side }),
  });
  const stopSettings = on('settings', (id) => {
    if (id === settingId(orientation) || id.startsWith('module:') || id.startsWith('widget:') || id === 'look:modules') paint().catch(console.error);
  });
  // Photo retirée ou sauvegarde importée : les fonds sont redessinés.
  const stopMedia = on('media', () => paint().catch(console.error));
  const turned = () => { orientation = orientationNow(); paint().catch(console.error); };
  portrait.addEventListener('change', turned);

  await paint();
  return () => {
    portrait.removeEventListener('change', turned);
    stopDrag();
    stopSettings();
    stopMedia();
    stops.forEach(call);
    stops = [];
  };
}
