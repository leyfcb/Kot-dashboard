// Appareil, installation, stockage, hors connexion.
import * as db from './db.js';
import { h, card, button, results, yesNo } from './ui.js';

function appareil(grid) {
  const c = card(grid, 'device', 'Version de ton iPad', 'Réglages > Général > Informations > Version.');
  const input = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'ex. 15.8.8', 'aria-label': 'Version iPadOS' });
  c.actions.append(input, button('Enregistrer', () => {
    const value = input.value.trim();
    if (!value) { c.info('Écris d\'abord la version.'); return; }
    const safari = (navigator.userAgent.match(/Version\/([\d.]+)/) || [])[1] || 'non indiqué';
    c.set(value.startsWith('15') ? 'ok' : 'warn', `iPadOS ${value} (saisi) · Safari ${safari}`);
  }));
}

function installation(grid) {
  const c = card(grid, 'standalone', 'Ouverte depuis l\'icône', 'L\'app doit s\'ouvrir sans la barre d\'adresse de Safari.');
  const standalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  c.set(standalone ? 'ok' : 'warn', standalone ? 'Mode application actif.' : 'Ouverte dans le navigateur.');
}

function fonctions(grid) {
  const c = card(grid, 'features', 'Fonctions du navigateur');
  const checks = {
    'base de données': 'indexedDB' in window,
    'hors connexion': 'serviceWorker' in navigator && 'caches' in window,
    'identifiants aléatoires': !!(window.crypto && window.crypto.getRandomValues),
    'toucher précis': 'PointerEvent' in window,
    'partage': !!navigator.share,
    'son': !!(window.AudioContext || window.webkitAudioContext),
    'grille CSS': !!(window.CSS && CSS.supports('display', 'grid')),
  };
  const missing = Object.keys(checks).filter((k) => !checks[k]);
  c.set(missing.length ? 'warn' : 'ok', missing.length ? `Absent : ${missing.join(', ')}` : 'Toutes les fonctions nécessaires sont présentes.');
}

async function memoire(grid, ctx) {
  const c = card(grid, 'persistence', 'Données conservées après fermeture',
    'Ferme complètement l\'app (double clic sur le bouton principal, glisse KOT vers le haut), rouvre-la. Refais-le après avoir redémarré l\'iPad.');
  try {
    const now = Date.now();
    const canary = (await db.getMeta('canary')) || { first: now, launches: 0 };
    // Un rechargement (changement de version) ne compte pas comme une réouverture.
    let reload = false;
    try {
      reload = !!sessionStorage.getItem('kot.session');
      sessionStorage.setItem('kot.session', '1');
    } catch (e) { /* stockage de session indisponible */ }
    if (!reload || !canary.launches) canary.launches += 1;
    canary.version = ctx.version.id;
    await db.setMeta('canary', canary);
    const since = new Date(canary.first).toLocaleString('fr-BE');
    c.set(canary.launches > 1 ? 'ok' : 'todo', `Ouverture n° ${canary.launches}, données présentes depuis le ${since}.`);
  } catch (e) {
    c.set('ko', `Base inaccessible : ${e.message}`);
  }
}

async function persistance(grid) {
  const c = card(grid, 'persist-api', 'Protection du stockage', 'Demande à Safari de ne pas purger les données.');
  if (!navigator.storage || !navigator.storage.persist) {
    c.set('warn', 'Demande non disponible sur cette version.');
    return;
  }
  const ask = async () => {
    const granted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
    c.set(granted ? 'ok' : 'warn', granted ? 'Stockage persistant accordé.' : 'Non accordé : les sauvegardes restent indispensables.');
  };
  c.actions.append(button('Redemander', () => ask().catch((e) => c.set('warn', e.message)), true));
  await ask();
}

function vitesse(grid) {
  const c = card(grid, 'speed', 'Vitesse de la base', '1 000 écritures puis relecture.');
  const run = async () => {
    c.info('Mesure…');
    const rows = Array.from({ length: 1000 }, (_, i) => ({ id: i, title: `Élément ${i}`, done: i % 2 === 0, updatedAt: Date.now() }));
    const t0 = performance.now();
    await db.putMany('bench', rows);
    const t1 = performance.now();
    const read = await db.getAll('bench');
    const t2 = performance.now();
    await db.clear('bench');
    const ok = read.length === 1000;
    c.set(!ok ? 'ko' : t2 - t0 < 3000 ? 'ok' : 'warn', `Écriture ${Math.round(t1 - t0)} ms, lecture ${Math.round(t2 - t1)} ms.`);
  };
  c.actions.append(button('Mesurer', () => run().catch((e) => c.set('ko', e.message))));
}

async function horsLigne(grid, ctx) {
  const ready = card(grid, 'offline-ready', 'Fichiers disponibles hors connexion');
  const launch = card(grid, 'offline-launch', 'Ouverture en mode Avion',
    'Quand la carte précédente est réussie : active le mode Avion, ferme KOT, rouvre-le depuis l\'icône.');
  if (!navigator.onLine) launch.set('ok', 'L\'application s\'est ouverte sans réseau.');
  else if (!results.has('offline-launch')) yesNo(launch, 'Si la détection ne se fait pas seule : s\'est-elle ouverte ?', 'Confirmé à la main.', 'Ne s\'ouvre pas sans réseau.');

  if (!('serviceWorker' in navigator) || !('caches' in window)) {
    ready.set('ko', 'Service Worker indisponible.');
    return;
  }
  const check = async () => {
    ready.info('Vérification…');
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Service Worker pas encore actif : touche « Revérifier ».')), 15000));
    await Promise.race([navigator.serviceWorker.ready, timeout]);
    const urls = ctx.releaseUrls(ctx.version).concat(['index.html', 'launcher.js', 'versions.json']);
    const missing = async () => (await Promise.all(urls.map((u) => caches.match(u, { ignoreSearch: true })))).filter((r) => !r).length;
    if (await missing() && navigator.onLine) await ctx.prepare(ctx.version.id);
    const left = await missing();
    ready.set(left ? 'warn' : 'ok', left ? `${left} fichier(s) pas encore en cache.` : `${urls.length} fichiers prêts.`);
  };
  ready.actions.append(button('Revérifier', () => check().catch((e) => ready.set('warn', e.message)), true));
  await check();
}

export function register(grid, ctx) {
  appareil(grid);
  installation(grid);
  fonctions(grid);
  memoire(grid, ctx);
  persistance(grid).catch((e) => console.warn(e));
  vitesse(grid);
  horsLigne(grid, ctx).catch((e) => console.warn(e));
}
