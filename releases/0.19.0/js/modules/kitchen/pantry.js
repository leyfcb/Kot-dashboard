// Cuisine : placards (inventaire, cahier des charges §5B, facultatif) et anti-gaspillage (§5C) :
// à consommer vite, recettes possibles avec ce qu'il y a, ingrédients manquants vers la liste de courses.
import { h } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { button, card, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { money } from '../budget/model.js';
import { PLACES, expiringSoon, expiryText, daysLeft, suggestions, costPerServing, ingredientText, amountText } from './model.js';
import { openPantryEditor } from './editors.js';

function pantryRow(p, today, soon) {
  const d = daysLeft(p.expires, today);
  const level = d == null ? '' : d < 0 ? ' k-expired' : d <= soon ? ' k-soon' : '';
  return h('li', { class: `k-item${level}`, 'data-pantry': p.id },
    h('button', { type: 'button', class: 'k-item-main', onClick: () => openPantryEditor(p) },
      h('strong', null, p.qty ? `${p.qty} ${p.name}` : p.name),
      p.expires ? h('small', null, expiryText(p, today)) : null),
    h('button', {
      type: 'button', class: 'btn secondary', 'aria-label': `Fini : ${p.name}`,
      onClick: async () => {
        try {
          await dispatch('pantry.trash', { id: p.id });
          toast(`${p.name} : fini.`, { actionLabel: 'Annuler', onAction: () => dispatch('pantry.restore', { id: p.id }).catch(toastError) });
        } catch (e) { toastError(e); }
      },
    }, 'Fini'));
}

export function pantryView(d) {
  const c = d.config;
  const today = dayKey();
  const urgent = expiringSoon(d.pantry, today, c.soon);
  const ideas = suggestions(d.recipes, d.pantry, today, c.soon);
  return h('div', { class: 'flow' },
    h('div', { class: 'actions' }, button('Ajouter aux placards', () => openPantryEditor({}), { symbol: 'plus', 'data-action': 'add-pantry' })),
    urgent.length ? card('À consommer vite', h('ul', { class: 'k-items k-urgent' }, urgent.map((p) => pantryRow(p, today, c.soon)))) : null,
    card('Idées avec ce que tu as', ideas.length
      ? h('ul', { class: 'k-ideas' }, ideas.map((x) => h('li', { 'data-idea': x.recipe.id },
        h('a', { href: `#/cuisine/${x.recipe.id}` }, h('strong', null, x.recipe.title),
          h('small', null, `${x.have}/${x.total} ingrédients${x.saves.length ? ` · utilise ${x.saves.join(', ')}` : ''}${costPerServing(x.recipe) ? ` · ${money(costPerServing(x.recipe))} la portion` : ''}`)),
        x.missing.length ? h('div', { class: 'k-missing' }, h('small', null, `Il manque : ${x.missing.map(ingredientText).join(', ')}`),
          button('Ajouter à la liste', () => dispatch('groceries.addMany', {
            items: x.missing.map((i) => ({ name: i.name, qty: amountText(i), aisle: i.aisle, price: i.price, note: `Pour : ${x.recipe.title}` })),
          }).then((r) => toast(`${r.added + r.merged} produit${r.added + r.merged > 1 ? 's' : ''} sur la liste.`)).catch(toastError), { kind: 'secondary', symbol: 'plus' }))
          : h('small', { class: 'k-all' }, 'Tout est là.'))))
      : hint(d.pantry.length ? 'Aucune recette faisable avec ce que tu as (3 ingrédients manquants au plus).' : 'Ajoute ce que tu as dans tes placards : KOT te proposera des recettes qui l\'utilisent, en commençant par ce qui périme.')),
    PLACES.map(([id, label]) => {
      const list = d.pantry.filter((p) => p.place === id).sort((a, b) => (a.expires || '9999').localeCompare(b.expires || '9999') || a.name.localeCompare(b.name, 'fr'));
      return card(label, list.length ? h('ul', { class: 'k-items' }, list.map((p) => pantryRow(p, today, c.soon))) : hint('Rien ici.'));
    }),
    hint('Les placards sont facultatifs : la liste de courses fonctionne sans eux.'));
}
