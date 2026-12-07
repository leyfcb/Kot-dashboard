// Tâches : contrôle des saisies, échéances, priorités, répétitions, statistiques. Aucune écriture.
import { dayKey } from '../../core/dates.js';
import { cleanGlyph } from '../../ui/glyph.js';
import { getSetting } from '../../data/settings.js';
import { addDays, addMonths, mondayOf, isDay, daysBetween } from '../agenda/model.js';

// Même jour, n mois plus tard (le 31 devient le dernier jour d'un mois plus court).
export function sameDayLater(due, n) {
  const first = addMonths(due, n);
  const last = Number(addDays(addMonths(first, 1), -1).slice(8, 10));
  return `${first.slice(0, 8)}${String(Math.min(Number(due.slice(8, 10)), last)).padStart(2, '0')}`;
}

export const DEFAULT_CATEGORIES = [
  { id: 'etudes', label: 'Études', color: '#d3b8ff' },
  { id: 'admin', label: 'Administratif', color: '#93dcff' },
  { id: 'perso', label: 'Personnel', color: '#9df0bb' },
  { id: 'sport', label: 'Sport', color: '#72ead8' },
  { id: 'courses', label: 'Courses', color: '#ffbd8a' },
  { id: 'maison', label: 'Maison', color: '#ffdb70' },
];
export const PALETTE = ['#d3b8ff', '#93dcff', '#9df0bb', '#72ead8', '#ffbd8a', '#ffdb70', '#ff9db4', '#b9c2ff', '#ffb3dd', '#c4d97a'];
const NONE = { id: '', label: 'Sans catégorie', color: '#d5d9e6' };

// Type de bloc de l'agenda quand on planifie une tâche.
const AGENDA_TYPES = { etudes: 'study', sport: 'sport', courses: 'shopping', admin: 'appointment' };
export const agendaType = (task) => AGENDA_TYPES[task.category] || 'personal';

export const PRIORITIES = [[1, 'Haute'], [2, 'Normale'], [3, 'Basse']];
export const priorityLabel = (p) => (PRIORITIES.find(([id]) => id === p) || PRIORITIES[1])[1];
export const LENGTHS = [0, 15, 30, 45, 60, 90, 120, 180, 240];
export const REPEATS = [
  ['', 'Jamais'], ['day:1', 'Chaque jour'], ['week:1', 'Chaque semaine'], ['week:2', 'Toutes les deux semaines'],
  ['month:1', 'Chaque mois'], ['custom', 'Autre…'],
];
export const UNITS = [['day', 'jours'], ['week', 'semaines'], ['month', 'mois']];

export function config(saved = getSetting('tasks', {})) {
  const list = Array.isArray(saved.categories) && saved.categories.length ? saved.categories : DEFAULT_CATEGORIES;
  return { categories: list };
}
export const categoryOf = (id, categories = config().categories) => categories.find((c) => c.id === id) || NONE;

const text = (value, max, empty) => {
  const clean = String(value || '').trim().slice(0, max);
  if (!clean && empty) throw new Error(empty);
  return clean;
};

export function cleanRepeat(repeat) {
  if (!repeat || typeof repeat !== 'object') return null;
  const unit = ['day', 'week', 'month'].includes(repeat.unit) ? repeat.unit : '';
  const every = Math.round(Number(repeat.every));
  if (!unit || !(every >= 1 && every <= 365)) return null;
  return { unit, every };
}

export function cleanSubtasks(list) {
  if (!Array.isArray(list)) return [];
  return list.map((s, i) => ({
    id: typeof s.id === 'string' && s.id ? s.id.slice(0, 40) : `s${Date.now().toString(36)}${i}`,
    text: String(s.text || '').trim().slice(0, 160),
    done: s.done === true,
  })).filter((s) => s.text).slice(0, 40);
}

export function cleanTask(fields) {
  const task = {
    title: text(fields.title, 160, 'Donne un titre à la tâche.'),
    category: typeof fields.category === 'string' ? fields.category.slice(0, 40) : '',
    priority: [1, 2, 3].includes(Number(fields.priority)) ? Number(fields.priority) : 2,
    due: fields.due || '',
    note: text(fields.note, 2000),
    subtasks: cleanSubtasks(fields.subtasks),
    repeat: cleanRepeat(fields.repeat),
    length: LENGTHS.includes(Number(fields.length)) ? Number(fields.length) : 0,
    // Matière (Études) et lien vers l'étape d'un travail : cocher l'une coche l'autre.
    subject: typeof fields.subject === 'string' ? fields.subject.slice(0, 40) : '',
    link: fields.link && typeof fields.link.id === 'string' && typeof fields.link.step === 'string'
      ? { module: 'studies', type: 'work', id: fields.link.id.slice(0, 40), step: fields.link.step.slice(0, 40) } : null,
  };
  if (task.due && !isDay(task.due)) throw new Error('Date non reconnue.');
  if (task.repeat && !task.due) throw new Error('Une tâche répétée a besoin d\'une date.');
  return task;
}

