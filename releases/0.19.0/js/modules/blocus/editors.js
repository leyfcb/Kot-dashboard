// Blocus : fenêtres de saisie (blocus, session d'étude, pause, cases, jour spécial).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { confirmModal } from '../../ui/modal.js';
import { hint, button } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { form, input, area, sw, group } from '../studies/editors.js';
import { leaves } from '../studies/model.js';
import { addDays } from '../agenda/model.js';
import { getSetting } from '../../data/settings.js';
import { slotButtons, cleanSlots } from '../studies/slots.js';
import {
  dayGrid, gridOf, DEFAULT_GRID, CASE_KINDS, MAX_CASES, SPECIAL_KINDS, specialOf, presetFor, cleanGrid,
  TOPICS, PARTS, partOf, isReview, chapterStatus, freeStudyCase,
} from './grid.js';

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
    hint(isNew ? 'Les examens saisis dans Études entre ces deux dates apparaissent sur le calendrier. Chaque jour reçoit ses pauses ; tu peux changer les cases ensuite.'
      : 'Les examens saisis dans Études entre ces deux dates apparaissent sur le calendrier.'),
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

// Plusieurs chapitres à cocher (un toucher chacun) ; « ✓ » = déjà étudié dans une autre session du blocus.
function chapterPicker(list, selected, studied, onChange) {
  const box = h('div', { class: 'chips', role: 'group', 'aria-label': 'Chapitres visés' });
  const paint = () => fill(box, list.length ? list.map((c) => h('button', {
    type: 'button', class: 'choice', 'aria-pressed': String(selected.has(c.id)),
    onClick: () => { if (selected.has(c.id)) selected.delete(c.id); else selected.add(c.id); paint(); onChange(); },
  }, studied.has(c.id) ? `✓ ${c.title}` : c.title)) : h('small', null, 'Aucun chapitre pour cette matière : Études > la matière > « Table des matières rapide ».'));
  paint();
  return box;
}

// Pour chaque chapitre choisi : l'étudier ou le relire, et quelle part (demande du 18/12).
function goalRows(list, selected, goals) {
  const box = h('div', { class: 'bl-goals' });
  const paint = () => fill(box, list.filter((c) => selected.has(c.id)).map((c) => {
    const g = goals.get(c.id);
    return h('div', { class: 'bl-goal', 'data-goal': c.id },
      h('strong', null, c.title),
      choices([['study', 'Étudier'], ['review', 'Relire']], g.review ? 'review' : 'study', (v) => { g.review = v === 'review'; }, `${c.title} : étudier ou relire`),
      choices(PARTS.map(([k, t]) => [k, t]), g.part, (v) => { g.part = v; }, `${c.title} : part visée`));
  }));
  paint();
  return { box, paint };
}

