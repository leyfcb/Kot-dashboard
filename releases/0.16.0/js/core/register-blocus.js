// Actions du Blocus. Suppressions = corbeille (annulables). Clôture : bilan figé (D45).
import { defineAction } from './actions.js';
import { add, update, trash, untrash } from '../data/repo.js';
import { data } from '../data/db.js';
import { cleanBlocus, cleanBlock } from '../modules/blocus/model.js';

// Contrôle avant écriture (une erreur levée pendant l'écriture ne remonterait pas proprement).
async function merged(store, id, change, clean) {
  const current = await data.get(store, id);
  if (!current) throw new Error('Élément introuvable.');
  const next = clean({ ...current, ...change(current) });
  return update(store, id, () => next);
}

export function registerBlocusActions() {
  [['blocus', cleanBlocus], ['studyblocks', cleanBlock]].forEach(([store, clean]) => {
    defineAction(`${store}.add`, { run: (fields) => add(store, clean(fields)) });
    defineAction(`${store}.update`, { run: ({ id, fields }) => merged(store, id, () => fields, clean) });
    defineAction(`${store}.trash`, { run: ({ id }) => trash(store, id) });
    defineAction(`${store}.restore`, { run: ({ id }) => untrash(store, id) });
  });
  // Un chapitre visé coché « fini » (ou décoché) dans une session.
  defineAction('studyblocks.toggleFinished', {
    run: ({ id, chapter }) => merged('studyblocks', id, (current) => {
      const finished = (current.finished || []).includes(chapter) ? current.finished.filter((c) => c !== chapter) : (current.finished || []).concat(chapter);
      return { finished };
    }, cleanBlock),
  });
  defineAction('studyblocks.setDone', { run: ({ id, done }) => update('studyblocks', id, () => ({ done: done === true })) });
  defineAction('blocus.close', {
    run: ({ id, summary }) => merged('blocus', id, () => ({ closed: true, closedAt: Date.now(), summary }), cleanBlocus),
  });
  defineAction('blocus.reopen', {
    run: ({ id }) => merged('blocus', id, () => ({ closed: false, closedAt: 0, summary: null }), cleanBlocus),
  });
}
