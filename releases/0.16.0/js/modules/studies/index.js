// Rubrique Études : vue générale (#/etudes) ou tableau de bord d'une matière (#/etudes/<id>).
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { toastError } from '../../ui/toast.js';
import { pageHeader } from '../../ui/page.js';
import { loadStudies, isStudyStore } from './data.js';
import { renderOverview } from './overview.js';
import { renderSubject } from './subject.js';

export function render(page, app, sub) {
  let turn = 0;
  async function paint() {
    turn += 1;
    const mine = turn;
    const data = await loadStudies();
    if (mine !== turn) return;
    const y = window.scrollY;
    const view = h('div', { class: 'studies' });
    if (sub) {
      const subject = data.allSubjects.find((s) => s.id === sub);
      if (subject) await renderSubject(view, data, subject);
      else fill(view, pageHeader('Matière introuvable', { back: '#/etudes' }), h('p', null, 'Cette matière n\'existe plus (peut-être dans la corbeille des études).'));
    } else await renderOverview(view, data);
    if (mine !== turn) return;
    fill(page, view);
    window.scrollTo(0, y);
  }
  const repaint = () => paint().catch(toastError);
  const offData = on('data', (store) => { if (isStudyStore(store) || store === 'tasks') repaint(); });
  const offSettings = on('settings', (id) => { if (id === 'studies' || id === 'tasks') repaint(); });
  window.addEventListener('kot-studies-repaint', repaint);
  let day = dayKey();
  const offClock = everyMinute(() => { if (day !== dayKey()) { day = dayKey(); repaint(); } });
  return paint().then(() => () => { offData(); offSettings(); offClock(); window.removeEventListener('kot-studies-repaint', repaint); });
}
