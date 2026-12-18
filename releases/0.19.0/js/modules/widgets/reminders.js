// Bloc « À ne pas oublier » : rappels écrits à la main et éléments de l'agenda signalés.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { all, isLive } from '../../data/repo.js';
import { button } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { alerts } from '../agenda/alerts.js';
import { config } from '../agenda/model.js';
import { alertRow, openReminderEditor, openReminderList } from '../agenda/reminder-ui.js';

export async function render(body, { size, options: chosen = {} }) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'À ne pas oublier'), view);
  let day = dayKey();

  async function paint() {
    const reminders = (await all('reminders')).filter(isLive);
    const events = (await all('events')).filter(isLive);
    const tasks = (await all('tasks')).filter(isLive);
    day = dayKey();
    const settings = config();
    const { shown, later } = alerts({ reminders, events, tasks, today: day, horizon: settings.horizon });
    const room = chosen.count || (size === 'S' ? Math.min(3, settings.lines) : settings.lines);
    // Ce qui est épinglé reste toujours visible.
    const visible = shown.slice(0, Math.max(room, shown.filter((item) => item.pinned).length));
    const more = shown.length - visible.length;
    fill(view,
      visible.length
        ? h('ul', { class: size === 'L' ? 'alerts wide' : 'alerts' }, visible.map((item) => alertRow(item, day)))
        : h('p', null, later.length ? `Rien d'urgent. ${later.length} rappel${later.length > 1 ? 's' : ''} pour plus tard.` : 'Rien pour l\'instant. Ajoute ce qu\'il ne faut pas oublier.'),
      h('div', { class: 'actions' },
        button('Ajouter', () => openReminderEditor(), { symbol: 'plus' }),
        button(more > 0 ? `Tout voir (+ ${more})` : 'Tout voir', openReminderList, { kind: 'secondary' })));
  }

  await paint();
  const offData = on('data', (store) => { if (store === 'reminders' || store === 'events' || store === 'tasks') paint().catch(toastError); });
  const offSettings = on('settings', (id) => { if (id === 'agenda') paint().catch(toastError); });
  const offClock = everyMinute(() => { if (day !== dayKey()) paint().catch(toastError); });
  return () => { offData(); offSettings(); offClock(); };
}
