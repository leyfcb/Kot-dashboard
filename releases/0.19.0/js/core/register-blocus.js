// Actions du Blocus. Suppressions = corbeille (annulables). Clôture : bilan figé (D45).
// 0.19.0 : calendrier (placer, échanger, décaler), cases, jours spéciaux, pauses mises d'office.
// Rappel : une action ne doit jamais en appeler une autre par dispatch (file d'attente : blocage).
import { defineAction } from './actions.js';
import { add, update, trash, untrash, all, isLive, writeMany } from '../data/repo.js';
import { data } from '../data/db.js';
import { cleanBlocus, cleanBlock } from '../modules/blocus/model.js';
import { cleanGrid, daysOf, pausesToAdd, regridPlan, respecialPlan, dayGrid, gridOf } from '../modules/blocus/grid.js';
import { defaultGrid } from '../modules/studies/slots.js';

// Contrôle avant écriture (une erreur levée pendant l'écriture ne remonterait pas proprement).
async function merged(store, id, change, clean) {
  const current = await data.get(store, id);
  if (!current) throw new Error('Élément introuvable.');
  const next = clean({ ...current, ...change(current) });
  return update(store, id, () => next);
}

const liveBlocks = async (blocusId) => (await all('studyblocks')).filter((b) => isLive(b) && b.blocus === blocusId);
async function liveBlocus(id) {
  const b = await data.get('blocus', id);
  if (!b || !isLive(b)) throw new Error('Blocus introuvable.');
  return b;
}
// Applique des déplacements { id, to:{date,start,end} } en mémoire (pour calculer la suite sans relire).
const moved = (blocks, moves) => blocks.map((b) => {
  const m = moves.find((x) => x.id === b.id);
  return m ? { ...b, ...m.to } : b;
});
// Déplacements contrôlés : chaque session reste dans les dates de son blocus.
async function checkedMoves(moves) {
  const out = [];
  const cache = new Map();
  for (const m of moves) {
    const current = await data.get('studyblocks', m.id);
    if (!current || !isLive(current)) throw new Error('Une session a disparu entre-temps : rien n\'a été déplacé.');
    if (!cache.has(current.blocus)) cache.set(current.blocus, await data.get('blocus', current.blocus));
    const blocus = cache.get(current.blocus);
    const next = cleanBlock({ ...current, date: m.date, start: m.start, end: m.end });
    if (blocus && (next.date < blocus.from || next.date > blocus.to)) throw new Error('Ce jour est en dehors du blocus.');
    out.push({ id: m.id, fields: { date: next.date, start: next.start, end: next.end }, before: { id: m.id, date: current.date, start: current.start, end: current.end } });
  }
  return out;
}

