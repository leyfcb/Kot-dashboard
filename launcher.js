// Lanceur KOT : socle stable. Choisit la version, surveille son démarrage,
// permet de revenir en arrière. Ne touche JAMAIS aux données personnelles.
const KEY = 'kot.launcher';
const BOOT_TIMEOUT = 12000;
const MAX_TRIES = 2;
const root = document.getElementById('app');

let manifest = null;
let bootTimer = null;
let booted = false;

function readState() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
}
function writeState(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* préférence non essentielle */ }
}
function findVersion(id) {
  return manifest.versions.find((v) => v.id === id);
}
export function releaseUrls(version) {
  return version.files.map((f) => `releases/${version.id}/${f}`);
}

// Télécharge entièrement une version avant de l'activer.
async function prepare(id) {
  const version = findVersion(id);
  if (!version) throw new Error(`Version ${id} inconnue`);
  if (!('caches' in window)) return;
  const cache = await caches.open(`kot-release-${id}`);
  // Une version publiée ne change jamais : seuls les fichiers absents sont téléchargés.
  const urls = releaseUrls(version);
  const found = await Promise.all(urls.map((u) => cache.match(u)));
  const missing = urls.filter((u, i) => !found[i]);
  await cache.addAll(missing.map((u) => new Request(u, { cache: 'reload' })));
}

async function switchTo(id) {
  await prepare(id);
  const state = readState();
  state.selected = id;
  delete state.attempt;
  writeState(state);
  location.reload();
}

function loadCss(version) {
  return Promise.all((version.css || []).map((file) => new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `releases/${version.id}/${file}`;
    link.onload = resolve;
    link.onerror = () => reject(new Error(`Style introuvable : ${file}`));
    document.head.append(link);
  })));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function action(label, handler, secondary) {
  const b = el('button', secondary ? 'kot-btn secondary' : 'kot-btn', label);
  b.type = 'button';
  b.addEventListener('click', handler);
  return b;
}

// Écran de secours : affiché si la version choisie ne démarre pas.
function rescue(message, detail) {
  clearTimeout(bootTimer);
  document.documentElement.classList.remove('kot-test');
  const old = document.getElementById('kot-rescue');
  if (old) old.remove();
  const box = el('div', 'kot-rescue');
  box.id = 'kot-rescue';
  box.append(el('h1', '', 'Mode secours'), el('p', '', message));
  box.append(el('p', 'kot-note', 'Tes données ne sont pas effacées.'));
  if (detail) box.append(el('pre', '', detail));
  const status = el('p', 'kot-note');
  const go = (id) => () => {
    status.textContent = 'Chargement…';
    switchTo(id).catch((e) => { status.textContent = `Impossible : ${e.message}`; });
  };
  const state = readState();
  if (manifest) {
    const good = state.lastGood && findVersion(state.lastGood) ? state.lastGood : manifest.recommended;
    box.append(action(`Revenir à la version ${good}`, go(good)));
    manifest.versions
      .filter((v) => !v.test && v.id !== good)
      .forEach((v) => box.append(action(`Essayer la version ${v.id}`, go(v.id), true)));
    manifest.versions
      .filter((v) => v.test === 'diagnostic' && v.id !== good)
      .forEach((v) => box.append(action('Lancer le test de l\'iPad', go(v.id), true)));
  }
  box.append(action('Réessayer', () => {
    const s = readState(); delete s.attempt; writeState(s); location.reload();
  }, true));
  const link = el('a', 'kot-btn secondary', 'Sauvegarder mes données');
  link.href = 'recovery.html';
  box.append(link, status);
  root.replaceChildren(el('div'));
  document.body.append(box);
}

function isNewer(a, b) {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}

// Propose (sans jamais imposer) une version recommandée plus récente.
function offerUpdate(current) {
  const next = findVersion(manifest.recommended);
  if (!next || next.test || !isNewer(next.id, current) || document.getElementById('kot-update')) return;
  const bar = el('div', 'kot-update');
  bar.id = 'kot-update';
  const text = el('span', '', `Version ${next.id} disponible.`);
  const update = action('Mettre à jour', () => {
    text.textContent = 'Téléchargement…';
    switchTo(next.id).catch((e) => { text.textContent = `Impossible : ${e.message}`; });
  });
  bar.append(text, update, action('Plus tard', () => bar.remove(), true));
  document.body.append(bar);
}

function confirmBoot(id) {
  booted = true;
  clearTimeout(bootTimer);
  const box = document.getElementById('kot-rescue');
  if (box) box.remove();
  const state = readState();
  state.lastGood = id;
  state.selected = id;
  delete state.attempt;
  writeState(state);
  offerUpdate(id);
}

async function boot() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service Worker :', e));
  }
  try {
    const response = await fetch('versions.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`versions.json : erreur ${response.status}`);
    manifest = await response.json();
  } catch (e) {
    rescue('La liste des versions est inaccessible. Vérifie la connexion au premier lancement.', e.message);
    return;
  }
  const state = readState();
  const id = [state.selected, state.lastGood, manifest.recommended].find((v) => v && findVersion(v));
  const version = findVersion(id);
  if (!version) { rescue('Aucune version disponible.'); return; }

  const tries = state.attempt && state.attempt.id === id ? state.attempt.count : 0;
  if (tries >= MAX_TRIES) {
    rescue(`La version ${id} n'a pas démarré correctement à ${MAX_TRIES} reprises.`);
    return;
  }
  state.attempt = { id, count: tries + 1 };
  writeState(state);

  bootTimer = setTimeout(() => {
    if (!booted) rescue(`La version ${id} met trop de temps à démarrer.`);
  }, BOOT_TIMEOUT);

  document.documentElement.classList.toggle('kot-test', Boolean(version.test));
  try {
    await loadCss(version);
    const app = await import(`./releases/${id}/js/app.js`);
    root.replaceChildren();
    await app.start({
      root, version, manifest, prepare, switchTo, releaseUrls,
      confirmBoot: () => confirmBoot(id),
    });
  } catch (e) {
    console.error(e);
    rescue(`La version ${id} n'a pas pu démarrer.`, String((e && e.message) || e));
  }
}

boot();
