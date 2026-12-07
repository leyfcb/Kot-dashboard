// Tableau de bord d'une matière (cahier des charges 8.F) : seulement les activités choisies pour ce cours.
import { h, fill } from '../../core/dom.js';
import { dayKey } from '../../core/dates.js';
import { all, isLive } from '../../data/repo.js';
import { pageHeader, button, hint } from '../../ui/page.js';
import { glyph } from '../../ui/glyph.js';
import { segmented } from '../../ui/charts.js';
import { toastError } from '../../ui/toast.js';
import { sessionState, subjectStats, chapterOk, leaves, STATES, subjectLabel } from './model.js';
import { only } from './data.js';
import { openSubjectEditor, openSessionEditor, openChapterEditor, openQuickContents, openWorkEditor, openEvalEditor } from './editors.js';
import { paint, subjectRing, sessionRow, chapterTree, workCard, evalRow } from './ui.js';
import { taskRow, openTaskEditor } from '../tasks/ui.js';
import { config as taskConfig } from '../tasks/model.js';

const SHOWN = 6;
const open = {};

function sessionsBlock(subject, activity, mine, today) {
  const list = mine.sessions.filter((s) => s.activity === activity.id).sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''));
  const states = new Map(list.map((s) => [s.id, sessionState(s, activity, today)]));
  const behind = list.filter((s) => ['missed', 'late'].includes(states.get(s.id)));
  const pending = list.filter((s) => states.get(s.id) === 'pending');
  const upcoming = list.filter((s) => states.get(s.id) === 'future');
  const done = list.filter((s) => states.get(s.id) === 'ok').reverse();
  const key = `s-${activity.id}`;
  const showAll = open[key] === true;
  const rows = (items) => h('ul', { class: 'sessions' }, items.map((s) => sessionRow(s, activity, subject, today)));
  return [
    behind.length ? h('h4', null, `À traiter (${behind.length})`) : null, behind.length ? rows(behind) : null,
    pending.length ? h('h4', null, `En cours, dans le délai de ${activity.grace === undefined ? 7 : activity.grace} jours (${pending.length})`) : null, pending.length ? rows(pending) : null,
    upcoming.length ? h('h4', null, `À venir (${upcoming.length})`) : null, upcoming.length ? rows(showAll ? upcoming : upcoming.slice(0, 3)) : null,
    done.length ? h('h4', null, `À jour (${done.length})`) : null, done.length ? rows(showAll ? done : done.slice(0, 3)) : null,
    !list.length ? h('p', null, 'Aucune séance. Ajoute-les une à une, ou depuis ton horaire importé dans l\'agenda.') : null,
    upcoming.length > 3 || done.length > 3 ? button(showAll ? 'Montrer moins' : 'Tout montrer', () => { open[key] = !showAll; window.dispatchEvent(new Event('kot-studies-repaint')); }, { kind: 'secondary' }) : null,
    h('div', { class: 'actions' },
      button('Ajouter une séance', () => openSessionEditor(subject, null, { activity: activity.id }), { kind: 'secondary', symbol: 'plus' }),
      button('Depuis un calendrier importé', () => import('./from-calendar.js').then((m) => m.openFromCalendar(subject, activity, list)).catch(toastError), { kind: 'secondary', symbol: 'agenda' })),
  ];
}

function chaptersBlock(subject, activity, mine, today) {
  const leafs = leaves(mine.chapters);
  const counts = STATES.map(([id, label]) => ({ label, count: leafs.filter((c) => c.state === id).length, tone: { todo: 'idle', doing: 'planned', done: 'ok', complete: 'warn', review: 'ko', mastered: 'main' }[id] }));
  return [
    leafs.length ? segmented({ parts: counts, label: 'États', note: `${leafs.filter((c) => chapterOk(c, activity.target)).length} sur ${leafs.length} à jour (objectif : ${activity.target === 'mastered' ? 'maîtrisé' : 'synthèse réalisée'})` }) : null,
    mine.chapters.length ? chapterTree(subject, mine.chapters, activity, today) : h('p', null, 'Aucun chapitre. Ajoute la table des matières du cours.'),
    h('div', { class: 'actions' }, button('Ajouter un chapitre', () => openChapterEditor(subject, null, mine.chapters), { kind: 'secondary', symbol: 'plus' }),
      button('Table des matières rapide', () => openQuickContents(subject, mine.chapters), { kind: 'secondary', 'data-action': 'quick-contents' })),
    hint('Touche l\'état d\'un chapitre pour le changer.'),
  ];
}

