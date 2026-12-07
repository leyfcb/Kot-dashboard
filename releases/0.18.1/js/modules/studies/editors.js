// Études : fenêtres de saisie (matière, période, séance, chapitre, travail, évaluation, réglages).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { openModal, confirmModal } from '../../ui/modal.js';
import { button, hint, toggle } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { swatches } from '../tasks/ui.js';
import { glyphField } from '../../ui/glyph-field.js';
import { PRIORITIES } from '../tasks/model.js';
import {
  KINDS, TEMPLATES, newActivity, STATES, TARGETS, COLORS, EVAL_KINDS, subjectLabel,
} from './model.js';
import { slots, slotButtons, openSlotsEditor } from './slots.js';

export const group = (label, control) => h('div', { class: 'field' }, h('span', null, label), control);
// Interrupteur qui change d'état lui-même (dans une fenêtre de saisie, rien ne le redessine).
const sw = (label, checked, set) => {
  const el = toggle(label, checked, (v) => { el.setAttribute('aria-checked', String(v)); set(v); });
  return el;
};
const input = (attrs) => h('input', { autocomplete: 'off', ...attrs });
const area = (label, value, rows = 3, max = 2000) => h('textarea', { rows: String(rows), maxlength: String(max), 'aria-label': label, placeholder: label, value: value || '' });

// Fenêtre de saisie générique : construit les champs, enregistre, affiche l'erreur sans fermer.
function form(title, build, save, { remove } = {}) {
  openModal(title, (close) => {
    const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
    const fields = build();
    const ok = button('Enregistrer', async () => {
      ok.disabled = true;
      try {
        await save();
        close();
      } catch (e) {
        ok.disabled = false;
        problem.hidden = false;
        problem.textContent = `Non enregistré : ${e.message}`;
      }
    });
    return [...fields, problem, h('div', { class: 'actions end' },
      remove ? button('Supprimer', () => { close(); remove(); }, { kind: 'danger' }) : null,
      button('Fermer', close, { kind: 'secondary' }), ok)];
  });
}

export async function removeRecord(store, record, label) {
  const sure = await confirmModal({ title: 'Supprimer ?', message: `${label} ira dans la corbeille des études (restaurable).`, confirmLabel: 'Supprimer', danger: true });
  if (!sure) return false;
  try {
    await dispatch(`${store}.trash`, { id: record.id });
    toast('Supprimé.', { actionLabel: 'Annuler', onAction: () => dispatch(`${store}.restore`, { id: record.id }).catch(toastError) });
    return true;
  } catch (e) { toastError(e); return false; }
}

// ----- Matière -----
let colorTurn = new Date().getSeconds() % COLORS.length;

