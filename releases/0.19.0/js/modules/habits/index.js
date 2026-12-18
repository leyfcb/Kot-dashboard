// Rubrique Habitudes : aujourd'hui, toutes les habitudes avec leur série, statistiques, suspendues.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { everyMinute } from '../../core/clock.js';
import { dispatch } from '../../core/actions.js';
import { all, isLive, isTrashed } from '../../data/repo.js';
import { pageHeader, button, hint } from '../../ui/page.js';
import { ring, bar } from '../../ui/charts.js';
import { toastError } from '../../ui/toast.js';
import { addDays, mondayOf } from '../agenda/model.js';
import { today as summary, streak, rate, frequencyText, targetText, sortHabits, weekCount, isDone, scheduled } from './model.js';
import { pill, heatmap, openHabitSheet, openHabitEditor } from './ui.js';

// Semaines passées : part des jours prévus faits, pour toutes les habitudes actives.
function weeksBack(habits, today, n = 8) {
  const out = [];
  for (let w = n - 1; w >= 0; w -= 1) {
    const monday = addDays(mondayOf(today), -7 * w);
    let done = 0;
    let total = 0;
    habits.forEach((x) => {
      if (x.frequency.kind === 'weekly') {
        if (monday < mondayOf(x.start)) return;
        total += x.frequency.times;
        done += Math.min(weekCount(x, monday), x.frequency.times);
        return;
      }
      for (let i = 0; i < 7; i += 1) {
        const d = addDays(monday, i);
        if (d > today || !scheduled(x, d)) continue;
        total += 1;
        if (isDone(x, d)) done += 1;
      }
    });
    out.push({ monday, done, total });
  }
  return out;
}

function weekChart(weeks) {
  return h('div', { class: 'mini-bars weeks', role: 'img', 'aria-label': `Réussite par semaine : ${weeks.map((w) => `${w.done} sur ${w.total}`).join(', ')}` },
    weeks.map((w, i) => {
      const col = h('i');
      col.style.height = `${w.total ? Math.max(4, (w.done * 100) / w.total) : 0}%`;
      return h('span', { class: w.total ? 'bar-day' : 'bar-day zero' },
        h('b', null, w.total ? `${Math.floor((w.done * 100) / w.total)}%` : ''), h('span', { class: 'bar-col' }, col),
        h('small', null, i === weeks.length - 1 ? 'cette sem.' : `−${weeks.length - 1 - i}`));
    }));
}

export function render(page) {
  const top = h('section', { class: 'card habit-stats' });
  const todayBox = h('section', { class: 'card' });
  const listBox = h('div', { class: 'flow' });
  const repaint = () => paint().catch(toastError);
  let turn = 0;

  async function paint() {
    turn += 1;
    const mine = turn;
    const rows = await all('habits');
    if (mine !== turn) return;
    const live = sortHabits(rows.filter(isLive));
    const active = live.filter((x) => !x.paused);
    const pausedOnes = live.filter((x) => x.paused);
    const trashed = rows.filter(isTrashed).sort((a, b) => b.deletedAt - a.deletedAt);
    const day = dayKey();
    const s = summary(active, day);
    const ranked = active.map((x) => ({ x, r: rate(x, 30, day) })).filter((e) => e.r.total >= 3)
      .sort((a, b) => b.r.done / b.r.total - a.r.done / a.r.total);
    const best = ranked.slice(0, 2);
    const weak = ranked.slice(-2).reverse().filter((e) => !best.includes(e) && e.r.done / e.r.total < 0.7);

    fill(top,
      live.length ? h('div', { class: 'task-rings' },
        ring({ done: s.done, total: s.due.length, label: 'Aujourd\'hui', note: s.due.length ? null : 'rien de prévu', tone: 'ok' }),
        ring({ done: s.week.done, total: s.week.total, label: 'Cette semaine', tone: 'main' }),
        h('div', { class: 'task-week-bars' }, h('strong', null, 'Réussite, 8 semaines'), weekChart(weeksBack(active, day)))) : null,
      best.length ? h('p', null, h('strong', null, 'Le mieux tenues : '), best.map((e) => `${e.x.name} (${Math.floor((e.r.done * 100) / e.r.total)} %)`).join(', ')) : null,
      weak.length ? h('p', null, h('strong', null, 'À relancer : '), weak.map((e) => `${e.x.name} (${Math.floor((e.r.done * 100) / e.r.total)} %)`).join(', ')) : null,
      live.length ? null : h('p', null, 'Aucune habitude pour l\'instant. Ajoute la première : boire de l\'eau, lire, marcher, réviser…'));

    fill(todayBox, h('h2', null, 'Aujourd\'hui'),
      s.due.length ? h('ul', { class: 'habit-pills' }, s.due.map((x) => pill(x, day))) : h('p', null, live.length ? 'Rien de prévu aujourd\'hui.' : 'Rien pour l\'instant.'));

    const card = (x) => {
      const st = streak(x, day);
      const r = rate(x, 30, day);
      const el = h('section', { class: 'card habit-card', 'data-habit': x.id },
        h('button', { type: 'button', class: 'habit-title', onClick: () => openHabitSheet(x.id) },
          h('i', { class: 'dot big' }), h('span', null, h('strong', null, x.name), h('small', null, [frequencyText(x), targetText(x)].filter(Boolean).join(' · '))),
          h('span', { class: 'streak' }, h('b', null, String(st.value)), h('small', null, st.unit))),
        heatmap(x, 12, day),
        bar({ done: r.done, total: r.total, label: '30 derniers jours', unit: x.frequency.kind === 'weekly' ? 'semaines réussies' : 'jours faits', tone: 'main', showPercent: true }));
      el.style.setProperty('--dot', x.color);
      el.style.setProperty('--habit', x.color);
      return el;
    };
    fill(listBox,
      active.length ? h('h2', null, 'Mes habitudes') : null,
      h('div', { class: 'habit-grid' }, active.map(card)),
      pausedOnes.length ? h('h2', null, `Suspendues (${pausedOnes.length})`) : null,
      pausedOnes.length ? h('ul', { class: 'entries' }, pausedOnes.map((x) => h('li', null, h('div', null, h('strong', null, x.name), h('small', null, 'Historique conservé')),
        button('Reprendre', () => dispatch('habits.setPaused', { id: x.id, paused: false, day }).catch(toastError), { kind: 'secondary' }),
        button('Voir', () => openHabitSheet(x.id), { kind: 'secondary' })))) : null,
      trashed.length ? h('h2', null, `Corbeille (${trashed.length})`) : null,
      trashed.length ? h('ul', { class: 'entries' }, trashed.slice(0, 20).map((x) => h('li', null, h('div', null, h('span', null, x.name)),
        button('Restaurer', () => dispatch('habits.restore', { id: x.id }).catch(toastError), { kind: 'secondary' })))) : null);
  }

  page.append(pageHeader('Habitudes', { back: '#/rubriques', actions: [button('Ajouter', () => openHabitEditor(), { symbol: 'plus' })] }),
    top, todayBox, listBox,
    hint('Une pause (« Suspendre ») ne casse pas la série. Aujourd\'hui pas encore fait ne la casse pas non plus.'));
  const offData = on('data', (store) => { if (store === 'habits') repaint(); });
  let day = dayKey();
  const offClock = everyMinute(() => { if (day !== dayKey()) { day = dayKey(); repaint(); } });
  return paint().then(() => () => { offData(); offClock(); });
}
