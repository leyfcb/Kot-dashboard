// Sauvegarde complète et restauration des données personnelles.
import { data, PRIVATE_STORES } from './db.js';
import { APP, FORMAT, mergePlan, validKey } from './format.js';

const publicStores = async () => (await data.storeNames()).filter((n) => !PRIVATE_STORES.includes(n));

// Lit toutes les rubriques présentes, même créées par une version plus récente,
// dans une seule transaction pour obtenir un état cohérent.
export async function buildDump(appVersion) {
  const names = await publicStores();
  const found = await data.transaction(names, 'readonly', (tx, done) => {
    const stores = {};
    names.forEach((name) => {
      const request = tx.objectStore(name).getAll();
      request.onsuccess = () => { stores[name] = request.result; };
    });
    done(stores);
  });
  return { app: APP, format: FORMAT, appVersion, exportedAt: new Date().toISOString(), stores: found };
}

async function keyPaths(names) {
  return data.transaction(names, 'readonly', (tx, done) => {
    done(Object.fromEntries(names.map((name) => [name, tx.objectStore(name).keyPath])));
  });
}

// Examine une sauvegarde sans rien écrire : ce que ferait chaque mode.
export async function analyze(dump) {
  const current = (await buildDump()).stores;
  const incoming = Object.keys(dump.stores).filter((n) => !PRIVATE_STORES.includes(n));
  const known = (n) => Object.prototype.hasOwnProperty.call(current, n);
  const unknown = incoming.filter((n) => !known(n) && dump.stores[n].length);
  if (unknown.length) {
    throw new Error(`Ce fichier contient des rubriques inconnues ici (${unknown.join(', ')}). `
      + 'Il vient d\'une version plus récente : mets l\'application à jour, puis réessaie.');
  }
  const names = incoming.filter(known);
  if (!names.length) throw new Error('Cette sauvegarde ne contient aucune donnée.');
  const paths = await keyPaths(names);
  const plans = names.map((name) => {
    const rows = dump.stores[name];
    if (!rows.every((row) => validKey(row[paths[name]]))) {
      throw new Error(`La sauvegarde est abîmée : un élément de « ${name} » n'a pas d'identifiant.`);
    }
    return { name, rows, local: current[name], merge: mergePlan(current[name], rows, paths[name]) };
  });
  // Rubriques que le fichier ne connaît pas : aucun mode ne les modifie.
  const untouched = Object.keys(current).filter((n) => !incoming.includes(n) && current[n].length);
  return { plans, untouched };
}

// mode : « merge » (la modification la plus récente gagne) ou « replace ».
// Une seule transaction : tout réussit, ou rien ne change.
export async function applyBackup(dump, mode) {
  if (mode !== 'merge' && mode !== 'replace') throw new Error(`Mode inconnu : ${mode}`);
  await analyze(dump);
  const known = await publicStores();
  const names = Object.keys(dump.stores).filter((n) => known.includes(n));
  await data.transaction(names, 'readwrite', (tx) => {
    names.forEach((name) => {
      const store = tx.objectStore(name);
      const rows = dump.stores[name];
      if (mode === 'replace') {
        store.clear();
        rows.forEach((row) => store.put(row));
        return;
      }
      const request = store.getAll();
      request.onsuccess = () => {
        const plan = mergePlan(request.result, rows, store.keyPath);
        plan.added.concat(plan.updated).forEach((row) => store.put(row));
      };
    });
  });
}
