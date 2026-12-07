// Études : modèles d'activités, contrôles, avancement (comptes réels, D44), « à surveiller ».
// Calcul pur, aucune écriture.
import { dayKey } from '../../core/dates.js';
import { getSetting } from '../../data/settings.js';
import { addDays, isDay, daysBetween } from '../agenda/model.js';
import { cleanGlyph } from '../../ui/glyph.js';

// Quatre comportements (D07). Chaque matière reçoit sa propre copie des étapes (modifiable).
export const KINDS = {
  sessions: 'Séances datées',
  chapters: 'Chapitres',
  works: 'Travaux à rendre',
  evals: 'Évaluations',
};
let n = 0;
const sid = () => `x${Date.now().toString(36)}${(n += 1).toString(36)}`;
const steps = (...labels) => labels.map((label, i) => ({ id: `s${i + 1}`, label }));
export const TEMPLATES = [
  { key: 'cm', kind: 'sessions', label: 'Cours magistraux', steps: steps('Assisté', 'Notes prises', 'Mises au propre', 'Intégrées à la synthèse') },
  { key: 'tp', kind: 'sessions', label: 'Travaux pratiques', steps: steps('Préparation', 'Séance', 'Travail rendu') },
  { key: 'labo', kind: 'sessions', label: 'Laboratoires', steps: steps('Préparation', 'Manipulation', 'Compte rendu', 'Rapport') },
  { key: 'exos', kind: 'sessions', label: 'Séances d\'exercices', steps: steps('Préparés', 'Faits', 'Corrigés') },
  { key: 'synth', kind: 'chapters', label: 'Synthèse et révisions', steps: [] },
  { key: 'works', kind: 'works', label: 'Rapports et travaux', steps: [] },
  { key: 'evals', kind: 'evals', label: 'Interrogations et examens', steps: [] },
];
// grace : jours laissés après une séance pour la terminer avant qu'elle compte comme en retard.
export const GRACE = 7;
export const graceOf = (activity) => (Number.isInteger(activity.grace) ? activity.grace : GRACE);
export const newActivity = (template) => ({ id: sid(), kind: template.kind, label: template.label, steps: template.steps.map((s) => ({ ...s })), target: 'done', grace: GRACE });

// États d'un chapitre (D43) ; on choisit, par matière, l'état à partir duquel un chapitre est « à jour ».
export const STATES = [
  ['todo', 'À commencer'], ['doing', 'En cours'], ['done', 'Synthèse réalisée'],
  ['complete', 'À compléter'], ['review', 'À revoir'], ['mastered', 'Maîtrisé'],
];
export const stateLabel = (id) => (STATES.find(([k]) => k === id) || STATES[0])[1];
// Ordre d'avancement : « à compléter » et « à revoir » ne valent pas « réalisée ».
const RANK = { todo: 0, doing: 1, complete: 1, review: 2, done: 2, mastered: 3 };
export const TARGETS = [['done', 'Synthèse réalisée'], ['mastered', 'Maîtrisé']];
export const chapterOk = (chapter, target) => (target === 'mastered' ? chapter.state === 'mastered' : RANK[chapter.state] >= 2 && chapter.state !== 'review');

export const COLORS = ['#a78bfa', '#38bdf8', '#34d399', '#fbbf24', '#fb7185', '#f472b6', '#2dd4bf', '#fb923c', '#818cf8', '#a3e635'];
export const EVAL_KINDS = [['interro', 'Interrogation'], ['exam', 'Examen'], ['other', 'Autre']];

