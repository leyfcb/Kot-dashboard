// Blocus (D45, D66) : sessions de blocus, sessions d'étude planifiées à la main, avancement.
// Calcul pur, aucune écriture. Pas de « à surveiller » pour le blocus (choix de l'utilisateur).
import { dayKey } from '../../core/dates.js';
import { addDays, isDay, daysBetween } from '../agenda/model.js';
import { chapterOk, leaves } from '../studies/model.js';
import { cleanGrid, cleanSpecial, cleanParts, TOPICS, chapterStatus, chapterCounts } from './grid.js';

const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;
const text = (value, max, empty) => {
  const clean = String(value || '').trim().slice(0, max);
  if (!clean && empty) throw new Error(empty);
  return clean;
};
export const MAX_DAYS = 120;

// Les créneaux proposés et la durée des pauses sont des réglages (studies/slots.js).

export function cleanBlocus(f) {
  const b = {
    name: text(f.name, 60, 'Donne un nom au blocus (par exemple : Blocus de janvier).'),
    period: text(f.period, 40),
    from: f.from || '',
    to: f.to || '',
    note: text(f.note, 1000),
    closed: f.closed === true,
    closedAt: f.closed === true && Number.isFinite(f.closedAt) ? f.closedAt : 0,
    summary: f.closed === true && f.summary && typeof f.summary === 'object' ? f.summary : null,
  };
  if (!isDay(b.from) || !isDay(b.to)) throw new Error('Choisis la date de début et la date de fin.');
  if (b.to < b.from) throw new Error('La fin est avant le début.');
  if (daysBetween(b.from, b.to) > MAX_DAYS) throw new Error(`Un blocus dure au plus ${MAX_DAYS} jours.`);
  // 0.19.0 : cases du calendrier (absentes = cases de départ) et jours spéciaux.
  if (Array.isArray(f.grid) && f.grid.length) b.grid = cleanGrid(f.grid);
  b.special = cleanSpecial(f.special, b.from, b.to);
  return b;
}

const minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const length = (block) => minutesOf(block.end) - minutesOf(block.start);
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const isStudy = (block) => block.kind !== 'pause';
// Fin du dernier élément du jour (session ou pause), pour enchaîner ; '' si le jour est vide.
export function dayEnd(blocks, day) {
  const list = blocks.filter((b) => b.date === day).map((b) => b.end).sort();
  return list.length ? list[list.length - 1] : '';
}
// Ajoute des minutes à une heure, sans dépasser 23:59 ; '' si on dépasse.
export function later(start, minutes) {
  const m = minutesOf(start) + minutes;
  return m > 23 * 60 + 59 ? '' : hhmm(m);
}

// Une session d'étude (kind « study ») ou une pause (kind « pause », sans matière, hors avancement).
export function cleanBlock(f) {
  const pause = f.kind === 'pause';
  const b = {
    blocus: text(f.blocus, 40, 'Blocus manquant.'),
    kind: pause ? 'pause' : 'study',
    label: pause ? text(f.label, 30) || 'Pause' : '',
    subject: pause ? '' : text(f.subject, 40, 'Choisis une matière.'),
    date: f.date || '',
    start: HOUR.test(f.start) ? f.start : '',
    end: HOUR.test(f.end) ? f.end : '',
    topic: !pause && TOPICS.some(([k]) => k === f.topic) ? f.topic : '',
    chapters: pause || !Array.isArray(f.chapters) ? [] : f.chapters.filter((c) => typeof c === 'string').slice(0, 60),
    // Chapitres finis pendant cette session (les autres visés restent à continuer dans une autre).
    finished: pause || !Array.isArray(f.finished) ? [] : f.finished.filter((c) => typeof c === 'string').slice(0, 60),
    note: text(f.note, 500),
    done: !pause && f.done === true,
  };
  b.finished = b.finished.filter((c) => b.chapters.includes(c));
  // 0.19.0 : part visée de chaque chapitre (absente = en entier) ; chapitres à relire (sinon : à étudier).
  b.parts = cleanParts(f.parts, b.chapters);
  b.review = pause || !Array.isArray(f.review) ? [] : f.review.filter((c) => b.chapters.includes(c));
  if (!isDay(b.date)) throw new Error('Choisis le jour.');
  if (!b.start || !b.end) throw new Error('Indique l\'heure de début et l\'heure de fin.');
  if (b.end <= b.start) throw new Error('La fin est avant le début.');
  return b;
}

export const days = (blocus) => {
  const out = [];
  for (let d = blocus.from; d <= blocus.to; d = addDays(d, 1)) out.push(d);
  return out;
};
export const inBlocus = (blocus, day) => day >= blocus.from && day <= blocus.to;

