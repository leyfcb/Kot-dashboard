// Grille horaire (jour ou semaine). Un toucher ouvre ; un glissement déplace ou allonge.
// Les mêmes déplacements existent avec des boutons dans la fiche de l'élément.
import { h } from '../../core/dom.js';
import { dayKey } from '../../core/dates.js';
import { hhmm, duration, lanes, conflicts, minutes } from './model.js';

export const HOUR = 48;
const STEP = 15;
const px = (value) => `${(value * HOUR) / 60}px`;
const snap = (value, step = STEP) => Math.round(value / step) * step;
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
export const range = (o) => `${hhmm(o.start)} – ${hhmm(o.end)}`;

// Heures affichées : la plage réglée, élargie si un élément dépasse.
export function bounds(list, config) {
  let from = Math.floor(minutes(config.from) / 60) * 60;
  let to = Math.ceil(minutes(config.to) / 60) * 60;
  list.filter((o) => o.start !== null).forEach((o) => {
    from = Math.min(from, Math.floor(o.start / 60) * 60);
    to = Math.max(to, Math.ceil(o.end / 60) * 60);
  });
  return [from, Math.min(to, 1440)];
}

function draggable(block, o, ctx) {
  let drag = null;
  let draggedAt = 0;
  const time = block.querySelector('.block-time');

  const target = (event) => {
    const delta = snap(((event.pageY - drag.y) * 60) / HOUR);
    if (drag.resize) {
      return { date: o.date, start: o.start, end: clamp(o.end + delta, o.start + STEP, 1439) };
    }
    const length = o.end - o.start;
    const start = clamp(o.start + delta, ctx.from, Math.min(ctx.to, 1439) - length);
    const column = ctx.columns().find((c) => {
      const box = c.getBoundingClientRect();
      return event.clientX >= box.left && event.clientX < box.right;
    });
    return { date: column ? column.dataset.date : drag.date, start, end: start + length };
  };

  function show(next) {
    block.style.top = px(next.start - ctx.from);
    block.style.height = px(next.end - next.start);
    time.textContent = `${hhmm(next.start)} – ${hhmm(next.end)}`;
    const column = ctx.columns().find((c) => c.dataset.date === next.date);
    const home = block.parentNode;
    if (column && home) block.style.transform = `translateX(${column.offsetLeft - home.offsetLeft}px)`;
  }

  block.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    drag = { pointer: event.pointerId, x: event.clientX, y: event.pageY, date: o.date, resize: Boolean(event.target.closest('.block-end')), moved: false, next: null };
    block.setPointerCapture(event.pointerId);
  });
  block.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.moved && Math.abs(event.clientX - drag.x) < 8 && Math.abs(event.pageY - drag.y) < 8) return;
    drag.moved = true;
    block.classList.add('dragging');
    drag.next = target(event);
    drag.date = drag.next.date;
    show(drag.next);
  });
  const end = (event, keep) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const { moved, next } = drag;
    drag = null;
    if (!moved) return;
    draggedAt = Date.now();
    ctx.draggedAt = draggedAt;
    block.classList.remove('dragging');
    if (keep && next && (next.date !== o.date || next.start !== o.start || next.end !== o.end)) ctx.onMove(o, next);
    else {
      show(o);
      block.style.transform = '';
    }
  };
  block.addEventListener('pointerup', (event) => end(event, true));
  block.addEventListener('pointercancel', (event) => end(event, false));
  block.addEventListener('click', (event) => {
    event.stopPropagation();
    if (Date.now() - draggedAt > 400) ctx.onSelect(o);
  });
}

function blockFor(o, place, clash, ctx) {
  const height = o.end - o.start;
  const el = h('button', {
    type: 'button', class: ['block', clash ? 'clash' : '', height <= 45 ? 'tiny' : '', ctx.week && place.count > 1 ? 'narrow' : ''].filter(Boolean).join(' '), 'data-event': o.id,
    'aria-label': `${o.title}, ${range(o)}, ${o.label}${clash ? ', chevauchement' : ''}`,
  },
  h('strong', null, clash ? '⚠ ' : '', o.event.repeat === 'weekly' ? '↻ ' : '', o.title),
  h('span', { class: 'block-time' }, range(o)),
  h('span', { class: 'block-end', 'aria-hidden': 'true' }));
  el.style.setProperty('--block', o.color);
  el.style.top = px(o.start - ctx.from);
  el.style.height = px(height);
  el.style.left = `${(place.lane * 100) / place.count}%`;
  el.style.width = `${100 / place.count}%`;
  // Un élément venu d'un calendrier importé ne se déplace pas : on le lit seulement.
  if (o.event.imported || o.event.studies) {
    el.classList.add('imported');
    el.addEventListener('click', (event) => { event.stopPropagation(); ctx.onSelect(o); });
  } else {
    draggable(el, o, ctx);
  }
  return el;
}

// days : [{ date, list }] ; onSlot(date, minute) : toucher d'un endroit libre.
export function timeGrid({ days, from, to, onSlot, onSelect, onMove }) {
  const grid = h('div', { class: `time-grid${days.length > 1 ? ' week' : ''}`, 'data-from': String(from) });
  const hours = h('div', { class: 'hours', 'aria-hidden': 'true' });
  for (let t = from; t < to; t += 60) {
    const label = h('span', null, hhmm(t));
    label.style.top = px(t - from);
    hours.append(label);
  }
  hours.style.height = px(to - from);
  grid.append(hours);
  const columns = () => Array.from(grid.querySelectorAll('.column'));
  const ctx = { from, to, columns, onSelect, onMove, week: days.length > 1 };
  const now = new Date();
  days.forEach(({ date, list }) => {
    const column = h('div', { class: 'column', 'data-date': date });
    column.style.height = px(to - from);
    column.addEventListener('click', (event) => {
      // Certains navigateurs signalent un toucher à la fin d'un glissement : on l'ignore.
      if (event.target !== column || Date.now() - (ctx.draggedAt || 0) < 400) return;
      const y = event.clientY - column.getBoundingClientRect().top;
      onSlot(date, clamp(Math.floor((from + (y * 60) / HOUR) / 30) * 30, 0, 1380));
    });
    const places = lanes(list);
    const clash = conflicts(list);
    places.forEach((place, o) => column.append(blockFor(o, place, clash.has(o), ctx)));
    const minute = now.getHours() * 60 + now.getMinutes();
    if (date === dayKey(now) && minute >= from && minute <= to) {
      const line = h('i', { class: 'now-line', 'aria-hidden': 'true' });
      line.style.top = px(minute - from);
      column.append(line);
    }
    grid.append(column);
  });
  return grid;
}

export const lengthText = (o) => duration(o.end - o.start);
