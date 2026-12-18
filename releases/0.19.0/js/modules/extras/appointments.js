// Extras : rendez-vous administratifs — date, heure, lieu, documents à emporter (à cocher), note ; dans l'agenda.
import { h } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey, longDate } from '../../core/dates.js';
import { button, card, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { field } from '../agenda/editor.js';
import { form, input, area } from '../studies/editors.js';
import { upcoming, missedAppointments, between, appointmentOrder } from './model.js';

const dateText = (a) => `${longDate(new Date(`${a.date}T12:00:00`))}${a.start ? ` · ${a.start}` : ''}`;

export function openAppointmentEditor(a = {}) {
  const title = input({ type: 'text', maxlength: '100', value: a.title || '', placeholder: 'Mutuelle, administration, banque…', 'aria-label': 'Rendez-vous' });
  const date = input({ type: 'date', value: a.date || dayKey(), 'aria-label': 'Date' });
  const start = input({ type: 'time', value: a.start || '', 'aria-label': 'Heure' });
  const place = input({ type: 'text', maxlength: '120', value: a.place || '', placeholder: 'Adresse ou bureau', 'aria-label': 'Lieu' });
  const docs = area('Documents à emporter', (a.documents || []).map((d) => d.text).join('\n'), 4, 2000);
  const note = area('Note', a.note || '', 3, 1000);
  form(a.id ? 'Rendez-vous' : 'Nouveau rendez-vous', () => [
    field('Rendez-vous', title),
    h('div', { class: 'fields' }, field('Date', date), field('Heure (facultatif)', start)),
    field('Lieu (facultatif)', place),
    h('label', { class: 'field' }, h('span', null, 'Documents à emporter (un par ligne)'), docs),
    h('label', { class: 'field' }, h('span', null, 'Note'), note),
  ], async () => {
    const old = a.documents || [];
    const documents = docs.value.split('\n').map((t) => t.trim()).filter(Boolean)
      .map((t) => ({ text: t, done: Boolean((old.find((d) => d.text === t) || {}).done) }));
    const fields = { title: title.value, date: date.value, start: start.value, place: place.value, documents, note: note.value };
    if (a.id) await dispatch('appointments.update', { id: a.id, fields });
    else await dispatch('appointments.add', fields);
  }, a.id ? { remove: async () => {
    await dispatch('appointments.trash', { id: a.id });
    toast('Rendez-vous supprimé.', { actionLabel: 'Annuler', onAction: () => dispatch('appointments.restore', { id: a.id }).catch(toastError) });
  } } : {});
}

function row(a, today) {
  const d = between(today, a.date);
  const when = d === 0 ? 'Aujourd\'hui' : d === 1 ? 'Demain' : d > 1 ? `Dans ${d} jours` : `Il y a ${-d} jour${d < -1 ? 's' : ''}`;
  return h('li', { class: `ex-appointment${a.done ? ' ex-done' : ''}${d >= 0 && d <= 2 && !a.done ? ' ex-soon' : ''}`, 'data-appointment': a.id },
    h('button', { type: 'button', class: 'ex-main', onClick: () => openAppointmentEditor(a) },
      h('strong', null, a.title), h('small', null, `${when} · ${dateText(a)}${a.place ? ` · ${a.place}` : ''}`)),
    a.documents.length ? h('ul', { class: 'ex-docs' }, a.documents.map((doc, i) => h('li', null, h('button', {
      type: 'button', class: `ex-check ex-small${doc.done ? ' ex-on' : ''}`, 'aria-pressed': String(doc.done),
      onClick: () => dispatch('appointments.toggleDocument', { id: a.id, index: i }).catch(toastError),
    }, h('i'), doc.text)))) : null,
    h('div', { class: 'actions' }, button(a.done ? 'Remettre à venir' : 'Fait', () => dispatch('appointments.setDone', { id: a.id, done: !a.done }).catch(toastError),
      { kind: 'secondary', 'data-action': 'appointment-done' })));
}

export function appointmentsView(d) {
  const today = dayKey();
  const next = upcoming(d.appointments, today);
  const missed = missedAppointments(d.appointments, today);
  const done = d.appointments.filter((a) => a.done).sort(appointmentOrder).reverse().slice(0, 10);
  return h('div', { class: 'flow' },
    h('div', { class: 'actions' }, button('Nouveau rendez-vous', () => openAppointmentEditor(), { symbol: 'plus', 'data-action': 'new-appointment' })),
    missed.length ? card('Passés, pas encore marqués faits', h('ul', { class: 'ex-list' }, missed.map((a) => row(a, today)))) : null,
    card('À venir', next.length ? h('ul', { class: 'ex-list' }, next.map((a) => row(a, today))) : hint('Aucun rendez-vous à venir.')),
    done.length ? card('Faits', h('ul', { class: 'ex-list' }, done.map((a) => row(a, today)))) : null,
    hint('Les rendez-vous à venir apparaissent aussi dans l\'Agenda et sur l\'accueil.'));
}