export function openSubjectEditor(subject, { period = '', periods = [] } = {}) {
  const isNew = !subject;
  if (isNew) colorTurn = (colorTurn + 1) % COLORS.length;
  const value = {
    name: '', code: '', teacher: '', credits: null, color: COLORS[colorTurn], description: '', goals: '', period,
    activities: isNew ? TEMPLATES.filter((t) => ['cm', 'synth', 'works', 'evals'].includes(t.key)).map(newActivity) : [],
    ...(subject || {}),
  };
  value.activities = value.activities.map((a) => ({ ...a, steps: a.steps.map((s) => ({ ...s })) }));
  const name = input({ type: 'text', maxlength: '80', value: value.name, 'aria-label': 'Nom du cours', placeholder: 'Nom du cours' });
  const code = input({ type: 'text', maxlength: '20', value: value.code, 'aria-label': 'Code', placeholder: 'LBIO1234' });
  const teacher = input({ type: 'text', maxlength: '80', value: value.teacher, 'aria-label': 'Enseignant', placeholder: 'Facultatif' });
  const credits = input({ type: 'number', min: '0', max: '60', value: value.credits === null ? '' : String(value.credits), 'aria-label': 'Crédits', inputmode: 'numeric' });
  const description = area('Description et informations', value.description);
  const goals = area('Objectifs personnels', value.goals, 2, 1000);
  const periodPick = periods.length ? h('select', { 'aria-label': 'Période' }, h('option', { value: '' }, 'Sans période'), periods.map((p) => h('option', { value: p.id }, p.name))) : null;
  if (periodPick) periodPick.value = value.period || '';

  const box = h('div', { class: 'flow activities-edit' });
  const paint = () => fill(box,
    h('p', { class: 'small' }, 'Choisis seulement ce que ce cours demande. Tu pourras changer en cours de route.'),
    h('div', { class: 'chips' }, TEMPLATES.map((t) => {
      const on = value.activities.some((a) => a.label === t.label && a.kind === t.kind);
      return h('button', {
        type: 'button', class: 'choice', 'aria-pressed': String(on),
        onClick: () => {
          if (on) value.activities = value.activities.filter((a) => !(a.label === t.label && a.kind === t.kind));
          else value.activities.push(newActivity(t));
          paint();
        },
      }, t.label);
    })),
    h('ul', { class: 'entries' }, value.activities.map((a, i) => h('li', { class: 'activity-edit' },
      h('div', { class: 'flow' },
        (() => {
          const label = input({ type: 'text', maxlength: '40', value: a.label, 'aria-label': `Nom de l'activité ${i + 1}` });
          label.addEventListener('input', () => { a.label = label.value; });
          return h('div', { class: 'row' }, label, h('small', null, KINDS[a.kind]));
        })(),
        a.kind === 'sessions' ? stepsEditor(a, i) : null,
        a.kind === 'chapters' ? group('Un chapitre est à jour quand il est…', choices(TARGETS, a.target, (t) => { a.target = t; }, 'Objectif')) : null),
      button('', () => { value.activities.splice(i, 1); paint(); }, { kind: 'secondary', symbol: 'close', 'aria-label': `Retirer ${a.label}` })))),
    customAdder(),
  );
  function stepsEditor(a, i) {
    const list = h('div', { class: 'chips' });
    const draw = () => fill(list, a.steps.map((s, j) => {
      const field2 = input({ type: 'text', maxlength: '40', value: s.label, 'aria-label': `Étape ${j + 1} de ${a.label}`, class: 'step-input' });
      field2.addEventListener('input', () => { s.label = field2.value; });
      return h('span', { class: 'step-edit' }, field2,
        button('', () => { a.steps.splice(j, 1); draw(); }, { kind: 'secondary', symbol: 'close', 'aria-label': `Retirer l'étape ${j + 1} de ${a.label}` }));
    }), button('Étape', () => { a.steps.push({ id: '', label: 'Nouvelle étape' }); draw(); }, { kind: 'secondary', symbol: 'plus', 'aria-label': `Ajouter une étape à ${a.label}` }));
    draw();
    const grace = input({ type: 'number', min: '0', max: '60', value: String(a.grace === undefined ? 7 : a.grace), 'aria-label': `Délai de ${a.label}`, inputmode: 'numeric', class: 'grace-input' });
    grace.addEventListener('input', () => { a.grace = grace.value === '' ? '' : Number(grace.value); });
    return h('div', { class: 'flow' },
      group(`Étapes nécessaires pour qu'une séance soit à jour (activité ${i + 1})`, list),
      h('label', { class: 'grace-line' }, 'Jours pour tout terminer après la séance, avant « en retard » :', grace));
  }
  function customAdder() {
    let kind = 'sessions';
    const label = input({ type: 'text', maxlength: '40', 'aria-label': 'Nom de la nouvelle activité', placeholder: 'Par exemple : Tutorat' });
    return group('Autre activité', h('div', { class: 'flow' },
      choices(Object.keys(KINDS).map((k) => [k, KINDS[k]]), kind, (k) => { kind = k; }, 'Comportement'),
      h('div', { class: 'row' }, label, button('Ajouter', () => {
        if (!label.value.trim()) return;
        value.activities.push(newActivity({ kind, label: label.value.trim(), steps: kind === 'sessions' ? [{ id: 's1', label: 'Fait' }] : [] }));
        paint();
      }, { kind: 'secondary', symbol: 'plus' }))));
  }
  paint();

  form(isNew ? 'Nouvelle matière' : 'Modifier la matière', () => [
    name,
    h('div', { class: 'fields' }, field('Code (facultatif)', code), field('Crédits (facultatif)', credits)),
    field('Enseignant (facultatif)', teacher),
    periodPick ? field('Période', periodPick) : null,
    group('Couleur', swatches(COLORS, value.color, (c) => { value.color = c; }, 'Couleur')),
    glyphField(value.icon || null, (g) => { value.icon = g; }, { title: 'Icône de la matière' }),
    group('Activités de ce cours', box),
    description, goals,
    isNew ? null : group('Archiver', sw('Matière archivée (gardée, masquée de la vue générale)', value.archived === true, (v) => { value.archived = v; })),
  ], async () => {
    const fields = {
      name: name.value, code: code.value, teacher: teacher.value, credits: credits.value === '' ? null : Number(credits.value),
      color: value.color, icon: value.icon || null, description: description.value, goals: goals.value, activities: value.activities,
      period: periodPick ? periodPick.value : value.period, archived: value.archived === true,
    };
    if (isNew) {
      const made = await dispatch('subjects.add', fields);
      toast(`Matière « ${made.name} » créée.`);
      window.location.hash = `#/etudes/${made.id}`;
    } else await dispatch('subjects.update', { id: subject.id, fields });
  }, { remove: isNew ? null : async () => { if (await removeRecord('subjects', subject, `La matière « ${subjectLabel(subject)} »`)) window.location.hash = '#/etudes'; } });
  if (isNew) name.focus();
}

