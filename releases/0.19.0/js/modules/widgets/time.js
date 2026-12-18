// Bloc « Temps » : minuteur en cours (ou démarrer un Pomodoro), temps d'aujourd'hui et de la semaine.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { all, isLive } from '../../data/repo.js';
import { linkButton, button } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { hoursText } from '../blocus/model.js';
import { KINDS, PHASES, clock, weekOf, total, logDay, inRange } from '../time/model.js';
import { current, elapsed, remaining, start, restore } from '../time/engine.js';

export async function render(body) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Temps'), view);
  const big = h('p', { class: 'w-time-big' });
  const tick = () => {
    const s = current();
    if (s) { const left = remaining(s); big.textContent = clock(left === null ? elapsed(s) : left); }
  };
  async function paint() {
    await restore();
    const logs = (await all('timelogs')).filter(isLive);
    const today = dayKey();
    const { from, to } = weekOf(today);
    const s = current();
    tick();
    fill(view,
      s ? [h('p', { class: 'w-time-what' }, `${KINDS[s.kind]}${s.kind === 'pomodoro' ? ` · ${PHASES[s.phase]}` : ''}${s.paused ? ' · en pause' : ''}`), big]
        : h('div', { class: 'actions' }, button('Pomodoro', () => start({ kind: 'pomodoro' }).catch(toastError), { 'data-action': 'w-pomodoro' }), button('Chrono', () => start({ kind: 'chrono' }).catch(toastError), { kind: 'secondary' })),
      h('p', null, h('strong', null, hoursText(total(logs.filter((l) => logDay(l) === today)))), ' aujourd\'hui · ', h('strong', null, hoursText(total(logs.filter((l) => inRange(l, from, to))))), ' cette semaine'),
      h('div', { class: 'actions' }, linkButton('Ouvrir', '#/temps', { kind: 'secondary' })));
  }
  await paint();
  let key = '';
  const offTimer = on('timer', (s) => {
    const k = s ? `${s.kind}|${s.phase}|${s.paused}` : '';
    if (k !== key) { key = k; paint().catch(toastError); } else tick();
  });
  const offData = on('data', (store) => { if (store === 'timelogs') paint().catch(toastError); });
  return () => { offTimer(); offData(); };
}