// blocks : toutes les sessions du blocus (pour savoir ce qui est déjà étudié ailleurs).
export function openBlockEditor(blocus, subjects, chapters, block, defaults = {}, blocks = []) {
  const isNew = !block;
  if (!subjects.length) {
    toast('Ajoute d\'abord une matière dans Études.', { kind: 'ko' });
    return;
  }
  const startDay = (block || defaults).date || blocus.from;
  const first = freeStudyCase(dayGrid(blocus, startDay), blocks.filter((b) => b.date === startDay)) || dayGrid(blocus, startDay).find((c) => c.kind === 'study') || DEFAULT_GRID[0];
  const value = {
    subject: (subjects[0] || {}).id, date: startDay, start: first.start, end: first.end, topic: '', chapters: [], finished: [], parts: {}, review: [], note: '', done: false, ...(block || defaults),
  };
  const selected = new Set(value.chapters);
  const goals = new Map(value.chapters.map((id) => [id, { part: partOf(value, id), review: isReview(value, id) }]));
  const date = input({ type: 'date', value: value.date, min: blocus.from, max: blocus.to, 'aria-label': 'Jour' });
  const start = input({ type: 'time', value: value.start, 'aria-label': 'Début', step: '300' });
  const end = input({ type: 'time', value: value.end, 'aria-label': 'Fin', step: '300' });
  const note = area('Note (ce que tu veux faire)', value.note, 2, 500);
  const slotBox = h('div');
  const showSlots = () => fill(slotBox, slotButtons(dayGrid(blocus, date.value || value.date).filter((c) => c.kind === 'study'), start, end));
  date.addEventListener('change', showSlots);
  showSlots();
  const others = blocks.filter((b) => b.kind !== 'pause' && (!block || b.id !== block.id));
  const status = chapterStatus(others);
  const studied = new Set([...status].filter(([, s]) => s.studied).map(([id]) => id));
  const chapterBox = h('div');
  const showChapters = () => {
    const mine = leaves(chapters.filter((c) => c.subject === value.subject));
    [...selected].forEach((id) => { if (!mine.some((c) => c.id === id)) selected.delete(id); });
    mine.forEach((c) => { if (!goals.has(c.id)) goals.set(c.id, { part: 'all', review: studied.has(c.id) }); });
    const rows = goalRows(mine, selected, goals);
    fill(chapterBox, group('Chapitres de cette session', chapterPicker(mine, selected, studied, rows.paint)),
      rows.box,
      hint('Pour chaque chapitre : l\'étudier (première fois) ou le relire (avant l\'examen), en entier ou en partie. Tu le coches « fait » dans la session.'));
  };
  showChapters();
  form(isNew ? 'Nouvelle session d\'étude' : 'Session d\'étude', () => [
    group('Matière', choices(subjects.map((s) => [s.id, s.code || s.name, s.color]), value.subject, (id) => { value.subject = id; showChapters(); }, 'Matière')),
    group('Type de session', choices(TOPICS, value.topic, (id) => { value.topic = id; }, 'Type de session')),
    field('Jour', date),
    group('Case', slotBox),
    h('div', { class: 'fields' }, field('Début', start), field('Fin', end)),
    chapterBox,
    note,
    isNew ? null : group('Fait', sw('Session faite', value.done === true, (v) => { value.done = v; })),
  ], async () => {
    if (date.value && (date.value < blocus.from || date.value > blocus.to)) throw new Error('Ce jour est en dehors du blocus.');
    const chosen = leaves(chapters.filter((c) => c.subject === value.subject)).map((c) => c.id).filter((id) => selected.has(id));
    const parts = {};
    chosen.forEach((id) => { const g = goals.get(id); if (g && g.part !== 'all') parts[id] = g.part; });
    const fields = {
      blocus: blocus.id, kind: 'study', subject: value.subject, topic: value.topic, date: date.value, start: start.value, end: end.value,
      chapters: chosen, parts, review: chosen.filter((id) => (goals.get(id) || {}).review), finished: (value.finished || []).filter((id) => chosen.includes(id)),
      note: note.value, done: value.done === true,
    };
    if (isNew) await dispatch('studyblocks.add', fields);
    else await dispatch('studyblocks.update', { id: block.id, fields });
  }, { remove: isNew ? null : () => removeWithUndo('studyblocks', block, 'La session d\'étude') });
}

// Pause : début et fin modifiables, ou suppression.
export function openPauseEditor(blocus, pause) {
  const start = input({ type: 'time', value: pause.start, 'aria-label': 'Début', step: '300' });
  const end = input({ type: 'time', value: pause.end, 'aria-label': 'Fin', step: '300' });
  const label = input({ type: 'text', maxlength: '30', value: pause.label || 'Pause', 'aria-label': 'Nom de la pause' });
  form(pause.label || 'Pause', () => [field('Nom', label), h('div', { class: 'fields' }, field('Début', start), field('Fin', end))], async () => {
    await dispatch('studyblocks.update', { id: pause.id, fields: { ...pause, label: label.value, start: start.value, end: end.value } });
  }, { remove: () => removeWithUndo('studyblocks', pause, 'La pause') });
}

// Liste de cases modifiable (cases du blocus ou d'un jour spécial). rows : [{ start, end, kind, label, from? }].
function caseRows(rows) {
  const list = h('div', { class: 'slot-rows bl-case-rows' });
  const time = (value, label) => h('input', { type: 'time', step: '300', value, 'aria-label': label });
  const paint = () => fill(list, rows.length ? rows.map((r, i) => {
    const start = time(r.start, `Début de la case ${i + 1}`);
    const end = time(r.end, `Fin de la case ${i + 1}`);
    const label = h('input', { type: 'text', maxlength: '20', value: r.label, placeholder: 'Nom (facultatif)', 'aria-label': `Nom de la case ${i + 1}` });
    start.addEventListener('change', () => { r.start = start.value; });
    end.addEventListener('change', () => { r.end = end.value; });
    label.addEventListener('input', () => { r.label = label.value; });
    return h('div', { class: 'slot-row', 'data-case-row': String(i) }, start, h('span', null, '–'), end,
      choices(CASE_KINDS, r.kind, (v) => { r.kind = v; }, `Case ${i + 1} : étude ou pause`),
      label,
      button('', () => { rows.splice(i, 1); paint(); }, { kind: 'secondary', symbol: 'close', 'aria-label': `Retirer la case ${i + 1}` }));
  }) : h('p', { class: 'hint' }, 'Aucune case : rien ne se place ce jour-là.'));
  const addRow = button('Ajouter une case', () => {
    if (rows.length >= MAX_CASES) { toast(`${MAX_CASES} cases au plus.`, { kind: 'ko' }); return; }
    const last = rows[rows.length - 1];
    const s = last ? last.end : '08:30';
    const e = last ? `${String(Math.min(23, Number(last.end.slice(0, 2)) + 2)).padStart(2, '0')}${last.end.slice(2)}` : '10:30';
    rows.push({ start: s, end: e > s ? e : '23:59', kind: 'study', label: '' });
    paint();
  }, { kind: 'secondary', symbol: 'plus', 'data-action': 'add-case' });
  paint();
  return { list, addRow, paint };
}

