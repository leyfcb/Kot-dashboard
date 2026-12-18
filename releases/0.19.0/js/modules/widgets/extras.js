// Bloc « Au kot » (J12) : avant de partir (fenêtre rapide), plantes à arroser, prochain rendez-vous, sport de la semaine.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { all, isLive } from '../../data/repo.js';
import { linkButton } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { departureConfig, checkedToday, toWater, upcoming, between, weekTotals, mondayOf, hoursText } from '../extras/model.js';
import { openDeparture } from '../extras/departure.js';
import { water } from '../extras/plants.js';

const STORES = ['appointments', 'plants', 'workouts'];

export async function render(body) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Au kot'), view);
  async function paint() {
    const [appointments, plants, workouts] = await Promise.all(STORES.map((s) => all(s).then((rows) => rows.filter(isLive))));
    const today = dayKey();
    const c = departureConfig();
    const done = checkedToday(c, today);
    const n = c.items.filter((x) => done.has(x.id)).length;
    const due = toWater(plants, today);
    const next = upcoming(appointments, today)[0];
    const week = weekTotals(workouts, mondayOf(today));
    const inDays = next ? between(today, next.date) : 0;
    fill(view,
      h('button', { type: 'button', class: `btn${n === c.items.length && n ? ' secondary' : ''}`, 'data-action': 'w-departure', onClick: () => openDeparture(() => paint().catch(toastError)) },
        n === c.items.length && n ? '✓ Prêt à partir' : `Avant de partir · ${n}/${c.items.length}`),
      due.length ? h('div', { class: 'w-plants' }, h('small', null, 'À arroser'), due.slice(0, 3).map((p) => h('button', {
        type: 'button', class: 'choice', 'data-water': p.id, 'aria-label': `Arrosé : ${p.name}`, onClick: () => water(p),
      }, `💧 ${p.name}`))) : null,
      next && inDays <= 14 ? h('p', { class: 'w-next' }, h('small', null, inDays === 0 ? 'Aujourd\'hui' : inDays === 1 ? 'Demain' : `Dans ${inDays} j`),
        ` ${next.title}${next.start ? ` à ${next.start}` : ''}`) : null,
      week.count ? h('p', { class: 'w-sport' }, `Sport cette semaine : ${week.count} séance${week.count > 1 ? 's' : ''} · ${hoursText(week.minutes)}`) : null,
      h('div', { class: 'actions' }, linkButton('Extras', '#/extras', { kind: 'secondary' })));
  }
  await paint();
  const offData = on('data', (store) => { if (STORES.includes(store)) paint().catch(toastError); });
  const offSettings = on('settings', (id) => { if (id === 'departure') paint().catch(toastError); });
  return () => { offData(); offSettings(); };
}
