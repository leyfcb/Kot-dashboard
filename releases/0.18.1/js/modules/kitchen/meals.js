// Cuisine : repas de la semaine (cahier des charges §6) — calendrier des repas, choix d'une recette ou d'un repas libre,
// portions, « fait », liste de courses tirée des repas (ingrédients déjà là décochés).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { openModal, closeModal } from '../../ui/modal.js';
import { button, card, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { input, group } from '../studies/editors.js';
import { money } from '../budget/model.js';
import { SLOTS, slotLabel, weekDays, mondayOf, shiftDay, shoppingFromMeals, costPerServing, totalTime, timeText } from './model.js';
import { recipeBrowser } from './recipes.js';
import { openRecipeEditor } from './editors.js';

export const week = { monday: '' };
const dayName = (day) => {
  const t = new Date(`${day}T12:00:00`).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'short' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const shortName = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' });

// Choisir ce qu'on mange (recette ou texte libre) pour un jour et un repas.
export function openMealPicker(d, { date, slot, meal = null, recipe = null }) {
  const c = d.config;
  const value = { date, slot, servings: meal ? meal.servings : (recipe ? recipe.servings : c.servings) };
  const servings = input({ type: 'number', min: '1', max: '24', inputmode: 'numeric', value: String(value.servings), 'aria-label': 'Portions' });
  const free = input({ type: 'text', maxlength: '100', value: meal && !meal.recipe ? meal.title : '', placeholder: 'Restes, resto U, sandwich…', 'aria-label': 'Autre chose' });
  const dayInput = input({ type: 'date', value: date, 'aria-label': 'Jour' });
  const save = async (fields) => {
    const all = { date: dayInput.value, slot: value.slot, servings: Number(servings.value), ...fields };
    if (meal) await dispatch('meals.update', { id: meal.id, fields: all });
    else await dispatch('meals.add', all);
    closeModal();
    toast(`${slotLabel(all.slot)} du ${shortName(all.date)} : ${fields.title || (d.recipes.find((r) => r.id === fields.recipe) || {}).title || ''}.`);
  };
  const pick = (r) => save({ recipe: r.id, title: '' }).catch(toastError);
  openModal(recipe ? `Planifier « ${recipe.title} »` : `${slotLabel(slot)} · ${shortName(date)}`, (close) => [
    h('div', { class: 'fields' }, field('Jour', dayInput), field('Portions', servings)),
    group('Repas', choices(SLOTS, value.slot, (s) => { value.slot = s; }, 'Repas')),
    recipe ? h('div', { class: 'actions' }, button(`Planifier « ${recipe.title} »`, () => pick(recipe), { 'data-action': 'confirm-plan' }))
      : h('div', { class: 'flow' },
        h('h3', null, 'Une recette'),
        d.recipes.length ? recipeBrowser(d.recipes, { onPick: pick, keep: { search: '', tag: '' } }) : hint('Aucune recette : crée-en une, ou écris ce que tu manges ci-dessous.'),
        button('Nouvelle recette', () => { close(); openRecipeEditor({}, { onSaved: (id) => dispatch(meal ? 'meals.update' : 'meals.add', meal ? { id: meal.id, fields: { recipe: id, title: '' } } : { date: dayInput.value, slot: value.slot, servings: Number(servings.value), recipe: id }).catch(toastError) }); }, { kind: 'secondary', symbol: 'plus' }),
        h('h3', null, 'Ou autre chose'),
        h('div', { class: 'k-add' }, free, button('Enregistrer', () => save({ recipe: '', title: free.value }).catch(toastError), { kind: 'secondary', 'data-action': 'save-free-meal' }))),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })),
  ]);
}

// Fiche d'un repas planifié.
function openMealSheet(d, meal, { cook }) {
  const recipe = d.recipes.find((r) => r.id === meal.recipe);
  openModal(`${slotLabel(meal.slot)} · ${shortName(meal.date)}`, (close) => [
    h('p', null, h('strong', null, recipe ? recipe.title : meal.title), recipe ? h('small', null, ` — ${meal.servings} portion${meal.servings > 1 ? 's' : ''}${costPerServing(recipe) ? ` · ${money(costPerServing(recipe) * meal.servings)}` : ''}`) : null),
    h('div', { class: 'actions' },
      recipe ? button('Cuisiner', () => { close(); cook(recipe, meal); }, { symbol: 'kitchen', 'data-action': 'cook-meal' }) : null,
      recipe ? button('Voir la recette', () => { close(); window.location.hash = `#/cuisine/${recipe.id}`; }, { kind: 'secondary' }) : null,
      button(meal.cooked ? 'Pas encore fait' : 'Fait', () => { close(); dispatch('meals.setCooked', { id: meal.id, cooked: !meal.cooked }).catch(toastError); }, { kind: 'secondary', 'data-action': 'meal-done' }),
      button('Changer', () => { close(); openMealPicker(d, { date: meal.date, slot: meal.slot, meal }); }, { kind: 'secondary', 'data-action': 'meal-change' }),
      button('Retirer', async () => {
        close();
        try {
          await dispatch('meals.trash', { id: meal.id });
          toast('Repas retiré.', { actionLabel: 'Annuler', onAction: () => dispatch('meals.restore', { id: meal.id }).catch(toastError) });
        } catch (e) { toastError(e); }
      }, { kind: 'danger', 'data-action': 'meal-remove' })),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })),
  ]);
}

