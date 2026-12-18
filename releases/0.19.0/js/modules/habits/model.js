// Habitudes : fréquences, jours prévus, séries, taux de réussite. Calcul pur, aucune écriture.
// Règles : un jour suspendu ou non prévu ne compte ni comme fait ni comme manqué ;
// aujourd'hui pas encore fait ne casse pas la série (la journée n'est pas finie).
import { dayKey } from '../../core/dates.js';
import { addDays, mondayOf, toDate, isDay } from '../agenda/model.js';
import { cleanGlyph } from '../../ui/glyph.js';

export const COLORS = ['#4ade9a', '#38bdf8', '#a78bfa', '#f472b6', '#fb923c', '#facc15', '#2dd4bf', '#f87171'];
export const WEEKDAY_NAMES = [[1, 'Lun'], [2, 'Mar'], [3, 'Mer'], [4, 'Jeu'], [5, 'Ven'], [6, 'Sam'], [0, 'Dim']];
export const KINDS = [['daily', 'Chaque jour'], ['days', 'Certains jours'], ['weekly', 'X fois par semaine']];

const text = (value, max, empty) => {
  const clean = String(value || '').trim().slice(0, max);
  if (!clean && empty) throw new Error(empty);
  return clean;
};

export function cleanFrequency(f) {
  const kind = f && ['daily', 'days', 'weekly'].includes(f.kind) ? f.kind : 'daily';
  if (kind === 'days') {
    const days = Array.from(new Set((f.days || []).map(Number).filter((d) => d >= 0 && d <= 6))).sort();
    if (!days.length) throw new Error('Choisis au moins un jour.');
    return { kind, days };
  }
  if (kind === 'weekly') {
    const times = Math.round(Number(f.times));
    if (!(times >= 1 && times <= 7)) throw new Error('Entre 1 et 7 fois par semaine.');
    return { kind, times };
  }
  return { kind };
}

export function cleanHabit(fields) {
  const target = Math.round(Number(fields.target) || 1);
  if (!(target >= 1 && target <= 99)) throw new Error('L\'objectif du jour va de 1 à 99.');
  const start = fields.start || dayKey();
  if (!isDay(start)) throw new Error('Date de début non reconnue.');
  return {
    name: text(fields.name, 80, 'Donne un nom à l\'habitude.'),
    color: COLORS.includes(fields.color) ? fields.color : COLORS[0],
    icon: cleanGlyph(fields.icon),
    frequency: cleanFrequency(fields.frequency),
    target,
    unit: text(fields.unit, 20),
    note: text(fields.note, 500),
    start,
  };
}

export const cleanCount = (count, target) => Math.max(0, Math.min(Math.round(Number(count) || 0), Math.max(99, target || 1)));


const paused = (habit, day) => (habit.pauses || []).some((p) => day >= p.from && (!p.to || day < p.to));
export const count = (habit, day) => (habit.log && habit.log[day]) || 0;
export const isDone = (habit, day) => count(habit, day) >= habit.target;
const active = (habit, day) => day >= habit.start && !paused(habit, day);

// Ce jour fait-il partie des jours où l'habitude est attendue (jours précis) ?
export function scheduled(habit, day) {
  if (!active(habit, day)) return false;
  const f = habit.frequency;
  if (f.kind === 'days') return f.days.includes(toDate(day).getDay());
  return true;
}

// Semaine (lundi) : nombre de jours faits et objectif.
export function weekCount(habit, monday) {
  let done = 0;
  for (let i = 0; i < 7; i += 1) if (isDone(habit, addDays(monday, i))) done += 1;
  return done;
}

// Ce qui est attendu aujourd'hui (pour l'accueil). Une habitude « X fois par semaine » est
// proposée tant que l'objectif de la semaine n'est pas atteint (ou si elle a déjà été faite aujourd'hui).
export function dueToday(habit, today = dayKey()) {
  if (habit.paused || !active(habit, today)) return false;
  if (habit.frequency.kind === 'weekly') return weekCount(habit, mondayOf(today)) < habit.frequency.times || isDone(habit, today);
  return scheduled(habit, today);
}

