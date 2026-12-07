// Réglages de la veille automatique et du mode Horloge.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { idleConfig, IDLE_CHOICES, IDLE_MODES } from '../../core/idle.js';
import { clockConfig, BACKGROUNDS, DIMS } from '../../core/clock-config.js';
import { MODES, openMode } from '../../core/modes.js';
import { toastError } from '../../ui/toast.js';
import { button, card, hint, notice, pageHeader, toggle } from '../../ui/page.js';
import { confirmModal } from '../../ui/modal.js';
import { BOARD_KEY, boardConfig, CONTEXTS, PRESETS, presetScreen, cleanScreen } from '../board/model.js';

// Tableau de veille (0.18.0) : écrans, modèles, écran choisi selon le moment.
function boardCard() {
  const config = boardConfig();
  const save = (next) => dispatch('veille.set', next).catch(toastError);
  const edit = (screen, isNew) => import('../board/editor.js').then((m) => m.openBoardEditor(screen, { isNew })).catch(toastError);
  const trial = (id) => import('../../modes/board.js').then((m) => { m.tryScreen(id); return openMode('board'); }).catch(toastError);
  const contextSelect = ([key, label]) => {
    const field = h('select', { 'aria-label': label, 'data-context': key, onChange: (e) => save({ ...config, rules: { ...config.rules, [key]: e.target.value } }) },
      key === 'default' ? null : h('option', { value: '' }, '— (celui par défaut)'),
      config.screens.map((s) => h('option', { value: s.id }, s.name)));
    field.value = config.rules[key];
    return h('label', { class: 'field' }, h('span', null, label), field);
  };
  return card('Tableau de veille',
    hint('Un écran de veille que tu composes : heure, météo, cours, tâches, échéances, habitudes, budget, repas… sur une grille. Toucher un élément ouvre sa rubrique.'),
    h('ul', { class: 'entries board-list' }, config.screens.map((s) => h('li', { 'data-board': s.id },
      h('div', null, h('strong', null, s.name), h('small', null, `${s.items.length} élément${s.items.length > 1 ? 's' : ''}`)),
      h('div', { class: 'actions' },
        button('Modifier', () => edit(s, false), { kind: 'secondary', 'data-action': 'board-edit' }),
        button('Essayer', () => trial(s.id), { kind: 'secondary', 'data-action': 'board-try' }),
        button('Copier', () => save({ ...config, screens: config.screens.concat(cleanScreen({ ...s, id: '', name: `${s.name} (copie)` }, config.screens.length)) }), { kind: 'secondary', 'data-action': 'board-copy' }),
        config.screens.length > 1 ? button('Supprimer', async () => {
          if (await confirmModal({ title: 'Supprimer ce tableau ?', message: `« ${s.name} » sera retiré (annulable dans Réglages > Historique).`, confirmLabel: 'Supprimer', danger: true })) {
            save({ ...config, screens: config.screens.filter((x) => x.id !== s.id) });
          }
        }, { kind: 'secondary', 'data-action': 'board-delete' }) : null)))),
    h('div', { class: 'actions' }, PRESETS.map(([id, label]) => button(`Nouveau : ${label}`, () => edit(presetScreen(id), true), { kind: 'secondary', symbol: 'plus', 'data-preset': id }))),
    h('div', { class: 'fields' }, CONTEXTS.map(contextSelect)),
    hint('Selon le moment : blocus en cours, puis jour de cours (cours importé, séance ou événement « Cours » aujourd\'hui), puis matin ou soir ; sinon l\'écran par défaut.'));
}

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
        hint(`${later ? `Les autres modes arrivent plus tard : ${later}. ` : ''}Ambiance : paysages animés, réglés dans Rubriques > Musique et ambiance. Un toucher ramène au tableau de bord ; sur le tableau de veille, toucher un élément ouvre sa rubrique. La veille ne démarre pas tant qu'une fenêtre est ouverte.`),
        h('div', { class: 'actions' }, button('Essayer maintenant', () => openMode(idle.mode).catch(toastError), { kind: 'secondary' }))),
      boardCard(),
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
  return on('settings', (id) => { if (['idle', 'clockMode', 'theme', BOARD_KEY].includes(id)) paint(); });
}