// ----- Périodes -----
export function openPeriodEditor(period) {
  const isNew = !period;
  const name = input({ type: 'text', maxlength: '60', value: period ? period.name : '', 'aria-label': 'Nom de la période', placeholder: 'Quadrimestre 1' });
  const from = input({ type: 'date', value: period ? period.from : '', 'aria-label': 'Début' });
  const to = input({ type: 'date', value: period ? period.to : '', 'aria-label': 'Fin' });
  form(isNew ? 'Nouvelle période' : 'Modifier la période', () => [
    name, h('div', { class: 'fields' }, field('Début', from), field('Fin', to)),
    hint('Une nouvelle période commence vide ; les matières des périodes précédentes restent consultables (historique).'),
  ], async () => {
    const fields = { name: name.value, from: from.value, to: to.value };
    if (isNew) {
      const made = await dispatch('periods.add', fields);
      await dispatch('studies.set', { period: made.id });
    } else await dispatch('periods.update', { id: period.id, fields });
  }, { remove: isNew ? null : () => removeRecord('periods', period, `La période « ${period.name} »`) });
  if (isNew) name.focus();
}

export function openStudySettings(data) {
  const s = data.settings;
  const watch = input({ type: 'number', min: '1', max: '60', value: String(s.watch), 'aria-label': 'Délai pour les travaux et interrogations', inputmode: 'numeric' });
  const exam = input({ type: 'number', min: '1', max: '90', value: String(s.examWatch), 'aria-label': 'Délai pour les examens', inputmode: 'numeric' });
  openModal('Réglages des études', (close) => [
    h('h3', null, 'Périodes'),
    data.periods.length ? h('ul', { class: 'entries' }, data.periods.map((p) => h('li', null,
      h('div', null, h('strong', null, p.name), h('small', null, [p.from, p.to].filter(Boolean).join(' → ') || 'Sans dates')),
      data.period && data.period.id === p.id ? h('span', { class: 'choice static' }, 'Affichée')
        : button('Afficher', () => { dispatch('studies.set', { period: p.id }).then(close).catch(toastError); }, { kind: 'secondary' }),
      button('Modifier', () => { close(); openPeriodEditor(p); }, { kind: 'secondary' })))) : h('p', null, 'Aucune période : toutes les matières sont affichées ensemble.'),
    button('Nouvelle période', () => { close(); openPeriodEditor(null); }, { kind: 'secondary', symbol: 'plus' }),
    h('h3', null, '« À surveiller »'),
    h('div', { class: 'fields' }, field('Travaux, interrogations, chapitres : jours avant', watch), field('Examens : jours avant', exam)),
    hint('Par défaut : 7 jours pour tout. Un examen apparaît donc une semaine avant.'),
    h('h3', null, 'Créneaux'),
    button('Créneaux des séances de cours', () => { close(); openSlotsEditor('courses'); }, { kind: 'secondary', 'data-action': 'course-slots' }),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }),
      button('Enregistrer', () => dispatch('studies.set', { watch: Number(watch.value), examWatch: Number(exam.value) }).then(close).catch(toastError))),
  ]);
}

