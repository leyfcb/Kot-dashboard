// Cuisine : bibliothèque de recettes (cahier des charges §6) — recherche, catégories, fiche, coût par portion,
// ingrédients vers la liste de courses, planifier, mode Cuisine.
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { openModal } from '../../ui/modal.js';
import { button, card, hint, pageHeader } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { toast, toastError } from '../../ui/toast.js';
import { money } from '../budget/model.js';
import {
  TAGS, tagLabel, fold, totalTime, timeText, recipeCost, costPerServing, ingredientText, recipeShopping, amountText,
} from './model.js';
import { openRecipeEditor } from './editors.js';

const state = { search: '', tag: '' };

export function recipeFacts(r) {
  const parts = [];
  const t = totalTime(r);
  if (t) parts.push(timeText(t));
  const cps = costPerServing(r);
  if (cps) parts.push(`${money(cps)} la portion`);
  parts.push(`${r.servings} portion${r.servings > 1 ? 's' : ''}`);
  return parts.join(' · ');
}

export function recipeRow(r, onPick) {
  const props = onPick ? { type: 'button', class: 'k-recipe', 'data-recipe': r.id, onClick: () => onPick(r) } : { class: 'k-recipe', href: `#/cuisine/${r.id}`, 'data-recipe': r.id };
  return h(onPick ? 'button' : 'a', props,
    h('span', { class: 'k-recipe-text' }, h('strong', null, `${r.favorite ? '★ ' : ''}${r.title}`), h('small', null, recipeFacts(r)),
      r.tags.length ? h('span', { class: 'k-tags' }, r.tags.map((t) => h('span', { class: 'tag' }, tagLabel(t)))) : null),
    onPick ? null : icon('next'));
}

export function filterRecipes(recipes, search, tag) {
  const words = fold(search).split(' ').filter(Boolean);
  return recipes.filter((r) => (!tag || r.tags.includes(tag))
    && words.every((w) => fold(`${r.title} ${r.ingredients.map((i) => i.name).join(' ')}`).includes(w)))
    .sort((a, b) => (b.favorite - a.favorite) || a.title.localeCompare(b.title, 'fr'));
}

// Recherche et filtre réutilisés par la fenêtre de choix d'un repas.
export function recipeBrowser(recipes, { onPick, keep = state } = {}) {
  const list = h('div', { class: 'k-recipes' });
  const search = h('input', { type: 'search', value: keep.search, placeholder: 'Chercher (nom, ingrédient)', 'aria-label': 'Chercher une recette', autocomplete: 'off' });
  const tags = h('div', { class: 'chips', role: 'group', 'aria-label': 'Catégorie' });
  const paint = () => {
    const found = filterRecipes(recipes, keep.search, keep.tag);
    fill(list, found.length ? found.map((r) => recipeRow(r, onPick)) : hint(recipes.length ? 'Aucune recette ne correspond.' : 'Aucune recette pour l\'instant.'));
    fill(tags, [['', 'Toutes']].concat(TAGS).filter(([id]) => !id || recipes.some((r) => r.tags.includes(id))).map(([id, label]) => h('button', {
      type: 'button', class: 'choice', 'aria-pressed': String(keep.tag === id), onClick: () => { keep.tag = id; paint(); },
    }, label)));
  };
  search.addEventListener('input', () => { keep.search = search.value; paint(); });
  paint();
  return h('div', { class: 'flow' }, search, tags, list);
}

export function recipesView(d) {
  return h('div', { class: 'flow' },
    h('div', { class: 'actions' }, button('Nouvelle recette', () => openRecipeEditor({}, { onSaved: (id) => { window.location.hash = `#/cuisine/${id}`; } }), { symbol: 'plus', 'data-action': 'new-recipe' })),
    card(null, recipeBrowser(d.recipes)));
}

// Ajoute les ingrédients (pour n portions) à la liste ; ceux déjà dans les placards sont décochés.
export function openIngredientsToList(recipe, servings, pantry) {
  const lines = recipeShopping(recipe, servings, pantry);
  const picked = lines.map((l) => !l.have);
  openModal(`Ingrédients de « ${recipe.title} »`, (close) => [
    h('p', null, `Pour ${servings} portion${servings > 1 ? 's' : ''}. Décoche ce que tu as déjà.`),
    h('ul', { class: 'k-pick' }, lines.map((l, i) => h('li', null, h('label', { class: 'check-line' },
      h('input', { type: 'checkbox', checked: picked[i], onChange: (e) => { picked[i] = e.target.checked; } }),
      ` ${[l.qty, l.name].filter(Boolean).join(' ')}${l.have ? ' (déjà là ?)' : ''}`)))),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }), button('Ajouter à la liste', async () => {
      const items = lines.filter((_, i) => picked[i]).map(({ name, qty, aisle, price, note }) => ({ name, qty, aisle, price, note }));
      if (!items.length) { toast('Rien de coché.'); return; }
      try {
        const r = await dispatch('groceries.addMany', { items });
        close();
        toast(`${r.added} ajouté${r.added > 1 ? 's' : ''} à la liste${r.merged ? `, ${r.merged} complété${r.merged > 1 ? 's' : ''}` : ''}.`);
      } catch (e) { toastError(e); }
    }, { 'data-action': 'ingredients-to-list' })),
  ]);
}

export function recipePage(page, recipe, d, { plan, cook }) {
  const cost = recipeCost(recipe);
  const facts = [
    recipe.prep ? `Préparation ${timeText(recipe.prep)}` : null,
    recipe.cook ? `Cuisson ${timeText(recipe.cook)}` : null,
    `${recipe.servings} portion${recipe.servings > 1 ? 's' : ''}`,
    cost ? `Coût estimé ${money(cost)} (${money(costPerServing(recipe))} la portion)` : null,
  ].filter(Boolean);
  fill(page, h('div', { class: 'kitchen' },
    pageHeader(`${recipe.favorite ? '★ ' : ''}${recipe.title}`, { back: '#/cuisine/recettes', subtitle: facts.join(' · ') }),
    recipe.tags.length ? h('div', { class: 'k-tags' }, recipe.tags.map((t) => h('span', { class: 'tag' }, tagLabel(t)))) : null,
    h('div', { class: 'actions' },
      button('Cuisiner', () => cook(recipe), { symbol: 'kitchen', 'data-action': 'cook' }),
      button('Planifier', () => plan(recipe), { kind: 'secondary', symbol: 'agenda', 'data-action': 'plan-recipe' }),
      button('Ingrédients → courses', () => openIngredientsToList(recipe, recipe.servings, d.pantry), { kind: 'secondary', symbol: 'plus', 'data-action': 'recipe-to-list' }),
      button('Modifier', () => openRecipeEditor(recipe), { kind: 'secondary', 'data-action': 'edit-recipe' })),
    card('Ingrédients', recipe.ingredients.length
      ? h('ul', { class: 'k-ingredients' }, recipe.ingredients.map((i) => h('li', null,
        h('span', null, amountText(i) ? h('strong', null, `${amountText(i)} `) : null, i.name), i.price ? h('small', null, money(i.price)) : null)))
      : hint('Aucun ingrédient.')),
    card('Étapes', recipe.steps.length
      ? h('ol', { class: 'k-steps' }, recipe.steps.map((s) => h('li', null, s.text, s.minutes ? h('span', { class: 'tag' }, `⏱ ${timeText(s.minutes)}`) : null)))
      : hint('Aucune étape.')),
    recipe.note ? card('Note', h('p', { class: 'k-note' }, recipe.note)) : null));
}

export { ingredientText };
