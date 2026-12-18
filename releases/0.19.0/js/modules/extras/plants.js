// Extras : plantes et arrosage — rythme par plante, « Arrosé », retard signalé (accueil : bloc « Au kot »).
import { h } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { button, card, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { field } from '../agenda/editor.js';
import { form, input, area } from '../studies/editors.js';
import { plantDue, plantText, toWater } from './model.js';

export function openPlantEditor(p = {}) {
  const name = input({ type: 'text', maxlength: '60', value: p.name || '', placeholder: 'Basilic, monstera…', 'aria-label': 'Plante' });
  const every = input({ type: 'number', min: '1', max: '60', inputmode: 'numeric', value: String(p.every || 7), 'aria-label': 'Arroser tous les (jours)' });
  const last = input({ type: 'date', value: p.last || '', 'aria-label': 'Dernier arrosage' });
  const place = input({ type: 'text', maxlength: '60', value: p.place || '', placeholder: 'Fenêtre, bureau…', 'aria-label': 'Endroit' });
  const note = area('Note', p.note || '', 2, 500);
  form(p.id ? p.name : 'Nouvelle plante', () => [
    field('Plante', name),
    h('div', { class: 'fields' }, field('Arroser tous les (jours)', every), field('Dernier arrosage', last)),
    field('Endroit (facultatif)', place),
    h('label', { class: 'field' }, h('span', null, 'Note'), note),
  ], async () => {
    const fields = { name: name.value, every: Number(every.value), last: last.value, place: place.value, note: note.value };
    if (p.id) await dispatch('plants.update', { id: p.id, fields });
    else await dispatch('plants.add', fields);
  }, p.id ? { remove: async () => {
    await dispatch('plants.trash', { id: p.id });
    toast(`${p.name} retirée.`, { actionLabel: 'Annuler', onAction: () => dispatch('plants.restore', { id: p.id }).catch(toastError) });
  } } : {});
}

export const water = (p) => dispatch('plants.water', { id: p.id, day: dayKey() })
  .then(() => toast(`${p.name} : arrosée.`)).catch(toastError);

function row(p, today) {
  const d = plantDue(p, today);
  return h('li', { class: `ex-plant${d < 0 ? ' ex-late' : d === 0 ? ' ex-due' : ''}`, 'data-plant': p.id },
    h('button', { type: 'button', class: 'ex-main', onClick: () => openPlantEditor(p) },
      h('strong', null, p.name), h('small', null, `${plantText(p, today)} · tous les ${p.every} j${p.place ? ` · ${p.place}` : ''}`)),
    p.last === today ? h('span', { class: 'ex-ok' }, '✓ Arrosée') : button('Arrosé', () => water(p), { kind: d <= 0 ? undefined : 'secondary', 'aria-label': `Arrosé : ${p.name}` }));
}

export function plantsView(d) {
  const today = dayKey();
  const due = toWater(d.plants, today);
  const sorted = d.plants.slice().sort((a, b) => plantDue(a, today) - plantDue(b, today) || a.name.localeCompare(b.name, 'fr'));
  return h('div', { class: 'flow' },
    h('div', { class: 'actions' }, button('Nouvelle plante', () => openPlantEditor(), { symbol: 'plus', 'data-action': 'new-plant' })),
    card(due.length ? `À arroser (${due.length})` : 'Plantes',
      sorted.length ? h('ul', { class: 'ex-list' }, sorted.map((p) => row(p, today))) : hint('Ajoute tes plantes et leur rythme d\'arrosage : l\'accueil te dira quand les arroser.')),
    hint('Rappel visuel seulement (accueil et cette page) : une application web ne peut pas envoyer de notification sur l\'iPad.'));
}
