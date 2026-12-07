// Rubrique Agenda : jour, semaine, mois. Le calendrier central de KOT.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { dispatch } from '../../core/actions.js';
import { all, isLive } from '../../data/repo.js';
import { pageHeader, button, notice } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { openModal } from '../../ui/modal.js';
import { toast, toastError } from '../../ui/toast.js';
import {
  occurrences, addDays, addMonths, mondayOf, daysBetween, mediumDay, shortDay, toDate, minutes, hhmm,
  duration, freeSlots, conflicts, config, category,
} from './model.js';
import { view } from './state.js';
import { timeGrid, bounds, HOUR } from './grid.js';
import { monthGrid, monthRange } from './month.js';
import { openEventEditor } from './editor.js';
import { openEventSheet } from './sheet.js';
import { openAgendaSettings } from './settings.js';
import { openPlacing, placeAt } from './placing.js';
import { openSend } from './send.js';
import { gauge } from './gauge.js';
import { importedEvents, openImportedSheet, openCalendars, isImported } from './imported.js';
import { studyEvents, openStudyItem } from '../studies/agenda.js';

const MODES = [['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois']];
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// Seuls les éléments de KOT partent vers Calendrier (les importés y sont déjà).
const unique = (list) => Array.from(new Map(list.filter((o) => !isImported(o.event)).map((o) => [o.id, o.event])).values());

function period(mode) {
  if (mode === 'day') return [view.day, view.day];
  if (mode === 'week') return [mondayOf(view.day), addDays(mondayOf(view.day), 6)];
  const { first, last } = monthRange(view.day);
  return [first, last];
}