// ----- Séance -----
export function openSessionEditor(subject, session, defaults = {}) {
  const isNew = !session;
  const activities = subject.activities.filter((a) => a.kind === 'sessions');
  const value = { activity: (activities[0] || {}).id, title: '', date: dayKey(), start: '', end: '', note: '', absent: false, checks: {}, ...(session || defaults) };
  const title = input({ type: 'text', maxlength: '120', value: value.title, 'aria-label': 'Titre de la séance', placeholder: 'Titre (facultatif)' });
  const date = input({ type: 'date', value: value.date, 'aria-label': 'Date' });
  const start = input({ type: 'time', value: value.start, 'aria-label': 'Début', step: '300' });
  const end = input({ type: 'time', value: value.end, 'aria-label': 'Fin', step: '300' });
  const note = area('Note', value.note, 2, 1000);
  form(isNew ? 'Nouvelle séance' : 'Séance', () => [
    activities.length > 1 ? group('Activité', choices(activities.map((a) => [a.id, a.label]), value.activity, (id) => { value.activity = id; }, 'Activité')) : null,
    title,
    h('div', { class: 'fields' }, field('Date', date), field('Début', start), field('Fin', end)),
    group('Créneau', slotButtons(slots().courses, start, end)),
    isNew ? null : group('Absence', sw('Pas assisté (à rattraper)', value.absent === true, (v) => { value.absent = v; })),
    note,
    session && session.uid ? hint('Séance venue d\'un calendrier importé : un nouvel import peut mettre à jour sa date et ses heures, jamais tes cases cochées.') : null,
  ], async () => {
    const fields = { subject: subject.id, activity: value.activity, title: title.value, date: date.value, start: start.value, end: end.value, note: note.value, absent: value.absent, checks: value.checks, uid: value.uid || '' };
    if (isNew) await dispatch('sessions.add', fields);
    else await dispatch('sessions.update', { id: session.id, fields });
  }, { remove: isNew ? null : () => removeRecord('sessions', session, 'La séance') });
}

// ----- Table des matières rapide -----
// Une ligne par chapitre ; une ligne qui commence par « - » est une sous-partie du chapitre au-dessus ;
// un nombre seul (par exemple 8) crée « Chapitre 1 » à « Chapitre 8 ».
export function readContents(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim());
  if (lines.length === 1 && /^\s*\d{1,2}\s*$/.test(lines[0])) {
    const n = Number(lines[0]);
    if (n < 1 || n > 60) throw new Error('Entre 1 et 60 chapitres.');
    return Array.from({ length: n }, (_, i) => ({ title: `Chapitre ${i + 1}`, sub: false }));
  }
  if (lines.length > 150) throw new Error('150 lignes au plus.');
  const items = lines.map((l) => {
    const sub = /^\s*[-–•*]\s*/.test(l) || /^\s{2,}/.test(l);
    return { title: l.replace(/^\s*[-–•*]?\s*/, '').slice(0, 120), sub };
  }).filter((i) => i.title);
  if (!items.length) throw new Error('Écris au moins un chapitre.');
  if (items[0].sub && !items.some((i) => !i.sub)) items.forEach((i) => { i.sub = false; });
  return items;
}

