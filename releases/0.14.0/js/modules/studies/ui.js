// Études : éléments d'affichage partagés (séance, chapitres, travail, évaluation, « à surveiller »).
import { h } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { button } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { bar, ring } from '../../ui/charts.js';
import { toastError } from '../../ui/toast.js';
import { openModal } from '../../ui/modal.js';
import { mediumDay, daysBetween } from '../agenda/model.js';
import { STATES, stateLabel, sessionState, sessionLimit, chapterOk, EVAL_KINDS, subjectLabel } from './model.js';
import { openSessionEditor, openChapterEditor, openWorkEditor, openEvalEditor } from './editors.js';

export const shortDate = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' });
export function dueText(day, today = dayKey()) {
  if (!day) return '';
  const gap = daysBetween(today, day);
  if (gap === 0) return 'aujourd\'hui';
  if (gap === 1) return 'demain';
  if (gap < 0) return `retard ${-gap} j`;
  return gap < 7 ? `dans ${gap} j` : shortDate(day);
}
// Couleur de la matière : pour les bordures et pour les graphiques (ton principal).
export function paint(el, color) {
  el.style.setProperty('--subject', color);
  el.style.setProperty('--chart', color);
  return el;
}

const STATE_TEXT = { ok: 'À jour', future: 'À venir', pending: 'À terminer', missed: 'À rattraper', late: 'À mettre à jour' };

// Séance : une ligne, une case par étape (un toucher chacune).
export function sessionRow(session, activity, subject, today = dayKey()) {
  const state = sessionState(session, activity, today);
  return h('li', { class: `session st-${state}`, 'data-session': session.id },
    h('button', { type: 'button', class: 'session-head', onClick: () => openSessionEditor(subject, session) },
      h('strong', null, shortDate(session.date)),
      h('span', null, [session.start ? `${session.start}${session.end ? `–${session.end}` : ''}` : '', session.title].filter(Boolean).join(' · ') || activity.label),
      h('small', { class: `state st-${state}` }, state === 'pending'
        ? `${session.absent ? 'Absent · à rattraper' : 'À terminer'} d'ici ${shortDate(sessionLimit(session, activity))}`
        : (session.absent && state !== 'ok' ? 'Absent · à rattraper' : STATE_TEXT[state]))),
    h('div', { class: 'session-steps', role: 'group', 'aria-label': `Étapes de la séance du ${mediumDay(session.date)}` },
      activity.steps.map((step) => {
        const on = Boolean(session.checks[step.id]);
        return h('button', {
          type: 'button', class: on ? 'step on' : 'step', 'aria-pressed': String(on),
          onClick: () => dispatch('sessions.check', { id: session.id, step: step.id, value: !on }).catch(toastError),
        }, on ? icon('check') : null, step.label);
      })));
}

// Choisir l'état d'un chapitre : une rangée de boutons dans une petite fenêtre.
export function pickState(chapter) {
  openModal(chapter.title, (close) => [
    h('div', { class: 'state-pick' }, STATES.map(([id, label]) => h('button', {
      type: 'button', class: `choice state-${id}`, 'aria-pressed': String(chapter.state === id),
      onClick: () => { dispatch('chapters.setState', { id: chapter.id, state: id }).then(close).catch(toastError); },
    }, label))),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })),
  ]);
}

// Arbre des chapitres (deux niveaux).
export function chapterTree(subject, chapters, activity, today = dayKey()) {
  const top = chapters.filter((c) => !c.parent || !chapters.some((p) => p.id === c.parent)).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  const row = (c, sub) => {
    const kids = chapters.filter((k) => k.parent === c.id).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
    const ok = kids.length ? kids.filter((k) => chapterOk(k, activity.target)).length : null;
    const late = c.due && c.due < today && !chapterOk(c, activity.target) && !kids.length;
    return h('li', { class: sub ? 'chapter sub' : 'chapter', 'data-chapter': c.id },
      h('div', { class: 'chapter-line' },
        h('button', { type: 'button', class: 'chapter-title', onClick: () => openChapterEditor(subject, c, chapters) },
          h('span', null, c.title), c.due ? h('small', { class: late ? 'when u-late' : 'when' }, dueText(c.due, today)) : null),
        kids.length ? h('span', { class: 'chapter-count' }, `${ok}/${kids.length}`)
          : h('button', { type: 'button', class: `state-chip state-${c.state}`, 'aria-label': `État de ${c.title} : ${stateLabel(c.state)}. Changer.`, onClick: () => pickState(c) }, stateLabel(c.state)),
        sub ? null : h('button', { type: 'button', class: 'tool small', 'aria-label': `Ajouter une sous-partie à ${c.title}`, onClick: () => openChapterEditor(subject, null, chapters, { parent: c.id }) }, icon('plus'))),
      kids.length ? h('ul', { class: 'chapters' }, kids.map((k) => row(k, true))) : null);
  };
  return h('ul', { class: 'chapters' }, top.map((c) => row(c, false)));
}

