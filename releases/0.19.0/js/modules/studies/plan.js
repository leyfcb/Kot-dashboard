// Répartir les étapes restantes d'un travail en tâches datées avant l'échéance (cahier des charges, 8.H).
import { h } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { all, isLive } from '../../data/repo.js';
import { openModal } from '../../ui/modal.js';
import { button, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { addDays, daysBetween, mediumDay } from '../agenda/model.js';

// Dates également réparties entre aujourd'hui et la veille de l'échéance (calcul pur).
export function spread(count, today, due) {
  const last = due > today ? addDays(due, -1) : today;
  const span = Math.max(0, daysBetween(today, last));
  return Array.from({ length: count }, (_, i) => addDays(today, count === 1 ? span : Math.round((span * i) / (count - 1))));
}

export async function spreadWork(work, subject) {
  const tasks = (await all('tasks')).filter((t) => isLive(t) && t.link && t.link.id === work.id);
  const linked = new Set(tasks.map((t) => t.link.step));
  const todo = work.steps.filter((s) => !s.done && !linked.has(s.id));
  if (!todo.length) { toast('Chaque étape restante a déjà sa tâche.'); return; }
  const dates = spread(todo.length, dayKey(), work.due);
  openModal('Répartir en tâches', (close) => [
    h('p', null, `${todo.length} tâche${todo.length > 1 ? 's' : ''} seront créée${todo.length > 1 ? 's' : ''} (catégorie Études), avant le ${mediumDay(work.due)} :`),
    h('ul', { class: 'entries' }, todo.map((s, i) => h('li', null, h('div', null, h('strong', null, s.text), h('small', null, mediumDay(dates[i])))))),
    hint('Cocher une de ces tâches coche l\'étape du travail. Tu peux changer chaque date ensuite.'),
    h('div', { class: 'actions end' }, button('Annuler', close, { kind: 'secondary' }), button('Créer les tâches', async () => {
      try {
        for (let i = 0; i < todo.length; i += 1) {
          await dispatch('tasks.add', {
            title: `${work.title} : ${todo[i].text}`, category: 'etudes', priority: work.priority, due: dates[i],
            subject: subject.id, link: { id: work.id, step: todo[i].id },
          });
        }
        close();
        toast(`${todo.length} tâche${todo.length > 1 ? 's' : ''} créée${todo.length > 1 ? 's' : ''}.`);
      } catch (e) { toastError(e); }
    })),
  ]);
}
