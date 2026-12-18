// Bloc « Tâches » : anneau du jour et tâches prioritaires à cocher.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { all, isLive } from '../../data/repo.js';
import { button, linkButton } from '../../ui/page.js';
import { ring } from '../../ui/charts.js';
import { toastError } from '../../ui/toast.js';
import { config, byPriority, stats } from '../tasks/model.js';
import { taskRow, openTaskEditor } from '../tasks/ui.js';

const ROOM = { S: 3, M: 5, L: 8 };

export async function render(body, { size, options: chosen = {} }) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Tâches'), view);
  let day = dayKey();

  async function paint() {
    const tasks = (await all('tasks')).filter(isLive);
    day = dayKey();
    const s = stats(tasks, day);
    const open = tasks.filter((t) => !t.done).sort(byPriority(day));
    const shown = open.slice(0, chosen.count || ROOM[size]);
    const options = { categories: config().categories, today: day, compact: size !== 'L' };
    fill(view,
      size === 'S' ? null : h('div', { class: 'widget-rings' },
        ring({ done: s.today.done, total: s.today.total, label: 'Aujourd\'hui', note: s.today.total ? null : 'rien de prévu', size: 's', tone: 'ok' }),
        size === 'L' ? ring({ done: s.week.done, total: s.week.total, label: 'Semaine', size: 's', tone: 'main' }) : null,
        h('p', { class: 'widget-count' }, h('strong', null, String(s.open)), ` à faire${s.late ? ` · ${s.late} en retard` : ''}`)),
      shown.length ? h('ul', { class: size === 'L' ? 'tasks wide' : 'tasks' }, shown.map((t) => taskRow(t, options)))
        : h('p', null, tasks.length ? 'Tout est fait. Bravo !' : 'Aucune tâche. Ajoute la première.'),
      open.length > shown.length ? h('small', null, `+ ${open.length - shown.length} autre${open.length - shown.length > 1 ? 's' : ''}`) : null,
      h('div', { class: 'actions' },
        button('Ajouter', () => openTaskEditor(), { symbol: 'plus' }),
        linkButton('Tout voir', '#/taches', { kind: 'secondary' })));
  }

  await paint();
  const offData = on('data', (store) => { if (store === 'tasks') paint().catch(toastError); });
  const offSettings = on('settings', (id) => { if (id === 'tasks') paint().catch(toastError); });
  const offClock = everyMinute(() => { if (day !== dayKey()) paint().catch(toastError); });
  return () => { offData(); offSettings(); offClock(); };
}