export function openQuickContents(subject, chapters) {
  const text = area('Table des matières', '', 10, 6000);
  text.setAttribute('aria-label', 'Table des matières');
  text.setAttribute('placeholder', 'Un chapitre par ligne, par exemple :\nIntroduction\nLes roches\n- Roches magmatiques\n- Roches sédimentaires\n\nou simplement un nombre : 8');
  form('Table des matières rapide', () => [
    hint('Une ligne par chapitre. Commence une ligne par « - » pour une sous-partie. Un nombre seul (par exemple 8) crée Chapitre 1 à Chapitre 8. Tu pourras renommer ensuite.'),
    text,
  ], async () => {
    const items = readContents(text.value);
    const done = await dispatch('chapters.addMany', { subject: subject.id, items, start: chapters.length });
    toast(`${done.made.length} chapitre${done.made.length > 1 ? 's' : ''} ajouté${done.made.length > 1 ? 's' : ''}.`);
  });
  text.focus();
}

// ----- Chapitre -----
export function openChapterEditor(subject, chapter, chapters, defaults = {}) {
  const isNew = !chapter;
  const value = { title: '', parent: '', state: 'todo', due: '', note: '', ...(chapter || defaults) };
  const title = input({ type: 'text', maxlength: '120', value: value.title, 'aria-label': 'Titre du chapitre', placeholder: 'Titre' });
  const due = input({ type: 'date', value: value.due, 'aria-label': 'Date limite' });
  const note = area('Note', value.note, 2, 1000);
  const parents = chapters.filter((c) => !c.parent && (!chapter || c.id !== chapter.id));
  const parent = h('select', { 'aria-label': 'Dans le chapitre' }, h('option', { value: '' }, '— Chapitre principal —'), parents.map((c) => h('option', { value: c.id }, c.title)));
  parent.value = value.parent || '';
  form(isNew ? (value.parent ? 'Nouvelle sous-partie' : 'Nouveau chapitre') : 'Chapitre', () => [
    title,
    parents.length ? field('Place', parent) : null,
    group('État', choices(STATES, value.state, (s) => { value.state = s; }, 'État')),
    field('Date limite (facultatif)', due),
    note,
  ], async () => {
    const fields = { subject: subject.id, title: title.value, parent: parent.value, state: value.state, due: due.value, note: note.value, order: chapter ? chapter.order : chapters.length };
    if (isNew) await dispatch('chapters.add', fields);
    else await dispatch('chapters.update', { id: chapter.id, fields });
  }, { remove: isNew ? null : () => removeRecord('chapters', chapter, `Le chapitre « ${chapter.title} »`) });
  if (isNew) title.focus();
}

