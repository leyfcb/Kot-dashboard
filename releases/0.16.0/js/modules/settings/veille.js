// Réglages de la veille automatique et du mode Horloge.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { idleConfig, IDLE_CHOICES, IDLE_MODES } from '../../core/idle.js';
import { clockConfig, BACKGROUNDS, DIMS } from '../../core/clock-config.js';
import { MODES, openMode } from '../../core/modes.js';
import { toastError } from '../../ui/toast.js';
import { button, card, hint, notice, pageHeader, toggle } from '../../ui/page.js';

const set = (action, change) => dispatch(action, change).catch(toastError);

function select(label, options, value, onPick) {
  const field = h('select', { 'aria-label': label, onChange: (e) => onPick(e.target.value) }, options.map(([id, text]) => h('option', { value: id }, text)));
  field.value = value;
  return h('label', { class: 'field' }, h('span', null, label), field);
}

function setting(title, detail, value, action, key) {
  return h('div', { class: 'setting' }, h('div', null, h('strong', null, title), h('small', null, detail)),
    toggle(title, value, (next) => set(action, { [key]: next })));
}

export function render(page) {
  const body = h('div', { class: 'stack' });
  page.append(pageHeader('Écran de veille et modes', { back: '#/reglages' }), body);

  function paint() {
    const idle = idleConfig();
    const clock = clockConfig();
    const later = MODES.filter((m) => m.soon).map((m) => m.label).join(', ');
    fill(body,
      card('Veille automatique',
        setting('Veille automatique', 'Ouvre le mode choisi quand tu ne touches plus l\'iPad.', idle.enabled, 'idle.set', 'enabled'),
        h('div', { class: 'fields' },
          select('Après', IDLE_CHOICES.map((m) => [String(m), m === 60 ? '1 heure' : `${m} minute${m > 1 ? 's' : ''}`]), String(idle.minutes), (v) => set('idle.set', { minutes: Number(v) })),
          select('Mode', Object.entries(IDLE_MODES), idle.mode, (mode) => set('idle.set', { mode }))),
        hint(`${later ? `Les autres modes arrivent plus tard : ${later}. ` : ''}Ambiance : paysages animés, réglés dans Rubriques > Musique et ambiance. Un toucher ramène au tableau de bord. La veille ne démarre pas tant qu'une fenêtre est ouverte.`),
        h('div', { class: 'actions' }, button('Essayer maintenant', () => openMode(idle.mode).catch(toastError), { kind: 'secondary' }))),
      card('Mode Horloge',
        setting('Afficher la date', 'Sous l\'heure.', clock.showDate, 'clockMode.set', 'showDate'),
        setting('Afficher la météo', 'Demande une ville (Réglages > Météo).', clock.showWeather, 'clockMode.set', 'showWeather'),
        h('div', { class: 'fields' },
          select('Fond', Object.entries(BACKGROUNDS), clock.background, (background) => set('clockMode.set', { background })),
          select('Atténuation', Object.entries(DIMS), clock.dim, (dim) => set('clockMode.set', { dim }))),
        hint('L\'atténuation baisse l\'éclat des chiffres entre le début de la nuit et le début du jour réglés dans Apparence. Elle ne baisse pas la luminosité de l\'iPad. L\'heure se décale un peu à chaque minute.')),
      card('Réglages de l\'iPad',
        notice('Une application web ne peut ni garder l\'écran allumé, ni le rallumer. Rien de ce qui est affiché ici ne marche si l\'iPad se verrouille.', 'warn'),
        h('p', null, 'Pour un écran toujours allumé : Réglages de l\'iPad > Luminosité et affichage > Verrouillage auto > Jamais ; mode économie d\'énergie désactivé ; iPad branché.'),
        hint('Une vieille batterie branchée en permanence peut gonfler : vérifie de temps en temps que l\'écran ne se soulève pas et que l\'iPad ne chauffe pas.')));
  }

  paint();
  return on('settings', (id) => { if (['idle', 'clockMode', 'theme'].includes(id)) paint(); });
}