// Liste de courses tirée des repas d'aujourd'hui jusqu'à la fin de la semaine affichée.
export function openShoppingFromMeals(d) {
  const today = dayKey();
  const monday = week.monday || mondayOf(today);
  const from = monday > today ? monday : today;
  const to = shiftDay(monday, 6);
  const lines = shoppingFromMeals(d.meals, d.recipes, from, to, d.pantry);
  const picked = lines.map((l) => !l.have);
  const count = d.meals.filter((m) => m.recipe && m.date >= from && m.date <= to && !m.cooked).length;
  openModal('Liste de courses depuis les repas', (close) => [
    h('p', null, `Repas avec recette du ${shortName(from)} au ${shortName(to)} : ${count}. Décoche ce que tu as déjà${d.pantry.length ? ' (ce qui est dans les placards est déjà décoché)' : ''}.`),
    lines.length ? h('ul', { class: 'k-pick' }, lines.map((l, i) => h('li', null, h('label', { class: 'check-line' },
      h('input', { type: 'checkbox', checked: picked[i], onChange: (e) => { picked[i] = e.target.checked; } }),
      ` ${[l.qty, l.name].filter(Boolean).join(' ')}`, h('small', null, ` ${l.note}`)))))
      : hint('Aucun ingrédient : planifie des repas avec une recette dans « Repas ».'),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }), lines.length ? button('Ajouter à la liste', async () => {
      const items = lines.filter((_, i) => picked[i]).map(({ name, qty, aisle, price, note }) => ({ name, qty, aisle, price, note }));
      if (!items.length) { toast('Rien de coché.'); return; }
      try {
        const r = await dispatch('groceries.addMany', { items });
        close();
        toast(`${r.added} ajouté${r.added > 1 ? 's' : ''} à la liste${r.merged ? `, ${r.merged} complété${r.merged > 1 ? 's' : ''}` : ''}.`);
      } catch (e) { toastError(e); }
    }, { 'data-action': 'meals-to-list' }) : null),
  ]);
}

export function mealsView(d, { cook, redraw }) {
  const c = d.config;
  const today = dayKey();
  if (!week.monday) week.monday = mondayOf(today);
  const days = weekDays(week.monday);
  const byKey = new Map();
  d.meals.filter((m) => m.date >= days[0] && m.date <= days[6]).forEach((m) => {
    const k = `${m.date}|${m.slot}`;
    byKey.set(k, (byKey.get(k) || []).concat([m]));
  });
  const slots = c.slots.slice();
  d.meals.forEach((m) => { if (m.date >= days[0] && m.date <= days[6] && !slots.includes(m.slot)) slots.push(m.slot); });
  const ordered = SLOTS.map(([id]) => id).filter((id) => slots.includes(id));
  const planned = d.meals.filter((m) => m.date >= days[0] && m.date <= days[6]);
  const cost = planned.reduce((s, m) => {
    const r = d.recipes.find((x) => x.id === m.recipe);
    return s + (r ? costPerServing(r) * m.servings : 0);
  }, 0);
  const move = (n) => { week.monday = shiftDay(week.monday, n * 7); redraw(); };
  return h('div', { class: 'flow' },
    h('div', { class: 'bd-nav' },
      button('‹', () => move(-1), { kind: 'secondary', 'aria-label': 'Semaine précédente', 'data-action': 'prev-week' }),
      h('strong', { class: 'k-week-name' }, `Semaine du ${shortName(days[0])}`),
      button('›', () => move(1), { kind: 'secondary', 'aria-label': 'Semaine suivante', 'data-action': 'next-week' }),
      week.monday !== mondayOf(today) ? button('Cette semaine', () => { week.monday = mondayOf(today); redraw(); }, { kind: 'secondary' }) : null),
    h('div', { class: 'actions' },
      button('Liste de courses depuis ces repas', () => openShoppingFromMeals(d), { symbol: 'plus', 'data-action': 'week-to-list' }),
      h('span', { class: 'k-week-cost', 'data-cost': String(cost) }, cost ? `Coût estimé des repas planifiés : ${money(cost)}` : `${planned.length} repas planifié${planned.length > 1 ? 's' : ''}`)),
    h('div', { class: 'k-week' }, days.map((day) => h('section', { class: `card k-day${day === today ? ' k-today' : ''}${day < today ? ' k-past' : ''}`, 'data-day': day },
      h('h2', null, day === today ? `Aujourd'hui · ${shortName(day)}` : dayName(day)),
      h('div', { class: 'k-slots' }, ordered.map((slot) => {
        const list = byKey.get(`${day}|${slot}`) || [];
        return h('div', { class: 'k-slot', 'data-slot': slot },
          h('small', null, slotLabel(slot)),
          list.map((m) => {
            const r = d.recipes.find((x) => x.id === m.recipe);
            return h('button', { type: 'button', class: `k-meal${m.cooked ? ' k-cooked' : ''}`, 'data-meal': m.id, onClick: () => openMealSheet(d, m, { cook }) },
              h('strong', null, `${m.cooked ? '✓ ' : ''}${r ? r.title : (m.title || 'Recette supprimée')}`),
              r ? h('small', null, [totalTime(r) ? timeText(totalTime(r)) : '', `${m.servings} portion${m.servings > 1 ? 's' : ''}`,
                costPerServing(r) ? money(costPerServing(r) * m.servings) : ''].filter(Boolean).join(' · ')) : null);
          }),
          h('button', { type: 'button', class: 'k-meal-add', 'aria-label': `Ajouter : ${slotLabel(slot)} du ${shortName(day)}`, onClick: () => openMealPicker(d, { date: day, slot }) }, list.length ? '+' : '+ Ajouter'));
      }))))),
    hint('Touche un repas pour le cuisiner, le marquer fait, le changer ou le retirer. Les repas affichés (matin, midi, soir, collation) se règlent dans ⚙.'));
}
