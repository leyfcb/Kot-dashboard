// Actions du Temps : temps enregistrés (corbeille, annulables) et réglage « time » (journalisé).
import { defineAction } from './actions.js';
import { add, update, trash, untrash } from '../data/repo.js';
import { data } from '../data/db.js';
import { getSetting, setSetting } from '../data/settings.js';
import { cleanLog, cleanConfig } from '../modules/time/model.js';

async function merged(id, fields) {
  const current = await data.get('timelogs', id);
  if (!current) throw new Error('Élément introuvable.');
  const next = cleanLog({ ...current, ...fields });
  return update('timelogs', id, () => next);
}

export function registerTimeActions() {
  defineAction('timelogs.add', { run: (fields) => add('timelogs', cleanLog(fields)) });
  defineAction('timelogs.update', { run: ({ id, fields }) => merged(id, fields) });
  defineAction('timelogs.trash', { run: ({ id }) => trash('timelogs', id) });
  defineAction('timelogs.restore', { run: ({ id }) => untrash('timelogs', id) });
  defineAction('time.set', {
    check: (values) => cleanConfig({ ...getSetting('time', {}), ...values }),
    key: () => 'time',
    current: () => getSetting('time', {}),
    describe: () => 'Réglages du temps modifiés',
    async run(values) {
      await setSetting('time', values);
      return true;
    },
    revert: (previous) => setSetting('time', previous),
  });
}
