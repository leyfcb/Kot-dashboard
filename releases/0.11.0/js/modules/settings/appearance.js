// Apparence : thèmes, couleur principale, bascule jour / nuit.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { THEMES, ACCENTS, activeThemeId, themeConfig } from '../../core/theme.js';
import { pageHeader, card, hint, toggle, linkRow } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';

const set = (change) => dispatch('theme.set', change).catch(toastError);

// Aperçu miniature d'un thème, avec ses propres couleurs.
function preview(theme) {
  const box = h('span', { class: 'preview' }, h('i', { class: 'p-nav' }), h('i', { class: 'p-card' }), h('i', { class: 'p-dot' }));
  ['bg', 'surface', 'nav', 'accent', 'line'].forEach((name) => box.style.setProperty(`--p-${name}`, theme[name]));
  if (theme.tiles) box.style.setProperty('--p-surface', theme.tiles.clock);
  return box;
}

function tiles(selected, onPick) {
  return h('div', { class: 'tiles' }, Object.entries(THEMES).map(([id, theme]) => h('button', {
    type: 'button', class: 'tile', 'aria-pressed': String(id === selected), 'data-theme-id': id, onClick: () => onPick(id),
  }, preview(theme), h('span', null, theme.label))));
}

function swatches(config) {
  return h('div', { class: 'swatches' }, ACCENTS.map((accent) => {
    const dot = h('i');
    dot.style.setProperty('--dot', accent.color || THEMES[activeThemeId(config)].accent);
    if (!accent.color) dot.className = 'auto';
    return h('button', {
      type: 'button', class: 'swatch', 'aria-pressed': String(config.accent === accent.id), 'data-accent': accent.id, onClick: () => set({ accent: accent.id }),
    }, dot, h('span', null, accent.label));
  }));
}

function select(label, value, onPick) {
  const field = h('select', { value, onChange: (e) => onPick(e.target.value) },
    Object.entries(THEMES).map(([id, theme]) => h('option', { value: id }, theme.label)));
  field.value = value;
  return h('label', { class: 'field' }, h('span', null, label), field);
}

function timeField(label, value, key) {
  return h('label', { class: 'field' }, h('span', null, label), h('input', {
    type: 'time', value, onChange: (e) => { if (e.target.value) set({ [key]: e.target.value.slice(0, 5) }); },
  }));
}

export function render(page) {
  const body = h('div', { class: 'stack' });
  page.append(pageHeader('Apparence', { back: '#/reglages' }), body);

  function paint() {
    const config = themeConfig();
    const automatic = h('div', { class: 'setting' },
      h('div', null, h('strong', null, 'Jour et nuit automatiques'), h('small', null, 'Change de thème selon l\'heure.')),
      toggle('Jour et nuit automatiques', config.auto, (auto) => set({ auto })));
    const choice = config.auto
      ? card('Thèmes selon l\'heure', h('div', { class: 'fields' },
        select('Thème de jour', config.dayTheme, (dayTheme) => set({ dayTheme })),
        timeField('Le jour commence à', config.dayStart, 'dayStart'),
        select('Thème de nuit', config.nightTheme, (nightTheme) => set({ nightTheme })),
        timeField('La nuit commence à', config.nightStart, 'nightStart')))
      : card('Thème', tiles(config.theme, (theme) => set({ theme })));
    fill(body, card(null, automatic), choice,
      card('Couleur principale', swatches(config), hint('La couleur des textes est ajustée pour rester lisible.')),
      linkRow({ href: '#/reglages/graphiques', symbol: 'time', color: '#b58cff', title: 'Aperçu des graphiques', detail: 'Anneaux et barres, avec des données d\'exemple' }));
  }

  paint();
  return on('settings', (id) => { if (id === 'theme') paint(); });
}