// Série actuelle : en jours (daily, days) ou en semaines (weekly).
export function streak(habit, today = dayKey()) {
  if (habit.frequency.kind === 'weekly') {
    let n = 0;
    let monday = mondayOf(today);
    if (weekCount(habit, monday) >= habit.frequency.times) n += 1;
    monday = addDays(monday, -7);
    while (monday >= mondayOf(habit.start) && n < 520) {
      if (paused(habit, monday) && !weekCount(habit, monday)) { monday = addDays(monday, -7); continue; }
      if (weekCount(habit, monday) < habit.frequency.times) break;
      n += 1;
      monday = addDays(monday, -7);
    }
    return { value: n, unit: n > 1 ? 'semaines' : 'semaine' };
  }
  let n = 0;
  let day = today;
  if (scheduled(habit, day) && !isDone(habit, day)) day = addDays(day, -1);
  let guard = 0;
  while (day >= habit.start && guard < 3700) {
    guard += 1;
    if (scheduled(habit, day)) {
      if (!isDone(habit, day)) break;
      n += 1;
    }
    day = addDays(day, -1);
  }
  return { value: n, unit: n > 1 ? 'jours' : 'jour' };
}

export function bestStreak(habit, today = dayKey()) {
  let best = 0;
  let run = 0;
  if (habit.frequency.kind === 'weekly') {
    for (let monday = mondayOf(habit.start); monday <= mondayOf(today); monday = addDays(monday, 7)) {
      if (weekCount(habit, monday) >= habit.frequency.times) { run += 1; best = Math.max(best, run); } else if (monday < mondayOf(today)) run = 0;
    }
    return best;
  }
  const from = habit.start < addDays(today, -3650) ? addDays(today, -3650) : habit.start;
  for (let day = from; day <= today; day = addDays(day, 1)) {
    if (!scheduled(habit, day)) continue;
    if (isDone(habit, day)) { run += 1; best = Math.max(best, run); } else if (day < today) run = 0;
  }
  return best;
}

// Taux sur les N derniers jours : jours faits / jours prévus (aujourd'hui compte seulement s'il est fait).
export function rate(habit, days, today = dayKey()) {
  if (habit.frequency.kind === 'weekly') {
    let met = 0;
    let weeks = 0;
    const first = mondayOf(addDays(today, -(days - 1)));
    for (let monday = first; monday <= mondayOf(today); monday = addDays(monday, 7)) {
      if (monday < mondayOf(habit.start)) continue;
      const enough = weekCount(habit, monday) >= habit.frequency.times;
      if (monday === mondayOf(today) && !enough) continue;
      weeks += 1;
      if (enough) met += 1;
    }
    return { done: met, total: weeks };
  }
  let done = 0;
  let total = 0;
  for (let i = 0; i < days; i += 1) {
    const day = addDays(today, -i);
    if (!scheduled(habit, day)) continue;
    if (day === today && !isDone(habit, day)) continue;
    total += 1;
    if (isDone(habit, day)) done += 1;
  }
  return { done, total };
}

// État d'une case du calendrier visuel.
export function cell(habit, day, today = dayKey()) {
  if (day > today) return 'future';
  if (day < habit.start) return 'before';
  if (paused(habit, day)) return 'paused';
  const n = count(habit, day);
  if (n >= habit.target) return 'done';
  if (n > 0) return 'part';
  if (habit.frequency.kind === 'weekly') return 'free';
  if (!scheduled(habit, day)) return 'free';
  return day === today ? 'open' : 'missed';
}

export function frequencyText(habit) {
  const f = habit.frequency;
  if (f.kind === 'days') return WEEKDAY_NAMES.filter(([d]) => f.days.includes(d)).map(([, name]) => name).join(', ');
  if (f.kind === 'weekly') return `${f.times} fois par semaine`;
  return 'Chaque jour';
}

export const targetText = (habit) => (habit.target > 1 ? `${habit.target}${habit.unit ? ` ${habit.unit}` : ''} par jour` : '');

// Résumé du jour pour l'accueil et la page : ce qui est attendu et ce qui est fait.
export function today(habits, day = dayKey()) {
  const due = habits.filter((h) => dueToday(h, day));
  const monday = mondayOf(day);
  let weekDone = 0;
  let weekTotal = 0;
  habits.filter((h) => !h.paused).forEach((h) => {
    if (h.frequency.kind === 'weekly') {
      weekTotal += h.frequency.times;
      weekDone += Math.min(weekCount(h, monday), h.frequency.times);
      return;
    }
    for (let i = 0; i < 7; i += 1) {
      const d = addDays(monday, i);
      if (!scheduled(h, d)) continue;
      weekTotal += 1;
      if (isDone(h, d)) weekDone += 1;
    }
  });
  return { due, done: due.filter((h) => isDone(h, day)).length, week: { done: weekDone, total: weekTotal } };
}

export const sortHabits = (list) => list.slice().sort((a, b) => (a.order === undefined ? 999 : a.order) - (b.order === undefined ? 999 : b.order) || a.createdAt - b.createdAt);
