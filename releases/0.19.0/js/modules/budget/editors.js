// Budget : fenêtres (écriture, réglages et catégories).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { button, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { form, input, group } from '../studies/editors.js';
import { swatches } from '../tasks/ui.js';
import { config, parseAmount, COLORS } from './model.js';

export const catChoices = (list, selected, onPick) => choices(list.map((c) => [c.id, c.label, c.color]), selected, onPick, 'Catégorie');

export function openEntryEditor(entry) {
  const c = config();
  const value = { ...entry };
  const amount = input({ type: 'text', inputmode: 'decimal', value: (entry.amount / 100).toFixed(2).replace('.', ','), 'aria-label': 'Montant en euros' });
  const date = input({ type: 'date', value: entry.date, 'aria-label': 'Date' });
  const note = input({ type: 'text', maxlength: '120', value: entry.note || '', 'aria-label': 'Note', placeholder: 'Note (facultatif)' });
  const catBox = h('div');
  const paintCats = () => fill(catBox, group('Catégorie', catChoices(value.type === 'income' ? c.incomes : c.expenses, value.category, (id) => { value.category = id; })));
  paintCats();
  form(entry.type === 'income' ? 'Revenu' : 'Dépense', () => [
    group('Type', choices([['expense', 'Dépense'], ['income', 'Revenu']], value.type, (t) => { value.type = t; value.category = ''; paintCats(); }, 'Type')),
    h('div', { class: 'fields' }, field('Montant (€)', amount), field('Date', date)),
    catBox, note,
  ], () => dispatch('money.update', { id: entry.id, fields: { type: value.type, amount: parseAmount(amount.value), category: value.category, date: date.value, note: note.value } }),
  { remove: async () => {
    await dispatch('money.trash', { id: entry.id });
    toast('Supprimé.', { actionLabel: 'Annuler', onAction: () => dispatch('money.restore', { id: entry.id }).catch(toastError) });
  } });
}

// Liste de catégories modifiable (nom, couleur, alimentation pour les dépenses).
function categoryRows(list, kind) {
  const box = h('div', { class: 'bd-cats' });
  const paint = () => fill(box, list.map((cat, i) => {
    const name = input({ type: 'text', maxlength: '30', value: cat.label, 'aria-label': `Nom de la catégorie ${i + 1} (${kind})` });
    name.addEventListener('input', () => { cat.label = name.value; });
    const colors = swatches(COLORS, cat.color, (col) => { cat.color = col; }, `Couleur de ${cat.label || 'la catégorie'}`);
    return h('div', { class: 'bd-cat' }, name, colors,
      kind === 'dépenses' ? h('label', { class: 'bd-food' }, h('input', { type: 'checkbox', checked: cat.food === true, onChange: (e) => { cat.food = e.target.checked; } }), 'Alimentation') : null,
      list.length > 1 ? button('', () => { list.splice(i, 1); paint(); }, { kind: 'secondary', symbol: 'close', 'aria-label': `Retirer ${cat.label}` }) : null);
  }));
  paint();
  return { box, add: () => { list.push({ id: '', label: '', color: COLORS[list.length % COLORS.length], food: false }); paint(); } };
}

export function openBudgetSettings() {
  const c = config();
  const expenses = c.expenses.map((x) => ({ ...x }));
  const incomes = c.incomes.map((x) => ({ ...x }));
  const monthly = input({ type: 'text', inputmode: 'decimal', value: c.monthly ? (c.monthly / 100).toFixed(2).replace('.', ',') : '', placeholder: 'Aucun', 'aria-label': 'Budget mensuel (€)' });
  const limits = expenses.map((cat) => [cat, input({ type: 'text', inputmode: 'decimal', value: c.limits[cat.id] ? (c.limits[cat.id] / 100).toFixed(2).replace('.', ',') : '', placeholder: '—', 'aria-label': `Plafond ${cat.label} (€)` })]);
  const out = categoryRows(expenses, 'dépenses');
  const inc = categoryRows(incomes, 'revenus');
  const read = (el, label) => {
    if (!el.value.trim()) return 0;
    const v = parseAmount(el.value);
    if (!Number.isFinite(v)) throw new Error(`${label} : montant non reconnu.`);
    return v;
  };
  form('Réglages du budget', () => [
    field('Budget mensuel (€, facultatif)', monthly),
    hint('Avec un budget mensuel, « Restant » = budget moins dépenses du mois. Sans budget : revenus moins dépenses.'),
    h('h3', null, 'Plafonds par catégorie (facultatif)'),
    h('div', { class: 'bd-limits' }, limits.map(([cat, el]) => field(cat.label, el))),
    h('h3', null, 'Catégories de dépenses'), out.box, button('Ajouter une catégorie', out.add, { kind: 'secondary', symbol: 'plus' }),
    h('h3', null, 'Catégories de revenus'), inc.box, button('Ajouter une catégorie', inc.add, { kind: 'secondary', symbol: 'plus' }),
  ], async () => {
    const lim = {};
    limits.forEach(([cat, el]) => { const v = read(el, cat.label); if (v && cat.id) lim[cat.id] = v; });
    await dispatch('budget.set', { monthly: read(monthly, 'Budget mensuel'), limits: lim, expenses, incomes });
    toast('Budget enregistré.');
  });
}

export const today = () => dayKey();