function title(mode) {
  const [from, to] = period(mode);
  if (mode === 'day') return capital(toDate(from).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
  if (mode === 'month') return capital(toDate(from).toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' }));
  const options = { day: 'numeric', month: 'short' };
  return `${toDate(from).toLocaleDateString('fr-BE', options)} – ${toDate(to).toLocaleDateString('fr-BE', { ...options, year: 'numeric' })}`;
}

function shift(mode, step) {
  if (mode === 'month') view.day = addMonths(view.day, step);
  else view.day = addDays(view.day, mode === 'week' ? step * 7 : step);
}

async function move(occurrence, next) {
  const { event } = occurrence;
  const days = daysBetween(occurrence.date, next.date);
  const to = { date: addDays(event.date, days), start: hhmm(next.start), end: hhmm(next.end), until: event.until ? addDays(event.until, days) : '' };
  const back = { date: event.date, start: event.start, end: event.end, until: event.until || '' };
  try {
    await dispatch('events.move', { event, to });
    toast(`Déplacé : ${mediumDay(next.date)}, ${to.start} – ${to.end}.`, {
      actionLabel: 'Annuler',
      onAction: () => dispatch('events.move', { event: { ...event, ...to }, to: back }).catch(toastError),
    });
  } catch (e) {
    toastError(e);
    throw e;
  }
}

const select = (o) => {
  if (o.event.studies) openStudyItem(o.event);
  else if (isImported(o.event)) openImportedSheet(o);
  else openEventSheet(o.id, o.date).catch(toastError);
};

function allDayChip(o) {
  const el = h('button', { type: 'button', class: 'all-day', 'data-event': o.id, onClick: () => select(o) }, o.event.repeat === 'weekly' ? '↻ ' : '', o.title);
  el.style.setProperty('--block', o.color);
  return el;
}

export function render(page, app, sub) {
  const portrait = window.matchMedia('(orientation: portrait)');
  const bar = h('div', { class: 'cal-bar' });
  const banner = h('div', { class: 'stack', 'aria-live': 'polite' });
  const body = h('div', { class: 'cal' });
  let turn = 0;
  let events = [];
  if (!view.day) view.day = dayKey();
  const mode = () => view.mode || (portrait.matches ? 'day' : 'week');
  const repaint = () => paint().catch(toastError);

  function slot(date, minute) {
    if (!view.placing) {
      openEventEditor(null, { date, start: hhmm(minute) });
      return;
    }
    const wanted = view.placing;
    view.placing = null;
    placeAt(wanted, date, minute).catch(toastError).finally(repaint);
  }

  function place() {
    openPlacing((wanted) => {
      view.placing = wanted;
      if (mode() === 'month') view.mode = portrait.matches ? 'day' : 'week';
      repaint();
    });
  }

  function add() {
    const [from, to] = period(mode());
    const today = dayKey();
    openEventEditor(null, { date: mode() === 'day' ? view.day : (today >= from && today <= to ? today : from) });
  }

  function send() {
    const current = mode();
    const [from, to] = period(current);
    const shown = unique(occurrences(events, from, to));
    const today = dayKey();
    const coming = unique(occurrences(events, today, addDays(today, 180)));
    const name = { day: 'Ce jour', week: 'Cette semaine', month: 'Ce mois' }[current];
    openModal('Envoyer vers Calendrier', (close) => [
      h('p', null, 'Quels éléments mettre dans le fichier ?'),
      h('div', { class: 'actions' },
        button(`${name} (${shown.length})`, () => { close(); openSend(`${name} vers Calendrier`, shown); }),
        button(`Tout ce qui vient, 6 mois (${coming.length})`, () => { close(); openSend('À venir vers Calendrier', coming); }, { kind: 'secondary' })),
      h('p', { class: 'hint' }, 'Pour un seul élément : touche-le, puis « Vers Calendrier ».'),
      h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })),
    ]);
  }

  function toolbar(current) {
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Vue' }, MODES.map(([id, label]) => h('button', {
      type: 'button', 'aria-pressed': String(id === current), 'data-mode': id, onClick: () => { view.mode = id; repaint(); },
    }, label)));
    const arrow = (symbol, label, step) => h('button', { type: 'button', class: 'tool', 'aria-label': label, onClick: () => { shift(current, step); repaint(); } }, icon(symbol));
    fill(bar, seg, h('strong', { class: 'cal-title' }, title(current)),
      h('div', { class: 'cal-nav' }, arrow('back', 'Précédent', -1),
        button('Aujourd\'hui', () => { view.day = dayKey(); repaint(); }, { kind: 'secondary' }),
        arrow('next', 'Suivant', 1)));
  }

  function warnings(days) {
    return days.map(({ date, list }) => {
      const found = Array.from(conflicts(list));
      return found.length ? notice(`⚠ ${capital(mediumDay(date))} : ${found.map((o) => `« ${o.title} » (${hhmm(o.start)})`).join(' et ')} se chevauchent. Rien n'est déplacé automatiquement.`, 'ko') : null;
    });
  }

  function dayView(settings) {
    const list = occurrences(events, view.day, view.day);
    const timed = list.filter((o) => o.start !== null);
    const [from, to] = bounds(timed, settings);
    const now = new Date();
    let begin = minutes(settings.from);
    if (view.day === dayKey(now)) begin = Math.max(begin, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15);
    const length = view.placing ? view.placing.length : 30;
    const free = view.day < dayKey(now) ? [] : freeSlots(list, begin, minutes(settings.to), length);
    const allDay = list.filter((o) => o.start === null);
    return [
      gauge(list, settings.limit),
      warnings([{ date: view.day, list }]),
      allDay.length ? h('div', { class: 'all-day-row' }, h('small', null, 'Toute la journée'), allDay.map(allDayChip)) : null,
      free.length ? h('div', { class: 'free' }, h('small', null, view.placing ? 'Créneaux assez longs' : 'Créneaux libres'),
        free.map(([a, b]) => button(`${hhmm(a)} – ${hhmm(b)} · ${duration(b - a)}`, () => slot(view.day, a), { kind: 'secondary' }))) : null,
      timeGrid({ days: [{ date: view.day, list: timed }], from, to, onSlot: slot, onSelect: select, onMove: (o, next) => move(o, next).catch(repaint) }),
    ];
  }

  function weekView(settings) {
    const monday = mondayOf(view.day);
    const all7 = occurrences(events, monday, addDays(monday, 6));
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const date = addDays(monday, i);
      return { date, list: all7.filter((o) => o.date === date) };
    });
    const timed = days.map((d) => ({ date: d.date, list: d.list.filter((o) => o.start !== null) }));
    const [from, to] = bounds(all7, settings);
    const heads = h('div', { class: 'week-heads' }, h('span'), days.map(({ date, list }) => h('div', { class: date === dayKey() ? 'week-head today' : 'week-head' },
      h('button', { type: 'button', class: 'day-link', onClick: () => { view.day = date; view.mode = 'day'; repaint(); } }, shortDay(date)),
      gauge(list, settings.limit, true),
      list.filter((o) => o.start === null).map(allDayChip))));
    return [heads, timeGrid({ days: timed, from, to, onSlot: slot, onSelect: select, onMove: (o, next) => move(o, next).catch(repaint) }), warnings(days)];
  }

  async function paint() {
    turn += 1;
    const mine = turn;
    const rows = (await all('events')).filter(isLive);
    const outside = (await importedEvents()).concat(await studyEvents());
    if (mine !== turn) return;
    events = rows.concat(outside);
    const settings = config();
    const current = mode();
    toolbar(current);
    fill(banner, view.placing ? h('div', { class: 'placing' },
      h('span', null, `Touche un créneau pour placer « ${view.placing.title} » (${duration(view.placing.length)}).`),
      button('Annuler', () => { view.placing = null; repaint(); }, { kind: 'secondary' })) : null);
    if (current === 'month') {
      fill(body, monthGrid(events, view.day, (date) => { view.day = date; view.mode = 'day'; repaint(); }));
    } else {
      fill(body, current === 'day' ? dayView(settings) : weekView(settings),
        events.length ? null : h('p', { class: 'hint' }, 'Touche un endroit de la grille pour ajouter un premier élément.'));
    }
  }

  const iconButton = (symbol, label, onClick) => {
    const el = button('', onClick, { kind: 'secondary', 'aria-label': label, 'data-action': symbol });
    el.classList.add('icon-only');
    el.append(icon(symbol));
    return el;
  };
  page.append(pageHeader('Agenda', {
    back: '#/rubriques',
    actions: [button('Ajouter', add, { symbol: 'plus' }), button('Placer un bloc', place, { kind: 'secondary' }),
      iconButton('share', 'Envoyer vers Calendrier', send), iconButton('save', 'Importer un calendrier', openCalendars), iconButton('settings', 'Réglages de l\'agenda', openAgendaSettings)],
  }), banner, bar, body);

  const offData = on('data', (store) => { if (['events', 'calendars', 'subjects', 'sessions', 'evals', 'works', 'blocus', 'studyblocks', 'appointments'].includes(store)) repaint(); });
  const offSettings = on('settings', (id) => { if (id === 'agenda') repaint(); });
  const turned = () => { if (!view.mode) repaint(); };
  portrait.addEventListener('change', turned);
  // La ligne « maintenant » avance sans redessiner la grille (un glissement peut être en cours).
  const offClock = everyMinute((now) => {
    const grid = body.querySelector('.time-grid');
    const line = body.querySelector('.now-line');
    if (grid && line) line.style.top = `${((now.getHours() * 60 + now.getMinutes() - Number(grid.dataset.from)) * HOUR) / 60}px`;
  });

  const cleanup = () => { offData(); offSettings(); offClock(); portrait.removeEventListener('change', turned); view.placing = null; };

  if (sub === 'placer') {
    window.history.replaceState(null, '', '#/agenda');
    view.day = dayKey();
    if (view.mode === 'month') view.mode = '';
    place();
  }
  return paint().then(() => cleanup);
}
