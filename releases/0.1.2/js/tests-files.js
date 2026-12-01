// Export, import, calendrier (.ics), photos.
import * as db from './db.js';
import { h, card, button, yesNo } from './ui.js';

const randomToken = () => Array.from(window.crypto.getRandomValues(new Uint8Array(8)),
  (b) => b.toString(16).padStart(2, '0')).join('');

// Le partage doit partir directement du toucher : le fichier est préparé à l'avance.
function shareFile(file, onError, textFallback) {
  const options = [[file, 'menu de partage']];
  if (textFallback) {
    options.push([new File([file], file.name.replace(/\.\w+$/, '.txt'), { type: 'text/plain' }), 'partage en texte']);
  }
  const usable = navigator.canShare && options.find(([f]) => navigator.canShare({ files: [f] }));
  if (usable) {
    navigator.share({ files: [usable[0]] }).catch((e) => { if (e.name !== 'AbortError') onError(e.message); });
    return usable[1];
  }
  const url = URL.createObjectURL(file);
  const link = h('a', { href: url, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'téléchargement';
}

function sauvegarde(grid) {
  const out = card(grid, 'export', 'Exporter un fichier',
    'Touche le bouton, puis choisis « Enregistrer dans Fichiers » (iCloud Drive).');
  const back = card(grid, 'import', 'Restaurer ce fichier', 'Choisis le fichier que tu viens d\'enregistrer.');
  const exportButton = button('Exporter', () => {});
  exportButton.disabled = true;
  out.actions.append(exportButton);

  (async () => {
    let token = await db.getMeta('export-token');
    if (!token) { token = randomToken(); await db.setMeta('export-token', token); }
    const content = JSON.stringify({ app: 'kot-diagnostic', token, note: 'Fichier de test, sans donnée personnelle.' });
    const file = new File([content], 'kot-test.json', { type: 'application/json' });
    exportButton.disabled = false;
    exportButton.addEventListener('click', () => {
      const way = shareFile(file, (m) => out.set('ko', `Partage refusé : ${m}`), true);
      yesNo(out, 'Le fichier est-il enregistré dans Fichiers ?',
        `Enregistré (${way}).`, `Impossible d'enregistrer (${way}).`);
    });
  })().catch((e) => out.set('ko', e.message));

  const input = h('input', { type: 'file', 'aria-label': 'Fichier à restaurer' });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const same = data.app === 'kot-diagnostic' && data.token === await db.getMeta('export-token');
      back.set(same ? 'ok' : 'ko', same ? 'Fichier relu et identique : export et import fonctionnent.' : 'Ce n\'est pas le fichier exporté par cette installation.');
    } catch (e) {
      back.set('ko', `Fichier illisible : ${e.message}`);
    }
    input.value = '';
  });
  back.actions.append(input);
}

// Un événement distinct par méthode, pour savoir laquelle l'a ajouté.
const eventFile = (letter) => [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KOT Dashboard//Test//FR',
  'BEGIN:VEVENT', `UID:kot-test-j0-${letter}@kot-dashboard`, 'DTSTAMP:20261201T000000Z',
  'DTSTART:20270115T090000Z', 'DTEND:20270115T093000Z', `SUMMARY:Test KOT ${letter} (à supprimer)`,
  'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Rappel test KOT', 'END:VALARM',
  'END:VEVENT', 'END:VCALENDAR', '',
].join('\r\n');

const LOCAL_ICS = 'ics/kot-test-e.ics';

