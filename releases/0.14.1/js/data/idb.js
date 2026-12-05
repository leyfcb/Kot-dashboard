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

export function createDatabase(name, stores) {
  let connection = null;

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

  async function transaction(storeNames, mode, work, firstTry = true) {
    try {
      return await runTransaction(await open(), storeNames, mode, work);
    } catch (error) {
      if (!firstTry || !error || !RETRYABLE.includes(error.name)) throw error;
      reset();
      return transaction(storeNames, mode, work, false);
    }
  }

  const single = (store, mode, operation) => transaction([store], mode, (tx, done) => {
    const request = operation(tx.objectStore(store));
    request.onsuccess = () => done(request.result);
  });

  return {
    name,
    open,
    transaction,
    get: (store, key) => single(store, 'readonly', (s) => s.get(key)),
    getAll: (store) => single(store, 'readonly', (s) => s.getAll()),
    put: (store, value) => single(store, 'readwrite', (s) => s.put(value)),
    storeNames: async () => Array.from((await open()).objectStoreNames),
  };
}
