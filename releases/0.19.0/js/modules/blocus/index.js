// Rubrique Blocus (D45, D66) : liste des blocus (#/blocus) ou un blocus (#/blocus/<id>).
// L'utilisateur planifie lui-même ses sessions d'étude (D42) ; pas de « à surveiller » ; bilan figé à la clôture.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { all, isLive, isTrashed } from '../../data/repo.js';
import { toastError } from '../../ui/toast.js';
import { pageHeader } from '../../ui/page.js';
import { loadStudies, isStudyStore } from '../studies/data.js';
import { renderList, renderBlocus } from './views.js';
import { stopCalendar } from './calendar.js';
import { dragging } from './drag.js';

export const STORES = ['blocus', 'studyblocks', 'timelogs'];

export async function loadBlocus() {
  const [list, blocks, studies, logs] = await Promise.all([all('blocus'), all('studyblocks'), loadStudies(), all('timelogs')]);
  return {
    list: list.filter(isLive).sort((a, b) => b.from.localeCompare(a.from)),
    trashed: list.filter(isTrashed).sort((a, b) => b.deletedAt - a.deletedAt),
    blocks: blocks.filter(isLive),
    logs: logs.filter(isLive),
    studies,
  };
}

export function render(page, app, sub) {
  let turn = 0;
  let waiting = false;
  const state = { selected: '' };
  async function paint() {
    // Pendant un glissement, la page n'est pas redessinée (elle le sera au lâcher).
    if (dragging()) {
      if (!waiting) { waiting = true; setTimeout(() => { waiting = false; repaint(); }, 250); }
      return;
    }
    turn += 1;
    const mine = turn;
    const data = await loadBlocus();
    if (mine !== turn) return;
    const y = window.scrollY;
    const view = h('div', { class: 'blocus' });
    if (sub) {
      const blocus = data.list.find((b) => b.id === sub);
      if (blocus) renderBlocus(view, data, blocus, state, repaint);
      else fill(view, pageHeader('Blocus introuvable', { back: '#/blocus' }), h('p', null, 'Ce blocus n\'existe plus.'));
    } else renderList(view, data);
    fill(page, view);
    window.scrollTo(0, y);
  }
  const repaint = () => paint().catch(toastError);
  const offData = on('data', (store) => { if (STORES.includes(store) || isStudyStore(store)) repaint(); });
  const offSettings = on('settings', (id) => { if (id === 'slots') repaint(); });
  let hadTimer = null;
  const offTimer = on('timer', (t) => { if (Boolean(t) !== hadTimer) { hadTimer = Boolean(t); repaint(); } });
  let day = dayKey();
  const offClock = everyMinute(() => { if (day !== dayKey()) { day = dayKey(); repaint(); } });
  return paint().then(() => () => { offData(); offSettings(); offTimer(); offClock(); stopCalendar(); });
}
