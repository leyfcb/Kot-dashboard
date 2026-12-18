// Bloc « Habitudes » : les habitudes du jour à cocher d'un toucher, et l'avancement de la semaine.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { all, isLive } from '../../data/repo.js';
import { button, linkButton } from '../../ui/page.js';
import { ring, bar } from '../../ui/charts.js';
import { toastError } from '../../ui/toast.js';
import { today as summary, sortHabits } from '../habits/model.js';
import { pill, openHabitEditor } from '../habits/ui.js';

export async function render(body, { size }) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Habitudes'), view);
  let day = dayKey();

  async function paint() {
    const habits = sortHabits((await all('habits')).filter((x) => isLive(x) && !x.paused));
    day = dayKey();
    const s = summary(habits, day);
    fill(view,
      habits.length && size !== 'S' ? h('div', { class: 'widget-rings' },
        ring({ done: s.done, total: s.due.length, label: 'Aujourd\'hui', note: s.due.length ? null : 'rien de prévu', size: 's', tone: 'ok' }),
        h('div', { class: 'widget-week' }, bar({ done: s.week.done, total: s.week.total, label: 'Cette semaine', unit: 'faites', tone: 'main' }))) : null,
      s.due.length ? h('ul', { class: 'habit-pills' }, s.due.map((x) => pill(x, day)))
        : h('p', null, habits.length ? 'Rien de prévu aujourd\'hui.' : 'Aucune habitude. Crée la première.'),
      h('div', { class: 'actions' },
        habits.length ? null : button('Ajouter', () => openHabitEditor(), { symbol: 'plus' }),
        linkButton('Tout voir', '#/habitudes', { kind: 'secondary' })));
  }

  await paint();
  const offData = on('data', (store) => { if (store === 'habits') paint().catch(toastError); });
  const offClock = everyMinute(() => { if (day !== dayKey()) paint().catch(toastError); });
  return () => { offData(); offClock(); };
}
