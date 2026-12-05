// Blocus : fenêtres de saisie (blocus, session d'étude).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { confirmModal } from '../../ui/modal.js';
import { hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { form, input, area, sw, group } from '../studies/editors.js';
import { leaves } from '../studies/model.js';
import { addDays } from '../agenda/model.js';
import { slots, slotButtons } from '../studies/slots.js';

export async function removeWithUndo(store, record, what) {
  const sure = await confirmModal({ title: 'Supprimer ?', message: `${what} sera supprimé (annulable juste après).`, confirmLabel: 'Supprimer', danger: true });
  if (!sure) return false;
  try {
    await dispatch(`${store}.trash`, { id: record.id });
    toast('Supprimé.', { actionLabel: 'Annuler', onAction: () => dispatch(`${store}.restore`, { id: record.id }).catch(toastError) });
    return true;
  } catch (e) { toastError(e); return false; }
}

export function openBlocusEditor(blocus, { period = '' } = {}) {
  const isNew = !blocus;
  const today = dayKey();
  const value = { name: '', from: today, to: addDays(today, 27), note: '', period, ...(blocus || {}) };
  const name = input({ type: 'text', maxlength: '60', value: value.name, 'aria-label': 'Nom du blocus', placeholder: 'Nom (par exemple : Blocus de janvier)' });
  const from = input({ type: 'date', value: value.from, 'aria-label': 'Début' });
  const to = input({ type: 'date', value: value.to, 'aria-label': 'Fin' });
  const note = area('Note', value.note, 2, 1000);
  form(isNew ? 'Nouveau blocus' : 'Blocus', () => [
    name,
    h('div', { class: 'fields' }, field('Début', from), field('Fin (dernier examen)', to)),
    hint('Les examens saisis dans Études entre ces deux dates apparaissent sur la frise.'),
    note,
  ], async () => {
    const fields = { name: name.value, from: from.value, to: to.value, note: note.value, period: value.period, closed: value.closed === true, closedAt: value.closedAt, summary: value.summary };
    if (isNew) {
      const made = await dispatch('blocus.add', fields);
      if (made && made.id) window.location.hash = `#/blocus/${made.id}`;
    } else await dispatch('blocus.update', { id: blocus.id, fields });
  }, { remove: isNew ? null : () => removeWithUndo('blocus', blocus, `Le blocus « ${blocus.name} »`).then((ok) => { if (ok) window.location.hash = '#/blocus'; }) });
  if (isNew) name.focus();
}

// Plusieurs chapitres à cocher (un toucher chacun) ; « ✓ » = déjà fini dans une autre session du blocus.
function chapterPicker(list, selected, elsewhere) {
  const box = h('div', { class: 'chips', role: 'group', 'aria-label': 'Chapitres visés' });
  const paint = () => fill(box, list.length ? list.map((c) => h('button', {
    type: 'button', class: 'choice', 'aria-pressed': String(selected.has(c.id)),
    onClick: () => { if (selected.has(c.id)) selected.delete(c.id); else selected.add(c.id); paint(); },
  }, elsewhere.has(c.id) ? `✓ ${c.title}` : c.title)) : h('small', null, 'Aucun chapitre pour cette matière : Études > la matière > « Table des matières rapide ».'));
  paint();
  return box;
}

// blocks : toutes les sessions du blocus (pour savoir ce qui est déjà fini ailleurs).
export function openBlockEditor(blocus, subjects, chapters, block, defaults = {}, blocks = []) {
  const isNew = !block;
  const presets = slots().blocus;
  if (!subjects.length) {
    toast('Ajoute d\'abord une matière dans Études.', { kind: 'ko' });
    return;
  }
  const value = { subject: (subjects[0] || {}).id, date: blocus.from, start: presets[0].start, end: presets[0].end, chapters: [], finished: [], note: '', done: false, ...(block || defaults) };
  const selected = new Set(value.chapters);
  const date = input({ type: 'date', value: value.date, min: blocus.from, max: blocus.to, 'aria-label': 'Jour' });
  const start = input({ type: 'time', value: value.start, 'aria-label': 'Début', step: '300' });
  const end = input({ type: 'time', value: value.end, 'aria-label': 'Fin', step: '300' });
  const note = area('Note (ce que tu veux faire)', value.note, 2, 500);
  const chapterBox = h('div');
  const showChapters = () => {
    const mine = leaves(chapters.filter((c) => c.subject === value.subject));
    [...selected].forEach((id) => { if (!mine.some((c) => c.id === id)) selected.delete(id); });
    const elsewhere = new Set([].concat(...blocks.filter((b) => b.kind !== 'pause' && (!block || b.id !== block.id)).map((b) => b.finished || [])));
    fill(chapterBox, group('Chapitres à étudier dans cette session (facultatif)', chapterPicker(mine, selected, elsewhere)),
      hint('Un chapitre peut être choisi dans plusieurs sessions : tu le coches « fini » dans celle où tu le termines.'));
  };
  showChapters();
  form(isNew ? 'Nouvelle session d\'étude' : 'Session d\'étude', () => [
    group('Matière', choices(subjects.map((s) => [s.id, s.code || s.name, s.color]), value.subject, (id) => { value.subject = id; showChapters(); }, 'Matière')),
    field('Jour', date),
    group('Créneau', slotButtons(presets, start, end)),
    h('div', { class: 'fields' }, field('Début', start), field('Fin', end)),
    chapterBox,
    note,
    isNew ? null : group('Fait', sw('Session faite', value.done === true, (v) => { value.done = v; })),
  ], async () => {
    if (date.value && (date.value < blocus.from || date.value > blocus.to)) throw new Error('Ce jour est en dehors du blocus.');
    const chosen = [...selected];
    const fields = { blocus: blocus.id, kind: 'study', subject: value.subject, date: date.value, start: start.value, end: end.value, chapters: chosen, finished: (value.finished || []).filter((id) => chosen.includes(id)), note: note.value, done: value.done === true };
    if (isNew) await dispatch('studyblocks.add', fields);
    else await dispatch('studyblocks.update', { id: block.id, fields });
  }, { remove: isNew ? null : () => removeWithUndo('studyblocks', block, 'La session d\'étude') });
}

// Pause : début et fin modifiables, ou suppression.
export function openPauseEditor(blocus, pause) {
  const start = input({ type: 'time', value: pause.start, 'aria-label': 'Début', step: '300' });
  const end = input({ type: 'time', value: pause.end, 'aria-label': 'Fin', step: '300' });
  form(pause.label || 'Pause', () => [h('div', { class: 'fields' }, field('Début', start), field('Fin', end))], async () => {
    await dispatch('studyblocks.update', { id: pause.id, fields: { ...pause, start: start.value, end: end.value } });
  }, { remove: () => removeWithUndo('studyblocks', pause, 'La pause') });
}
