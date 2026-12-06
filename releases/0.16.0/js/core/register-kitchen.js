// Actions de la Cuisine (J11) : courses, recettes, repas, placards (corbeille, annulables) ; réglage « kitchen » (journalisé).
import { defineAction } from './actions.js';
import { add, update, trash, untrash, all, isLive } from '../data/repo.js';
import { data } from '../data/db.js';
import { getSetting, setSetting } from '../data/settings.js';
import { cleanEntry } from '../modules/budget/model.js';
import {
  cleanGrocery, cleanRecipe, cleanMeal, cleanPantry, cleanConfig, sameProduct, addQty, placeFor,
} from '../modules/kitchen/model.js';

async function merged(store, id, change, clean) {
  const current = await data.get(store, id);
  if (!current) throw new Error('Élément introuvable.');
  const next = clean({ ...current, ...change(current) });
  return update(store, id, () => next);
}

function crud(store, clean) {
  defineAction(`${store}.add`, { run: (fields) => add(store, clean(fields)) });
  defineAction(`${store}.update`, { run: ({ id, fields }) => merged(store, id, () => fields, clean) });
  defineAction(`${store}.trash`, { run: ({ id }) => trash(store, id) });
  defineAction(`${store}.restore`, { run: ({ id }) => untrash(store, id) });
  defineAction(`${store}.restoreMany`, {
    async run({ ids }) {
      for (const id of ids) await untrash(store, id);
      return true;
    },
  });
}

export function registerKitchenActions() {
  crud('groceries', cleanGrocery);
  crud('recipes', cleanRecipe);
  crud('meals', cleanMeal);
  crud('pantry', cleanPantry);

  // Plusieurs produits d'un coup (repas, recette, habituels) : un produit déjà sur la liste (pas encore acheté)
  // voit sa quantité et son prix additionnés au lieu d'apparaître deux fois.
  defineAction('groceries.addMany', {
    async run({ items }) {
      const list = items.map(cleanGrocery);
      const open = (await all('groceries')).filter((g) => isLive(g) && !g.done).map((g) => ({ ...g }));
      let added = 0;
      let merged = 0;
      for (const item of list) {
        const same = open.find((g) => sameProduct(g.name, item.name));
        if (same) {
          const next = cleanGrocery({ ...same, qty: addQty(same.qty, item.qty), price: (same.price || 0) + (item.price || 0),
            note: [same.note, item.note].filter(Boolean).join(' · ').slice(0, 200) });
          await update('groceries', same.id, () => next);
          Object.assign(same, next);
          merged += 1;
        } else {
          const made = await add('groceries', item);
          open.push(made);
          added += 1;
        }
      }
      return { added, merged };
    },
  });

  defineAction('groceries.toggle', {
    run: ({ id }) => merged('groceries', id, (g) => ({ done: !g.done, doneAt: g.done ? 0 : Date.now() }), cleanGrocery),
  });

  // Courses terminées : les produits achetés quittent la liste (corbeille), et au choix :
  // dépense enregistrée dans le Budget, produits rangés dans les placards.
  defineAction('groceries.finish', {
    async run({ ids, expense, store }) {
      const bought = [];
      for (const id of ids) {
        const g = await data.get('groceries', id);
        if (g && isLive(g)) bought.push(g);
      }
      const entry = expense ? cleanEntry({ type: 'expense', ...expense }) : null;
      for (const g of bought) await trash('groceries', g.id);
      let money = null;
      if (entry) money = (await add('money', entry)).id;
      const pantry = [];
      if (store) {
        for (const g of bought) pantry.push((await add('pantry', cleanPantry({ name: g.name, qty: g.qty, place: placeFor(g.aisle) }))).id);
      }
      return { groceries: bought.map((g) => g.id), money, pantry };
    },
  });
  // Annuler « Courses terminées ».
  defineAction('groceries.unfinish', {
    async run({ groceries, money, pantry }) {
      for (const id of groceries) await untrash('groceries', id);
      if (money) await trash('money', money);
      for (const id of pantry || []) await trash('pantry', id);
      return true;
    },
  });

  defineAction('meals.setCooked', { run: ({ id, cooked }) => merged('meals', id, () => ({ cooked: cooked === true }), cleanMeal) });

  defineAction('kitchen.set', {
    check: (values) => cleanConfig({ ...getSetting('kitchen', {}), ...values }),
    key: () => 'kitchen',
    current: () => getSetting('kitchen', {}),
    describe: () => 'Réglages de la cuisine modifiés',
    async run(values) {
      await setSetting('kitchen', values);
      return true;
    },
    revert: (previous) => setSetting('kitchen', previous),
  });
}
