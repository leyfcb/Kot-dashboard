// Couche IndexedDB du diagnostic (base séparée des futures données réelles).
// Règles : ouverture sans imposer de numéro de version, délai maximal, une reconnexion.
const NAME = 'kot-diagnostic';
const STORES = {
  meta: { keyPath: 'key' },
  results: { keyPath: 'id' },
  photos: { keyPath: 'id' },
  bench: { keyPath: 'id' },
};
let connection = null;

function request(version) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Ouverture de la base trop longue')), 8000);
    const req = version ? indexedDB.open(NAME, version) : indexedDB.open(NAME);
    req.onupgradeneeded = () => {
      Object.entries(STORES).forEach(([name, options]) => {
        if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, options);
      });
    };
    req.onsuccess = () => { clearTimeout(timer); resolve(req.result); };
    req.onerror = () => { clearTimeout(timer); reject(req.error); };
  });
}

async function open() {
  let db = await request();
  if (Object.keys(STORES).some((n) => !db.objectStoreNames.contains(n))) {
    const next = db.version + 1;
    db.close();
    db = await request(next);
  }
  db.onversionchange = () => { db.close(); connection = null; };
  db.onclose = () => { connection = null; };
  return db;
}

async function run(store, mode, work, retry = true) {
  try {
    if (!connection) connection = open();
    const db = await connection;
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(store, mode);
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error || new Error('Écriture annulée'));
      const req = work(transaction.objectStore(store));
      if (req) req.onsuccess = () => { result = req.result; };
    });
  } catch (error) {
    connection = null;
    if (retry) return run(store, mode, work, false);
    throw error;
  }
}

export const get = (store, key) => run(store, 'readonly', (s) => s.get(key));
export const getAll = (store) => run(store, 'readonly', (s) => s.getAll());
export const put = (store, value) => run(store, 'readwrite', (s) => s.put(value));
export const putMany = (store, values) => run(store, 'readwrite', (s) => { values.forEach((v) => s.put(v)); });
export const clear = (store) => run(store, 'readwrite', (s) => { s.clear(); });
export const getMeta = async (key) => {
  const row = await get('meta', key);
  return row ? row.value : undefined;
};
export const setMeta = (key, value) => put('meta', { key, value });
