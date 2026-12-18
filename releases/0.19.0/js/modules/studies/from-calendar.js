// Séances et évaluations d'une matière tirées d'un calendrier importé (horaire, examens) : par un mot du titre.
// Un nouvel import met à jour dates et heures sans toucher aux cases déjà cochées.
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { all, isLive } from '../../data/repo.js';
import { openModal } from '../../ui/modal.js';
import { button, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { mediumDay } from '../agenda/model.js';
import { applyChanges } from '../agenda/calendars.js';
import { EVAL_KINDS } from './model.js';

export const fold = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const keyOf = (item) => `${item.uid || item.title}|${item.date}`;

// Calcul pur : ce qu'un import ajouterait, changerait, et les éléments qui ne sont plus dans le calendrier.
// Séances : journées entières ignorées, une séance cochée n'est jamais retirée.
// Évaluations (allDay) : journées entières gardées, une évaluation avec un résultat n'est jamais retirée.
export function plan(items, words, existing, { from = '', to = '' } = {}, { allDay = false, kept = (s) => Object.keys(s.checks || {}).length > 0 } = {}) {
  // Virgule = l'un OU l'autre ; espace = tous ces mots (« LBIO1234 examen »).
  const wanted = fold(words).split(/\s*[,;]\s*/).filter(Boolean).map((w) => w.split(/\s+/));
  const match = items.filter((i) => (allDay || !i.allDay) && wanted.some((group) => group.every((w) => fold(`${i.title} ${i.place}`).includes(w)))
    && (!from || i.date >= from) && (!to || i.date <= to));
  const byKey = new Map(existing.filter((s) => s.uid).map((s) => [s.uid, s]));
  const create = [];
  const change = [];
  const seen = new Set();
  match.forEach((i) => {
    const key = keyOf(i);
    if (seen.has(key)) return;
    seen.add(key);
    const old = byKey.get(key);
    if (!old) create.push(i);
    else if ((old.start || '') !== (i.start || '') || (!allDay && old.end !== i.end) || old.title !== i.title) change.push({ id: old.id, item: i });
  });
  const gone = existing.filter((s) => s.uid && !seen.has(s.uid) && !kept(s) && (!from || s.date >= from) && (!to || s.date <= to));
  return { match, create, change, gone };
}

// Éléments d'un calendrier tels que l'agenda les montre : masqués retirés, titres et heures modifiés dans KOT appliqués.
// La clé reste celle du fichier, pour qu'un nouvel import retrouve les mêmes séances.
export function visibleItems(calendar) {
  return (calendar.items || []).map((raw) => {
    const done = applyChanges(raw, calendar.changes);
    return done ? { ...done.item, uid: raw.uid, date: raw.date } : null;
  }).filter(Boolean);
}

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

function noCalendar() {
  openModal('Aucun calendrier importé', (close) => [
    h('p', null, 'Importe d\'abord ton horaire de cours (fichier .ics) dans l\'Agenda : bouton flèche vers le bas, en haut de l\'Agenda.'),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }),
      button('Ouvrir l\'import', () => { close(); import('../agenda/imported.js').then((m) => m.openCalendars()).catch(toastError); })),
  ]);
}