export function workCard(work, subject, today = dayKey(), { withSubject = false } = {}) {
  const late = !work.submitted && work.due && work.due < today;
  return h('li', { class: work.submitted ? 'work done' : (late ? 'work late' : 'work'), 'data-work': work.id },
    h('button', { type: 'button', class: 'work-head', onClick: () => openWorkEditor(subject, work) },
      withSubject ? paint(h('i', { class: 'subject-dot' }), subject.color) : null,
      h('strong', null, work.title),
      work.priority === 1 ? h('span', { class: 'prio' }, '!') : null,
      work.due ? h('small', { class: late ? 'when u-late' : 'when' }, work.submitted ? 'rendu' : dueText(work.due, today)) : null),
    withSubject ? h('small', { class: 'work-subject' }, subjectLabel(subject)) : null,
    work.steps.length ? bar({ done: work.steps.filter((s) => s.done).length, total: work.steps.length, label: 'Étapes', unit: 'faites', tone: late ? 'ko' : 'main' }) : null,
    withSubject || !work.steps.length ? null : h('div', { class: 'chips' }, work.steps.map((s) => h('button', {
      type: 'button', class: s.done ? 'step on' : 'step', 'aria-pressed': String(s.done),
      onClick: () => dispatch('works.toggleStep', { id: work.id, step: s.id }).catch(toastError),
    }, s.done ? icon('check') : null, s.text))),
    withSubject ? null : h('div', { class: 'actions' },
      button(work.submitted ? 'Pas encore rendu' : 'Rendu', () => dispatch('works.setSubmitted', { id: work.id, submitted: !work.submitted }).catch(toastError), { kind: work.submitted ? 'secondary' : undefined, symbol: 'check' }),
      !work.submitted && work.due && work.steps.some((s) => !s.done)
        ? button('Répartir en tâches', () => import('./plan.js').then((m) => m.spreadWork(work, subject)).catch(toastError), { kind: 'secondary', symbol: 'tasks' }) : null));
}

export function evalRow(evaluation, subject, chapters, target, today = dayKey(), { withSubject = false } = {}) {
  const linked = chapters.filter((c) => evaluation.chapters.includes(c.id));
  const ready = linked.filter((c) => chapterOk(c, target)).length;
  const past = evaluation.date < today;
  const kind = (EVAL_KINDS.find(([k]) => k === evaluation.kind) || EVAL_KINDS[0])[1];
  return h('li', { class: past ? 'eval past' : 'eval', 'data-eval': evaluation.id },
    h('button', { type: 'button', class: 'eval-head', onClick: () => openEvalEditor(subject, evaluation, chapters) },
      withSubject ? paint(h('i', { class: 'subject-dot' }), subject.color) : null,
      h('strong', null, evaluation.title || kind),
      h('small', { class: 'when' }, past ? shortDate(evaluation.date) : `${dueText(evaluation.date, today)}${evaluation.start ? ` · ${evaluation.start}` : ''}`)),
    h('small', { class: 'eval-meta' }, [withSubject ? subjectLabel(subject) : kind,
      linked.length ? `${ready} chapitre${ready > 1 ? 's' : ''} prêt${ready > 1 ? 's' : ''} sur ${linked.length}` : '',
      evaluation.result ? `résultat : ${evaluation.result}` : ''].filter(Boolean).join(' · ')));
}

const WATCH_ICON = { work: 'tasks', eval: 'exams', chapter: 'studies', sessions: 'agenda' };
export function watchRow(item, onOpen) {
  return h('li', { class: `watch lvl-${item.level}` }, paint(h('i', { class: 'subject-dot' }), item.subject.color),
    h('button', { type: 'button', class: 'watch-text', onClick: () => onOpen(item) },
      h('strong', null, item.kind === 'sessions' ? item.subject.name : (item.record.title || (item.kind === 'eval' ? (EVAL_KINDS.find(([k]) => k === item.record.kind) || EVAL_KINDS[0])[1] : ''))),
      h('small', null, `${item.kind === 'sessions' ? '' : `${item.subject.code || item.subject.name} · `}${item.reason}`)),
    icon(WATCH_ICON[item.kind] || 'studies'));
}

export function subjectRing(subject, stats, size = 'm') {
  return ring({ done: stats.done, total: stats.total, label: subject.code || subject.name, note: stats.total ? (stats.behind ? `${stats.behind} en retard` : 'à jour') : 'rien à compter', size, tone: 'main' });
}
