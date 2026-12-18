// Cuisine : liste de courses (utilisable seule, cahier des charges §5A) — rayons, produits habituels, prix estimés,
// total, courses terminées (dépense dans le Budget, rangement dans les placards, au choix).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { moduleById, isEnabled } from '../../core/modules.js';
import { openModal } from '../../ui/modal.js';
import { button, card, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { field } from '../agenda/editor.js';
import { input } from '../studies/editors.js';
import { money, config as budgetConfig } from '../budget/model.js';
import { quickGrocery, sameProduct } from './model.js';
import { openGroceryEditor, euros, readPrice } from './editors.js';

const tint = (el, color) => { el.style.setProperty('--aisle', color); return el; };

export function foodCategory(c) {
  const b = budgetConfig();
  return b.expenses.find((x) => x.id === c.foodCategory) || b.expenses.find((x) => x.food) || b.expenses[0];
}

function quickAdd(c) {
  const line = input({ type: 'text', maxlength: '120', placeholder: '« 2 l lait ; 1,80 » ou « pâtes »', 'aria-label': 'Produit à ajouter' });
  const problem = h('p', { class: 'notice ko', hidden: true });
  const save = async () => {
    if (!line.value.trim()) return;
    try {
      const item = quickGrocery(line.value, c.aisles);
      await dispatch('groceries.addMany', { items: [item] });
      line.value = '';
      problem.hidden = true;
      line.focus();
    } catch (e) {
      problem.hidden = false;
      problem.textContent = e.message;
    }
  };
  line.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  return card('Ajouter à la liste',
    h('div', { class: 'k-add' }, line, button('Ajouter', save, { symbol: 'plus', 'data-action': 'add-grocery' })),
    problem,
    hint('Quantité devant, prix estimé après un point-virgule (facultatifs). Le rayon est deviné ; touche un produit pour le changer.'));
}

function usualCard(c, open) {
  if (!c.usual.length) return null;
  return card('Produits habituels', h('div', { class: 'chips' }, c.usual.map((u) => {
    const there = open.some((g) => sameProduct(g.name, u.name));
    return h('button', {
      type: 'button', class: 'choice', 'aria-pressed': String(there), 'data-usual': u.name,
      onClick: () => (there ? toast(`${u.name} est déjà sur la liste.`) : dispatch('groceries.addMany', { items: [{ ...u }] }).catch(toastError)),
    }, there ? `✓ ${u.name}` : `+ ${u.name}`);
  })));
}

function itemRow(g) {
  return h('li', { class: `k-item${g.done ? ' k-done' : ''}`, 'data-grocery': g.id },
    h('button', {
      type: 'button', class: 'k-check', 'aria-pressed': String(g.done), 'aria-label': `${g.done ? 'Remettre' : 'Acheté'} : ${g.name}`,
      onClick: () => dispatch('groceries.toggle', { id: g.id }).catch(toastError),
    }, h('i')),
    h('button', { type: 'button', class: 'k-item-main', onClick: () => openGroceryEditor(g) },
      h('strong', null, g.qty ? `${g.qty} ${g.name}` : g.name), g.note ? h('small', null, g.note) : null),
    g.price ? h('span', { class: 'k-price' }, money(g.price)) : null);
}

function finish(items, c) {
  const bought = items.filter((g) => g.done);
  const sum = bought.reduce((s, g) => s + (g.price || 0), 0);
  const withBudget = isEnabled(moduleById('budget'));
  const cat = withBudget ? foodCategory(c) : null;
  const amount = input({ type: 'text', inputmode: 'decimal', value: euros(sum), placeholder: '0,00', 'aria-label': 'Montant payé (€)' });
  const toBudget = h('input', { type: 'checkbox', checked: withBudget });
  const toPantry = h('input', { type: 'checkbox' });
  openModal('Courses terminées', (close) => {
    const problem = h('p', { class: 'notice ko', hidden: true });
    const go = button('Terminer', async () => {
      go.disabled = true;
      try {
        const paid = toBudget.checked ? readPrice(amount, 'Montant payé') : 0;
        if (toBudget.checked && !paid) throw new Error('Indique le montant payé, ou décoche le Budget.');
        const done = await dispatch('groceries.finish', {
          ids: bought.map((g) => g.id),
          expense: toBudget.checked ? { amount: paid, category: cat.id, date: dayKey(), note: 'Courses' } : null,
          store: toPantry.checked,
        });
        close();
        toast(`${bought.length} produit${bought.length > 1 ? 's' : ''} retiré${bought.length > 1 ? 's' : ''} de la liste${done.money ? `, ${money(paid)} dans le Budget` : ''}${done.pantry.length ? ', rangés dans les placards' : ''}.`,
          { actionLabel: 'Annuler', onAction: () => dispatch('groceries.unfinish', done).catch(toastError) });
      } catch (e) {
        go.disabled = false;
        problem.hidden = false;
        problem.textContent = e.message;
      }
    }, { 'data-action': 'finish-shopping' });
    return [
      h('p', null, `${bought.length} produit${bought.length > 1 ? 's' : ''} acheté${bought.length > 1 ? 's' : ''} quitte${bought.length > 1 ? 'nt' : ''} la liste. Ce qui n'est pas coché y reste.`),
      withBudget ? h('label', { class: 'check-line' }, toBudget, ` Enregistrer la dépense dans le Budget (${cat.label})`) : null,
      withBudget ? field('Montant payé (€)', amount) : null,
      h('label', { class: 'check-line' }, toPantry, ' Ranger ces produits dans les placards'),
      problem,
      h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }), go),
    ];
  });
}

