// Bloc « Aujourd'hui » : la frise de la journée, la ligne « maintenant » et le prochain créneau libre.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey, longDate, timeText } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { all, isLive } from '../../data/repo.js';
import { button, linkButton } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { occurrences, freeSlots, config, minutes, hhmm } from '../agenda/model.js';
import { openEventSheet } from '../agenda/sheet.js';
import { gauge } from '../agenda/gauge.js';
import { focusDay } from '../agenda/state.js';
import { importedEvents, openImportedSheet, isImported } from '../agenda/imported.js';
import { studyEvents, openStudyItem } from '../studies/agenda.js';

const ROOM = { S: 2, M: 4, L: 8 };

function line(o, over) {
  const el = h('li', null, h('button', { type: 'button', class: over ? 'today-item past' : 'today-item', onClick: () => { if (o.event.studies) openStudyItem(o.event); else if (isImported(o.event)) openImportedSheet(o); else openEventSheet(o.id, o.date).catch(toastError); } },
    h('span', { class: 'at' }, o.start === null ? 'journée' : `${hhmm(o.start)}–${hhmm(o.end)}`), h('strong', null, o.title)));
  el.style.setProperty('--block', o.color);
  return el;
}

export async function render(body, { size, options: chosen = {} }) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Aujourd\'hui'), view);

  async function paint() {
    const events = (await all('events')).filter(isLive).concat(await importedEvents(), await studyEvents());
    const now = new Date();
    const today = dayKey(now);
    const minute = minutes(timeText(now));
    const settings = config();
    const list = occurrences(events, today, today);
    const done = list.filter((o) => o.start !== null && o.end <= minute);
    const ahead = list.filter((o) => o.start === null || o.end > minute);
    const room = chosen.count || ROOM[size];
    // D'abord ce qui reste ; les éléments passés ne remplissent que la place libre.
    const before = done.slice(Math.max(0, done.length - Math.max(0, room - ahead.length)));
    const after = ahead.slice(0, room);
    const hidden = list.length - before.length - after.length;
    const free = freeSlots(list, Math.max(minutes(settings.from), Math.ceil(minute / 15) * 15), minutes(settings.to), 30)[0];
    const marker = h('li', { class: 'now-mark' }, h('span', null, `maintenant · ${timeText(now)}`));
    fill(view,
      h('p', { class: 'today-date' }, longDate(now)),
      list.length
        ? h('ol', { class: 'today-list' }, after.filter((o) => o.start === null).map((o) => line(o)), before.map((o) => line(o, true)), marker, after.filter((o) => o.start !== null).map((o) => line(o)))
        : h('p', null, 'Rien de prévu aujourd\'hui.'),
      hidden > 0 ? h('small', null, `+ ${hidden} autre${hidden > 1 ? 's' : ''}`) : null,
      free ? h('p', { class: 'next-free' }, `Libre : ${hhmm(free[0])} – ${hhmm(free[1])}`) : null,
      size === 'S' ? null : gauge(list, settings.limit),
      h('div', { class: 'actions' },
        linkButton('Placer un bloc', '#/agenda/placer', { symbol: 'plus' }),
        button('Agenda', () => { focusDay(today, ''); window.location.hash = '#/agenda'; }, { kind: 'secondary' })));
  }

  await paint();
  const offData = on('data', (store) => { if (['events', 'calendars', 'subjects', 'sessions', 'evals', 'works', 'blocus', 'studyblocks', 'appointments'].includes(store)) paint().catch(toastError); });
  const offSettings = on('settings', (id) => { if (id === 'agenda') paint().catch(toastError); });
  let first = true;
  const offClock = everyMinute(() => { if (!first) paint().catch(toastError); first = false; });
  return () => { offData(); offSettings(); offClock(); };
}
