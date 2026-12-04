// Vue mois : une case par jour ; toucher une case ouvre la journée.
import { h } from '../../core/dom.js';
import { dayKey } from '../../core/dates.js';
import { addDays, addMonths, mondayOf, occurrences, category, hhmm, mediumDay, toDate } from './model.js';

export function monthRange(day) {
  const first = `${day.slice(0, 7)}-01`;
  const last = addDays(addMonths(first, 1), -1);
  const from = mondayOf(first);
  return { first, last, from, to: addDays(mondayOf(last), 6) };
}

export function monthGrid(events, day, onDay) {
  const { from, to } = monthRange(day);
  const list = occurrences(events, from, to);
  const today = dayKey();
  const cells = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const mine = list.filter((o) => o.date === date);
    const cell = h('button', {
      type: 'button', 'data-date': date,
      class: ['cell', date.slice(0, 7) !== day.slice(0, 7) ? 'outside' : '', date === today ? 'today' : ''].join(' ').trim(),
      'aria-label': `${mediumDay(date)}, ${mine.length ? `${mine.length} élément${mine.length > 1 ? 's' : ''}` : 'rien de prévu'}`,
      onClick: () => onDay(date),
    },
    h('strong', null, String(toDate(date).getDate())),
    mine.slice(0, 3).map((o) => {
      const line = h('span', { class: 'mini' }, o.start === null ? o.title : `${hhmm(o.start)} ${o.title}`);
      line.style.setProperty('--block', category(o.category).color);
      return line;
    }),
    mine.length > 3 ? h('small', null, `+ ${mine.length - 3}`) : null);
    cells.push(cell);
  }
  return h('div', { class: 'month' },
    ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map((name) => h('span', { class: 'month-head' }, name)),
    cells);
}
