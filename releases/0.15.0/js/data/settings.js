// Réglages : un enregistrement par réglage, pour fusionner finement.
// Aucune valeur par défaut n'est écrite : elle s'applique seulement à l'affichage.
import { data } from './db.js';
import { stamp } from './repo.js';
import { emit } from '../core/bus.js';

const cache = new Map();

export async function loadSettings() {
  const rows = await data.getAll('settings');
  cache.clear();
  rows.filter((r) => !r.deletedAt).forEach((r) => cache.set(r.id, r));
}

export function getSetting(id, fallback) {
  return cache.has(id) ? cache.get(id).value : fallback;
}

export async function setSetting(id, value) {
  const old = cache.get(id) || await data.get('settings', id);
  const updatedAt = stamp(old);
  const record = { ...old, id, value, createdAt: old ? old.createdAt : updatedAt, updatedAt, deletedAt: null };
  await data.put('settings', record);
  cache.set(id, record);
  emit('settings', id);
}
