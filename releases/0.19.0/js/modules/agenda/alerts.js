// « À ne pas oublier » : des règles écrites, rien d'autre. L'application montre, elle ne décide pas.
// Ordre : ce qui est épinglé, puis aujourd'hui, puis les échéances proches, puis les retards,
// puis les rappels sans date.
import { occurrences, addDays, relativeDay, daysBetween } from './model.js';

const rank = (item, today) => {
  if (item.pinned) return 0;
  if (!item.date) return 4;
  if (item.date === today) return 1;
  return item.date > today ? 2 : 3;
};

// Renvoie { shown, later } : ce qui est à montrer, et les rappels datés au-delà du délai.
export function alerts({ reminders, events, tasks = [], today, horizon }) {
  const limit = addDays(today, horizon);
  const shown = [];
  const later = [];
  reminders.filter((r) => !r.done).forEach((r) => {
    const item = { kind: 'reminder', id: r.id, text: r.text, date: r.due || '', time: '', pinned: r.pinned === true, record: r };
    if (!item.pinned && item.date && item.date > limit) later.push(item);
    else shown.push(item);
  });
  // Tâches datées non faites : dans le délai, ou en retard.
  tasks.filter((t) => !t.done && t.due && t.due <= limit).forEach((t) => {
    shown.push({ kind: 'task', id: t.id, text: t.title, date: t.due, time: '', pinned: false, record: t });
  });
  // Pour un élément répété : seulement la prochaine fois.
  const seen = new Set();
  occurrences(events.filter((e) => e.remind), today, limit).forEach((o) => {
    if (seen.has(o.id)) return;
    seen.add(o.id);
    shown.push({ kind: 'event', id: o.id, text: o.title, date: o.date, time: o.event.allDay ? '' : o.event.start, pinned: false, category: o.category });
  });
  shown.sort((a, b) => rank(a, today) - rank(b, today)
    || (a.date || '9999').localeCompare(b.date || '9999')
    || a.time.localeCompare(b.time)
    || a.text.localeCompare(b.text));
  later.sort((a, b) => a.date.localeCompare(b.date));
  return { shown, later };
}

export function whenLabel(item, today) {
  if (!item.date) return 'sans date';
  const day = relativeDay(item.date, today);
  return item.time ? `${day} ${item.time}` : day;
}

export function tone(item, today) {
  if (!item.date) return 'idle';
  const gap = daysBetween(today, item.date);
  if (gap < 0) return 'late';
  if (gap === 0) return 'today';
  return 'soon';
}
