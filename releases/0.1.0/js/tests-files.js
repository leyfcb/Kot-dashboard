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

const ICS = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KOT Dashboard//Test//FR',
  'BEGIN:VEVENT', 'UID:kot-test-j0@kot-dashboard', 'DTSTAMP:20261130T080000Z',
  'DTSTART:20261215T090000Z', 'DTEND:20261215T093000Z', 'SUMMARY:Test KOT (à supprimer)',
  'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Rappel test KOT', 'END:VALARM',
  'END:VEVENT', 'END:VCALENDAR', '',
].join('\r\n');

function calendrier(grid, ctx) {
  const c = card(grid, 'ics', 'Ajouter au Calendrier',
    'Essaie les méthodes A, B puis C. N\'ajoute qu\'un événement (15 décembre), à supprimer ensuite. Ferme la fenêtre pour revenir.');
  const file = new File([ICS], 'kot-test.ics', { type: 'text/calendar' });
  const blobUrl = URL.createObjectURL(file);
  c.actions.append(
    h('a', { class: 'btn', href: blobUrl, target: '_blank', rel: 'noopener' }, 'A · Ouvrir'),
    button('B · Partager', () => shareFile(file, (m) => c.info(`B refusée : ${m}`))),
    h('a', { class: 'btn', href: `releases/${ctx.version.id}/test-event.ics`, target: '_blank', rel: 'noopener' }, 'C · Lien'),
  );
  c.ask('Qu\'est-ce qui propose d\'ajouter l\'événement ?', [
    ['A', 'ok', 'La méthode A fonctionne.'], ['B', 'ok', 'La méthode B fonctionne.'],
    ['C', 'warn', 'Seule la méthode C fonctionne.'], ['A et B', 'ok', 'Les méthodes A et B fonctionnent.'],
    ['Toutes', 'ok', 'Les trois méthodes fonctionnent.'], ['Aucune', 'ko', 'Aucune méthode ne fonctionne.'],
  ]);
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
  calendrier(grid, ctx);
  photos(grid);
}
