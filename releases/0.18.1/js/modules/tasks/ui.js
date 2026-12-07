// Tâches : ligne de liste, fiche, saisie, planification dans l'agenda.
import { h, fill } from '../../core/dom.js';
import { glyph } from '../../ui/glyph.js';
import { glyphField } from '../../ui/glyph-field.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { all, isLive } from '../../data/repo.js';
import { openModal, confirmModal } from '../../ui/modal.js';
import { button, hint } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { bar } from '../../ui/charts.js';
import { toast, toastError } from '../../ui/toast.js';
import { addDays, mediumDay } from '../agenda/model.js';
import { choices, field } from '../agenda/editor.js';
import { view as agendaView } from '../agenda/state.js';
import {
  config, categoryOf, PRIORITIES, priorityLabel, LENGTHS, REPEATS, UNITS, PALETTE, repeatText, progress, urgency, dueLabel, agendaType,
} from './model.js';

const group = (label, control) => h('div', { class: 'field' }, h('span', null, label), control);
const lengthText = (n) => (n ? (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60}` : ''}`) : 'Non précisée');

export const findTask = async (id) => (await all('tasks')).filter(isLive).find((t) => t.id === id);

// Cocher : avec « Annuler ». Une tâche répétée fait apparaître la suivante.
export async function setTaskDone(task, done) {
  try {
    const result = await dispatch('tasks.setDone', { id: task.id, done });
    if (!done) return;
    const next = result && result.next;
    toast(next ? `Fait. Prochaine fois : ${dueLabel({ due: (await findTask(next) || {}).due || '' })}.` : 'Tâche faite.', {
      actionLabel: 'Annuler', onAction: () => dispatch('tasks.setDone', { id: task.id, done: false, next }).catch(toastError),
    });
  } catch (e) { toastError(e); }
}

export function categoryDot(task, categories) {
  const category = categoryOf(task.category, categories);
  // Icône choisie pour la catégorie (0.17.0), dans sa couleur ; sinon la pastille.
  const mark = category.icon ? glyph({ ...category.icon, color: category.icon.color || category.color, shape: '' }, { size: 18 }) : null;
  if (mark) return mark;
  const dot = h('i', { class: 'dot' });
  dot.style.setProperty('--dot', category.color);
  return dot;
}

// Une ligne : case à cocher, titre, détails (catégorie, échéance, sous-tâches, répétition).
export function taskRow(task, { categories = config().categories, today = dayKey(), compact = false } = {}) {
  const p = progress(task);
  const when = dueLabel(task, today);
  const check = h('button', {
    type: 'button', class: task.done ? 'check done' : 'check', 'aria-pressed': String(task.done),
    'aria-label': `${task.done ? 'Remettre à faire' : 'Marquer comme faite'} : ${task.title}`,
    onClick: () => setTaskDone(task, !task.done),
  }, icon('check'));
  const details = [
    task.priority === 1 ? h('span', { class: 'prio' }, '!') : null,
    compact ? null : h('span', { class: 'cat' }, categoryDot(task, categories), categoryOf(task.category, categories).label),
    p.total ? h('span', { class: 'subs' }, `${p.done}/${p.total}`) : null,
    task.repeat ? h('span', { class: 'rep', 'aria-label': repeatText(task.repeat) }, '↻') : null,
    when ? h('span', { class: `when u-${urgency(task, today)}` }, when) : null,
  ];
  return h('li', { class: `task ${task.done ? 'is-done' : `u-${urgency(task, today)}`}`, 'data-task': task.id }, check,
    h('button', { type: 'button', class: 'task-text', onClick: () => openTaskSheet(task.id) },
      h('strong', null, task.title), h('span', { class: 'task-meta' }, details)));
}

// Planifier : l'agenda s'ouvre en mode « Placer un bloc » avec la durée prévue.
export function planTask(task) {
  agendaView.placing = { title: task.title, length: task.length || 60, category: agendaType(task), source: { module: 'tasks', id: task.id } };
  // Vue jour : les créneaux libres assez longs y sont proposés.
  agendaView.mode = 'day';
  agendaView.day = task.due && task.due > dayKey() ? task.due : dayKey();
  window.location.hash = '#/agenda';
}

