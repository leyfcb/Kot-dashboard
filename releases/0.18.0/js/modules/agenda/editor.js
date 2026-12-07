// Saisie d'un élément de l'agenda (événement libre ou bloc planifié).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { openModal, confirmModal } from '../../ui/modal.js';
import { button, toggle } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { CATEGORIES, ALERTS, minutes, hhmm } from './model.js';

export const field = (label, control) => h('label', { class: 'field' }, h('span', null, label), control);

export function choices(options, selected, onPick, label) {
  const box = h('div', { class: 'chips', role: 'group', 'aria-label': label });
  const paint = (value) => fill(box, options.map(([id, text, color]) => {
    const el = h('button', { type: 'button', class: 'choice', 'aria-pressed': String(id === value), onClick: () => { onPick(id); paint(id); } },
      color ? h('i', { class: 'dot' }) : null, text);
    if (color) el.style.setProperty('--dot', color);
    return el;
  }));
  paint(selected);
  return box;
}

export const categoryChoices = (selected, onPick) => choices(Object.entries(CATEGORIES).map(([id, c]) => [id, c.label, c.color]), selected, onPick, 'Type');

function switchRow(label, detail, checked, onChange) {
  const holder = h('div', { class: 'setting' });
  let value = checked;
  const paint = () => fill(holder, h('div', null, h('strong', null, label), detail ? h('small', null, detail) : null),
    toggle(label, value, (next) => { value = next; paint(); onChange(next); }));
  paint();
  return holder;
}

export async function removeEvent(event) {
  const sure = await confirmModal({
    title: 'Supprimer cet élément ?',
    message: event.repeat === 'weekly' ? `« ${event.title} » est répété chaque semaine : toutes les semaines seront supprimées.` : `« ${event.title} » sera supprimé de l'agenda.`,
    confirmLabel: 'Supprimer', danger: true,
  });
  if (!sure) return;
  try {
    await dispatch('events.trash', { id: event.id });
    toast('Élément supprimé.', { actionLabel: 'Annuler', onAction: () => dispatch('events.restore', { id: event.id }).catch(toastError) });
  } catch (e) { toastError(e); }
}

// event : élément existant, ou null ; defaults : valeurs proposées pour un nouveau.
export function openEventEditor(event, defaults = {}) {
  const isNew = !event;
  const start = defaults.start || '09:00';
  const value = {
    title: '', category: 'personal', date: '', allDay: false, start, end: hhmm(minutes(start) + 60),
    repeat: 'none', until: '', remind: false, alert: '', note: '', ...(event || defaults),
  };
  if (value.allDay && !value.start) { value.start = '09:00'; value.end = '10:00'; }
  const title = h('input', { type: 'text', maxlength: '120', value: value.title, 'aria-label': 'Titre', placeholder: 'Titre', autocomplete: 'off' });
  const date = h('input', { type: 'date', value: value.date, 'aria-label': 'Date' });
  const from = h('input', { type: 'time', value: value.start, 'aria-label': 'Début' });
  const to = h('input', { type: 'time', value: value.end, 'aria-label': 'Fin' });
  const until = h('input', { type: 'date', value: value.until, 'aria-label': 'Jusqu\'au' });
  const alert = h('select', { 'aria-label': 'Alerte dans Calendrier' }, Object.entries(ALERTS).map(([id, text]) => h('option', { value: id }, text)));
  alert.value = value.alert;
  const note = h('textarea', { rows: '3', maxlength: '1000', 'aria-label': 'Détail', placeholder: 'Détail (facultatif)', value: value.note });
  const times = h('div', { class: 'fields' }, field('Début', from), field('Fin', to));
  times.hidden = value.allDay;
  const untilField = field('Répéter jusqu\'au (facultatif)', until);
  untilField.hidden = value.repeat !== 'weekly';
  // Changer le début garde la même durée.
  let length = Math.max(15, minutes(value.end || '10:00') - minutes(value.start || '09:00'));
  from.addEventListener('change', () => { if (from.value) to.value = hhmm(minutes(from.value) + length); });
  to.addEventListener('change', () => { if (from.value && to.value > from.value) length = minutes(to.value) - minutes(from.value); });

  openModal(isNew ? 'Nouvel élément' : 'Modifier', (close) => {
    const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
    const save = button('Enregistrer', async () => {
      save.disabled = true;
      const fields = {
        title: title.value, category: value.category, date: date.value, allDay: value.allDay,
        start: from.value.slice(0, 5), end: to.value.slice(0, 5), repeat: value.repeat, until: until.value,
        remind: value.remind, alert: alert.value, note: note.value, source: value.source,
      };
      try {
        if (isNew) await dispatch('events.add', fields);
        else await dispatch('events.update', { id: event.id, fields });
        close();
        toast('Enregistré dans l\'agenda.');
      } catch (e) {
        save.disabled = false;
        problem.hidden = false;
        problem.textContent = `Non enregistré : ${e.message}`;
      }
    });
    return [
      title,
      categoryChoices(value.category, (id) => { value.category = id; }),
      field('Date', date),
      switchRow('Toute la journée', null, value.allDay, (v) => { value.allDay = v; times.hidden = v; }),
      times,
      switchRow('Répéter chaque semaine', 'Pour un cours ou une activité régulière.', value.repeat === 'weekly', (v) => { value.repeat = v ? 'weekly' : 'none'; untilField.hidden = !v; }),
      untilField,
      switchRow('Montrer dans « À ne pas oublier »', 'Quelques jours avant la date.', value.remind, (v) => { value.remind = v; }),
      field('Alerte une fois envoyé dans Calendrier', alert),
      note,
      problem,
      h('div', { class: 'actions end' },
        isNew ? null : button('Supprimer', () => { close(); removeEvent(event); }, { kind: 'danger' }),
        button('Fermer', close, { kind: 'secondary' }), save),
    ];
  });
  // Immédiatement, dans le toucher : sinon l'iPad n'ouvre pas le clavier.
  if (isNew && !value.title) title.focus();
}
