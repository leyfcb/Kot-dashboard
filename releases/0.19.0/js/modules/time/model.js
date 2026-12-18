// Temps (J9) : Pomodoro, temps par matière, objectifs hebdomadaires. Calcul pur, aucune écriture.
import { dayKey } from '../../core/dates.js';
import { getSetting } from '../../data/settings.js';
import { addDays, mondayOf } from '../agenda/model.js';

export const KINDS = { chrono: 'Chrono', pomodoro: 'Pomodoro', timer: 'Minuteur' };
export const PHASES = { work: 'Travail', short: 'Pause courte', long: 'Pause longue' };
export const DEFAULTS = { work: 25, short: 5, long: 15, every: 4, sound: true, goals: {} };
export const TIMER_PRESETS = [5, 10, 15, 25, 45, 60];

const pick = (v, d, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
// Réglage « time ». goals : { idDeMatière: minutes par semaine }.
export function config(saved = getSetting('time', {})) {
  const goals = {};
  Object.entries(saved.goals || {}).forEach(([id, m]) => { if (Number.isInteger(m) && m > 0 && m <= 100 * 60) goals[id] = m; });
  return {
    work: pick(saved.work, DEFAULTS.work, 5, 120),
    short: pick(saved.short, DEFAULTS.short, 1, 60),
    long: pick(saved.long, DEFAULTS.long, 1, 90),
    every: pick(saved.every, DEFAULTS.every, 2, 10),
    sound: saved.sound !== false,
    goals,
  };
}
export function cleanConfig(values) {
  const c = config(values);
  ['work', 'short', 'long', 'every'].forEach((k) => {
    if (values[k] !== undefined && values[k] !== c[k]) throw new Error('Durées : nombre entier dans les limites (travail 5 à 120 min, pauses 1 à 90 min, pause longue toutes les 2 à 10).');
  });
  return c;
}

// Durée d'une phase Pomodoro (minutes).
export const phaseMinutes = (phase, c) => (phase === 'work' ? c.work : phase === 'long' ? c.long : c.short);
// Phase suivante : après un travail, pause longue toutes les « every » séries, sinon courte ; après une pause, travail.
export function nextPhase(phase, cycle, c) {
  if (phase !== 'work') return { phase: 'work', cycle };
  const done = cycle + 1;
  return { phase: done % c.every === 0 ? 'long' : 'short', cycle: done };
}

const text = (value, max) => String(value || '').trim().slice(0, max);
export function cleanLog(f) {
  const log = {
    subject: text(f.subject, 40),
    kind: KINDS[f.kind] ? f.kind : 'chrono',
    start: Number(f.start),
    end: Number(f.end),
    minutes: Number(f.minutes),
    note: text(f.note, 300),
    block: text(f.block, 40),
  };
  if (!Number.isFinite(log.start) || !Number.isFinite(log.end) || log.end < log.start) throw new Error('Heures non reconnues.');
  if (!Number.isInteger(log.minutes) || log.minutes < 1 || log.minutes > 16 * 60) throw new Error('Durée : de 1 minute à 16 heures.');
  return log;
}

export const logDay = (log) => dayKey(new Date(log.start));
export const weekOf = (day = dayKey()) => ({ from: mondayOf(day), to: addDays(mondayOf(day), 6) });
export const inRange = (log, from, to) => { const d = logDay(log); return d >= from && d <= to; };
export const total = (logs) => logs.reduce((t, l) => t + l.minutes, 0);

// Minutes par matière sur une période ; '' = sans matière.
export function bySubject(logs, from, to) {
  const out = new Map();
  logs.filter((l) => inRange(l, from, to)).forEach((l) => out.set(l.subject || '', (out.get(l.subject || '') || 0) + l.minutes));
  return out;
}

// Affichage d'une durée en millisecondes : « 12:05 » ou « 1:02:05 ».
export function clock(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