// ----- Travail -----
export function openWorkEditor(subject, work) {
  const isNew = !work;
  const value = { title: '', description: '', due: '', priority: 2, steps: [], submitted: false, ...(work || {}) };
  value.steps = value.steps.map((s) => ({ ...s }));
  const title = input({ type: 'text', maxlength: '120', value: value.title, 'aria-label': 'Titre du travail', placeholder: 'Titre' });
  const due = input({ type: 'date', value: value.due, 'aria-label': 'Date limite' });
  const description = area('Description', value.description);
  const list = h('ul', { class: 'sub-edit' });
  const paint = () => fill(list, value.steps.map((s, i) => {
    const text = input({ type: 'text', maxlength: '120', value: s.text, 'aria-label': `Étape ${i + 1}` });
    text.addEventListener('input', () => { s.text = text.value; });
    return h('li', null, text, button('', () => { value.steps.splice(i, 1); paint(); }, { kind: 'secondary', symbol: 'close', 'aria-label': `Retirer l'étape ${i + 1}` }));
  }));
  paint();
  const preset = () => {
    ['Recherche et lecture', 'Plan', 'Rédaction', 'Relecture', 'Dépôt'].forEach((t) => value.steps.push({ id: '', text: t, done: false }));
    paint();
  };
  form(isNew ? 'Nouveau travail' : 'Travail', () => [
    title,
    h('div', { class: 'fields' }, field('À rendre le', due)),
    group('Priorité', choices(PRIORITIES.map(([id, l]) => [String(id), l]), String(value.priority), (p) => { value.priority = Number(p); }, 'Priorité')),
    group('Étapes', h('div', { class: 'flow' }, list, h('div', { class: 'actions' },
      button('Ajouter une étape', () => { value.steps.push({ id: '', text: '', done: false }); paint(); const all = list.querySelectorAll('input'); if (all.length) all[all.length - 1].focus(); }, { kind: 'secondary', symbol: 'plus' }),
      value.steps.length ? null : button('Étapes types d\'un rapport', preset, { kind: 'secondary' })))),
    description,
  ], async () => {
    const fields = { subject: subject.id, title: title.value, due: due.value, priority: value.priority, steps: value.steps, description: description.value, submitted: value.submitted };
    if (isNew) await dispatch('works.add', fields);
    else await dispatch('works.update', { id: work.id, fields });
  }, { remove: isNew ? null : () => removeRecord('works', work, `Le travail « ${work.title} »`) });
  if (isNew) title.focus();
}

// ----- Évaluation -----
export function openEvalEditor(subject, evaluation, chapters) {
  const isNew = !evaluation;
  const value = { kind: 'interro', title: '', date: '', start: '', chapters: [], result: '', note: '', ...(evaluation || {}) };
  const chosen = new Set(value.chapters);
  const title = input({ type: 'text', maxlength: '120', value: value.title, 'aria-label': 'Titre', placeholder: 'Titre (facultatif)' });
  const date = input({ type: 'date', value: value.date, 'aria-label': 'Date' });
  const start = input({ type: 'time', value: value.start, 'aria-label': 'Heure', step: '300' });
  const result = input({ type: 'text', maxlength: '30', value: value.result, 'aria-label': 'Résultat', placeholder: '14/20' });
  const note = area('Note', value.note, 2, 1000);
  const pick = h('div', { class: 'chips' });
  const paint = () => fill(pick, chapters.map((c) => h('button', {
    type: 'button', class: 'choice', 'aria-pressed': String(chosen.has(c.id)),
    onClick: () => { if (chosen.has(c.id)) chosen.delete(c.id); else chosen.add(c.id); paint(); },
  }, c.title)));
  paint();
  form(isNew ? 'Nouvelle évaluation' : 'Évaluation', () => [
    group('Type', choices(EVAL_KINDS, value.kind, (k) => { value.kind = k; }, 'Type')),
    title,
    h('div', { class: 'fields' }, field('Date', date), field('Heure (facultatif)', start)),
    chapters.length ? group('Chapitres concernés', pick) : hint('Ajoute des chapitres à la matière pour les relier à cette évaluation.'),
    field('Résultat (après)', result),
    note,
  ], async () => {
    const fields = { subject: subject.id, kind: value.kind, title: title.value, date: date.value, start: start.value, chapters: Array.from(chosen), result: result.value, note: note.value };
    if (isNew) await dispatch('evals.add', fields);
    else await dispatch('evals.update', { id: evaluation.id, fields });
  }, { remove: isNew ? null : () => removeRecord('evals', evaluation, 'L\'évaluation') });
}


// Briques réutilisées par le Blocus.
export { form, input, area, sw };
