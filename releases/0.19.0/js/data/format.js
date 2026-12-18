// Format du fichier de sauvegarde : lecture, écriture, contrôle et comparaison.
// Aucune écriture dans la base ici.
export const APP = 'kot-dashboard';
export const FORMAT = 1;
const MAX_CHARACTERS = 60 * 1024 * 1024;

// Les données binaires doivent être stockées en ArrayBuffer : elles sont
// converties en texte pour tenir dans le fichier.
function encodeBinary(key, value) {
  if (!(value instanceof ArrayBuffer)) return value;
  const bytes = new Uint8Array(value);
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) {
    text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  }
  return { __base64: btoa(text) };
}

function reviveBinary(key, value) {
  if (!value || typeof value !== 'object' || typeof value.__base64 !== 'string') return value;
  if (Object.keys(value).length !== 1) return value;
  const text = atob(value.__base64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes.buffer;
}

export const serialize = (dump) => JSON.stringify(dump, encodeBinary);

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// La page de secours produit un autre format : on le convertit.
function fromRecovery(raw) {
  const source = raw.databases && raw.databases['kot-data'];
  if (!source || !isObject(source.stores)) {
    throw new Error('Ce fichier de secours ne contient pas de données du tableau de bord.');
  }
  const stores = {};
  Object.entries(source.stores).forEach(([name, rows]) => {
    stores[name] = Array.isArray(rows) ? rows.map((row) => row && row.value) : rows;
  });
  return { app: APP, format: FORMAT, appVersion: null, exportedAt: raw.exportedAt, stores };
}

// Renvoie la sauvegarde lue, ou lève une erreur expliquée en français.
export function parseBackup(text) {
  if (text.length > MAX_CHARACTERS) throw new Error('Fichier trop volumineux pour être une sauvegarde KOT.');
  let raw;
  try {
    raw = JSON.parse(text, reviveBinary);
  } catch (e) {
    throw new Error('Fichier illisible : il est incomplet, abîmé, ou ce n\'est pas une sauvegarde KOT.');
  }
  if (isObject(raw) && raw.format === 'kot-recovery') raw = fromRecovery(raw);
  if (isObject(raw) && raw.app === 'kot-diagnostic') {
    throw new Error('C\'est le fichier du test de l\'iPad, pas une sauvegarde de tes données.');
  }
  if (!isObject(raw) || raw.app !== APP) throw new Error('Ce fichier n\'est pas une sauvegarde KOT.');
  if (!Number.isInteger(raw.format) || raw.format < 1) throw new Error('Format de sauvegarde inconnu.');
  if (raw.format > FORMAT) {
    throw new Error('Sauvegarde créée par une version plus récente. Mets d\'abord l\'application à jour.');
  }
  const valid = isObject(raw.stores)
    && Object.values(raw.stores).every((rows) => Array.isArray(rows) && rows.every(isObject));
  if (!valid) throw new Error('La sauvegarde est abîmée : son contenu n\'a pas la forme attendue.');
  return raw;
}

export const validKey = (key) => (typeof key === 'string' && key.length > 0) || Number.isFinite(key);

// Texte identique quel que soit l'ordre des champs, pour comparer deux enregistrements.
function canonical(value) {
  if (value instanceof ArrayBuffer) return encodeBinary('', value);
  if (Array.isArray(value)) return value.map(canonical);
  if (!isObject(value)) return value;
  const sorted = {};
  Object.keys(value).sort().forEach((key) => { sorted[key] = canonical(value[key]); });
  return sorted;
}
const same = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const age = (record) => Number(record.updatedAt) || 0;

// Fusion : un élément absent est ajouté ; sinon la modification la plus récente gagne.
export function mergePlan(localRows, fileRows, keyPath) {
  const mine = new Map(localRows.map((row) => [row[keyPath], row]));
  const incoming = new Map(fileRows.map((row) => [row[keyPath], row]));
  const plan = { added: [], updated: [], kept: [], identical: 0 };
  incoming.forEach((row, key) => {
    const current = mine.get(key);
    if (!current) plan.added.push(row);
    else if (same(current, row)) plan.identical += 1;
    else if (age(row) > age(current)) plan.updated.push(row);
    else plan.kept.push(current);
  });
  return plan;
}

const NOUNS = {
  tasks: ['tâche', 'tâches'],
  habits: ['habitude', 'habitudes'],
  periods: ['période', 'périodes'],
  subjects: ['matière', 'matières'],
  sessions: ['séance', 'séances'],
  chapters: ['chapitre', 'chapitres'],
  works: ['travail', 'travaux'],
  evals: ['évaluation', 'évaluations'],
  blocus: ['blocus', 'blocus'],
  studyblocks: ['élément du blocus (session ou pause)', 'éléments du blocus (sessions et pauses)'],
  timelogs: ['temps enregistré', 'temps enregistrés'],
  money: ['écriture du budget', 'écritures du budget'],
  groceries: ['produit de la liste de courses', 'produits de la liste de courses'],
  recipes: ['recette', 'recettes'],
  meals: ['repas planifié', 'repas planifiés'],
  pantry: ['produit des placards', 'produits des placards'],
  appointments: ['rendez-vous', 'rendez-vous'],
  plants: ['plante', 'plantes'],
  workouts: ['séance de sport', 'séances de sport'],
  events: ['événement', 'événements'],
  reminders: ['rappel', 'rappels'],
  calendars: ['calendrier importé', 'calendriers importés'],
  notes: ['note', 'notes'],
  settings: ['réglage', 'réglages'],
  journal: ['ligne d\'historique', 'lignes d\'historique'],
};
export const plural = (count, one, many) => `${count} ${count > 1 ? many : one}`;

export function countText(store, rows) {
  const present = rows.filter((r) => !r.purged);
  const trashed = present.filter((r) => r.deletedAt).length;
  const [one, many] = NOUNS[store] || [`élément (${store})`, `éléments (${store})`];
  const text = plural(present.length - trashed, one, many);
  return trashed ? `${text} + ${trashed} dans la corbeille` : text;
}

// Résumé lisible du contenu d'une sauvegarde.
export function summary(stores) {
  const order = Object.keys(NOUNS);
  const parts = Object.keys(stores)
    .filter((name) => stores[name].some((r) => !r.purged))
    .sort((a, b) => ((order.indexOf(a) + 1) || 99) - ((order.indexOf(b) + 1) || 99))
    .map((name) => countText(name, stores[name]));
  return parts.length ? parts.join(', ') : 'vide';
}

export const isEmpty = (dump) => Object.values(dump.stores).every((rows) => !rows.length);
