// Les deux bases de KOT. Règle permanente : on ajoute des rubriques (stores),
// on n'en supprime ni n'en renomme jamais ; la clé est toujours « id ».
import { createDatabase } from './idb.js';

// Données personnelles : incluses dans les sauvegardes.
export const data = createDatabase('kot-data', {
  settings: { keyPath: 'id' },
  notes: { keyPath: 'id' },
  journal: { keyPath: 'id' },
  events: { keyPath: 'id' },
  reminders: { keyPath: 'id' },
  calendars: { keyPath: 'id' },
  tasks: { keyPath: 'id' },
  habits: { keyPath: 'id' },
  periods: { keyPath: 'id' },
  subjects: { keyPath: 'id' },
  sessions: { keyPath: 'id' },
  chapters: { keyPath: 'id' },
  works: { keyPath: 'id' },
  evals: { keyPath: 'id' },
  blocus: { keyPath: 'id' },
  studyblocks: { keyPath: 'id' },
  timelogs: { keyPath: 'id' },
  money: { keyPath: 'id' },
  groceries: { keyPath: 'id' },
  recipes: { keyPath: 'id' },
  meals: { keyPath: 'id' },
  pantry: { keyPath: 'id' },
  appointments: { keyPath: 'id' },
  plants: { keyPath: 'id' },
  workouts: { keyPath: 'id' },
  secrets: { keyPath: 'id' },
}, { cache: true });

// Instantanés et informations propres à cet appareil : jamais fusionnés ni importés.
export const local = createDatabase('kot-snapshots', {
  snapshots: { keyPath: 'id' },
  contents: { keyPath: 'id' },
  meta: { keyPath: 'key' },
});

// Rubriques jamais exportées ni modifiées par un import.
export const PRIVATE_STORES = ['secrets'];

export async function getMeta(key) {
  const row = await local.get('meta', key);
  return row ? row.value : undefined;
}

export const setMeta = (key, value) => local.put('meta', { key, value });
