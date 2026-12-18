// Accès IndexedDB robuste (bugs connus de WebKit) :
// ouverture sans imposer de numéro de version, délai maximal, une reconnexion,
// et transactions « tout ou rien ».
const OPEN_TIMEOUT = 4000;
const WORK_TIMEOUT = 20000;
const RETRYABLE = ['AbortError', 'InvalidStateError', 'TimeoutError', 'TransactionInactiveError', 'UnknownError'];

function failure(name, message) {
  const error = new Error(message);
  error.name = name;
  return error;
}

function openRequest(name, version, stores) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;
    const settle = (done, value) => {
      if (settled) return false;
      settled = true;
      clearTimeout(timer);
      done(value);
      return true;
    };
    timer = setTimeout(() => settle(reject, failure('TimeoutError', 'La base de données ne répond pas.')), OPEN_TIMEOUT);
    const request = version ? indexedDB.open(name, version) : indexedDB.open(name);
    // Migrations uniquement additives : on crée ce qui manque, on ne supprime rien.
    request.onupgradeneeded = () => {
      Object.entries(stores).forEach(([store, options]) => {
        if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store, options);
      });
    };
    request.onblocked = () => settle(reject, new Error('Base occupée : ferme les autres fenêtres de KOT puis réessaie.'));
    request.onsuccess = () => { if (!settle(resolve, request.result)) request.result.close(); };
    request.onerror = () => settle(reject, request.error);
  });
}

function runTransaction(db, storeNames, mode, work) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeNames, mode);
    let result;
    let cause = null;
    const timer = setTimeout(() => {
      cause = failure('TimeoutError', 'La base de données met trop de temps à répondre.');
      try { transaction.abort(); } catch (e) { reject(cause); }
    }, WORK_TIMEOUT);
    transaction.oncomplete = () => { clearTimeout(timer); resolve(result); };
    transaction.onabort = () => {
      clearTimeout(timer);
      reject(cause || transaction.error || failure('AbortError', 'Opération annulée par la base de données.'));
    };
    try {
      // Les requêtes doivent partir immédiatement ou depuis un « onsuccess ».
      work(transaction, (value) => { result = value; });
    } catch (e) {
      cause = e;
      transaction.abort();
    }
  });
}

// Mesure : durée des opérations (montrée dans Réglages > Version > Vitesse).
const timing = { count: 0, total: 0, worst: 0, slow: 0, timeouts: 0, runaway: [] };
export const dbStats = () => ({ ...timing, runaway: timing.runaway.slice() });

// Garde-fou (0.15.0) : une rubrique lue plus de RUNAWAY fois en une seconde trahit une boucle dans le code
// (comme le bloc Études de la 0.9.0 à la 0.14.1). Ses lectures suivantes sont alors servies avec un délai,
// pour que la page reste utilisable, et la rubrique est signalée dans Réglages > Version > Vitesse.
const RUNAWAY = 120;
const BRAKE = 150;
const reads = new Map();
function braking(store) {
  const t = Date.now();
  let r = reads.get(store);
  if (!r || t - r.since > 1000) { r = { since: t, count: 0 }; reads.set(store, r); }
  r.count += 1;
  if (r.count > RUNAWAY) {
    if (!timing.runaway.includes(store)) {
      timing.runaway.push(store);
      try { console.warn(`KOT : lectures en boucle de « ${store} »`); } catch (e) { /* rien */ }
    }
    return true;
  }
  return false;
}
const later = (value) => new Promise((resolve) => setTimeout(() => resolve(value), BRAKE));
function measured(promise) {
  const t = Date.now();
  const done = (failed) => {
    const ms = Date.now() - t;
    timing.count += 1;
    timing.total += ms;
    timing.worst = Math.max(timing.worst, ms);
    if (ms > 1000) timing.slow += 1;
    if (failed && failed.name === 'TimeoutError') timing.timeouts += 1;
  };
  promise.then(() => done(null), done);
  return promise;
}

