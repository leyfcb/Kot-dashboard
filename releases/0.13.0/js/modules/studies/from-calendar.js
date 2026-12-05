// Séances d'une matière tirées d'un calendrier importé (horaire de cours) : par un mot du titre.
// Un nouvel import met à jour dates et heures sans toucher aux cases déjà cochées.
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { all, isLive } from '../../data/repo.js';
import { openModal } from '../../ui/modal.js';
import { button, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { mediumDay } from '../agenda/model.js';

export const fold = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const keyOf = (item) => `${item.uid || item.title}|${item.date}`;

// Calcul pur : ce qu'un import ajouterait, changerait, et les séances qui ne sont plus dans le calendrier.
export function plan(items, words, existing, { from = '', to = '' } = {}) {
  const wanted = fold(words).split(/\s*[,;]\s*/).filter(Boolean);
  const match = items.filter((i) => !i.allDay && wanted.some((w) => fold(`${i.title} ${i.place}`).includes(w))
    && (!from || i.date >= from) && (!to || i.date <= to));
  const byKey = new Map(existing.filter((s) => s.uid).map((s) => [s.uid, s]));
  const create = [];
  const change = [];
  const seen = new Set();
  match.forEach((i) => {
    const key = keyOf(i);
    if (seen.has(key)) return;
    seen.add(key);
    const old = byKey.get(key);
    if (!old) create.push(i);
    else if (old.start !== i.start || old.end !== i.end || old.title !== i.title) change.push({ id: old.id, item: i });
  });
  const gone = existing.filter((s) => s.uid && !seen.has(s.uid) && !Object.keys(s.checks || {}).length && (!from || s.date >= from) && (!to || s.date <= to));
  return { match, create, change, gone };
}

export async function openFromCalendar(subject, activity, sessions) {
  const calendars = (await all('calendars')).filter((c) => isLive(c) && (c.items || []).length);
  const periods = (await all('periods')).filter(isLive);
  const period = periods.find((p) => p.id === subject.period) || null;
  if (!calendars.length) {
    openModal('Aucun calendrier importé', (close) => [
      h('p', null, 'Importe d\'abord ton horaire de cours (fichier .ics) dans l\'Agenda : bouton flèche vers le bas, en haut de l\'Agenda.'),
      h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }),
        button('Ouvrir l\'import', () => { close(); import('../agenda/imported.js').then((m) => m.openCalendars()).catch(toastError); })),
    ]);
    return;
  }
  const state = { calendar: calendars[0].id, words: subject.code || subject.name, whole: !period };
  const words = h('input', { type: 'text', maxlength: '80', value: state.words, 'aria-label': 'Mots du titre', autocomplete: 'off' });
  const result = h('div', { class: 'flow' });
  let current = null;
  let removeGone = false;
  const compute = () => {
    const cal = calendars.find((c) => c.id === state.calendar);
    const range = state.whole || !period ? {} : { from: period.from, to: period.to };
    current = plan(cal.items, words.value, sessions, range);
    const sample = current.create.slice(0, 5);
    fill(result,
      h('p', null, h('strong', null, `${current.match.length} élément${current.match.length > 1 ? 's' : ''} trouvé${current.match.length > 1 ? 's' : ''}`),
        ` : ${current.create.length} nouvelle${current.create.length > 1 ? 's' : ''} séance${current.create.length > 1 ? 's' : ''}, ${current.change.length} à mettre à jour.`),
      sample.length ? h('ul', { class: 'entries' }, sample.map((i) => h('li', null, h('div', null, h('strong', null, i.title), h('small', null, `${mediumDay(i.date)} · ${i.start}–${i.end}`))))) : null,
      current.create.length > sample.length ? h('small', null, `… et ${current.create.length - sample.length} autres.`) : null,
      current.gone.length ? h('label', { class: 'check-line' }, (() => {
        const box = h('input', { type: 'checkbox' });
        box.checked = removeGone;
        box.addEventListener('change', () => { removeGone = box.checked; });
        return box;
      })(), ` Retirer ${current.gone.length} séance${current.gone.length > 1 ? 's' : ''} qui ne ${current.gone.length > 1 ? 'sont' : 'est'} plus dans le calendrier (sans case cochée)`) : null);
  };
  words.addEventListener('input', compute);
  openModal(`${activity.label} depuis un calendrier`, (close) => {
    const go = button('Importer les séances', async () => {
      if (!current || (!current.create.length && !current.change.length && !(removeGone && current.gone.length))) { toast('Rien à importer.'); return; }
      go.disabled = true;
      try {
        await dispatch('sessions.sync', {
          create: current.create.map((i) => ({ subject: subject.id, activity: activity.id, title: i.title, date: i.date, start: i.start, end: i.end, uid: keyOf(i) })),
          change: current.change.map(({ id, item }) => ({ id, fields: { date: item.date, start: item.start, end: item.end, title: item.title } })),
        });
        if (removeGone && current.gone.length) await dispatch('sessions.removeMany', { ids: current.gone.map((s) => s.id) });
        close();
        toast(`${current.create.length} séance${current.create.length > 1 ? 's' : ''} ajoutée${current.create.length > 1 ? 's' : ''}, ${current.change.length} mise${current.change.length > 1 ? 's' : ''} à jour.`);
      } catch (e) { go.disabled = false; toastError(e); }
    });
    const pick = choices(calendars.map((c) => [c.id, c.name, c.color]), state.calendar, (id) => { state.calendar = id; compute(); }, 'Calendrier');
    compute();
    return [
      h('div', { class: 'field' }, h('span', null, 'Calendrier'), pick),
      field('Mots du titre (code du cours, nom ; plusieurs : séparés par des virgules)', words),
      period ? h('div', { class: 'field' }, h('span', null, 'Période'), choices([['period', `${period.name} seulement`], ['all', 'Tout le calendrier']], state.whole ? 'all' : 'period', (v) => { state.whole = v === 'all'; compute(); }, 'Période')) : null,
      result,
      hint('Les journées entières sont ignorées. Les séances gardent tes cases cochées quand tu importes de nouveau.'),
      h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }), go),
    ];
  });
}
