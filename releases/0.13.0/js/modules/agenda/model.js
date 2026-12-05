// Calendrier : calculs sur les dates et les heures, contrôle des saisies. Aucune écriture.
import { dayKey } from '../../core/dates.js';
import { getSetting } from '../../data/settings.js';

export const CATEGORIES = {
  course: { label: 'Cours', color: '#b9c2ff' },
  study: { label: 'Étude', color: '#d3b8ff' },
  exam: { label: 'Examen', color: '#ff9db4' },
  appointment: { label: 'Rendez-vous', color: '#93dcff' },
  shopping: { label: 'Courses', color: '#ffbd8a' },
  personal: { label: 'Personnel', color: '#9df0bb' },
  friends: { label: 'Amis', color: '#ffdb70' },
  sport: { label: 'Sport', color: '#72ead8' },
  rest: { label: 'Repos', color: '#ffb3dd' },
};
// Types réservés : jamais proposés à la saisie (éléments venus d'un calendrier importé).
export const RESERVED = { imported: { label: 'Calendrier importé', color: '#c9d3e6' } };
export const category = (id) => CATEGORIES[id] || RESERVED[id] || CATEGORIES.personal;
export const ALERTS = { '': 'Aucune alerte', 15: '15 minutes avant', 60: '1 heure avant', 1440: 'La veille' };
export const DEFAULTS = { from: '07:00', to: '23:00', limit: 8, horizon: 7, lines: 5 };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;
const pad = (n) => String(n).padStart(2, '0');