// Fenêtre commune : calendrier, mots du titre, période, aperçu, import.
// o : { subject, heading, existing, allDay, kept, what: [un, plusieurs], extra(state), sync(current, state), removeAction, hint }
async function openPicker(o) {
  const calendars = (await all('calendars')).filter((c) => isLive(c) && (c.items || []).length);
  const periods = (await all('periods')).filter(isLive);
  const period = periods.find((p) => p.id === o.subject.period) || null;
  if (!calendars.length) { noCalendar(); return; }
  const state = { calendar: calendars[0].id, whole: !period };
  const words = h('input', { type: 'text', maxlength: '80', value: o.subject.code || o.subject.name, 'aria-label': 'Mots du titre', autocomplete: 'off' });
  const result = h('div', { class: 'flow' });
  const [one, many] = o.what;
  let current = null;
  let removeGone = false;
  const compute = () => {
    const cal = calendars.find((c) => c.id === state.calendar);
    const range = state.whole || !period ? {} : { from: period.from, to: period.to };
    current = plan(visibleItems(cal), words.value, o.existing, range, { allDay: o.allDay, kept: o.kept });
    const sample = current.create.slice(0, 5);
    const when = (i) => (i.allDay ? `${mediumDay(i.date)} · toute la journée` : `${mediumDay(i.date)} · ${i.start}–${i.end}`);
    fill(result,
      h('p', null, h('strong', null, `${current.match.length} élément${current.match.length > 1 ? 's' : ''} trouvé${current.match.length > 1 ? 's' : ''}`),
        ` : ${plural(current.create.length, `nouvelle ${one}`, `nouvelles ${many}`)}, ${current.change.length} à mettre à jour.`),
      sample.length ? h('ul', { class: 'entries' }, sample.map((i) => h('li', null, h('div', null, h('strong', null, i.title), h('small', null, when(i)))))) : null,
      current.create.length > sample.length ? h('small', null, `… et ${current.create.length - sample.length} autres.`) : null,
      current.gone.length ? h('label', { class: 'check-line' }, (() => {
        const box = h('input', { type: 'checkbox' });
        box.checked = removeGone;
        box.addEventListener('change', () => { removeGone = box.checked; });
        return box;
      })(), ` Retirer ${plural(current.gone.length, one, many)} qui ne ${current.gone.length > 1 ? 'sont' : 'est'} plus dans le calendrier (${o.keptLabel})`) : null);
  };
  words.addEventListener('input', compute);
  openModal(o.heading, (close) => {
    const go = button(`Importer les ${many}`, async () => {
      if (!current || (!current.create.length && !current.change.length && !(removeGone && current.gone.length))) { toast('Rien à importer.'); return; }
      go.disabled = true;
      try {
        await o.sync(current, state);
        if (removeGone && current.gone.length) await dispatch(o.removeAction, { ids: current.gone.map((s) => s.id) });
        close();
        toast(`${current.create.length} ${current.create.length > 1 ? `${many} ajoutées` : `${one} ajoutée`}, ${current.change.length} mise${current.change.length > 1 ? 's' : ''} à jour.`);
      } catch (e) { go.disabled = false; toastError(e); }
    }, { 'data-action': 'calendar-pick-import' });
    const pick = choices(calendars.map((c) => [c.id, c.name, c.color]), state.calendar, (id) => { state.calendar = id; compute(); }, 'Calendrier');
    compute();
    return [
      h('div', { class: 'field' }, h('span', null, 'Calendrier'), pick),
      field('Mots du titre (tous doivent y être ; une virgule sépare des choix différents)', words),
      period ? h('div', { class: 'field' }, h('span', null, 'Période'), choices([['period', `${period.name} seulement`], ['all', 'Tout le calendrier']], state.whole ? 'all' : 'period', (v) => { state.whole = v === 'all'; compute(); }, 'Période')) : null,
      o.extra ? o.extra(state) : null,
      result,
      hint(o.hint),
      h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }), go),
    ];
  });
}

// Séances d'une activité (cours, labo…).
export function openFromCalendar(subject, activity, sessions) {
  return openPicker({
    subject, heading: `${activity.label} depuis un calendrier`, existing: sessions, allDay: false,
    what: ['séance', 'séances'], keptLabel: 'sans case cochée', removeAction: 'sessions.removeMany',
    hint: 'Les journées entières sont ignorées, comme ce que tu as masqué dans l\'agenda. Les séances gardent tes cases cochées quand tu importes de nouveau.',
    sync: (current) => dispatch('sessions.sync', {
      create: current.create.map((i) => ({ subject: subject.id, activity: activity.id, title: i.title, date: i.date, start: i.start, end: i.end, uid: keyOf(i) })),
      change: current.change.map(({ id, item }) => ({ id, fields: { date: item.date, start: item.start, end: item.end, title: item.title } })),
    }),
  });
}

// Évaluations (examens, interros) : demande du 05/12.
export function openEvalsFromCalendar(subject, evals) {
  return openPicker({
    subject, heading: 'Évaluations depuis un calendrier', existing: evals, allDay: true,
    what: ['évaluation', 'évaluations'], keptLabel: 'sans résultat', removeAction: 'evals.removeMany',
    kept: (e) => Boolean(e.result),
    extra: (state) => {
      state.kind = 'exam';
      return h('div', { class: 'field' }, h('span', null, 'Type'), choices(EVAL_KINDS, state.kind, (k) => { state.kind = k; }, 'Type'));
    },
    hint: 'Pour ne prendre que les examens, ajoute un mot de leur titre après le code du cours (par exemple « examen »). Ce que tu as masqué dans l\'agenda est ignoré. Chapitres, résultat et note restent quand tu importes de nouveau.',
    sync: (current, state) => dispatch('evals.sync', {
      create: current.create.map((i) => ({ subject: subject.id, kind: state.kind, title: i.title, date: i.date, start: i.allDay ? '' : i.start, chapters: [], result: '', note: i.place || '', uid: keyOf(i) })),
      change: current.change.map(({ id, item }) => ({ id, fields: { date: item.date, start: item.allDay ? '' : item.start, title: item.title } })),
    }),
  });
}
