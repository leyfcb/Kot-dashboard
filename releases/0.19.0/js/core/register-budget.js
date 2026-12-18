// Actions du Budget : écritures (corbeille, annulables) et réglage « budget » (journalisé).
import { defineAction } from './actions.js';
import { add, update, trash, untrash } from '../data/repo.js';
import { data } from '../data/db.js';
import { getSetting, setSetting } from '../data/settings.js';
import { cleanEntry, config } from '../modules/budget/model.js';

export function registerBudgetActions() {
  defineAction('money.add', { run: (fields) => add('money', cleanEntry(fields)) });
  defineAction('money.update', {
    async run({ id, fields }) {
      const current = await data.get('money', id);
      if (!current) throw new Error('Élément introuvable.');
      const next = cleanEntry({ ...current, ...fields });
      return update('money', id, () => next);
    },
  });
  defineAction('money.trash', { run: ({ id }) => trash('money', id) });
  defineAction('money.restore', { run: ({ id }) => untrash('money', id) });
  defineAction('budget.set', {
    check: (values) => config({ ...getSetting('budget', {}), ...values }),
    key: () => 'budget',
    current: () => getSetting('budget', {}),
    describe: () => 'Réglages du budget modifiés',
    async run(values) {
      await setSetting('budget', values);
      return true;
    },
    revert: (previous) => setSetting('budget', previous),
  });
}