export async function removeTask(task) {
  const sure = await confirmModal({ title: 'Supprimer la tâche ?', message: `« ${task.title} » ira dans la corbeille des tâches.`, confirmLabel: 'Supprimer', danger: true });
  if (!sure) return;
  try {
    await dispatch('tasks.trash', { id: task.id });
    toast('Tâche supprimée.', { actionLabel: 'Annuler', onAction: () => dispatch('tasks.restore', { id: task.id }).catch(toastError) });
  } catch (e) { toastError(e); }
}

export function openTaskSheet(id) {
  let off = null;
  const body = h('div', { class: 'flow' });
  openModal('Tâche', (close) => {
    async function paint() {
      const task = await findTask(id);
      if (!task) { close(); return; }
      const categories = config().categories;
      const p = progress(task);
      const blocks = (await all('events')).filter((e) => isLive(e) && e.source && e.source.module === 'tasks' && e.source.id === task.id)
        .sort((a, b) => a.date.localeCompare(b.date));
      const tag = h('span', { class: 'choice static' }, categoryDot(task, categories), categoryOf(task.category, categories).label);
      fill(body,
        h('h3', { class: task.done ? 'struck' : '' }, task.title),
        h('div', { class: 'actions' }, tag, h('span', { class: 'choice static' }, `Priorité ${priorityLabel(task.priority).toLowerCase()}`)),
        h('p', null, [task.due ? `Pour le ${mediumDay(task.due)}` : 'Sans date', task.repeat ? repeatText(task.repeat) : '', task.length ? `durée prévue ${lengthText(task.length)}` : '']
          .filter(Boolean).join(' · ')),
        p.total ? bar({ done: p.done, total: p.total, label: 'Sous-tâches', unit: 'faites' }) : null,
        p.total ? h('ul', { class: 'subtasks' }, task.subtasks.map((s) => h('li', null,
          h('button', {
            type: 'button', class: s.done ? 'check done' : 'check', 'aria-pressed': String(s.done), 'aria-label': `${s.done ? 'Décocher' : 'Cocher'} : ${s.text}`,
            onClick: () => dispatch('tasks.toggleSub', { id: task.id, sub: s.id }).catch(toastError),
          }, icon('check')), h('span', { class: s.done ? 'struck' : '' }, s.text)))) : null,
        task.note ? h('p', { class: 'note-text' }, task.note) : null,
        blocks.length ? hint(`Prévu dans l'agenda : ${blocks.map((e) => `${mediumDay(e.date)}${e.start ? ` à ${e.start}` : ''}`).join(' ; ')}.`) : null,
        h('div', { class: 'actions' },
          button(task.done ? 'Remettre à faire' : 'Faite', () => setTaskDone(task, !task.done), { symbol: 'check' }),
          task.done ? null : button('Planifier dans l\'agenda', () => { close(); planTask(task); }, { kind: 'secondary', symbol: 'agenda' }),
          button('Modifier', () => { close(); openTaskEditor(task); }, { kind: 'secondary', symbol: 'edit' }),
          button('Supprimer', () => { close(); removeTask(task); }, { kind: 'danger' })),
        h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })));
    }
    off = on('data', (store) => { if (store === 'tasks' || store === 'events') paint().catch(toastError); });
    paint().catch(toastError);
    return body;
  }, () => { if (off) off(); });
}

function repeatKey(repeat) {
  if (!repeat) return '';
  const key = `${repeat.unit}:${repeat.every}`;
  return REPEATS.some(([id]) => id === key) ? key : 'custom';
}