export function cleanCategories(list) {
  if (!Array.isArray(list) || !list.length) throw new Error('Garde au moins une catégorie.');
  const seen = new Set();
  return list.slice(0, 20).map((c, i) => {
    const label = text(c.label, 30, 'Une catégorie n\'a pas de nom.');
    let id = typeof c.id === 'string' && c.id ? c.id.slice(0, 40) : `c${Date.now().toString(36)}${i}`;
    while (seen.has(id)) id = `${id}x`;
    seen.add(id);
    const icon = cleanGlyph(c.icon);
    return { id, label, color: PALETTE.includes(c.color) ? c.color : PALETTE[i % PALETTE.length], ...(icon ? { icon } : {}) };
  });
}

export function nextDue(due, repeat) {
  if (!repeat || !due) return '';
  if (repeat.unit === 'month') return sameDayLater(due, repeat.every);
  return addDays(due, repeat.unit === 'week' ? repeat.every * 7 : repeat.every);
}

export function repeatText(repeat) {
  if (!repeat) return '';
  if (repeat.every === 1) return { day: 'chaque jour', week: 'chaque semaine', month: 'chaque mois' }[repeat.unit];
  return `tous les ${repeat.every} ${{ day: 'jours', week: 'semaines', month: 'mois' }[repeat.unit]}`;
}

export const progress = (task) => ({ done: task.subtasks.filter((s) => s.done).length, total: task.subtasks.length });

// Urgence affichée, jamais décidée à la place de l'utilisateur : en retard, aujourd'hui, cette semaine, plus tard, sans date.
export function urgency(task, today = dayKey()) {
  if (!task.due) return 'none';
  if (task.due < today) return 'late';
  if (task.due === today) return 'today';
  if (task.due <= addDays(mondayOf(today), 6)) return 'week';
  return 'later';
}
const RANK = { late: 0, today: 1, week: 2, later: 3, none: 4 };
export const GROUPS = [['late', 'En retard'], ['today', 'Aujourd\'hui'], ['week', 'Cette semaine'], ['later', 'Plus tard'], ['none', 'Sans date']];

// Ordre « prioritaire » : urgence, puis priorité, puis date, puis ancienneté.
export function byPriority(today = dayKey()) {
  return (a, b) => RANK[urgency(a, today)] - RANK[urgency(b, today)]
    || a.priority - b.priority
    || (a.due || '9999').localeCompare(b.due || '9999')
    || a.createdAt - b.createdAt;
}

const doneDay = (task) => (task.doneAt ? dayKey(new Date(task.doneAt)) : '');

// Comptes réels pour les graphiques.
export function stats(tasks, today = dayKey()) {
  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  const sunday = addDays(mondayOf(today), 6);
  const monday = mondayOf(today);
  const doneToday = done.filter((t) => doneDay(t) === today).length;
  const doneWeek = done.filter((t) => doneDay(t) >= monday && doneDay(t) <= sunday).length;
  const dueToday = open.filter((t) => t.due && t.due <= today).length;
  const dueWeek = open.filter((t) => t.due && t.due <= sunday).length;
  const count = (u) => open.filter((t) => urgency(t, today) === u).length;
  return {
    open: open.length,
    late: count('late'),
    today: { done: doneToday, total: doneToday + dueToday },
    week: { done: doneWeek, total: doneWeek + dueWeek },
    parts: [['late', 'En retard', 'ko'], ['today', 'Aujourd\'hui', 'warn'], ['week', 'Cette semaine', 'main'], ['later', 'Plus tard', 'idle'], ['none', 'Sans date', 'planned']]
      .map(([u, label, tone]) => ({ label, count: count(u), tone })),
    // Terminées sur les 7 derniers jours, jour par jour.
    days: [6, 5, 4, 3, 2, 1, 0].map((n) => {
      const key = addDays(today, -n);
      return { day: key, count: done.filter((t) => doneDay(t) === key).length };
    }),
  };
}

export function dueLabel(task, today = dayKey()) {
  if (!task.due) return '';
  const gap = daysBetween(today, task.due);
  if (gap === 0) return 'aujourd\'hui';
  if (gap === 1) return 'demain';
  if (gap === -1) return 'hier';
  if (gap < 0) return `retard ${-gap} j`;
  const date = new Date(`${task.due}T12:00:00`);
  return date.toLocaleDateString('fr-BE', gap < 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
}
