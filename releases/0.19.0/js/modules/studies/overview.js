// Vue universitaire générale (cahier des charges 8.G) : toutes les matières de la période en un coup d'œil.
import { h, fill } from '../../core/dom.js';
import { dayKey } from '../../core/dates.js';
import { pageHeader, button, linkButton, hint } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { glyph } from '../../ui/glyph.js';
import { bar, segmented } from '../../ui/charts.js';
import { toastError } from '../../ui/toast.js';
import { subjectStats, watchList, activityStats, subjectLabel, sessionState } from './model.js';
import { only } from './data.js';
import { openSubjectEditor, openStudySettings, openWorkEditor, openEvalEditor } from './editors.js';
import { paint, subjectRing, workCard, evalRow, watchRow, dueText } from './ui.js';

export function openWatch(item) {
  if (item.kind === 'work') openWorkEditor(item.subject, item.record);
  else if (item.kind === 'eval') import('./data.js').then((m) => m.loadStudies()).then((d) => openEvalEditor(item.subject, item.record, d.chapters.filter((c) => c.subject === item.subject.id))).catch(toastError);
  else window.location.hash = `#/etudes/${item.subject.id}`;
}

function subjectCard(subject, data, today) {
  const st = subjectStats(subject, only(data, subject.id), today);
  const next = st.mine.evals.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const parts = st.parts.filter((p) => p.activity.kind !== 'evals').map((p) => {
    const extra = p.stats.missed ? `${p.stats.missed} à rattraper` : (p.stats.late ? `${p.stats.late} en retard` : '');
    return bar({ done: p.stats.done, total: p.stats.total, label: p.activity.label, note: extra || null, unit: 'à jour', tone: p.stats.missed || p.stats.late ? 'warn' : 'main' });
  });
  const el = h('a', { class: 'subject-card', href: `#/etudes/${subject.id}`, 'data-subject': subject.id },
    h('div', { class: 'subject-top' }, h('span', { class: 'subject-name' }, h('strong', null, subject.icon ? glyph({ ...subject.icon, shape: '' }, { size: 22 }) : null, subject.name), subject.code ? h('small', null, subject.code) : null),
      subjectRing(subject, st, 's')),
    h('div', { class: 'subject-bars' }, parts),
    next ? h('p', { class: 'subject-next' }, icon('exams'), `${next.title || (next.kind === 'exam' ? 'Examen' : 'Interrogation')} ${dueText(next.date, today)}`) : null);
  return paint(el, subject.color);
}