// Dépose l'événement sur l'appareil, puis vérifie que le Service Worker sait le servir.
async function prepareLocalEvent() {
  if (!('caches' in window) || !navigator.serviceWorker) throw new Error('Service Worker indisponible');
  await navigator.serviceWorker.ready;
  const cache = await caches.open('kot-ics');
  await cache.put(LOCAL_ICS, new Response(eventFile('E'), { headers: {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'inline; filename="kot-test-e.ics"',
  } }));
  for (let i = 0; i < 20; i += 1) {
    const response = await fetch(LOCAL_ICS, { cache: 'no-store' });
    if (response.ok && String(response.headers.get('Content-Type')).startsWith('text/calendar')) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('ferme KOT et rouvre-le avec le Wi-Fi');
}

async function calendrier(grid, ctx) {
  const c = card(grid, 'ics2', 'Ajouter au Calendrier (essai 2)',
    'Essaie A à E (Wi-Fi activé). Les événements sont le 15 janvier 2027 : supprime-les ensuite. D et E remplacent l\'écran : si tu restes bloqué, ferme KOT et rouvre-le.');
  const fileA = new File([eventFile('A')], 'kot-test-a.ics', { type: 'text/calendar' });
  const fileB = new File([eventFile('B')], 'kot-test-b.ics', { type: 'text/calendar' });
  const base = `releases/${ctx.version.id}/`;
  const same = h('span', { class: 'group' }, 'D et E : préparation…');
  c.actions.append(
    h('a', { class: 'btn', href: URL.createObjectURL(fileA), target: '_blank', rel: 'noopener' }, 'A · Ouvrir'),
    button('B · Partager', () => shareFile(fileB, (m) => c.info(`B refusée : ${m}`))),
    h('a', { class: 'btn', href: `${base}test-event.ics`, target: '_blank', rel: 'noopener' }, 'C · Lien'),
    same,
  );

  // Réponses : chaque lettre s'active ou se désactive, tout est enregistré aussitôt.
  let working = (await db.getMeta('ics-working')) || [];
  const letters = ['A', 'B', 'C', 'D', 'E'];
  const toggles = letters.map((letter) => button(letter, () => {
    working = working.includes(letter) ? working.filter((l) => l !== letter) : working.concat(letter).sort();
    save();
    if (working.length) c.set('ok', `Fonctionnent : ${working.join(', ')}.`);
    else c.set('todo', 'Aucune lettre sélectionnée.');
  }, true));
  const paint = () => toggles.forEach((b, i) => b.setAttribute('aria-pressed', String(working.includes(letters[i]))));
  const save = () => { paint(); db.setMeta('ics-working', working).catch((e) => c.info(e.message)); };
  const none = button('Aucune', () => { working = []; save(); c.set('ko', 'Aucune méthode ne fonctionne.'); }, true);
  paint();
  c.actions.append(h('p', { class: 'full' }, 'Touche chaque lettre qui a proposé d\'ajouter l\'événement :'), ...toggles, none);

  try {
    await prepareLocalEvent();
    same.replaceChildren(
      h('a', { class: 'btn', href: `${base}test-event-d.ics` }, 'D · Même écran'),
      h('a', { class: 'btn', href: LOCAL_ICS }, 'E · Créé ici'),
    );
  } catch (e) {
    same.textContent = `D et E indisponibles : ${e.message}.`;
  }
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Image illisible'));
    image.src = url;
  });
}

function photos(grid) {
  const c = card(grid, 'photo', 'Photo pour le mode Ambiance', 'Choisis une grande photo. Elle reste uniquement sur l\'iPad.');
  const preview = h('img', { class: 'preview', alt: 'Photo enregistrée' });
  preview.hidden = true;
  const show = (row) => {
    preview.src = URL.createObjectURL(new Blob([row.data], { type: 'image/jpeg' }));
    preview.hidden = false;
  };
  const input = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Choisir une photo' });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    c.info('Traitement…');
    const url = URL.createObjectURL(file);
    try {
      const t0 = performance.now();
      const image = await loadImage(url);
      const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = h('canvas', null);
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (!blob) throw new Error('Réduction impossible');
      await db.put('photos', { id: 'test', data: await blob.arrayBuffer() });
      show(await db.get('photos', 'test'));
      c.set('ok', `${image.naturalWidth}×${image.naturalHeight} réduite à ${canvas.width}×${canvas.height}, ${Math.round(blob.size / 1024)} Ko, en ${Math.round(performance.now() - t0)} ms.`);
      canvas.width = 0;
    } catch (e) {
      c.set('ko', e.message);
    }
    URL.revokeObjectURL(url);
    input.value = '';
  });
  c.actions.append(input, preview);
  db.get('photos', 'test').then((row) => { if (row) show(row); }).catch(() => {});
}

export function register(grid, ctx) {
  sauvegarde(grid);
  calendrier(grid, ctx).catch((e) => console.warn(e));
  photos(grid);
}