export const DEFAULTS = { watch: 7, examWatch: 7 };
export function config(saved = getSetting('studies', {})) {
  const pick = (v, d, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
  return { watch: pick(saved.watch, DEFAULTS.watch, 1, 60), examWatch: pick(saved.examWatch, DEFAULTS.examWatch, 1, 90), period: typeof saved.period === 'string' ? saved.period : '' };
}

const text = (value, max, empty) => {
  const clean = String(value || '').trim().slice(0, max);
  if (!clean && empty) throw new Error(empty);
  return clean;
};
const day = (value, label) => {
  if (!value) return '';
  if (!isDay(value)) throw new Error(`${label} : date non reconnue.`);
  return value;
};
const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;

export function cleanPeriod(f) {
  const p = { name: text(f.name, 60, 'Donne un nom à la période (par exemple : Quadrimestre 1).'), from: day(f.from, 'Début'), to: day(f.to, 'Fin') };
  if (p.from && p.to && p.to < p.from) throw new Error('La fin est avant le début.');
  return p;
}

export function cleanActivities(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 20).map((a) => {
    const kind = KINDS[a.kind] ? a.kind : 'sessions';
    const label = text(a.label, 40, 'Une activité n\'a pas de nom.');
    const cleanSteps = kind === 'sessions'
      ? (a.steps || []).map((s, i) => ({ id: typeof s.id === 'string' && s.id ? s.id.slice(0, 30) : `s${Date.now().toString(36)}${i}`, label: text(s.label, 40) })).filter((s) => s.label).slice(0, 8)
      : [];
    if (kind === 'sessions' && !cleanSteps.length) throw new Error(`« ${label} » : garde au moins une étape.`);
    const grace = Math.round(Number(a.grace));
    if (kind === 'sessions' && a.grace !== undefined && a.grace !== null && a.grace !== '' && !(grace >= 0 && grace <= 60)) throw new Error(`« ${label} » : délai entre 0 et 60 jours.`);
    return {
      id: typeof a.id === 'string' && a.id ? a.id.slice(0, 40) : sid(), kind, label, steps: cleanSteps, target: a.target === 'mastered' ? 'mastered' : 'done',
      grace: grace >= 0 && grace <= 60 ? grace : GRACE,
    };
  });
}

export function cleanSubject(f) {
  const credits = f.credits === '' || f.credits === undefined || f.credits === null ? null : Number(f.credits);
  if (credits !== null && !(credits >= 0 && credits <= 60)) throw new Error('Crédits : entre 0 et 60.');
  return {
    period: typeof f.period === 'string' ? f.period : '',
    name: text(f.name, 80, 'Donne un nom à la matière.'),
    code: text(f.code, 20),
    teacher: text(f.teacher, 80),
    credits,
    color: COLORS.includes(f.color) ? f.color : COLORS[0],
    icon: cleanGlyph(f.icon),
    description: text(f.description, 2000),
    goals: text(f.goals, 1000),
    activities: cleanActivities(f.activities),
    archived: f.archived === true,
  };
}

export function cleanSession(f) {
  const s = {
    subject: text(f.subject, 40, 'Matière manquante.'),
    activity: text(f.activity, 40, 'Activité manquante.'),
    title: text(f.title, 120),
    date: day(f.date, 'Date'),
    start: HOUR.test(f.start) ? f.start : '',
    end: HOUR.test(f.end) ? f.end : '',
    checks: {},
    absent: f.absent === true,
    note: text(f.note, 1000),
    uid: text(f.uid, 300),
  };
  if (!s.date) throw new Error('Donne une date à la séance.');
  if (s.start && s.end && s.end <= s.start) throw new Error('La fin est avant le début.');
  Object.keys(f.checks || {}).forEach((k) => { if (f.checks[k] === true) s.checks[k.slice(0, 30)] = true; });
  return s;
}

export function cleanChapter(f) {
  return {
    subject: text(f.subject, 40, 'Matière manquante.'),
    parent: typeof f.parent === 'string' ? f.parent.slice(0, 40) : '',
    title: text(f.title, 120, 'Donne un titre au chapitre.'),
    state: STATES.some(([k]) => k === f.state) ? f.state : 'todo',
    due: day(f.due, 'Date limite'),
    order: Number.isFinite(Number(f.order)) ? Number(f.order) : 0,
    note: text(f.note, 1000),
  };
}

export function cleanWork(f) {
  return {
    subject: text(f.subject, 40, 'Matière manquante.'),
    title: text(f.title, 120, 'Donne un titre au travail.'),
    description: text(f.description, 2000),
    due: day(f.due, 'Date limite'),
    priority: [1, 2, 3].includes(Number(f.priority)) ? Number(f.priority) : 2,
    steps: (Array.isArray(f.steps) ? f.steps : []).map((s, i) => ({
      id: typeof s.id === 'string' && s.id ? s.id.slice(0, 40) : `w${Date.now().toString(36)}${i}`,
      text: text(s.text, 120), done: s.done === true, date: isDay(s.date) ? s.date : '',
    })).filter((s) => s.text).slice(0, 30),
    submitted: f.submitted === true,
  };
}