export function groceriesView(d, { fromMeals }) {
  const c = d.config;
  const items = d.groceries;
  const open = items.filter((g) => !g.done);
  const total = items.reduce((s, g) => s + (g.price || 0), 0);
  const left = open.reduce((s, g) => s + (g.price || 0), 0);
  const priced = items.filter((g) => g.price).length;
  const byAisle = c.aisles.map((a) => ({ a, list: items.filter((g) => g.aisle === a.id || (a.id === 'other' && !c.aisles.some((x) => x.id === g.aisle))) }))
    .filter((x) => x.list.length);
  const done = items.filter((g) => g.done).length;
  return h('div', { class: 'flow' },
    quickAdd(c),
    card(null, h('div', { class: 'k-totals' },
      h('p', { class: 'k-total', 'data-total': String(total), 'data-left': String(left) },
        h('small', null, 'Coût estimé'), h('strong', null, money(total))),
      h('p', null, `${open.length} à acheter${done ? ` · ${done} dans le panier` : ''}${left !== total ? ` · reste ${money(left)}` : ''}`),
      priced < items.length && items.length ? hint(`${items.length - priced} produit${items.length - priced > 1 ? 's' : ''} sans prix estimé (non compté${items.length - priced > 1 ? 's' : ''}).`) : null),
    h('div', { class: 'actions' },
      button('Depuis les repas de la semaine', fromMeals, { kind: 'secondary', symbol: 'agenda', 'data-action': 'from-meals' }),
      done ? button(`Courses terminées (${done})`, () => finish(items, c), { 'data-action': 'open-finish' }) : null)),
    usualCard(c, open),
    items.length ? byAisle.map(({ a, list }) => tint(card(null,
      h('h2', { class: 'k-aisle' }, h('i', { class: 'k-dot' }), a.label, h('small', null, ` ${list.filter((g) => !g.done).length}/${list.length}`)),
      h('ul', { class: 'k-items' }, list.slice().sort((x, y) => (x.done - y.done) || x.name.localeCompare(y.name, 'fr')).map(itemRow))), a.color))
      : card('Liste vide', hint('Ajoute un produit ci-dessus, un produit habituel, ou fais la liste depuis les repas de la semaine.')));
}
