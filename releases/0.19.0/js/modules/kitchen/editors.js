// Cuisine : fenêtres de saisie (produit, placard, recette, réglages) et petites briques communes.
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { button, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { form, input, area, sw, group } from '../studies/editors.js';
import { parseAmount, money } from '../budget/model.js';
import {
  config, TAGS, PLACES, parseIngredients, ingredientsToText, parseSteps, stepsToText, ingredientText, recipeCost, nice,
} from './model.js';

export const euros = (cents) => (cents ? (cents / 100).toFixed(2).replace('.', ',') : '');
export const readPrice = (el, label = 'Prix') => {
  if (!el.value.trim()) return 0;
  const v = parseAmount(el.value.replace('€', ''));
  if (!Number.isFinite(v)) throw new Error(`${label} : montant non reconnu.`);
  return v;
};
export const aisleChoices = (aisles, selected, onPick) => choices(aisles.map((a) => [a.id, a.label, a.color]), selected, onPick, 'Rayon');
export const placeChoices = (selected, onPick) => choices(PLACES, selected, onPick, 'Où');

// Plusieurs choix possibles (catégories d'une recette).
export function multiChips(options, selected, label) {
  const chosen = new Set(selected);
  const box = h('div', { class: 'chips', role: 'group', 'aria-label': label });
  const paint = () => fill(box, options.map(([id, text]) => h('button', {
    type: 'button', class: 'choice', 'aria-pressed': String(chosen.has(id)),
    onClick: () => { if (chosen.has(id)) chosen.delete(id); else chosen.add(id); paint(); },
  }, text)));
  paint();
  return { box, values: () => options.map(([id]) => id).filter((id) => chosen.has(id)) };
}

// Produit de la liste de courses (nouveau si `item` n'a pas d'id).
export function openGroceryEditor(item = {}) {
  const c = config();
  const value = { aisle: item.aisle || 'other' };
  const name = input({ type: 'text', maxlength: '80', value: item.name || '', 'aria-label': 'Produit' });
  const qty = input({ type: 'text', maxlength: '30', value: item.qty || '', placeholder: '2, 500 g, 1 l…', 'aria-label': 'Quantité' });
  const price = input({ type: 'text', inputmode: 'decimal', value: euros(item.price), placeholder: '0,00', 'aria-label': 'Prix estimé (€)' });
  const note = input({ type: 'text', maxlength: '200', value: item.note || '', placeholder: 'Note (facultatif)', 'aria-label': 'Note' });
  const isUsual = c.usual.some((u) => u.name.toLowerCase() === String(item.name || '').toLowerCase());
  let usual = isUsual;
  form(item.id ? 'Produit' : 'Nouveau produit', () => [
    field('Produit', name),
    h('div', { class: 'fields' }, field('Quantité', qty), field('Prix estimé (€)', price)),
    group('Rayon', aisleChoices(c.aisles, value.aisle, (id) => { value.aisle = id; })),
    note,
    group('Produit habituel', sw('Produit habituel (à ajouter d\'un toucher)', usual, (v) => { usual = v; })),
  ], async () => {
    const fields = { name: name.value, qty: qty.value, price: readPrice(price), aisle: value.aisle, note: note.value };
    if (item.id) await dispatch('groceries.update', { id: item.id, fields });
    else await dispatch('groceries.add', fields);
    if (usual !== isUsual || usual) {
      const rest = c.usual.filter((u) => u.name.toLowerCase() !== String(item.name || name.value).toLowerCase() && u.name.toLowerCase() !== name.value.trim().toLowerCase());
      const next = usual ? rest.concat([{ name: name.value.trim(), qty: qty.value.trim(), aisle: value.aisle, price: readPrice(price) }]) : rest;
      await dispatch('kitchen.set', { usual: next });
    }
  }, item.id ? { remove: async () => {
    await dispatch('groceries.trash', { id: item.id });
    toast('Produit retiré.', { actionLabel: 'Annuler', onAction: () => dispatch('groceries.restore', { id: item.id }).catch(toastError) });
  } } : {});
}

// Produit des placards.
export function openPantryEditor(item = {}) {
  const value = { place: item.place || 'cupboard' };
  const name = input({ type: 'text', maxlength: '80', value: item.name || '', 'aria-label': 'Produit' });
  const qty = input({ type: 'text', maxlength: '30', value: item.qty || '', placeholder: '2, 500 g…', 'aria-label': 'Quantité' });
  const expires = input({ type: 'date', value: item.expires || '', 'aria-label': 'À consommer avant' });
  const note = input({ type: 'text', maxlength: '200', value: item.note || '', placeholder: 'Note (facultatif)', 'aria-label': 'Note' });
  form(item.id ? 'Dans les placards' : 'Ajouter aux placards', () => [
    field('Produit', name),
    h('div', { class: 'fields' }, field('Quantité', qty), field('À consommer avant (facultatif)', expires)),
    group('Où', placeChoices(value.place, (id) => { value.place = id; })),
    note,
  ], async () => {
    const fields = { name: name.value, qty: qty.value, expires: expires.value, place: value.place, note: note.value };
    if (item.id) await dispatch('pantry.update', { id: item.id, fields });
    else await dispatch('pantry.add', fields);
  }, item.id ? { remove: async () => {
    await dispatch('pantry.trash', { id: item.id });
    toast('Retiré des placards.', { actionLabel: 'Annuler', onAction: () => dispatch('pantry.restore', { id: item.id }).catch(toastError) });
  } } : {});
}

// Recette : ingrédients et étapes saisis en texte, une ligne chacun, avec aperçu.
export function openRecipeEditor(recipe = {}, { onSaved } = {}) {
  const c = config();
  const title = input({ type: 'text', maxlength: '100', value: recipe.title || '', 'aria-label': 'Nom de la recette' });
  const servings = input({ type: 'number', min: '1', max: '24', inputmode: 'numeric', value: String(recipe.servings || c.servings), 'aria-label': 'Portions' });
  const prep = input({ type: 'number', min: '0', max: '1440', inputmode: 'numeric', value: recipe.prep ? String(recipe.prep) : '', placeholder: '0', 'aria-label': 'Préparation (min)' });
  const cook = input({ type: 'number', min: '0', max: '1440', inputmode: 'numeric', value: recipe.cook ? String(recipe.cook) : '', placeholder: '0', 'aria-label': 'Cuisson (min)' });
  const ingredients = area('Ingrédients', ingredientsToText(recipe.ingredients), 7, 6000);
  const steps = area('Étapes', stepsToText(recipe.steps), 7, 12000);
  const note = area('Note', recipe.note, 2, 2000);
  const tags = multiChips(TAGS, recipe.tags || [], 'Catégories');
  let favorite = recipe.favorite === true;
  const preview = h('div', { class: 'k-preview' });
  const show = () => {
    try {
      const list = parseIngredients(ingredients.value, c.aisles);
      const cost = recipeCost({ ingredients: list });
      const n = Math.max(1, Number(servings.value) || 1);
      fill(preview, list.length ? h('p', null, `${list.length} ingrédient${list.length > 1 ? 's' : ''} lu${list.length > 1 ? 's' : ''} : ${list.slice(0, 6).map(ingredientText).join(' · ')}${list.length > 6 ? ' …' : ''}`,
        cost ? h('strong', null, ` — coût estimé ${money(cost)} (${money(Math.round(cost / n))} la portion)`) : null) : null);
    } catch (e) { fill(preview, h('p', { class: 'notice ko' }, e.message)); }
  };
  ingredients.addEventListener('input', show);
  servings.addEventListener('input', show);
  show();
  form(recipe.id ? 'Modifier la recette' : 'Nouvelle recette', () => [
    field('Nom', title),
    h('div', { class: 'k-three' }, field('Portions', servings), field('Préparation (min)', prep), field('Cuisson (min)', cook)),
    group('Catégories', tags.box),
    h('label', { class: 'field' }, h('span', null, 'Ingrédients (un par ligne)'), ingredients),
    hint('Exemples : « 200 g pâtes », « 2 oignons », « 1 boîte de tomates ; 0,89 » (après le point-virgule : prix estimé, facultatif).'),
    preview,
    h('label', { class: 'field' }, h('span', null, 'Étapes (une par ligne)'), steps),
    hint('« Cuire 10 min » dans une étape lui ajoute un minuteur de 10 minutes en mode Cuisine.'),
    h('label', { class: 'field' }, h('span', null, 'Note'), note),
    group('Favorite', sw('Recette favorite', favorite, (v) => { favorite = v; })),
  ], async () => {
    const fields = {
      title: title.value, servings: Number(servings.value), prep: Number(prep.value), cook: Number(cook.value), tags: tags.values(),
      ingredients: parseIngredients(ingredients.value, c.aisles), steps: parseSteps(steps.value), note: note.value, favorite,
    };
    let id = recipe.id;
    if (id) await dispatch('recipes.update', { id, fields });
    else id = (await dispatch('recipes.add', fields)).id;
    toast('Recette enregistrée.');
    if (onSaved) onSaved(id);
  }, recipe.id ? { remove: async () => {
    await dispatch('recipes.trash', { id: recipe.id });
    if (window.location.hash === `#/cuisine/${recipe.id}`) window.location.hash = '#/cuisine/recettes';
    toast('Recette supprimée.', { actionLabel: 'Annuler', onAction: () => dispatch('recipes.restore', { id: recipe.id }).catch(toastError) });
  } } : {});
}

// Réglages : repas affichés, portions par défaut, délai « à consommer vite », produits habituels, rayons.
export function openKitchenSettings(budgetCategories = []) {
  const c = config();
  const slots = multiChips([['breakfast', 'Matin'], ['lunch', 'Midi'], ['dinner', 'Soir'], ['snack', 'Collation']], c.slots, 'Repas affichés');
  const servings = input({ type: 'number', min: '1', max: '12', inputmode: 'numeric', value: String(c.servings), 'aria-label': 'Portions par défaut' });
  const soon = input({ type: 'number', min: '0', max: '14', inputmode: 'numeric', value: String(c.soon), 'aria-label': 'Jours avant « à consommer vite »' });
  const usual = c.usual.map((u) => ({ ...u }));
  const usualBox = h('div', { class: 'chips' });
  const paintUsual = () => fill(usualBox, usual.length ? usual.map((u, i) => h('button', {
    type: 'button', class: 'choice', 'aria-label': `Retirer ${u.name} des habituels`, onClick: () => { usual.splice(i, 1); paintUsual(); },
  }, `${u.name} ✕`)) : hint('Aucun produit habituel : coche « Produit habituel » dans la fenêtre d\'un produit.'));
  paintUsual();
  let food = c.foodCategory;
  form('Réglages de la cuisine', () => [
    group('Repas affichés dans la semaine', slots.box),
    h('div', { class: 'fields' }, field('Portions par défaut', servings), field('« À consommer vite » : jours avant la date', soon)),
    budgetCategories.length ? group('Catégorie du budget pour les courses', choices(budgetCategories.map((x) => [x.id, x.label, x.color]), food || budgetCategories[0].id, (id) => { food = id; }, 'Catégorie du budget')) : null,
    h('h3', null, 'Produits habituels'), usualBox,
  ], async () => {
    await dispatch('kitchen.set', { slots: slots.values(), servings: Number(servings.value), soon: Number(soon.value), usual, foodCategory: food || '' });
    toast('Réglages de la cuisine enregistrés.');
  });
}

export const todayKey = () => dayKey();
export { nice };