export function cleanEval(f) {
  const e = {
    subject: text(f.subject, 40, 'Matière manquante.'),
    kind: EVAL_KINDS.some(([k]) => k === f.kind) ? f.kind : 'interro',
    title: text(f.title, 120),
    date: day(f.date, 'Date'),
    start: HOUR.test(f.start) ? f.start : '',
    chapters: Array.isArray(f.chapters) ? f.chapters.filter((c) => typeof c === 'string').slice(0, 60) : [],
    result: text(f.result, 30),
    note: text(f.note, 1000),
    // Évaluation venue d'un calendrier importé : un nouvel import met à jour sa date et son heure.
    uid: text(f.uid, 300),
  };
  if (!e.date) throw new Error('Donne une date à l\'évaluation.');
  return e;
}

// ----- Avancement d'une matière (comptes réels) -----

// Séance : à venir, à jour (toutes les étapes), dans le délai (pas encore en retard),
// puis, le délai passé, manquée (pas assisté / absente) ou à mettre à jour.
export const sessionLimit = (session, activity) => addDays(session.date, graceOf(activity));
export function sessionState(session, activity, today = dayKey()) {
  const done = activity.steps.filter((s) => session.checks[s.id]).length;
  if (done === activity.steps.length && done > 0) return 'ok';
  if (session.date > today) return 'future';
  if (today <= sessionLimit(session, activity)) return 'pending';
  if (session.absent || (activity.steps[0] && !session.checks[activity.steps[0].id] && done === 0)) return 'missed';
  return 'late';
}

// Feuilles de l'arbre (un chapitre avec des sous-parties compte par ses sous-parties).
export function leaves(chapters) {
  const parents = new Set(chapters.map((c) => c.parent).filter(Boolean));
  return chapters.filter((c) => !parents.has(c.id));
}

export function workProgress(work) {
  const total = work.steps.length;
  const done = work.steps.filter((s) => s.done).length;
  return { done: work.submitted ? total || 1 : done, total: total || 1, submitted: work.submitted };
}

// Bilan d'une activité : { done, total, ...détails } en comptes réels.
export function activityStats(activity, data, today = dayKey()) {
  if (activity.kind === 'sessions') {
    const list = data.sessions.filter((s) => s.activity === activity.id);
    const past = list.filter((s) => s.date <= today);
    const states = past.map((s) => sessionState(s, activity, today));
    // Une séance encore dans son délai ne compte pas tant qu'elle n'est pas terminée.
    const pending = states.filter((x) => x === 'pending').length;
    return {
      done: states.filter((x) => x === 'ok').length, total: past.length - pending, pending,
      missed: states.filter((x) => x === 'missed').length, late: states.filter((x) => x === 'late').length,
      upcoming: list.filter((s) => s.date > today).length,
    };
  }
  if (activity.kind === 'chapters') {
    const list = leaves(data.chapters);
    const ok = list.filter((c) => chapterOk(c, activity.target)).length;
    return { done: ok, total: list.length, review: list.filter((c) => c.state === 'review' || c.state === 'complete').length, late: list.filter((c) => c.due && c.due < today && !chapterOk(c, activity.target)).length };
  }
  if (activity.kind === 'works') {
    const open = data.works.filter((w) => !w.submitted);
    return { done: data.works.filter((w) => w.submitted).length, total: data.works.length, late: open.filter((w) => w.due && w.due < today).length };
  }
  const past = data.evals.filter((e) => e.date < today);
  return { done: past.length, total: data.evals.length, next: data.evals.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0] || null };
}

