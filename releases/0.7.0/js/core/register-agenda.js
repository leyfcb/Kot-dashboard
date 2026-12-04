// Actions du calendrier et de « À ne pas oublier ».
import { defineAction } from './actions.js';
import { add, update, trash, untrash } from '../data/repo.js';
import { getSetting, setSetting } from '../data/settings.js';
import { cleanEvent, cleanReminder, config, mediumDay } from '../modules/agenda/model.js';

const slot = ({ date, start, end }) => ({ date, start, end });
const same = (a, b) => JSON.stringify(slot(a)) === JSON.stringify(slot(b));

export function registerAgendaActions() {
  defineAction('events.add', { run: (fields) => add('events', cleanEvent(fields)) });
  defineAction('events.update', { run: ({ id, fields }) => { const clean = cleanEvent(fields); return update('events', id, () => clean); } });
  defineAction('events.trash', { run: ({ id }) => trash('events', id) });
  defineAction('events.restore', { run: ({ id }) => untrash('events', id) });

  // Déplacement sur la grille : inscrit à l'historique, donc annulable.
  defineAction('events.move', {
    check(params) {
      const clean = cleanEvent({ ...params.event, ...params.to });
      return { id: params.event.id, title: clean.title, from: slot(params.event), to: slot(clean) };
    },
    key: ({ id }) => `event:${id}`,
    current: ({ from }) => from,
    describe: ({ title, to }) => `« ${title} » déplacé au ${mediumDay(to.date)}${to.start ? `, ${to.start}-${to.end}` : ''}`,
    async run({ id, from, to }) {
      if (same(from, to)) return false;
      await update('events', id, () => to);
      return true;
    },
    revert: (previous, key) => update('events', key.slice('event:'.length), () => previous),
  });

  defineAction('reminders.add', { run: (fields) => add('reminders', { ...cleanReminder(fields), done: false }) });
  defineAction('reminders.update', { run: ({ id, fields }) => { const clean = cleanReminder(fields); return update('reminders', id, () => clean); } });
  defineAction('reminders.setDone', { run: ({ id, done }) => update('reminders', id, () => ({ done: done === true })) });
  defineAction('reminders.trash', { run: ({ id }) => trash('reminders', id) });
  defineAction('reminders.restore', { run: ({ id }) => untrash('reminders', id) });

  defineAction('agenda.set', {
    check(change) {
      const next = config({ ...config(), ...change });
      if (!Object.keys(change).length || Object.keys(change).some((key) => next[key] !== change[key])) {
        throw new Error('Réglage de l\'agenda non accepté (la fin de journée doit suivre le début).');
      }
      return change;
    },
    key: () => 'agenda',
    current: () => config(),
    describe: () => 'Réglages de l\'agenda modifiés',
    async run(change) {
      const now = config();
      if (Object.keys(change).every((key) => now[key] === change[key])) return false;
      await setSetting('agenda', { ...getSetting('agenda', {}), ...now, ...change });
      return true;
    },
    revert: (previous) => setSetting('agenda', previous),
  });
}
