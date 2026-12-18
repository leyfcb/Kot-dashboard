// Actions des Extras (J12) : avant de partir (réglage « departure », non journalisé pour les cases du jour),
// rendez-vous, plantes, sport (corbeille, annulables).
import { defineAction } from './actions.js';
import { add, update, trash, untrash } from '../data/repo.js';
import { data } from '../data/db.js';
import { getSetting, setSetting } from '../data/settings.js';
import { cleanDeparture, cleanAppointment, cleanPlant, cleanWorkout } from '../modules/extras/model.js';

async function merged(store, id, change, clean) {
  const current = await data.get(store, id);
  if (!current) throw new Error('Élément introuvable.');
  const next = clean({ ...current, ...change(current) });
  return update(store, id, () => next);
}

function crud(store, clean) {
  defineAction(`${store}.add`, { run: (fields) => add(store, clean(fields)) });
  defineAction(`${store}.update`, { run: ({ id, fields }) => merged(store, id, () => fields, clean) });
  defineAction(`${store}.trash`, { run: ({ id }) => trash(store, id) });
  defineAction(`${store}.restore`, { run: ({ id }) => untrash(store, id) });
}

const departure = () => cleanDeparture(getSetting('departure', {}) || {});

export function registerExtrasActions() {
  crud('appointments', cleanAppointment);
  crud('plants', cleanPlant);
  crud('workouts', cleanWorkout);

  // Cocher une case « avant de partir » (valable pour ce jour seulement).
  defineAction('departure.toggle', {
    async run({ id, day }) {
      const c = departure();
      const checked = new Set(c.day === day ? c.checked : []);
      if (checked.has(id)) checked.delete(id); else checked.add(id);
      await setSetting('departure', { ...c, checked: Array.from(checked), day });
      return checked.has(id);
    },
  });
  defineAction('departure.reset', {
    async run() {
      await setSetting('departure', { ...departure(), checked: [], day: '' });
      return true;
    },
  });
  // Modifier la liste elle-même (journalisé : annulable dans l'historique).
  defineAction('departure.setItems', {
    check: ({ items }) => ({ items: cleanDeparture({ items }).items }),
    key: () => 'departure',
    current: () => getSetting('departure', {}),
    describe: () => 'Liste « Avant de partir » modifiée',
    async run({ items }) {
      await setSetting('departure', { ...departure(), items: cleanDeparture({ items }).items });
      return true;
    },
    revert: (previous) => setSetting('departure', previous),
  });

  defineAction('plants.water', {
    run: ({ id, day }) => merged('plants', id, (p) => ({ last: day, log: (p.log || []).filter((d) => d !== day).concat([day]).slice(-30) }), cleanPlant),
  });
  defineAction('appointments.toggleDocument', {
    run: ({ id, index }) => merged('appointments', id, (a) => ({ documents: a.documents.map((d, i) => (i === index ? { ...d, done: !d.done } : d)) }), cleanAppointment),
  });
  defineAction('appointments.setDone', {
    run: ({ id, done }) => merged('appointments', id, () => ({ done: done === true }), cleanAppointment),
  });
}