export async function renderOverview(page, data) {
  const today = dayKey();
  const settings = button('', () => openStudySettings(data), { kind: 'secondary', 'aria-label': 'Réglages des études', 'data-action': 'study-settings' });
  settings.classList.add('icon-only');
  settings.append(icon('settings'));
  page.append(pageHeader('Études', {
    back: '#/rubriques',
    subtitle: data.period ? data.period.name : null,
    // 0.19.0 : accès direct au calendrier du blocus depuis Études (demande du 18/12).
    actions: [button('Ajouter une matière', () => openSubjectEditor(null, { period: data.period ? data.period.id : '', periods: data.periods }), { symbol: 'plus' }),
      linkButton('Blocus', '#/blocus', { kind: 'secondary', symbol: 'exams' }), settings],
  }));
  if (!data.subjects.length) {
    page.append(h('section', { class: 'card study-welcome' },
      h('h2', null, 'Commence par tes matières'),
      h('p', null, 'Pour chaque cours, tu choisis ce qu\'il demande : cours magistraux, TP, labos, synthèse, travaux, interrogations… et les étapes qui le rendent « à jour ». Rien n\'est imposé.'),
      h('div', { class: 'actions' },
        button('Créer ma première matière', () => openSubjectEditor(null, { period: data.period ? data.period.id : '', periods: data.periods }), { symbol: 'plus' }),
        data.periods.length ? null : button('Créer une période (quadrimestre)', () => import('./editors.js').then((m) => m.openPeriodEditor(null)), { kind: 'secondary' })),
      data.archived.length ? hint(`${data.archived.length} matière(s) d'autres périodes ou archivées : voir plus bas.`) : null));
  }
  const watch = watchList(data.subjects, data, today, data.settings);
  const totals = { ok: 0, pending: 0, late: 0, missed: 0, future: 0 };
  data.subjects.forEach((s) => s.activities.filter((a) => a.kind === 'sessions').forEach((a) => {
    data.sessions.filter((x) => x.activity === a.id).forEach((x) => { totals[sessionState(x, a, today)] += 1; });
  }));
  const works = data.works.filter((w) => !w.submitted && data.subjects.some((s) => s.id === w.subject))
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const evals = data.evals.filter((e) => e.date >= today && data.subjects.some((s) => s.id === e.subject))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
  const byId = new Map(data.allSubjects.map((s) => [s.id, s]));
  const targetOf = (s) => (s.activities.find((a) => a.kind === 'chapters') || {}).target || 'done';
  const synth = data.subjects.map((s) => ({ s, a: s.activities.find((x) => x.kind === 'chapters') })).filter((x) => x.a)
    .map((x) => ({ ...x, st: activityStats(x.a, only(data, x.s.id), today) })).filter((x) => x.st.total && x.st.done < x.st.total);

  if (data.subjects.length) {
    page.append(
      h('section', { class: 'card study-watch' }, h('h2', null, `À surveiller${watch.length ? ` (${watch.length})` : ''}`),
        watch.length ? h('ul', { class: 'watch-list' }, watch.slice(0, 10).map((w) => watchRow(w, openWatch)))
          : h('p', null, 'Rien d\'urgent. Tout ce qui est passé est à jour.'),
        totals.ok + totals.pending + totals.late + totals.missed ? segmented({
          label: 'Séances passées', parts: [
            { label: 'À jour', count: totals.ok, tone: 'ok' }, { label: 'Dans le délai', count: totals.pending, tone: 'planned' }, { label: 'À mettre à jour', count: totals.late, tone: 'warn' },
            { label: 'À rattraper', count: totals.missed, tone: 'ko' }],
        }) : null),
      h('div', { class: 'subject-grid' }, data.subjects.map((s) => subjectCard(s, data, today))),
      h('div', { class: 'study-columns' },
        h('section', { class: 'card' }, h('h2', null, 'Travaux à rendre'),
          works.length ? h('ul', { class: 'works' }, works.map((w) => workCard(w, byId.get(w.subject), today, { withSubject: true }))) : h('p', null, 'Aucun travail en cours.')),
        h('section', { class: 'card' }, h('h2', null, 'Prochaines évaluations'),
          evals.length ? h('ul', { class: 'evals' }, evals.map((e) => {
            const s = byId.get(e.subject);
            return evalRow(e, s, data.chapters.filter((c) => c.subject === s.id), targetOf(s), today, { withSubject: true });
          })) : h('p', null, 'Aucune évaluation prévue.')),
        synth.length ? h('section', { class: 'card' }, h('h2', null, 'Synthèses incomplètes'),
          h('ul', { class: 'entries' }, synth.map((x) => paint(h('li', null, h('i', { class: 'subject-dot' }),
            h('a', { href: `#/etudes/${x.s.id}` }, subjectLabel(x.s)), h('span', null, `${x.st.done}/${x.st.total} à jour`)), x.s.color)))) : null));
  }
  if (data.archived.length) {
    page.append(h('details', { class: 'card archived' }, h('summary', null, `Autres périodes et matières archivées (${data.archived.length})`),
      h('ul', { class: 'entries' }, data.archived.map((s) => h('li', null, h('a', { href: `#/etudes/${s.id}` }, subjectLabel(s)),
        h('small', null, s.archived ? 'archivée' : ((data.periods.find((p) => p.id === s.period) || {}).name || 'autre période')))))));
  }
  if (data.trashed.length) page.append(trashBox(data));
  page.append(hint('Comptes réels : un élément « à jour » a toutes les étapes que tu as choisies. Les évaluations ne comptent pas dans l\'avancement.'));
}

const STORE_NAMES = { periods: 'Période', subjects: 'Matière', sessions: 'Séance', chapters: 'Chapitre', works: 'Travail', evals: 'Évaluation' };
function trashBox(data) {
  const box = h('details', { class: 'card' }, h('summary', null, `Corbeille des études (${data.trashed.length})`));
  const list = h('ul', { class: 'entries' });
  fill(list, data.trashed.slice(0, 30).map(({ store, record }) => h('li', null,
    h('div', null, h('strong', null, record.name || record.title || STORE_NAMES[store]), h('small', null, STORE_NAMES[store])),
    button('Restaurer', () => import('../../core/actions.js').then((m) => m.dispatch(`${store}.restore`, { id: record.id })).catch(toastError), { kind: 'secondary' }))));
  box.append(list);
  return box;
}
