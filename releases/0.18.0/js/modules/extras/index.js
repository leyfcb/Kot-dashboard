// Rubrique Extras (#/extras) — J12 : Avant de partir, Rendez-vous, Plantes, Sport (choix du 06/12).
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { all, isLive } from '../../data/repo.js';
import { pageHeader } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { departureView } from './departure.js';
import { appointmentsView } from './appointments.js';
import { plantsView } from './plants.js';
import { sportView } from './sport.js';

const TABS = [['', 'Avant de partir'], ['rendez-vous', 'Rendez-vous'], ['plantes', 'Plantes'], ['sport', 'Sport']];
const STORES = ['appointments', 'plants', 'workouts'];

export async function loadExtras() {
  const [appointments, plants, workouts] = await Promise.all(STORES.map((s) => all(s).then((rows) => rows.filter(isLive))));
  return { appointments, plants, workouts };
}

export function render(page, app, sub = '') {
  const tab = TABS.some(([id]) => id === sub) ? sub : '';
  async function draw() {
    const d = await loadExtras();
    const y = window.scrollY;
    const tabs = h('nav', { class: 'seg k-tabs', 'aria-label': 'Extras' }, TABS.map(([id, label]) => h('a', {
      class: 'k-tab', href: id ? `#/extras/${id}` : '#/extras', 'aria-current': id === tab ? 'page' : null,
    }, label)));
    const body = tab === 'rendez-vous' ? appointmentsView(d) : tab === 'plantes' ? plantsView(d) : tab === 'sport' ? sportView(d) : departureView();
    fill(page, h('div', { class: 'extras' }, pageHeader('Extras', { back: '#/rubriques', subtitle: 'Le quotidien au kot' }), tabs, body));
    window.scrollTo(0, y);
  }
  const redraw = () => draw().catch(toastError);
  const offData = on('data', (store) => { if (STORES.includes(store)) redraw(); });
  const offSettings = on('settings', (id) => { if (id === 'departure' && !tab) redraw(); });
  return draw().then(() => () => { offData(); offSettings(); });
}