function worksBlock(subject, mine, today) {
  const list = mine.works.slice().sort((a, b) => Number(a.submitted) - Number(b.submitted) || (a.due || '9999').localeCompare(b.due || '9999'));
  return [
    list.length ? h('ul', { class: 'works' }, list.map((w) => workCard(w, subject, today))) : h('p', null, 'Aucun travail à rendre.'),
    h('div', { class: 'actions' }, button('Ajouter un travail', () => openWorkEditor(subject, null), { kind: 'secondary', symbol: 'plus' })),
  ];
}

function evalsBlock(subject, mine, activityTarget, today) {
  const list = mine.evals.slice().sort((a, b) => a.date.localeCompare(b.date));
  const next = list.filter((e) => e.date >= today);
  const past = list.filter((e) => e.date < today).reverse();
  return [
    next.length ? h('ul', { class: 'evals' }, next.map((e) => evalRow(e, subject, mine.chapters, activityTarget, today))) : h('p', null, 'Aucune évaluation à venir.'),
    past.length ? h('details', null, h('summary', null, `Passées (${past.length})`), h('ul', { class: 'evals' }, past.map((e) => evalRow(e, subject, mine.chapters, activityTarget, today)))) : null,
    h('div', { class: 'actions' }, button('Ajouter une évaluation', () => openEvalEditor(subject, null, mine.chapters), { kind: 'secondary', symbol: 'plus' }),
      button('Depuis un calendrier importé', () => import('./from-calendar.js').then((m) => m.openEvalsFromCalendar(subject, mine.evals)).catch(toastError), { kind: 'secondary', symbol: 'agenda', 'data-action': 'evals-from-calendar' })),
  ];
}

export async function renderSubject(page, data, subject) {
  const today = dayKey();
  const mine = only(data, subject.id);
  const st = subjectStats(subject, mine, today);
  const target = (subject.activities.find((a) => a.kind === 'chapters') || {}).target || 'done';
  const tasks = (await all('tasks')).filter((t) => isLive(t) && !t.done && t.subject === subject.id);
  const head = pageHeader(subject.name, {
    back: '#/etudes',
    subtitle: [subject.code, subject.teacher, subject.credits !== null && subject.credits !== undefined ? `${subject.credits} crédits` : '', subject.archived ? 'archivée' : ''].filter(Boolean).join(' · ') || null,
    actions: [button('Modifier', () => openSubjectEditor(subject, { periods: data.periods }), { kind: 'secondary', symbol: 'edit' })],
  });
  paint(head, subject.color);
  if (subject.icon) head.querySelector('h1').prepend(glyph({ ...subject.icon, color: subject.icon.color || subject.color, shape: '' }, { size: 30 }), ' ');
  head.classList.add('subject-head');
  const summary = paint(h('section', { class: 'card subject-summary' },
    subjectRing(subject, st, 'l'),
    h('div', { class: 'flow' },
      h('p', null, h('strong', null, `${st.done} sur ${st.total}`), ' éléments à jour', st.behind ? ` · ${st.behind} en retard` : ''),
      subject.goals ? h('p', { class: 'note-text' }, h('strong', null, 'Objectifs : '), subject.goals) : null,
      subject.description ? h('p', { class: 'note-text' }, subject.description) : null,
      !subject.activities.length ? h('p', null, 'Aucune activité choisie : touche « Modifier ».') : null)), subject.color);

  const sections = subject.activities.map((a) => {
    let body;
    if (a.kind === 'sessions') body = sessionsBlock(subject, a, mine, today);
    else if (a.kind === 'chapters') body = chaptersBlock(subject, a, mine, today);
    else if (a.kind === 'works') body = worksBlock(subject, mine, today);
    else body = evalsBlock(subject, mine, target, today);
    const part = st.parts.find((p) => p.activity.id === a.id);
    const count = a.kind === 'evals' ? '' : `${part.stats.done}/${part.stats.total}`;
    return paint(h('section', { class: `card activity kind-${a.kind}`, 'data-activity': a.id },
      h('h2', null, a.label, count ? h('small', null, count) : null), body), subject.color);
  });

  const tasksBox = h('section', { class: 'card' }, h('h2', null, `Tâches de ce cours${tasks.length ? ` (${tasks.length})` : ''}`),
    tasks.length ? h('ul', { class: 'tasks' }, tasks.map((t) => taskRow(t, { categories: taskConfig().categories, today }))) : h('p', null, 'Aucune tâche liée.'),
    h('div', { class: 'actions' }, button('Ajouter une tâche', () => openTaskEditor(null, { category: 'etudes', subject: subject.id }), { kind: 'secondary', symbol: 'plus' })));

  fill(page, head, summary, h('div', { class: 'activity-grid' }, sections), tasksBox,
    hint(`${subjectLabel(subject)} : chaque activité a ses propres étapes ; « Modifier » pour en ajouter, en retirer ou changer ce qui compte comme « à jour ».`));
}
