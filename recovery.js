// Page de secours : export brut des bases KOT. Indépendante des versions.
const DATABASES = ['kot-diagnostic', 'kot-data', 'kot-snapshots'];
const $ = (id) => document.getElementById(id);
let file = null;

// Ouvre une base existante sans jamais la créer ni la modifier.
function openExisting(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    let missing = false;
    request.onupgradeneeded = () => { missing = true; request.transaction.abort(); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = (event) => {
      if (missing) { event.preventDefault(); resolve(null); } else reject(request.error);
    };
  });
}

function readStore(db, store) {
  return new Promise((resolve, reject) => {
    const rows = [];
    const transaction = db.transaction(store, 'readonly');
    const cursor = transaction.objectStore(store).openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (c) { rows.push({ key: c.primaryKey, value: c.value }); c.continue(); }
    };
    transaction.oncomplete = () => resolve(rows);
    transaction.onerror = () => reject(transaction.error);
  });
}

// Les données binaires (photos) sont converties en texte base64.
function encode(key, value) {
  if (value instanceof ArrayBuffer) {
    const bytes = new Uint8Array(value);
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) {
      text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    }
    return { __base64: btoa(text) };
  }
  return value;
}

async function prepare() {
  $('status').textContent = 'Lecture des données…';
  const dump = { format: 'kot-recovery', version: 1, exportedAt: new Date().toISOString(), databases: {} };
  let total = 0;
  for (const name of DATABASES) {
    const db = await openExisting(name);
    if (!db) continue;
    const stores = {};
    // La rubrique « secrets » (clés futures) n'est jamais exportée.
    for (const store of Array.from(db.objectStoreNames).filter((s) => s !== 'secrets')) {
      stores[store] = await readStore(db, store);
      total += stores[store].length;
    }
    dump.databases[name] = { version: db.version, stores };
    db.close();
  }
  const day = new Date().toISOString().slice(0, 10);
  file = new File([JSON.stringify(dump, encode)], `kot-secours-${day}.json`, { type: 'application/json' });
  $('save').disabled = false;
  $('status').textContent = `${total} enregistrement(s) prêts (${Math.ceil(file.size / 1024)} Ko). Touche « Enregistrer », puis « Enregistrer dans Fichiers ».`;
}

// Appel direct depuis le toucher : Safari l'exige pour le partage.
function save() {
  if (!file) return;
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file] }).catch((e) => {
      if (e.name !== 'AbortError') $('status').textContent = `Partage impossible : ${e.message}`;
    });
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
}

$('prepare').addEventListener('click', () => prepare().catch((e) => {
  $('status').textContent = `Erreur de lecture : ${e.message}`;
}));
$('save').addEventListener('click', save);
