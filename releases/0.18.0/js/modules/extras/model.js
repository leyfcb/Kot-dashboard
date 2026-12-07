// Extras (J12, cahier des charges §12, choisis le 06/12) : avant de quitter le kot, rendez-vous administratifs,
// plantes et arrosage, suivi sportif. Règles pures.
// Réglage « departure » (liste et cases du jour) ; rubriques « appointments », « plants », « workouts ».
import { getSetting } from '../../data/settings.js';

const text = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export function shiftDay(day, n) {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const between = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 86400000);
export function mondayOf(day) {
  const d = new Date(`${day}T12:00:00`);
  return shiftDay(day, -((d.getDay() + 6) % 7));
}

// --- Avant de quitter le kot ---
export const DEPARTURE_DEFAULTS = ['Clés', 'Carte d\'étudiant et portefeuille', 'Téléphone et chargeur', 'Chauffage baissé',
  'Fenêtres fermées', 'Lumières éteintes', 'Plaques et four éteints'];

export function cleanDeparture(given = {}) {
  const items = (Array.isArray(given.items) ? given.items : DEPARTURE_DEFAULTS.map((t, i) => ({ id: `d${i}`, text: t })))
    .slice(0, 30).map((x, i) => ({ id: text(x.id, 30) || `d${Date.now().toString(36)}${i}`, text: text(x.text, 80) })).filter((x) => x.text);
  const ids = new Set(items.map((x) => x.id));
  return {
    items,
    checked: (Array.isArray(given.checked) ? given.checked : []).filter((id) => ids.has(id)),
    day: isDay(given.day) ? given.day : '',
  };
}
export const departureConfig = () => cleanDeparture(getSetting('departure', {}) || {});
// Les cases ne valent que pour le jour où elles ont été cochées : chaque départ repart de zéro.
export const checkedToday = (c, today) => new Set(c.day === today ? c.checked : []);

// --- Rendez-vous administratifs ---
export function cleanAppointment(f) {
  const a = {
    title: text(f.title, 100),
    date: f.date,
    start: isTime(f.start) ? f.start : '',
    place: text(f.place, 120),
    documents: (Array.isArray(f.documents) ? f.documents : []).slice(0, 20)
      .map((d) => (typeof d === 'string' ? { text: text(d, 100), done: false } : { text: text(d.text, 100), done: d.done === true })).filter((d) => d.text),
    note: text(f.note, 1000),
    done: f.done === true,
  };
  if (!a.title) throw new Error('Donne un nom au rendez-vous.');
  if (!isDay(a.date)) throw new Error('Choisis une date.');
  return a;
}
export const appointmentOrder = (a, b) => a.date.localeCompare(b.date) || (a.start || '99').localeCompare(b.start || '99');
export const upcoming = (list, today) => list.filter((a) => !a.done && a.date >= today).sort(appointmentOrder);
export const missedAppointments = (list, today) => list.filter((a) => !a.done && a.date < today).sort(appointmentOrder);

// --- Plantes ---
export function cleanPlant(f) {
  const p = {
    name: text(f.name, 60),
    every: Math.max(1, Math.min(60, Math.round(Number(f.every)) || 7)),
    last: isDay(f.last) ? f.last : '',
    place: text(f.place, 60),
    note: text(f.note, 500),
    log: (Array.isArray(f.log) ? f.log : []).filter(isDay).slice(-30),
  };
  if (!p.name) throw new Error('Donne un nom à la plante.');
  return p;
}
// Jours avant le prochain arrosage (0 = aujourd'hui, négatif = en retard). Jamais arrosée : aujourd'hui.
export const plantDue = (p, today) => (p.last ? between(today, shiftDay(p.last, p.every)) : 0);
export function plantText(p, today) {
  const d = plantDue(p, today);
  if (!p.last) return 'à arroser (jamais noté)';
  if (d < 0) return `à arroser, en retard de ${-d} j`;
  if (d === 0) return 'à arroser aujourd\'hui';
  if (d === 1) return 'demain';
  return `dans ${d} j`;
}
export const toWater = (plants, today) => plants.filter((p) => plantDue(p, today) <= 0).sort((a, b) => plantDue(a, today) - plantDue(b, today));

// --- Sport ---
export const SPORTS = ['Course', 'Musculation', 'Vélo', 'Natation', 'Marche', 'Football', 'Yoga', 'Autre'];
export function cleanWorkout(f) {
  const w = {
    date: f.date,
    kind: text(f.kind, 40) || 'Autre',
    minutes: Math.max(0, Math.min(600, Math.round(Number(f.minutes)) || 0)),
    distance: Math.max(0, Math.min(500, Math.round((Number(String(f.distance || 0).replace(',', '.')) || 0) * 10) / 10)),
    note: text(f.note, 500),
  };
  if (!isDay(w.date)) throw new Error('Choisis une date.');
  if (!w.minutes) throw new Error('Indique la durée en minutes.');
  return w;
}
export const hoursText = (min) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}` : `${min} min`);
export const km = (v) => `${String(v).replace('.', ',')} km`;

export function weekTotals(list, monday) {
  const end = shiftDay(monday, 6);
  const mine = list.filter((w) => w.date >= monday && w.date <= end);
  return { count: mine.length, minutes: mine.reduce((s, w) => s + w.minutes, 0), distance: Math.round(mine.reduce((s, w) => s + w.distance, 0) * 10) / 10 };
}
// Minutes par semaine, des `weeks` dernières semaines (la plus ancienne d'abord).
export function lastWeeks(list, today, weeks = 8) {
  const monday = mondayOf(today);
  return Array.from({ length: weeks }, (_, i) => {
    const start = shiftDay(monday, -7 * (weeks - 1 - i));
    return { monday: start, ...weekTotals(list, start) };
  });
}
export function byKind(list, from, to) {
  const out = new Map();
  list.filter((w) => w.date >= from && w.date <= to).forEach((w) => {
    const k = out.get(w.kind) || { kind: w.kind, count: 0, minutes: 0 };
    k.count += 1;
    k.minutes += w.minutes;
    out.set(w.kind, k);
  });
  return Array.from(out.values()).sort((a, b) => b.minutes - a.minutes);
}
// Semaines d'affilée (jusqu'à celle-ci, ou la précédente si celle-ci est encore vide) avec au moins une séance.
export function streakWeeks(list, today) {
  let monday = mondayOf(today);
  if (!weekTotals(list, monday).count) monday = shiftDay(monday, -7);
  let n = 0;
  while (weekTotals(list, monday).count && n < 520) {
    n += 1;
    monday = shiftDay(monday, -7);
  }
  return n;
}
