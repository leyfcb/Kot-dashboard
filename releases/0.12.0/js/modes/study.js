// Mode Étude (J9, D19) : minuteur en cours en grand, matière, session du blocus du moment.
// Les boutons agissent sans fermer le mode ; un toucher ailleurs ramène au tableau de bord (core/modes.js).
import { h, fill } from '../core/dom.js';
import { on } from '../core/bus.js';
import { everyMinute } from '../core/clock.js';
import { dayKey, timeText } from '../core/dates.js';
import { all, isLive } from '../data/repo.js';
import { toastError } from '../ui/toast.js';
import { KINDS, PHASES, clock } from '../modules/time/model.js';
import { current, elapsed, remaining, start, pause, resume, stop, skip, restore } from '../modules/time/engine.js';

const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

function control(label, action) {
  return h('button', {
    type: 'button', class: 'study-btn',
    onClick: (event) => { event.stopPropagation(); Promise.resolve(action()).catch(toastError); },
  }, label);
}

export function render(overlay) {
  overlay.classList.add('study-mode', 'on-black');
  const now = h('p', { class: 'study-now' });
  const big = h('p', { class: 'study-big' });
  const what = h('p', { class: 'study-what' });
  const session = h('p', { class: 'study-session' });
  const buttons = h('div', { class: 'study-buttons' });
  overlay.append(h('div', { class: 'mode-content' }, now, big, what, session, buttons,
    h('p', { class: 'mode-hint' }, 'Touche le fond pour revenir au tableau de bord.')));
  let subjects = new Map();
  let blocks = [];
  let lastKey = null;

  // Session du blocus en cours (ou la prochaine aujourd'hui).
  const sessionNow = () => {
    const d = new Date();
    const today = dayKey(d);
    const t = hm(d);
    const list = blocks.filter((b) => b.date === today && b.kind !== 'pause').sort((a, b) => a.start.localeCompare(b.start));
    return list.find((b) => b.start <= t && t < b.end) || list.find((b) => b.start > t) || null;
  };

  function paintAll() {
    const s = current();
    now.textContent = timeText(new Date());
    if (s) {
      const left = remaining(s);
      big.textContent = clock(left === null ? elapsed(s) : left);
    } else big.textContent = 'Prêt ?';
    const key = s ? `${s.kind}|${s.phase}|${s.paused}|${s.subject}` : 'none';
    if (key === lastKey) return;
    lastKey = key;
    const sub = s ? subjects.get(s.subject) : null;
    overlay.style.setProperty('--subject', sub ? sub.color : '#b58cff');
    what.textContent = s ? `${KINDS[s.kind]}${s.kind === 'pomodoro' ? ` · ${PHASES[s.phase]}` : ''} · ${sub ? (sub.code || sub.name) : 'Sans matière'}${s.paused ? ' · en pause' : ''}` : 'Aucun minuteur en cours';
    const b = sessionNow();
    const bs = b ? subjects.get(b.subject) : null;
    session.textContent = b ? `Blocus : ${b.start}–${b.end} · ${bs ? (bs.code || bs.name) : ''}${b.note ? ` · ${b.note}` : ''}` : '';
    const subject = s ? s.subject : (b ? b.subject : '');
    fill(buttons, s
      ? [s.paused ? control('Reprendre', resume) : control('Pause', pause),
        s.kind === 'pomodoro' ? control('Phase suivante', skip) : null,
        control('Arrêter et enregistrer', () => stop(true))]
      : [control('Pomodoro', () => start({ kind: 'pomodoro', subject, block: b ? b.id : '' })),
        control('Chrono', () => start({ kind: 'chrono', subject, block: b ? b.id : '' }))]);
  }

  Promise.all([restore(), all('subjects'), all('studyblocks')]).then(([, subs, bl]) => {
    subjects = new Map(subs.filter(isLive).map((s) => [s.id, s]));
    blocks = bl.filter(isLive);
    lastKey = null;
    paintAll();
  }).catch(toastError);
  paintAll();
  const offTimer = on('timer', paintAll);
  const offClock = everyMinute(() => { lastKey = null; paintAll(); });
  const second = setInterval(paintAll, 1000);
  return () => { offTimer(); offClock(); clearInterval(second); };
}
