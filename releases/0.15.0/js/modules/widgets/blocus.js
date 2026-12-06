// Bloc « Blocus du jour » : sessions d'étude d'aujourd'hui (cocher « Fait »), prochain examen.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { all, isLive } from '../../data/repo.js';
import { linkButton } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { toastError } from '../../ui/toast.js';
import { currentBlocus, examsOf, length, hoursText } from '../blocus/model.js';
import { paint as tint, dueText } from '../studies/ui.js';

export async function render(body) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Blocus du jour'), view);
  let day = dayKey();
  async function paint() {
    const [list, blocks, subjects, evals] = await Promise.all(['blocus', 'studyblocks', 'subjects', 'evals'].map((s) => all(s).then((r) => r.filter(isLive))));
    day = dayKey();
    const b = currentBlocus(list, day);
    if (!b) {
      fill(view, h('p', null, 'Aucun blocus en cours ou à venir.'), h('div', { class: 'actions' }, linkButton('Ouvrir le Blocus', '#/blocus', { kind: 'secondary' })));
      return;
    }
    const known = new Map(subjects.map((s) => [s.id, s]));
    const mine = blocks.filter((x) => x.blocus === b.id && x.date === day && x.kind !== 'pause').sort((x, y) => x.start.localeCompare(y.start));
    const next = examsOf(b, evals, subjects).find((e) => e.record.date >= day);
    fill(view,
      next ? tint(h('p', { class: 'w-exam' }, icon('exams'), ` ${next.subject.code || next.subject.name} : examen ${dueText(next.record.date, day)}`), next.subject.color) : null,
      mine.length ? h('ul', { class: 'w-blocks' }, mine.map((x) => {
        const s = known.get(x.subject);
        return tint(h('li', { class: x.done ? 'w-ok' : '' },
          h('span', null, h('strong', null, `${x.start}–${x.end}`), ` ${s ? (s.code || s.name) : ''} · ${hoursText(length(x))}`),
          h('button', { type: 'button', class: x.done ? 'step on' : 'step', 'aria-pressed': String(x.done), 'aria-label': `Session de ${x.start} faite`, onClick: () => dispatch('studyblocks.setDone', { id: x.id, done: !x.done }).catch(toastError) }, x.done ? icon('check') : null, 'Fait')), s ? s.color : '#999');
      })) : h('p', null, day < b.from ? `${b.name} commence ${dueText(b.from, day)}.` : 'Rien de prévu aujourd\'hui.'),
      h('div', { class: 'actions' }, linkButton('Planifier', `#/blocus/${b.id}`, { kind: 'secondary' })));
  }
  await paint();
  const offData = on('data', (store) => { if (['blocus', 'studyblocks', 'subjects', 'evals'].includes(store)) paint().catch(toastError); });
  const offClock = everyMinute(() => { if (day !== dayKey()) paint().catch(toastError); });
  return () => { offData(); offClock(); };
}
