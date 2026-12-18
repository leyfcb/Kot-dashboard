// Actions des tâches et des habitudes.
import { defineAction } from './actions.js';
import { add, update, trash, untrash } from '../data/repo.js';
import { getSetting, setSetting } from '../data/settings.js';
import { cleanTask, cleanCategories, cleanSubtasks, nextDue, config as taskConfig } from '../modules/tasks/model.js';
import { cleanHabit, cleanCount } from '../modules/habits/model.js';

// Une tâche née d'une étape de travail (Études) coche ou décoche cette étape.
async function syncWorkStep(task, done) {
  if (!task || !task.link || task.link.type !== 'work') return;
  await update('works', task.link.id, (work) => ({
    steps: (work.steps || []).map((s) => (s.id === task.link.step ? { ...s, done } : s)),
  })).catch(() => null);
}

export function registerTaskActions() {
  defineAction('tasks.add', { run: (fields) => add('tasks', { ...cleanTask(fields), done: false, doneAt: null }) });
  defineAction('tasks.update', { run: ({ id, fields }) => { const clean = cleanTask(fields); return update('tasks', id, () => clean); } });
  defineAction('tasks.trash', { run: ({ id }) => trash('tasks', id) });
  defineAction('tasks.restore', { run: ({ id }) => untrash('tasks', id) });

  // Cocher une tâche répétée la termine et crée la suivante. Décocher défait les deux.
  defineAction('tasks.setDone', {
    async run({ id, done, next }) {
      if (!done) {
        if (next) await trash('tasks', next).catch(() => null);
        const back = await update('tasks', id, () => ({ done: false, doneAt: null }));
        await syncWorkStep(back, false);
        return { next: '' };
      }
      const task = await update('tasks', id, (current) => (current.done ? {} : { done: true, doneAt: Date.now() }));
      await syncWorkStep(task, true);
      if (!task.repeat || !task.due) return { next: '' };
      const copy = await add('tasks', {
        title: task.title, category: task.category, priority: task.priority, note: task.note, length: task.length,
        repeat: task.repeat, due: nextDue(task.due, task.repeat),
        subtasks: task.subtasks.map((s) => ({ ...s, done: false })), done: false, doneAt: null,
      });
      return { next: copy.id };
    },
  });

  defineAction('tasks.toggleSub', {
    run: ({ id, sub }) => update('tasks', id, (current) => ({
      subtasks: cleanSubtasks(current.subtasks.map((s) => (s.id === sub ? { ...s, done: !s.done } : s))),
    })),
  });

  defineAction('tasks.setCategories', {
    check: ({ categories }) => ({ categories: cleanCategories(categories) }),
    key: () => 'tasks',
    current: () => taskConfig(),
    describe: () => 'Catégories des tâches modifiées',
    async run({ categories }) {
      await setSetting('tasks', { ...getSetting('tasks', {}), categories });
      return true;
    },
    revert: (previous) => setSetting('tasks', previous),
  });

  defineAction('habits.add', { run: (fields) => add('habits', { ...cleanHabit(fields), log: {}, paused: false, pauses: [] }) });
  defineAction('habits.update', { run: ({ id, fields }) => { const clean = cleanHabit(fields); return update('habits', id, () => clean); } });
  defineAction('habits.trash', { run: ({ id }) => trash('habits', id) });
  defineAction('habits.restore', { run: ({ id }) => untrash('habits', id) });

  // Nombre de fois fait un jour donné (0 efface la case).
  defineAction('habits.log', {
    run: ({ id, day, count }) => update('habits', id, (current) => {
      const log = { ...(current.log || {}) };
      const value = cleanCount(count, current.target);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Jour non reconnu.');
      if (value) log[day] = value;
      else delete log[day];
      // Rattraper un jour d'avant la création : l'habitude commence alors ce jour-là.
      return value && day < current.start ? { log, start: day } : { log };
    }),
  });

  // Suspendre garde tout l'historique ; les jours suspendus ne comptent ni comme faits ni comme manqués.
  defineAction('habits.setPaused', {
    run: ({ id, paused, day }) => update('habits', id, (current) => {
      const pauses = (current.pauses || []).slice();
      if (paused && !current.paused) pauses.push({ from: day, to: '' });
      if (!paused && current.paused && pauses.length) pauses[pauses.length - 1] = { ...pauses[pauses.length - 1], to: day };
      return { paused: paused === true, pauses };
    }),
  });

  defineAction('habits.order', {
    async run({ ids }) {
      await Promise.all(ids.map((id, index) => update('habits', id, () => ({ order: index }))));
      return true;
    },
  });
}