// Cases du blocus : les sessions et pauses des cases modifiées suivent leurs nouvelles heures.
export function openGridEditor(blocus) {
  const rows = gridOf(blocus).map((c) => ({ ...c, from: { start: c.start, end: c.end, kind: c.kind } }));
  const ui = caseRows(rows);
  let asDefault = false;
  form('Cases du blocus', () => [
    hint('Chaque jour du calendrier a ces cases. Glisse une session ou une pause dans une case : elle prend ses heures. Les cases de pause reçoivent une pause là où rien n\'est placé.'),
    ui.list,
    h('div', { class: 'actions' }, ui.addRow,
      button('Valeurs de départ', () => { rows.splice(0, rows.length, ...DEFAULT_GRID.map((c) => ({ ...c }))); ui.paint(); }, { kind: 'secondary' })),
    group('Prochains blocus', sw('Utiliser ces cases pour les prochains blocus', false, (v) => { asDefault = v; })),
    hint('Les jours spéciaux (repos, examen…) gardent leurs propres cases.'),
  ], async () => {
    const grid = cleanGrid(rows);
    const changes = rows.filter((r) => r.from).map((r) => ({ from: { start: r.from.start, end: r.from.end }, to: { start: r.start, end: r.end } }));
    const kept = new Set(rows.filter((r) => r.from).map((r) => `${r.from.start}-${r.from.end}`));
    const removed = gridOf(blocus).filter((c) => !kept.has(`${c.start}-${c.end}`) || rows.some((r) => r.from && r.from.start === c.start && r.from.end === c.end && r.kind !== c.kind))
      .map((c) => ({ start: c.start, end: c.end, kind: c.kind }));
    const result = await dispatch('blocus.setGrid', { id: blocus.id, grid, changes, removed });
    if (asDefault) await dispatch('slots.set', cleanSlots({ ...getSetting('slots', {}), grid }));
    const bits = [];
    if (result.moved) bits.push(`${result.moved} déplacée${result.moved > 1 ? 's' : ''}`);
    if (result.added) bits.push(`${result.added} pause${result.added > 1 ? 's' : ''} ajoutée${result.added > 1 ? 's' : ''}`);
    if (result.dropped) bits.push(`${result.dropped} pause${result.dropped > 1 ? 's' : ''} retirée${result.dropped > 1 ? 's' : ''}`);
    toast(`Cases enregistrées${bits.length ? ` : ${bits.join(', ')}` : ''}.`);
  });
}

// Jour spécial : repos, demi-journée, examen ou autre horaire, avec ses propres cases.
export function openSpecialEditor(blocus, day, exams = [], dayLabel = day) {
  const current = specialOf(blocus, day);
  let kind = current ? current.kind : 'normal';
  const rows = (current ? current.grid : gridOf(blocus)).map((c) => ({ ...c }));
  const ui = caseRows(rows);
  const label = input({ type: 'text', maxlength: '30', value: current ? current.label : '', placeholder: 'Nom (facultatif, par exemple : Examen de chimie)', 'aria-label': 'Nom du jour spécial' });
  const casesBox = h('div');
  const showCases = () => fill(casesBox, kind === 'normal'
    ? hint('Ce jour garde les cases du blocus.')
    : [group('Cases de ce jour', ui.list), h('div', { class: 'actions' }, ui.addRow), field('Nom', label)]);
  showCases();
  form(`Jour spécial · ${dayLabel}`, () => [
    group('Ce jour-là', choices([['normal', 'Jour normal']].concat(SPECIAL_KINDS), kind, (v) => {
      kind = v;
      if (v !== 'normal') { rows.splice(0, rows.length, ...presetFor(v, gridOf(blocus), exams)); ui.paint(); }
      showCases();
    }, 'Type de jour')),
    casesBox,
    hint('Les pauses qui ne tombent plus dans une case de pause sont retirées ; les sessions restent (hors case si besoin).'),
  ], async () => {
    const special = kind === 'normal' ? null : { kind, label: label.value, grid: cleanGrid(rows, { empty: true }) };
    await dispatch('blocus.setSpecial', { id: blocus.id, date: day, special });
    toast(special ? 'Jour spécial enregistré.' : 'Jour normal.');
  });
}