// Avancement global d'une matière : somme des éléments « à jour » (les évaluations ne comptent pas, D44).
export function subjectStats(subject, data, today = dayKey()) {
  const mine = {
    sessions: data.sessions.filter((s) => s.subject === subject.id),
    chapters: data.chapters.filter((c) => c.subject === subject.id),
    works: data.works.filter((w) => w.subject === subject.id),
    evals: data.evals.filter((e) => e.subject === subject.id),
  };
  const parts = subject.activities.map((a) => ({ activity: a, stats: activityStats(a, mine, today) }));
  const counted = parts.filter((p) => p.activity.kind !== 'evals');
  return {
    mine, parts,
    done: counted.reduce((t, p) => t + p.stats.done, 0),
    total: counted.reduce((t, p) => t + p.stats.total, 0),
    behind: counted.reduce((t, p) => t + (p.stats.late || 0) + (p.stats.missed || 0), 0),
  };
}

// ----- À surveiller (D44) : échéances proches avec du travail restant, retards ; raisons écrites. -----
export function watchList(subjects, data, today = dayKey(), settings = config()) {
  const out = [];
  const byId = new Map(subjects.map((s) => [s.id, s]));
  const soon = addDays(today, settings.watch);
  const examSoon = addDays(today, settings.examWatch);
  const push = (kind, record, subject, date, reason, level) => out.push({ kind, record, subject, date, reason, level });
  data.works.forEach((w) => {
    const s = byId.get(w.subject);
    if (!s || w.submitted || !w.due) return;
    const p = workProgress(w);
    if (w.due < today) push('work', w, s, w.due, `rendu en retard (${p.done}/${p.total} étapes)`, 0);
    else if (w.due <= soon) push('work', w, s, w.due, `à rendre dans ${daysBetween(today, w.due)} j · ${p.total - p.done} étape${p.total - p.done > 1 ? 's' : ''} restante${p.total - p.done > 1 ? 's' : ''}`, w.due === today ? 0 : 1);
  });
  data.evals.forEach((e) => {
    const s = byId.get(e.subject);
    if (!s || e.date < today) return;
    const limit = e.kind === 'exam' ? examSoon : soon;
    if (e.date > limit) return;
    const chapters = data.chapters.filter((c) => e.chapters.includes(c.id));
    const target = (s.activities.find((a) => a.kind === 'chapters') || {}).target || 'done';
    const left = chapters.filter((c) => !chapterOk(c, target)).length;
    const gap = daysBetween(today, e.date);
    const when = gap === 0 ? 'aujourd\'hui' : `dans ${gap} j`;
    const ready = chapters.length ? (left ? ` · ${left} chapitre${left > 1 ? 's' : ''} sur ${chapters.length} pas encore prêt${left > 1 ? 's' : ''}` : ' · chapitres prêts') : '';
    push('eval', e, s, e.date, `${when}${ready}`, gap <= 2 ? 0 : 1);
  });
  data.chapters.forEach((c) => {
    const s = byId.get(c.subject);
    if (!s || !c.due) return;
    const target = (s.activities.find((a) => a.kind === 'chapters') || {}).target || 'done';
    if (chapterOk(c, target)) return;
    if (c.due < today) push('chapter', c, s, c.due, `chapitre en retard (${stateLabel(c.state).toLowerCase()})`, 0);
    else if (c.due <= soon) push('chapter', c, s, c.due, `chapitre pour dans ${daysBetween(today, c.due)} j (${stateLabel(c.state).toLowerCase()})`, 1);
  });
  // Séances à rattraper ou à mettre à jour : un rappel groupé par matière.
  subjects.forEach((s) => {
    s.activities.filter((a) => a.kind === 'sessions').forEach((a) => {
      const st = activityStats(a, { sessions: data.sessions.filter((x) => x.subject === s.id) }, today);
      if (st.missed || st.late) {
        push('sessions', a, s, '', [st.missed ? `${st.missed} manquée${st.missed > 1 ? 's' : ''} à rattraper` : '', st.late ? `${st.late} à mettre à jour` : ''].filter(Boolean).join(', ') + ` (${a.label.toLowerCase()})`, 2);
      }
    });
  });
  return out.sort((a, b) => a.level - b.level || (a.date || '9999').localeCompare(b.date || '9999'));
}

export const subjectLabel = (s) => (s.code ? `${s.code} · ${s.name}` : s.name);
export { HOUR };
