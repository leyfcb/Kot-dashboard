// Fiche d'un élément : détail, déplacements par boutons, modification, envoi, suppression.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { all, isLive } from '../../data/repo.js';
import { openModal } from '../../ui/modal.js';
import { button, hint } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { category, minutes, hhmm, duration, mediumDay, addDays } from './model.js';
import { openEventEditor, removeEvent } from './editor.js';
import { openSend } from './send.js';

// date : jour de l'occurrence touchée (différent de la première date si l'élément est répété).
export async function openEventSheet(id, date) {
  let off = null;
  let day = date;
  const body = h('div', { class: 'flow' });
  const find = async () => (await all('events')).filter(isLive).find((e) => e.id === id);

  openModal('Élément de l\'agenda', (close) => {
    const move = async (event, { days = 0, start = 0, length = 0 }) => {
      const to = { date: addDays(event.date, days), start: event.start, end: event.end, until: event.until ? addDays(event.until, days) : '' };
      if (!event.allDay) {
        to.start = hhmm(minutes(event.start) + start);
        to.end = hhmm(minutes(event.end) + start + length);
      }
      // Le jour affiché change avant l'écriture : la fiche se redessine dès qu'elle est faite.
      const previous = day;
      day = addDays(day, days);
      try {
        await dispatch('events.move', { event, to });
      } catch (e) {
        day = previous;
        toastError(e);
      }
    };

    async function paint() {
      const event = await find();
      if (!event) { close(); return; }
      const timed = !event.allDay;
      const a = timed ? minutes(event.start) : 0;
      const b = timed ? minutes(event.end) : 0;
      const row = (label, ...buttons) => h('div', { class: 'step' }, h('strong', null, label), h('div', { class: 'actions' }, buttons));
      const step = (text, change, disabled) => button(text, () => move(event, change), { kind: 'secondary', disabled });
      const tag = h('span', { class: 'choice static' }, h('i', { class: 'dot' }), category(event.category).label);
      tag.style.setProperty('--dot', category(event.category).color);
      fill(body,
        h('h3', null, event.title),
        h('p', null, `${mediumDay(day)} · ${timed ? `${event.start} – ${event.end} (${duration(b - a)})` : 'toute la journée'}`),
        h('div', { class: 'actions' }, tag),
        event.repeat === 'weekly' ? hint(`Répété chaque semaine${event.until ? ` jusqu'au ${mediumDay(event.until)}` : ''} : tout déplacement vaut pour toutes les semaines.`) : null,
        event.note ? h('p', { class: 'note-text' }, event.note) : null,
        timed ? row('Heure', step('− 15 min', { start: -15 }, a < 15), step('+ 15 min', { start: 15 }, b > 1424)) : null,
        timed ? row('Durée', step('− 15 min', { length: -15 }, b - a <= 15), step('+ 15 min', { length: 15 }, b > 1424)) : null,
        row('Jour', step('← La veille', { days: -1 }), step('Le lendemain →', { days: 1 })),
        event.source && event.source.module === 'tasks' ? h('div', { class: 'actions' },
          button('Voir la tâche', () => { close(); import('../tasks/ui.js').then((m) => m.openTaskSheet(event.source.id)).catch(toastError); }, { kind: 'secondary', symbol: 'tasks' })) : null,
        h('div', { class: 'actions' },
          button('Modifier', () => { close(); openEventEditor(event); }, { symbol: 'edit' }),
          button('Vers Calendrier', () => { close(); openSend('Envoyer vers Calendrier', [event]); }, { kind: 'secondary', symbol: 'share' }),
          button('Supprimer', () => { close(); removeEvent(event); }, { kind: 'danger' })),
        h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })));
    }

    off = on('data', (store) => { if (store === 'events') paint().catch(toastError); });
    paint().catch(toastError);
    return body;
  }, () => { if (off) off(); });
}
