// Bloc « Études » : un anneau par matière (éléments à jour) et ce qui est à surveiller.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { linkButton, button } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { loadStudies, only, isStudyStore } from '../studies/data.js';
import { subjectStats, watchList } from '../studies/model.js';
// « paint » de ui.js renommé : la fonction locale du même nom le masquait et relançait le bloc sans fin (corrigé en 0.14.2).
import { subjectRing, watchRow, paint as tint } from '../studies/ui.js';
import { openWatch } from '../studies/overview.js';

const ROOM = { S: [2, 2], M: [3, 3], L: [6, 4] };

export async function render(body, { size, options: chosen = {} }) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Études'), view);
  let day = dayKey();
  async function paint() {
    const data = await loadStudies();
    day = dayKey();
    const [rings, room] = ROOM[size] || ROOM.M;
    const lines = chosen.count || room;
    if (!data.subjects.length) {
      fill(view, h('p', null, 'Ajoute tes matières pour suivre cours, synthèses, travaux et interrogations.'),
        h('div', { class: 'actions' }, button('Ajouter une matière', () => import('../studies/editors.js').then((m) => m.openSubjectEditor(null, { period: data.period ? data.period.id : '', periods: data.periods })).catch(toastError), { symbol: 'plus' })));
      return;
    }
    const watch = watchList(data.subjects, data, day, data.settings);
    fill(view,
      h('div', { class: 'study-rings' }, data.subjects.slice(0, rings).map((s) => {
        const link = h('a', { class: 'study-ring', href: `#/etudes/${s.id}` }, subjectRing(s, subjectStats(s, only(data, s.id), day), 's'));
        tint(link, s.color);
        return link;
      })),
      data.subjects.length > rings ? h('small', null, `+ ${data.subjects.length - rings} autre${data.subjects.length - rings > 1 ? 's' : ''} matière${data.subjects.length - rings > 1 ? 's' : ''}`) : null,
      watch.length ? h('ul', { class: 'watch-list' }, watch.slice(0, lines).map((w) => watchRow(w, openWatch))) : h('p', null, 'Rien d\'urgent dans tes études.'),
      h('div', { class: 'actions' }, linkButton('Tout voir', '#/etudes', { kind: 'secondary' })));
  }
  await paint();
  const offData = on('data', (store) => { if (isStudyStore(store)) paint().catch(toastError); });
  const offSettings = on('settings', (id) => { if (id === 'studies') paint().catch(toastError); });
  const offClock = everyMinute(() => { if (day !== dayKey()) paint().catch(toastError); });
  return () => { offData(); offSettings(); offClock(); };
}
