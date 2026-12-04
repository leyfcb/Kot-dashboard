// Jauge des heures prévues d'une journée par rapport au seuil réglé. Le repos ne compte pas.
import { h } from '../../core/dom.js';
import { duration, plannedMinutes } from './model.js';

export function gauge(list, limit, short = false) {
  const planned = plannedMinutes(list.filter((o) => o.category !== 'rest'));
  const over = planned > limit * 60;
  const fillBar = h('i');
  fillBar.style.width = `${Math.min(100, (planned * 100) / (limit * 60))}%`;
  const text = short ? (planned ? duration(planned) : '–') : `${duration(planned)} prévues sur ${limit} h${over ? ' : au-dessus du seuil' : ''}`;
  return h('div', { class: over ? 'gauge over' : 'gauge', role: 'img', 'aria-label': `${duration(planned)} prévues, seuil ${limit} heures` },
    h('span', { class: 'gauge-track' }, fillBar), h('small', null, text));
}