// task : tâche existante, ou null ; defaults : valeurs proposées.
export function openTaskEditor(task, defaults = {}) {
  const isNew = !task;
  const categories = config().categories;
  const value = {
    title: '', category: categories[0] ? categories[0].id : '', priority: 2, due: '', note: '', subtasks: [], repeat: null, length: 0,
    ...(task || defaults),
  };
  value.subtasks = (value.subtasks || []).map((s) => ({ ...s }));
  let repeatChoice = repeatKey(value.repeat);
  const custom = { unit: (value.repeat && value.repeat.unit) || 'day', every: (value.repeat && value.repeat.every) || 3 };
  const title = h('input', { type: 'text', maxlength: '160', value: value.title, 'aria-label': 'Titre', placeholder: 'Que faut-il faire ?', autocomplete: 'off' });
  const due = h('input', { type: 'date', value: value.due, 'aria-label': 'Pour le' });
  const note = h('textarea', { rows: '3', maxlength: '2000', 'aria-label': 'Détail', placeholder: 'Détail (facultatif)', value: value.note });
  const repeat = h('select', { 'aria-label': 'Répéter' }, REPEATS.map(([id, label]) => h('option', { value: id }, label)));
  repeat.value = repeatChoice;
  const every = h('input', { type: 'number', min: '1', max: '365', value: String(custom.every), 'aria-label': 'Tous les', inputmode: 'numeric' });
  const unit = h('select', { 'aria-label': 'Unité' }, UNITS.map(([id, label]) => h('option', { value: id }, label)));
  unit.value = custom.unit;
  const customRow = h('div', { class: 'fields' }, field('Tous les', every), field('Unité', unit));
  customRow.hidden = repeatChoice !== 'custom';
  repeat.addEventListener('change', () => { repeatChoice = repeat.value; customRow.hidden = repeatChoice !== 'custom'; });
  const length = h('select', { 'aria-label': 'Durée prévue' }, LENGTHS.map((n) => h('option', { value: String(n) }, lengthText(n))));
  length.value = String(value.length || 0);

  const subList = h('ul', { class: 'sub-edit' });
  const paintSubs = () => fill(subList, value.subtasks.map((s, i) => {
    const input = h('input', { type: 'text', maxlength: '160', value: s.text, 'aria-label': `Sous-tâche ${i + 1}`, autocomplete: 'off' });
    input.addEventListener('input', () => { s.text = input.value; });
    return h('li', null, input, button('', () => { value.subtasks.splice(i, 1); paintSubs(); }, { kind: 'secondary', symbol: 'close', 'aria-label': `Retirer la sous-tâche ${i + 1}` }));
  }));
  paintSubs();
  const addSub = () => {
    value.subtasks.push({ id: '', text: '', done: false });
    paintSubs();
    const inputs = subList.querySelectorAll('input');
    if (inputs.length) inputs[inputs.length - 1].focus();
  };
  // Matière (Études), proposée quand des matières existent ; la liste arrive après l'ouverture.
  const subjectPick = h('select', { 'aria-label': 'Matière' }, h('option', { value: value.subject || '' }, value.subject ? '…' : '— Aucune —'));
  subjectPick.value = value.subject || '';
  const subjectRow = h('div', { class: 'field', hidden: true }, h('span', null, 'Matière (Études)'), subjectPick);
  all('subjects').then((rows) => {
    const live = rows.filter((x) => isLive(x) && !x.archived).sort((a, b) => a.name.localeCompare(b.name));
    if (!live.length && !value.subject) return;
    fill(subjectPick, h('option', { value: '' }, '— Aucune —'), live.map((x) => h('option', { value: x.id }, x.code ? `${x.code} · ${x.name}` : x.name)));
    subjectPick.value = value.subject || '';
    subjectRow.hidden = false;
  }).catch(() => null);
  const quick = (label, day) => button(label, () => { due.value = day; }, { kind: 'secondary' });

  openModal(isNew ? 'Nouvelle tâche' : 'Modifier la tâche', (close) => {
    const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
    const save = button('Enregistrer', async () => {
      save.disabled = true;
      let rule = null;
      if (repeatChoice === 'custom') rule = { unit: unit.value, every: Number(every.value) };
      else if (repeatChoice) { const [u, n] = repeatChoice.split(':'); rule = { unit: u, every: Number(n) }; }
      const fields = {
        title: title.value, category: value.category, priority: value.priority, due: due.value, note: note.value,
        subtasks: value.subtasks, repeat: rule, length: Number(length.value),
        subject: subjectPick.value, link: value.link || null,
      };
      try {
        if (isNew) await dispatch('tasks.add', fields);
        else await dispatch('tasks.update', { id: task.id, fields });
        close();
        if (isNew) toast('Tâche ajoutée.');
      } catch (e) {
        save.disabled = false;
        problem.hidden = false;
        problem.textContent = `Non enregistrée : ${e.message}`;
      }
    });
    const today = dayKey();
    return [
      title,
      group('Catégorie', choices(categories.map((c) => [c.id, c.label, c.color]), value.category, (id) => { value.category = id; }, 'Catégorie')),
      subjectRow,
      group('Priorité', choices(PRIORITIES.map(([id, label]) => [String(id), label]), String(value.priority), (id) => { value.priority = Number(id); }, 'Priorité')),
      field('Pour le (facultatif)', due),
      h('div', { class: 'actions' }, quick('Aujourd\'hui', today), quick('Demain', addDays(today, 1)), quick('Dans une semaine', addDays(today, 7)), quick('Sans date', '')),
      h('div', { class: 'fields' }, field('Répéter', repeat), field('Durée prévue (pour l\'agenda)', length)),
      customRow,
      group('Sous-tâches', h('div', { class: 'flow' }, subList, button('Ajouter une sous-tâche', addSub, { kind: 'secondary', symbol: 'plus' }))),
      note,
      problem,
      h('div', { class: 'actions end' },
        isNew ? null : button('Supprimer', () => { close(); removeTask(task); }, { kind: 'danger' }),
        button('Fermer', close, { kind: 'secondary' }), save),
    ];
  });
  if (isNew && !value.title) title.focus();
}

