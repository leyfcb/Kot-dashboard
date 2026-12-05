// Service Worker : fonctionnement hors connexion.
// Fichiers du socle : réseau d'abord. Dossiers de version (immuables) : cache d'abord.
// Il ne gère que le code : il ne touche jamais à IndexedDB.
const CORE_CACHE = 'kot-core-5';
const CORE = [
  './', 'index.html', 'launcher.js', 'launcher.css', 'recovery.html', 'recovery.js',
  'manifest.webmanifest', 'versions.json',
  'assets/icons/icon-152.png', 'assets/icons/icon-167.png', 'assets/icons/icon-180.png',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
];
const NETWORK_TIMEOUT = 2500;

const fresh = (url) => new Request(url, { cache: 'reload' });

async function install() {
  const core = await caches.open(CORE_CACHE);
  await core.addAll(CORE.map(fresh));
  const manifest = await (await core.match('versions.json')).json();
  const version = manifest.versions.find((v) => v.id === manifest.recommended);
  const release = await caches.open(`kot-release-${version.id}`);
  await release.addAll(version.files.map((f) => fresh(`releases/${version.id}/${f}`)));
  await self.skipWaiting();
}

async function activate() {
  const names = await caches.keys();
  await Promise.all(names
    .filter((n) => n.startsWith('kot-core-') && n !== CORE_CACHE)
    .map((n) => caches.delete(n)));
  await self.clients.claim();
}

// Un seul cache, adresse exacte : sur Safari, chercher dans tous les caches en ignorant
// la fin de l'adresse est très lent (une recherche par fichier, des centaines au démarrage).
async function releaseFirst(request, id) {
  const cache = await caches.open(`kot-release-${id}`);
  const url = request.url.split('?')[0].split('#')[0];
  const cached = await cache.match(url);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.status === 200) await cache.put(url, response.clone());
  return response;
}

// Événements de calendrier préparés sur l'appareil : jamais envoyés au réseau.
async function localCalendar(request) {
  const cache = await caches.open('kot-ics');
  const found = await cache.match(request, { ignoreSearch: true });
  return found || new Response('Événement introuvable.', {
    status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

async function networkFirst(request) {
  const cache = await caches.open(CORE_CACHE);
  const network = fetch(request.url, { cache: 'no-store', credentials: 'same-origin' })
    .then(async (response) => {
      if (response.status === 200) await cache.put(request.url.split('?')[0], response.clone());
      return response;
    });
  network.catch(() => {});
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT));
  try {
    const response = await Promise.race([network, timeout]);
    if (response && response.ok) return response;
  } catch (e) { /* hors connexion : on utilise le cache */ }
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  if (request.mode === 'navigate') {
    const index = await cache.match('index.html');
    if (index) return index;
  }
  return network;
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (request.method !== 'GET' || url.origin !== scope.origin) return;
  if (!url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (path.startsWith('ics/')) { event.respondWith(localCalendar(request)); return; }
  // Les .ics publiés sont laissés à Safari, pour qu'il puisse les confier à Calendrier.
  if (path.endsWith('.ics') && request.mode === 'navigate') return;
  const match = path.match(/^releases\/([^/]+)\//);
  event.respondWith(match ? releaseFirst(request, match[1]) : networkFirst(request));
});
