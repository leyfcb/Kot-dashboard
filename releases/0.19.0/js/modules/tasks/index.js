// Rubrique Tâches : à faire (par urgence), semaine, mois, faites ; statistiques réelles.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { dispatch } from '../../core/actions.js';
import { all, isLive, isTrashed } from '../../data/repo.js';
import { pageHeader, button, hint } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { ring, segmented } from '../../ui/charts.js';
import { toastError } from '../../ui/toast.js';
import { addDays, addMonths, mondayOf, shortDay, toDate, mediumDay } from '../agenda/model.js';
import { monthRange } from '../agenda/month.js';
import { config, GROUPS, urgency, byPriority, stats } from './model.js';
import { taskRow, openTaskEditor, openCategories } from './ui.js';

const MODES = [['todo', 'À faire'], ['week', 'Semaine'], ['month', 'Mois'], ['done', 'Faites']];
const state = { mode: 'todo', filter: '', day: '', month: '' };
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function weekBars(days) {
  const top = Math.max(1, ...days.map((d) => d.count));
  return h('div', { class: 'mini-bars', role: 'img', 'aria-label': `Tâches faites ces 7 derniers jours : ${days.map((d) => d.count).join(', ')}` },
    days.map((d) => {
      const col = h('i');
      col.style.height = `${Math.max(4, (d.count * 100) / top)}%`;
      return h('span', { class: d.count ? 'bar-day' : 'bar-day zero' }, h('b', null, d.count ? String(d.count) : ''), h('span', { class: 'bar-col' }, col),
        h('small', null, toDate(d.day).toLocaleDateString('fr-BE', { weekday: 'narrow' })));
    }));
}

