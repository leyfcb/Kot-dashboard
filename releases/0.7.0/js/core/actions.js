// Toute modification passe par une action nommée (l'interface aujourd'hui, un assistant
// plus tard). Les changements de réglages sont inscrits au journal et annulables.
import { add, all, update } from '../data/repo.js';
import { data } from '../data/db.js';

export const JOURNAL_LIMIT = 100;
const registry = new Map();

export function defineAction(name, definition) {
  registry.set(name, definition);
}

async function trimJournal() {
  const rows = (await all('journal')).sort((a, b) => b.createdAt - a.createdAt);
  const old = rows.slice(JOURNAL_LIMIT);
  if (!old.length) return;
  await data.transaction(['journal'], 'readwrite', (tx) => {
    old.forEach((r) => tx.objectStore('journal').delete(r.id));
  });
}

// Les actions s'exécutent l'une après l'autre : deux touchers rapprochés ne s'écrasent pas.
let queue = Promise.resolve();
function inOrder(task) {
  const turn = queue.then(task);
  queue = turn.catch(() => {});
  return turn;
}

export const dispatch = (name, params) => inOrder(() => apply(name, params));

async function apply(name, params) {
  const action = registry.get(name);
  if (!action) throw new Error(`Action inconnue : ${name}`);
  const clean = action.check ? action.check(params) : params;
  if (!action.revert) return action.run(clean);
  // Action de réglage : on garde la valeur précédente pour pouvoir revenir en arrière.
  const previous = action.current(clean);
  const next = await action.run(clean);
  if (next === false) return false;
  await add('journal', { action: name, key: action.key(clean), label: action.describe(clean), previous });
  await trimJournal();
  return true;
}

// Du plus récent au plus ancien. Seul le dernier changement non annulé d'un même
// réglage est annulable, pour que « Annuler » ait toujours un effet clair.
export async function history() {
  const rows = (await all('journal')).filter((r) => !r.deletedAt).sort((a, b) => b.createdAt - a.createdAt);
  const seen = new Set();
  return rows.map((row) => {
    const canUndo = !row.undoneAt && !seen.has(row.key) && registry.has(row.action);
    if (!row.undoneAt) seen.add(row.key);
    return { ...row, canUndo };
  });
}

export const undo = (id) => inOrder(async () => {
  const entry = (await history()).find((r) => r.id === id);
  if (!entry || !entry.canUndo) throw new Error('Ce changement ne peut plus être annulé.');
  await registry.get(entry.action).revert(entry.previous, entry.key);
  await update('journal', id, () => ({ undoneAt: Date.now() }));
});
