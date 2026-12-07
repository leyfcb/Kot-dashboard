// Enregistrements : identifiant, dates, corbeille. Toute écriture met « updatedAt »
// à jour : c'est ce qui permet de fusionner deux sauvegardes.
import { data } from './db.js';
import { newId } from '../core/ids.js';
import { emit } from '../core/bus.js';

// Toujours strictement plus récent que la version précédente.
export const stamp = (previous) => Math.max(Date.now(), ((previous && previous.updatedAt) || 0) + 1);

export const isLive = (record) => !record.deletedAt && !record.purged;
export const isTrashed = (record) => Boolean(record.deletedAt) && !record.purged;

export const all = (store) => data.getAll(store);

export async function add(store, fields) {
  const now = Date.now();
  const record = { ...fields, id: newId(), createdAt: now, updatedAt: now, deletedAt: null };
  await data.put(store, record);
  emit('data', store);
  return record;
}

// Lecture et écriture dans la même transaction. « change » renvoie les champs à modifier.
export async function update(store, id, change) {
  const result = await data.transaction([store], 'readwrite', (tx, done) => {
    const target = tx.objectStore(store);
    const request = target.get(id);
    request.onsuccess = () => {
      const current = request.result;
      if (!current) return;
      const next = { ...current, ...change(current), id, updatedAt: stamp(current) };
      target.put(next);
      done(next);
    };
  });
  if (!result) throw new Error('Élément introuvable.');
  emit('data', store);
  return result;
}

export const trash = (store, id) => update(store, id, () => ({ deletedAt: Date.now() }));
export const untrash = (store, id) => update(store, id, () => ({ deletedAt: null }));

// Vide la corbeille : le contenu est effacé, seule une trace vide reste pour
// qu'une fusion avec une ancienne sauvegarde ne fasse pas réapparaître l'élément.
export async function emptyTrash(store) {
  let count = 0;
  await data.transaction([store], 'readwrite', (tx) => {
    const target = tx.objectStore(store);
    const request = target.getAll();
    request.onsuccess = () => {
      count = 0;
      request.result.filter(isTrashed).forEach((r) => {
        count += 1;
        target.put({ id: r.id, createdAt: r.createdAt, deletedAt: r.deletedAt, updatedAt: stamp(r), purged: true });
      });
    };
  });
  emit('data', store);
  return count;
}
