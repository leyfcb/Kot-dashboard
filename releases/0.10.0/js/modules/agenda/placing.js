// « Placer un bloc » : on choisit le type et la durée, puis on touche le créneau.
import { h } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { openModal } from '../../ui/modal.js';
import { button, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { category, duration, hhmm, mediumDay } from './model.js';
import { categoryChoices, choices, field } from './editor.js';

const LENGTHS = [30, 45, 60, 90, 120, 180];

export function openPlacing(onReady) {
  const wanted = { category: 'study', length: 60 };
  const title = h('input', { type: 'text', maxlength: '120', 'aria-label': 'Titre', placeholder: 'Titre (facultatif)', autocomplete: 'off' });
  openModal('Placer un bloc', (close) => [
    hint('1. Choisis le type et la durée.'),
    categoryChoices(wanted.category, (id) => { wanted.category = id; }),
    choices(LENGTHS.map((n) => [String(n), duration(n)]), String(wanted.length), (id) => { wanted.length = Number(id); }, 'Durée'),
    field('Titre', title),
    hint('2. Touche ensuite le créneau voulu dans la grille.'),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }),
      button('Choisir le créneau', () => { close(); onReady({ ...wanted, title: title.value.trim() || category(wanted.category).label }); })),
  ]);
}

export async function placeAt(wanted, date, minute) {
  const start = Math.min(minute, 1439 - wanted.length);
  const record = await dispatch('events.add', { title: wanted.title, category: wanted.category, date, start: hhmm(start), end: hhmm(start + wanted.length), source: wanted.source || null });
  const id = record && record.id;
  toast(`Bloc placé : ${mediumDay(date)} à ${hhmm(start)}.`, id ? { actionLabel: 'Annuler', onAction: () => dispatch('events.trash', { id }).catch(toastError) } : {});
}