// Catégories personnalisables.
export function openCategories() {
  const list = config().categories.map((c) => ({ ...c }));
  const body = h('div', { class: 'flow' });
  openModal('Catégories des tâches', (close) => {
    const paint = () => fill(body,
      h('ul', { class: 'entries' }, list.map((c, i) => {
        const input = h('input', { type: 'text', maxlength: '30', value: c.label, 'aria-label': `Nom de la catégorie ${i + 1}`, autocomplete: 'off' });
        input.addEventListener('input', () => { c.label = input.value; });
        return h('li', { class: 'cat-edit' }, h('div', null, input,
          swatches(PALETTE, c.color, (color) => { c.color = color; }, `Couleur de ${c.label}`),
          glyphField(c.icon || null, (g) => { if (g) c.icon = g; else delete c.icon; }, { title: `Icône de « ${c.label} »`, color: c.color })),
        button('', () => { list.splice(i, 1); paint(); }, { kind: 'secondary', symbol: 'close', 'aria-label': `Retirer ${c.label}` }));
      })),
      button('Ajouter une catégorie', () => { list.push({ id: '', label: 'Nouvelle', color: PALETTE[list.length % PALETTE.length] }); paint(); }, { kind: 'secondary', symbol: 'plus' }),
      hint('Une tâche dont la catégorie est retirée reste là, « Sans catégorie ». Changement annulable dans l\'historique des réglages.'),
      h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }),
        button('Enregistrer', async () => {
          try {
            await dispatch('tasks.setCategories', { categories: list });
            close();
          } catch (e) { toastError(e); }
        })));
    paint();
    return body;
  });
}

// Pastilles de couleur (sans texte, nommées pour la lecture d'écran).
export function swatches(colors, selected, onPick, label) {
  const box = h('div', { class: 'chips swatches', role: 'group', 'aria-label': label });
  const paint = (value) => fill(box, colors.map((color, i) => {
    const el = h('button', { type: 'button', class: 'choice swatch', 'aria-pressed': String(color === value), 'aria-label': `Couleur ${i + 1}`, onClick: () => { onPick(color); paint(color); } }, h('i', { class: 'dot' }));
    el.style.setProperty('--dot', color);
    return el;
  }));
  paint(selected);
  return box;
}
