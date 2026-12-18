// Instantanés internes : copies des données gardées dans une base séparée.
// Ils protègent des erreurs, pas d'une suppression de l'application.
import { local, getMeta, setMeta } from './db.js';
import { buildDump, applyBackup } from './backup.js';
import { serialize, parseBackup, summary, isEmpty } from './format.js';
import { newId } from '../core/ids.js';
import { dayKey } from '../core/dates.js';

export const REASONS = {
  daily: 'Instantané du jour',
  'before-update': 'Avant un changement de version',
  'before-import': 'Avant un import',
  'before-restore': 'Avant une restauration',
  manual: 'Créé à la main',
};
export const KEEP_DAILY = 7;
export const KEEP_OTHER = 10;

export async function listSnapshots() {
  return (await local.getAll('snapshots')).sort((a, b) => b.at - a.at);
}

async function prune() {
  const rows = await listSnapshots();
  const daily = rows.filter((r) => r.reason === 'daily');
  const others = rows.filter((r) => r.reason !== 'daily');
  const old = daily.slice(KEEP_DAILY).concat(others.slice(KEEP_OTHER));
  if (!old.length) return;
  await local.transaction(['snapshots', 'contents'], 'readwrite', (tx) => {
    old.forEach(({ id }) => {
      tx.objectStore('snapshots').delete(id);
      tx.objectStore('contents').delete(id);
    });
  });
}

// Renvoie null s'il n'y a rien à copier.
export async function takeSnapshot(reason, appVersion) {
  const dump = await buildDump(appVersion);
  if (isEmpty(dump)) return null;
  const info = { id: newId(), at: Date.now(), reason, appVersion, summary: summary(dump.stores) };
  await local.transaction(['snapshots', 'contents'], 'readwrite', (tx) => {
    tx.objectStore('snapshots').put(info);
    tx.objectStore('contents').put({ id: info.id, text: serialize(dump) });
  });
  await prune();
  return info;
}

export async function restoreSnapshot(id, appVersion) {
  // Lu avant de créer la copie de sécurité, qui pourrait faire sortir les plus anciens.
  const row = await local.get('contents', id);
  if (!row) throw new Error('Instantané introuvable.');
  const dump = parseBackup(row.text);
  await takeSnapshot('before-restore', appVersion);
  await applyBackup(dump, 'replace');
}

// Un instantané par jour d'utilisation. Renvoie false s'il reste à faire
// (aucune donnée pour l'instant).
export async function dailySnapshot(appVersion) {
  const today = dayKey();
  if (await getMeta('lastDaily') === today) return true;
  if (!(await takeSnapshot('daily', appVersion))) return false;
  await setMeta('lastDaily', today);
  return true;
}

// Au premier lancement d'une autre version, avant toute modification.
export async function versionSnapshot(appVersion) {
  const previous = await getMeta('lastRunVersion');
  if (previous === appVersion) return;
  if (previous) await takeSnapshot('before-update', previous);
  await setMeta('lastRunVersion', appVersion);
}