export function render(page) {
  const bar = h('div', { class: 'cal-bar' });
  const filters = h('div', { class: 'chips', role: 'group', 'aria-label': 'Catégorie' });
  const summary = h('section', { class: 'card task-stats' });
  const body = h('div', { class: 'flow' });
  let turn = 0;
  const repaint = () => paint().catch(toastError);
  if (!state.day) state.day = dayKey();

  function toolbar() {
    fill(bar, h('div', { class: 'seg', role: 'group', 'aria-label': 'Vue' }, MODES.map(([id, label]) => h('button', {
      type: 'button', 'aria-pressed': String(id === state.mode), 'data-mode': id, onClick: () => { state.mode = id; repaint(); },
    }, label))));
  }

  function filterChips(categories, tasks) {
    const options = [['', 'Toutes']].concat(categories.filter((c) => tasks.some((t) => t.category === c.id)).map((c) => [c.id, c.label, c.color]));
    if (options.length <= 2) { fill(filters); return; }
    fill(filters, options.map(([id, label, color]) => {
      const el = h('button', { type: 'button', class: 'choice', 'aria-pressed': String(id === state.filter), onClick: () => { state.filter = id; repaint(); } },
        color ? h('i', { class: 'dot' }) : null, label);
      if (color) el.style.setProperty('--dot', color);
      return el;
    }));
  }

  const list = (tasks, options) => h('ul', { class: 'tasks' }, tasks.map((t) => taskRow(t, options)));

  function todo(open, options) {
    if (!open.length) return [h('p', { class: 'empty' }, 'Rien à faire. Touche « Ajouter » pour noter une tâche.')];
    const today = options.today;
    return GROUPS.map(([id, label]) => {
      const mine = open.filter((t) => urgency(t, today) === id);
      return mine.length ? h('section', { class: `task-group u-${id}` }, h('h3', null, `${label} (${mine.length})`), list(mine, options)) : null;
    });
  }

  function week(tasks, options) {
    const monday = mondayOf(state.day);
    const nav = h('div', { class: 'cal-nav' },
      h('button', { type: 'button', class: 'tool', 'aria-label': 'Semaine précédente', onClick: () => { state.day = addDays(state.day, -7); repaint(); } }, icon('back')),
      h('strong', null, `Semaine du ${mediumDay(monday)}`),
      h('button', { type: 'button', class: 'tool', 'aria-label': 'Semaine suivante', onClick: () => { state.day = addDays(state.day, 7); repaint(); } }, icon('next')));
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const date = addDays(monday, i);
      const mine = tasks.filter((t) => t.due === date).sort(byPriority(options.today));
      return h('section', { class: date === options.today ? 'week-day is-today' : 'week-day' },
        h('header', null, h('strong', null, capital(shortDay(date))),
          h('button', { type: 'button', class: 'tool small', 'aria-label': `Ajouter une tâche le ${mediumDay(date)}`, onClick: () => openTaskEditor(null, { due: date }) }, icon('plus'))),
        mine.length ? list(mine, { ...options, compact: true }) : h('small', { class: 'nothing' }, '—'));
    });
    return [nav, h('div', { class: 'task-week' }, days)];
  }

  function month(tasks, options) {
    if (!state.month) state.month = state.day;
    const { from, to } = monthRange(state.month);
    const cells = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const mine = tasks.filter((t) => t.due === date);
      const left = mine.filter((t) => !t.done).length;
      const day = date;
      cells.push(h('button', {
        type: 'button', 'data-date': date,
        class: ['cell', date.slice(0, 7) !== state.month.slice(0, 7) ? 'outside' : '', date === options.today ? 'today' : '', date === state.day ? 'picked' : ''].join(' ').trim(),
        'aria-label': `${mediumDay(date)} : ${mine.length ? `${left} à faire sur ${mine.length}` : 'aucune tâche'}`,
        onClick: () => { state.day = day; repaint(); },
      }, h('strong', null, String(toDate(date).getDate())),
      mine.length ? h('span', { class: left ? (date < options.today ? 'count late' : 'count') : 'count ok' }, left ? String(left) : '✓') : null));
    }
    const picked = tasks.filter((t) => t.due === state.day).sort(byPriority(options.today));
    return [
      h('div', { class: 'cal-nav' },
        h('button', { type: 'button', class: 'tool', 'aria-label': 'Mois précédent', onClick: () => { state.month = addMonths(state.month, -1); repaint(); } }, icon('back')),
        h('strong', null, capital(toDate(state.month).toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' }))),
        h('button', { type: 'button', class: 'tool', 'aria-label': 'Mois suivant', onClick: () => { state.month = addMonths(state.month, 1); repaint(); } }, icon('next'))),
      h('div', { class: 'month' }, ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map((n) => h('span', { class: 'month-head' }, n)), cells),
      h('h3', null, capital(mediumDay(state.day))),
      picked.length ? list(picked, options) : h('p', { class: 'empty' }, 'Aucune tâche ce jour-là.'),
      button('Ajouter ce jour-là', () => openTaskEditor(null, { due: state.day }), { kind: 'secondary', symbol: 'plus' }),
    ];
  }

  function done(finished, trashed, options) {
    const recent = finished.sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 60);
    return [
      recent.length ? list(recent, options) : h('p', { class: 'empty' }, 'Aucune tâche terminée pour l\'instant.'),
      trashed.length ? h('h3', null, `Corbeille (${trashed.length})`) : null,
      trashed.length ? h('ul', { class: 'entries' }, trashed.slice(0, 30).map((t) => h('li', null, h('div', null, h('span', null, t.title)),
        button('Restaurer', () => dispatch('tasks.restore', { id: t.id }).catch(toastError), { kind: 'secondary' })))) : null,
    ];
  }

  function statsCard(tasks, today) {
    const s = stats(tasks, today);
    fill(summary,
      h('div', { class: 'task-rings' },
        ring({ done: s.today.done, total: s.today.total, label: 'Aujourd\'hui', note: s.today.total ? 'faites / prévues' : 'rien de prévu', tone: 'ok' }),
        ring({ done: s.week.done, total: s.week.total, label: 'Cette semaine', note: 'faites / prévues', tone: 'main' }),
        h('div', { class: 'task-week-bars' }, h('strong', null, 'Faites ces 7 jours'), weekBars(s.days))),
      s.open ? segmented({ parts: s.parts, label: 'Restantes', note: `${s.open} à faire${s.late ? `, dont ${s.late} en retard` : ''}` }) : null);
  }

  async function paint() {
    turn += 1;
    const mine = turn;
    const rows = await all('tasks');
    if (mine !== turn) return;
    const live = rows.filter(isLive);
    const trashed = rows.filter(isTrashed).sort((a, b) => b.deletedAt - a.deletedAt);
    const categories = config().categories;
    const today = dayKey();
    const options = { categories, today };
    toolbar();
    filterChips(categories, live);
    const shown = state.filter ? live.filter((t) => t.category === state.filter) : live;
    statsCard(shown, today);
    const open = shown.filter((t) => !t.done).sort(byPriority(today));
    if (state.mode === 'week') fill(body, week(shown, options));
    else if (state.mode === 'month') fill(body, month(shown, options));
    else if (state.mode === 'done') fill(body, done(shown.filter((t) => t.done), trashed, options));
    else fill(body, todo(open, options));
  }

  const settings = button('', openCategories, { kind: 'secondary', 'aria-label': 'Catégories des tâches', 'data-action': 'categories' });
  settings.classList.add('icon-only');
  settings.append(icon('settings'));
  page.append(pageHeader('Tâches', {
    back: '#/rubriques',
    actions: [button('Ajouter', () => openTaskEditor(null, state.filter ? { category: state.filter } : {}), { symbol: 'plus' }), settings],
  }), summary, bar, filters, body, hint('Une tâche avec une date apparaît aussi dans « À ne pas oublier » quand elle approche.'));

  const offData = on('data', (store) => { if (store === 'tasks') repaint(); });
  const offSettings = on('settings', (id) => { if (id === 'tasks') repaint(); });
  let day = dayKey();
  const offClock = everyMinute(() => { if (day !== dayKey()) { day = dayKey(); repaint(); } });
  return paint().then(() => () => { offData(); offSettings(); offClock(); });
}