// Examens du blocus : évaluations « Examen » datées entre le début et la fin, matières non archivées.
export function examsOf(blocus, evals, subjects) {
  const known = new Map(subjects.map((s) => [s.id, s]));
  return evals.filter((e) => e.kind === 'exam' && e.date && inBlocus(blocus, e.date) && known.has(e.subject))
    .sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')))
    .map((e) => ({ record: e, subject: known.get(e.subject) }));
}

// Blocus en cours ou à venir le plus proche, sinon le plus récent.
export function currentBlocus(list, today = dayKey()) {
  const open = list.filter((b) => !b.closed);
  const now = open.find((b) => inBlocus(b, today));
  if (now) return now;
  const next = open.filter((b) => b.from > today).sort((a, b) => a.from.localeCompare(b.from))[0];
  return next || null;
}

const sum = (list) => list.reduce((t, b) => t + length(b), 0);
const targetOf = (subject) => {
  const a = (subject.activities || []).find((x) => x.kind === 'chapters');
  return a ? a.target : 'done';
};

// Avancement : comptes réels (D44). Une session d'étude passée non cochée reste « prévue » (aucun retard calculé).
export function progress(blocus, blocks, subjects, chapters, evals, today = dayKey()) {
  const mine = blocks.filter((b) => b.blocus === blocus.id && isStudy(b));
  const exams = examsOf(blocus, evals, subjects);
  const status = chapterStatus(mine);
  const ids = new Set(mine.map((b) => b.subject).concat(exams.map((e) => e.subject.id)));
  const bySubject = subjects.filter((s) => ids.has(s.id)).map((subject) => {
    const own = mine.filter((b) => b.subject === subject.id);
    const done = own.filter((b) => b.done);
    const target = targetOf(subject);
    const leafs = leaves(chapters.filter((c) => c.subject === subject.id));
    const counts = chapterCounts(leafs, status);
    const exam = exams.find((e) => e.subject.id === subject.id && e.record.date >= today) || exams.find((e) => e.subject.id === subject.id);
    return {
      subject,
      planned: own.length,
      done: done.length,
      minutesPlanned: sum(own),
      minutesDone: sum(done),
      chaptersReady: leafs.filter((c) => chapterOk(c, target)).length,
      chaptersTotal: leafs.length,
      chaptersStudied: counts.studied,
      chaptersReread: counts.reread,
      chaptersStarted: counts.started,
      exam: exam ? exam.record : null,
    };
  }).sort((a, b) => ((a.exam && a.exam.date) || '9999').localeCompare((b.exam && b.exam.date) || '9999') || a.subject.name.localeCompare(b.subject.name));
  const perDay = days(blocus).map((d) => {
    const list = mine.filter((b) => b.date === d);
    return { day: d, planned: list.length, done: list.filter((b) => b.done).length, minutesPlanned: sum(list), minutesDone: sum(list.filter((b) => b.done)), exams: exams.filter((e) => e.record.date === d) };
  });
  const untilToday = mine.filter((b) => b.date <= today);
  return {
    blocks: mine,
    exams,
    bySubject,
    perDay,
    planned: mine.length,
    done: mine.filter((b) => b.done).length,
    minutesPlanned: sum(mine),
    minutesDone: sum(mine.filter((b) => b.done)),
    dueSoFar: untilToday.length,
    doneSoFar: untilToday.filter((b) => b.done).length,
    nextExam: exams.find((e) => e.record.date >= today) || null,
  };
}

// Bilan figé à la clôture (D45) : rien n'y change ensuite, même si les données bougent.
export function summarize(blocus, p, now = Date.now()) {
  return {
    at: now,
    from: blocus.from,
    to: blocus.to,
    planned: p.planned,
    done: p.done,
    minutesPlanned: p.minutesPlanned,
    minutesDone: p.minutesDone,
    subjects: p.bySubject.map((s) => ({
      name: s.subject.name, code: s.subject.code || '', color: s.subject.color,
      planned: s.planned, done: s.done, minutesPlanned: s.minutesPlanned, minutesDone: s.minutesDone,
      chaptersReady: s.chaptersReady, chaptersTotal: s.chaptersTotal, chaptersStudied: s.chaptersStudied, chaptersReread: s.chaptersReread,
      exam: s.exam ? { date: s.exam.date, title: s.exam.title || '', result: s.exam.result || '' } : null,
    })),
  };
}

export function hoursText(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return m ? `${m} min` : '0 h';
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}