export const toDate = (key) => new Date(`${key}T12:00:00`);
export const isDay = (key) => typeof key === 'string' && DAY.test(key) && dayKey(toDate(key)) === key;
export function addDays(key, n) {
  const date = toDate(key);
  date.setDate(date.getDate() + n);
  return dayKey(date);
}
export function addMonths(key, n) {
  const date = toDate(key);
  date.setDate(1);
  date.setMonth(date.getMonth() + n);
  return dayKey(date);
}
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
export const mondayOf = (key) => addDays(key, -((toDate(key).getDay() + 6) % 7));
export const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export function hhmm(total) {
  const t = Math.max(0, Math.min(Math.round(total), 24 * 60 - 1));
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}
export function duration(total) {
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${pad(rest)}` : `${hours} h`;
}

const short = (key, options) => toDate(key).toLocaleDateString('fr-BE', options);
export const shortDay = (key) => short(key, { weekday: 'short', day: 'numeric' });
export const mediumDay = (key) => short(key, { weekday: 'long', day: 'numeric', month: 'long' });

// « aujourd'hui », « demain », « jeu. 10 déc. », « en retard de 3 jours ».
export function relativeDay(key, today = dayKey()) {
  const gap = daysBetween(today, key);
  if (gap === 0) return 'aujourd\'hui';
  if (gap === 1) return 'demain';
  if (gap === -1) return 'hier';
  if (gap < 0) return `en retard de ${-gap} jours`;
  return short(key, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function occursOn(event, key) {
  if (event.date === key) return true;
  if (event.repeat !== 'weekly' || key < event.date) return false;
  if (event.until && key > event.until) return false;
  return daysBetween(event.date, key) % 7 === 0;
}

const byTime = (a, b) => a.date.localeCompare(b.date)
  || (a.start === null ? -1 : a.start) - (b.start === null ? -1 : b.start)
  || a.title.localeCompare(b.title);

// Tout ce qui a lieu entre deux jours (compris) : une entrée par occurrence.
export function occurrences(events, from, to) {
  const list = [];
  const span = Math.min(daysBetween(from, to), 400);
  for (let i = 0; i <= span; i += 1) {
    const date = addDays(from, i);
    events.filter((e) => occursOn(e, date)).forEach((event) => list.push({
      id: event.id, event, date, title: event.title, category: event.category,
      color: event.imported ? event.imported.color : (event.studies ? event.studies.color : category(event.category).color),
      label: event.imported ? event.imported.calendar : (event.studies ? event.studies.label : category(event.category).label),
      start: event.allDay ? null : minutes(event.start), end: event.allDay ? null : minutes(event.end),
    }));
  }
  return list.sort(byTime);
}

const timed = (list) => list.filter((o) => o.start !== null).sort((a, b) => a.start - b.start || b.end - a.end);

// Plages occupées d'un jour, réunies quand elles se touchent.
export function busy(list) {
  const result = [];
  timed(list).forEach((o) => {
    const last = result[result.length - 1];
    if (last && o.start <= last[1]) last[1] = Math.max(last[1], o.end);
    else result.push([o.start, o.end]);
  });
  return result;
}
export const plannedMinutes = (list) => busy(list).reduce((sum, [a, b]) => sum + b - a, 0);

export function freeSlots(list, from, to, least = 30) {
  const slots = [];
  let cursor = from;
  busy(list).concat([[to, to]]).forEach(([a, b]) => {
    const end = Math.min(a, to);
    if (end - cursor >= least) slots.push([cursor, end]);
    cursor = Math.max(cursor, b);
  });
  return slots;
}

// Éléments qui se chevauchent : signalés, jamais corrigés automatiquement.
export function conflicts(list) {
  const found = new Set();
  const items = timed(list);
  items.forEach((a, i) => items.slice(i + 1).forEach((b) => {
    if (b.start < a.end) { found.add(a); found.add(b); }
  }));
  return found;
}

// Colonnes côte à côte pour les éléments qui se chevauchent.
export function lanes(list) {
  const places = new Map();
  let group = [];
  let ends = [];
  let limit = -1;
  const close = () => { group.forEach((o) => { places.get(o).count = ends.length; }); group = []; ends = []; };
  timed(list).forEach((o) => {
    if (o.start >= limit) close();
    let lane = ends.findIndex((end) => end <= o.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = o.end;
    limit = Math.max(limit, o.end);
    places.set(o, { lane, count: 1 });
    group.push(o);
  });
  close();
  return places;
}

export function config(saved = getSetting('agenda', {})) {
  const result = { ...DEFAULTS, ...saved };
  if (!HOUR.test(result.from)) result.from = DEFAULTS.from;
  if (!HOUR.test(result.to) || result.to <= result.from) { result.from = DEFAULTS.from; result.to = DEFAULTS.to; }
  if (!(result.limit >= 1 && result.limit <= 16)) result.limit = DEFAULTS.limit;
  if (!(result.horizon >= 1 && result.horizon <= 31)) result.horizon = DEFAULTS.horizon;
  if (!(result.lines >= 3 && result.lines <= 50)) result.lines = DEFAULTS.lines;
  return result;
}

function text(value, limit, empty) {
  const clean = String(value || '').trim();
  if (!clean && empty) throw new Error(empty);
  if (clean.length > limit) throw new Error(`Texte trop long (${limit} caractères au plus).`);
  return clean;
}

const link = (source) => (source && typeof source.module === 'string' && typeof source.id === 'string' ? { module: source.module, id: source.id } : null);

export function cleanEvent(fields) {
  const event = {
    title: text(fields.title, 120, 'Donne un titre.'),
    category: CATEGORIES[fields.category] ? fields.category : 'personal',
    date: fields.date,
    allDay: fields.allDay === true,
    start: '', end: '',
    repeat: fields.repeat === 'weekly' ? 'weekly' : 'none',
    until: '',
    remind: fields.remind === true,
    alert: ALERTS[fields.alert] ? String(fields.alert || '') : '',
    note: text(fields.note, 1000),
    // Lien vers l'élément d'une autre rubrique (tâche, matière) quand le bloc en vient.
    source: link(fields.source),
  };
  if (!isDay(event.date)) throw new Error('Choisis une date.');
  if (!event.allDay) {
    if (!HOUR.test(fields.start) || !HOUR.test(fields.end)) throw new Error('Choisis une heure de début et de fin.');
    if (fields.end <= fields.start) throw new Error('La fin doit être après le début (le même jour).');
    event.start = fields.start;
    event.end = fields.end;
  }
  if (event.repeat === 'weekly' && fields.until) {
    if (!isDay(fields.until) || fields.until < event.date) throw new Error('La répétition doit finir après la première date.');
    event.until = fields.until;
  }
  return event;
}

export function cleanReminder(fields) {
  const due = fields.due || '';
  if (due && !isDay(due)) throw new Error('Date non reconnue.');
  return { text: text(fields.text, 200, 'Écris ce qu\'il ne faut pas oublier.'), due, pinned: fields.pinned === true };
}
