// Ajout, modification et liste complète des rappels.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { all, isLive, isTrashed } from '../../data/repo.js';
import { openModal } from '../../ui/modal.js';
import { button, toggle, hint } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { toast, toastError } from '../../ui/toast.js';
import { field } from './editor.js';
import { alerts, whenLabel, tone } from './alerts.js';
import { config } from './model.js';
import { openEventSheet } from './sheet.js';
import { setTaskDone, openTaskSheet } from '../tasks/ui.js';

const run = (name, params) => dispatch(name, params).catch(toastError);

export async function setDone(id, done) {
  try {
    await dispatch('reminders.setDone', { id, done });
    if (done) toast('Fait.', { actionLabel: 'Annuler', onAction: () => run('reminders.setDone', { id, done: false }) });
  } catch (e) { toastError(e); }
}

export function openReminderEditor(record) {
  const isNew = !record;
  let pinned = isNew ? false : record.pinned === true;
  const text = h('input', { type: 'text', maxlength: '200', 'aria-label': 'À ne pas oublier', placeholder: 'Par exemple : rendre le formulaire', autocomplete: 'off', value: isNew ? '' : record.text });
  const due = h('input', { type: 'date', 'aria-label': 'Pour le', value: isNew ? '' : record.due });
  const pin = h('div', { class: 'setting' });
  const paintPin = () => fill(pin, h('div', null, h('strong', null, 'Épingler'), h('small', null, 'Reste tout en haut.')),
    toggle('Épingler', pinned, (v) => { pinned = v; paintPin(); }));
  paintPin();
  openModal(isNew ? 'À ne pas oublier' : 'Modifier le rappel', (close) => {
    const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
    const save = button('Enregistrer', async () => {
      save.disabled = true;
      const fields = { text: text.value, due: due.value, pinned };
      try {
        if (isNew) await dispatch('reminders.add', fields);
        else await dispatch('reminders.update', { id: record.id, fields });
        close();
      } catch (e) {
        save.disabled = false;
        problem.hidden = false;
        problem.textContent = `Non enregistré : ${e.message}`;
      }
    });
    return [text, field('Pour le (facultatif)', due), pin, problem,
      h('div', { class: 'actions end' },
        isNew ? null : button('Supprimer', async () => {
          close();
          await run('reminders.trash', { id: record.id });
          toast('Rappel supprimé.', { actionLabel: 'Annuler', onAction: () => run('reminders.restore', { id: record.id }) });
        }, { kind: 'danger' }),
        button('Fermer', close, { kind: 'secondary' }), save)];
  });
  if (isNew) text.focus();
}

// Une ligne : case à cocher (ou symbole de l'agenda), texte, échéance.
export function alertRow(item, today) {
  const open = () => {
    if (item.kind === 'reminder') openReminderEditor(item.record);
    else if (item.kind === 'task') openTaskSheet(item.id);
    else openEventSheet(item.id, item.date).catch(toastError);
  };
  let lead = h('span', { class: 'check event', 'aria-hidden': 'true' }, icon('agenda'));
  if (item.kind === 'reminder') lead = h('button', { type: 'button', class: 'check', 'aria-label': `Marquer comme fait : ${item.text}`, onClick: () => setDone(item.id, true) }, icon('check'));
  if (item.kind === 'task') lead = h('button', { type: 'button', class: 'check task', 'aria-label': `Tâche faite : ${item.text}`, onClick: () => setTaskDone(item.record, true) }, icon('check'));
  return h('li', { class: `alert ${tone(item, today)}` }, lead,
    h('button', { type: 'button', class: 'alert-text', onClick: open }, h('strong', null, item.pinned ? '★ ' : '', item.text), h('span', { class: 'when' }, whenLabel(item, today))));
}

export function openReminderList() {
  let off = null;
  const body = h('div', { class: 'flow' });
  openModal('Tous les rappels', (close) => {
    async function paint() {
      const rows = (await all('reminders'));
      const live = rows.filter(isLive);
      const events = (await all('events')).filter(isLive);
      const tasks = (await all('tasks')).filter(isLive);
      const today = dayKey();
      const { shown, later } = alerts({ reminders: live, events, tasks, today, horizon: config().horizon });
      const done = live.filter((r) => r.done).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20);
      const trashed = rows.filter(isTrashed).sort((a, b) => b.deletedAt - a.deletedAt).slice(0, 20);
      const list = (items) => h('ul', { class: 'alerts' }, items.map((item) => alertRow(item, today)));
      const simple = (records, label, action) => h('ul', { class: 'entries' }, records.map((r) => h('li', null,
        h('div', null, h('span', null, r.text)), button(label, () => run(action, { id: r.id, done: false }), { kind: 'secondary' }))));
      fill(body,
        shown.length ? list(shown) : h('p', null, 'Rien à montrer pour l\'instant.'),
        later.length ? h('h3', null, 'Plus tard') : null, later.length ? list(later) : null,
        done.length ? h('h3', null, 'Faits') : null, done.length ? simple(done, 'Remettre', 'reminders.setDone') : null,
        trashed.length ? h('h3', null, 'Corbeille') : null, trashed.length ? simple(trashed, 'Restaurer', 'reminders.restore') : null,
        hint('Un élément de l\'agenda apparaît ici si tu actives « Montrer dans À ne pas oublier ». Une tâche datée y apparaît quand elle approche.'),
        h('div', { class: 'actions end' }, button('Ajouter', () => openReminderEditor(), { symbol: 'plus' }), button('Fermer', close, { kind: 'secondary' })));
    }
    off = on('data', (store) => { if (store === 'reminders' || store === 'events' || store === 'tasks') paint().catch(toastError); });
    paint().catch(toastError);
    return body;
  }, () => { if (off) off(); });
}