// Copie gelée pour les tests (localStorage « kot.freeze ») : une modification d'un enregistrement lu
// depuis la mémoire y lèverait une erreur au lieu d'altérer la copie en mémoire.
function freezeRows(rows) {
  let strict = false;
  try { strict = localStorage.getItem('kot.freeze') === '1'; } catch (e) { strict = false; }
  if (!strict) return rows;
  const deep = (value) => {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.freeze(value);
      Object.keys(value).forEach((k) => deep(value[k]));
    }
    return value;
  };
  rows.forEach(deep);
  return rows;
}

// options.cache : les lectures complètes d'une rubrique (getAll, get) sont gardées en mémoire
// jusqu'à la prochaine écriture dans cette rubrique (toute écriture passe par transaction()).
// Sur l'iPad mini 4, chaque lecture coûte cher : l'accueil relisait les mêmes rubriques à chaque toucher.
export function createDatabase(name, stores, options = {}) {
  let connection = null;
  const memory = new Map();
  const pending = new Map();
  const generation = new Map();
  const gen = (store) => generation.get(store) || 0;
  const forget = (names) => names.forEach((store) => {
    generation.set(store, gen(store) + 1);
    memory.delete(store);
    pending.delete(store);
  });

  async function connect() {
    let db = await openRequest(name, undefined, stores);
    if (Object.keys(stores).some((store) => !db.objectStoreNames.contains(store))) {
      const next = db.version + 1;
      db.close();
      db = await openRequest(name, next, stores);
    }
    db.onversionchange = () => { db.close(); connection = null; };
    db.onclose = () => { connection = null; };
    return db;
  }

  function open() {
    if (!connection) {
      // Une seconde tentative si la première reste sans réponse (bug connu de WebKit).
      const attempt = connect().catch((error) => {
        if (error && error.name === 'TimeoutError') return connect();
        throw error;
      });
      connection = attempt;
      attempt.catch(() => { if (connection === attempt) connection = null; });
    }
    return connection;
  }

  function reset() {
    const old = connection;
    connection = null;
    if (old) old.then((db) => db.close()).catch(() => {});
  }

  async function attempt(storeNames, mode, work, firstTry) {
    try {
      return await runTransaction(await open(), storeNames, mode, work);
    } catch (error) {
      if (!firstTry || !error || !RETRYABLE.includes(error.name)) throw error;
      reset();
      return attempt(storeNames, mode, work, false);
    }
  }

  function transaction(storeNames, mode, work) {
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    // Une écriture rend la copie en mémoire caduque, avant et après (lectures commencées entre-temps).
    if (mode === 'readwrite') forget(names);
    const run = measured(attempt(storeNames, mode, work, true));
    if (mode === 'readwrite') run.then(() => forget(names), () => forget(names));
    return run;
  }

  const single = (store, mode, operation) => transaction([store], mode, (tx, done) => {
    const request = operation(tx.objectStore(store));
    request.onsuccess = () => done(request.result);
  });

  function readAll(store) {
    const g = gen(store);
    let job = pending.get(store);
    if (!job || job.g !== g) {
      job = { g, run: single(store, 'readonly', (s) => s.getAll()).then((rows) => {
        if (gen(store) === g) memory.set(store, freezeRows(rows));
        return rows;
      }) };
      pending.set(store, job);
      const drop = () => { if (pending.get(store) === job) pending.delete(store); };
      job.run.then(drop, drop);
    }
    return job.run;
  }

  function getAll(store) {
    if (!options.cache) return single(store, 'readonly', (s) => s.getAll());
    const slow = braking(store);
    if (memory.has(store)) {
      const rows = memory.get(store).slice();
      return slow ? later(rows) : Promise.resolve(rows);
    }
    const run = readAll(store).then((rows) => rows.slice());
    return slow ? run.then(later) : run;
  }

  function get(store, key) {
    if (options.cache && memory.has(store)) {
      const path = (stores[store] && stores[store].keyPath) || 'id';
      return Promise.resolve(memory.get(store).find((r) => r[path] === key));
    }
    return single(store, 'readonly', (s) => s.get(key));
  }

  return {
    name,
    open,
    transaction,
    get,
    getAll,
    put: (store, value) => single(store, 'readwrite', (s) => s.put(value)),
    storeNames: async () => Array.from((await open()).objectStoreNames),
  };
}