export function registerBlocusActions() {
  ['blocus', 'studyblocks'].forEach((store) => {
    defineAction(`${store}.trash`, { run: ({ id }) => trash(store, id) });
    defineAction(`${store}.restore`, { run: ({ id }) => untrash(store, id) });
  });
  defineAction('studyblocks.add', { run: (fields) => add('studyblocks', cleanBlock(fields)) });
  defineAction('studyblocks.update', { run: ({ id, fields }) => merged('studyblocks', id, () => fields, cleanBlock) });

  // Nouveau blocus : cases de départ (ou celles choisies pour les prochains blocus) et pauses mises d'office.
  defineAction('blocus.add', {
    async run(fields) {
      const made = await add('blocus', cleanBlocus({ grid: defaultGrid(), ...fields }));
      await writeMany({ studyblocks: { added: pausesToAdd(made, [], daysOf(made)).map(cleanBlock) } });
      return made;
    },
  });
  // Dates allongées : les nouveaux jours reçoivent leurs pauses.
  defineAction('blocus.update', {
    async run({ id, fields }) {
      const before = await liveBlocus(id);
      const next = await merged('blocus', id, () => fields, cleanBlocus);
      const fresh = daysOf(next).filter((d) => d < before.from || d > before.to);
      if (fresh.length && !next.closed) await writeMany({ studyblocks: { added: pausesToAdd(next, await liveBlocks(id), fresh).map(cleanBlock) } });
      return next;
    },
  });

  // Un chapitre visé coché « fini » (ou décoché) dans une session.
  defineAction('studyblocks.toggleFinished', {
    run: ({ id, chapter }) => merged('studyblocks', id, (current) => {
      const finished = (current.finished || []).includes(chapter) ? current.finished.filter((c) => c !== chapter) : (current.finished || []).concat(chapter);
      return { finished };
    }, cleanBlock),
  });
  defineAction('studyblocks.setDone', { run: ({ id, done }) => update('studyblocks', id, () => ({ done: done === true })) });

  // Calendrier : déplacer une ou plusieurs sessions ou pauses (glisser, échanger, décaler, annuler) en une fois.
  // Renvoie les places d'avant, pour « Annuler ».
  defineAction('studyblocks.place', {
    async run({ moves }) {
      if (!Array.isArray(moves) || !moves.length) return { before: [] };
      const list = await checkedMoves(moves);
      await writeMany({ studyblocks: { changed: list.map(({ id, fields }) => ({ id, fields })) } });
      return { before: list.map((x) => x.before) };
    },
  });
  // Plusieurs éléments supprimés d'un coup (annuler des pauses mises d'office).
  defineAction('studyblocks.trashMany', {
    run: ({ ids }) => writeMany({ studyblocks: { trashed: (ids || []).slice(0, 2000) } }),
  });

  // Ancien blocus ouvert pour la première fois dans le calendrier : cases de départ et pauses mises d'office
  // là où rien n'est placé. Renvoie les pauses ajoutées (pour « Annuler »).
  defineAction('blocus.setupGrid', {
    async run({ id }) {
      const blocus = await liveBlocus(id);
      if (Array.isArray(blocus.grid) && blocus.grid.length) return { added: [] };
      const next = await merged('blocus', id, () => ({ grid: defaultGrid() }), cleanBlocus);
      if (next.closed) return { added: [] };
      const result = await writeMany({ studyblocks: { added: pausesToAdd(next, await liveBlocks(id), daysOf(next)).map(cleanBlock) } });
      return { added: ((result.added || {}).studyblocks || []).map((r) => r.id) };
    },
  });

  // Nouvelles cases : sessions et pauses des cases modifiées suivent ; pauses des cases de pause retirées : retirées ;
  // nouvelles cases de pause : remplies là où rien n'est placé.
  defineAction('blocus.setGrid', {
    async run({ id, grid, changes = [], removed = [] }) {
      const clean = cleanGrid(grid);
      const before = await liveBlocus(id);
      const blocks = await liveBlocks(id);
      const plan = regridPlan(before, blocks, { changes, removed });
      const next = await merged('blocus', id, () => ({ grid: clean }), cleanBlocus);
      const list = await checkedMoves(plan.moves.map((m) => ({ id: m.id, ...m.to })));
      const after = moved(blocks, plan.moves).filter((b) => !plan.drop.includes(b.id));
      // Seules les cases de pause nouvelles ou modifiées reçoivent une pause (une pause retirée exprès ne revient pas).
      const old = gridOf(before);
      const fresh = clean.filter((c) => c.kind === 'pause' && !old.some((o) => o.start === c.start && o.end === c.end && o.kind === 'pause'));
      const plain = daysOf(next).filter((d) => !(next.special || []).some((s) => s.date === d));
      const pauses = next.closed || !fresh.length ? [] : pausesToAdd({ ...next, grid: fresh, special: [] }, after, plain);
      await writeMany({ studyblocks: { changed: list.map(({ id: x, fields }) => ({ id: x, fields })), trashed: plan.drop, added: pauses.map(cleanBlock) } });
      return { moved: list.length, dropped: plan.drop.length, added: pauses.length };
    },
  });

  // Jour spécial (repos, demi-journée, examen, autre horaire) ; special = null : jour normal.
  defineAction('blocus.setSpecial', {
    async run({ id, date, special }) {
      const before = await liveBlocus(id);
      if (date < before.from || date > before.to) throw new Error('Ce jour est en dehors du blocus.');
      const rest = (before.special || []).filter((s) => s.date !== date);
      const list = special ? rest.concat({ ...special, date }) : rest;
      const next = await merged('blocus', id, () => ({ special: list }), cleanBlocus);
      const items = (await liveBlocks(id)).filter((b) => b.date === date);
      const drop = respecialPlan(dayGrid(next, date), items);
      const pauses = next.closed ? [] : pausesToAdd(next, items.filter((b) => !drop.includes(b.id)), [date]);
      await writeMany({ studyblocks: { trashed: drop, added: pauses.map(cleanBlock) } });
      return { dropped: drop.length, added: pauses.length };
    },
  });

  // Pauses mises d'office sur des jours donnés (tous les jours si days est absent).
  defineAction('blocus.fillPauses', {
    async run({ id, days }) {
      const blocus = await liveBlocus(id);
      const list = Array.isArray(days) && days.length ? days : daysOf(blocus);
      const result = await writeMany({ studyblocks: { added: pausesToAdd({ ...blocus, grid: gridOf(blocus) }, await liveBlocks(id), list).map(cleanBlock) } });
      return { added: ((result.added || {}).studyblocks || []).map((r) => r.id) };
    },
  });

  defineAction('blocus.close', {
    run: ({ id, summary }) => merged('blocus', id, () => ({ closed: true, closedAt: Date.now(), summary }), cleanBlocus),
  });
  defineAction('blocus.reopen', {
    run: ({ id }) => merged('blocus', id, () => ({ closed: false, closedAt: 0, summary: null }), cleanBlocus),
  });
}
