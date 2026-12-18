// Restauration depuis un fichier : contrôle, aperçu, puis fusion ou remplacement.
import { h, fill } from '../../core/dom.js';
import { whenText } from '../../core/dates.js';
import { moduleById } from '../../core/modules.js';
import { analyze, applyBackup } from '../../data/backup.js';
import { parseBackup, summary, countText, plural } from '../../data/format.js';
import { readMedia, importMedia } from '../../data/media.js';
import { takeSnapshot } from '../../data/snapshots.js';
import { confirmModal } from '../../ui/modal.js';
import { flash, toastError } from '../../ui/toast.js';
import { button, card, hint, notice } from '../../ui/page.js';

const TITLES = { notes: 'Notes', events: 'Agenda', reminders: 'À ne pas oublier', calendars: 'Calendriers importés', tasks: 'Tâches', habits: 'Habitudes', periods: 'Études : périodes', subjects: 'Études : matières', sessions: 'Études : séances', chapters: 'Études : chapitres', works: 'Études : travaux', evals: 'Études : évaluations', blocus: 'Blocus', studyblocks: 'Blocus : sessions et pauses', timelogs: 'Temps', money: 'Budget', groceries: 'Cuisine : courses', recipes: 'Cuisine : recettes', meals: 'Cuisine : repas', pantry: 'Cuisine : placards', appointments: 'Rendez-vous', plants: 'Plantes', workouts: 'Sport', settings: 'Réglages', journal: 'Historique des réglages' };
const title = (name) => TITLES[name] || name;

// Courte description d'un élément conservé parce que plus récent sur l'iPad.
function label(store, record) {
  if (record.purged) return 'élément effacé';
  if (store === 'settings') {
    if (record.id === 'theme') return 'apparence';
    if (String(record.id).startsWith('dashboard:')) return `disposition ${record.id.endsWith('portrait') ? 'portrait' : 'paysage'}`;
    if (record.id === 'weather') return 'ville de la météo';
    if (record.id === 'agenda') return 'réglages de l\'agenda';
    if (record.id === 'tasks') return 'réglages des tâches';
    if (record.id === 'habits') return 'réglages des habitudes';
    if (record.id === 'studies') return 'réglages des études';
    if (record.id === 'slots') return 'créneaux';
    if (record.id === 'time') return 'réglages du temps';
    if (record.id === 'budget') return 'réglages du budget';
    if (record.id === 'kitchen') return 'réglages de la cuisine';
    if (record.id === 'music') return 'raccourcis Spotify';
    if (record.id === 'ambient') return 'réglages de l\'ambiance';
    if (record.id === 'departure') return 'liste « Avant de partir »';
    if (record.id === 'idle') return 'veille automatique';
    if (record.id === 'clockMode') return 'mode Horloge';
    const module = moduleById(String(record.id).replace('module:', ''));
    if (module) return `rubrique ${module.label}`;
  }
  if (store === 'money' && record.date) return `${(record.amount / 100).toFixed(2)} € le ${record.date}`;
  if (store === 'meals' && record.date) return `repas du ${record.date}`;
  if (store === 'workouts' && record.date) return `${record.kind || 'sport'} du ${record.date}`;
  if (store === 'timelogs' && record.start) return `${record.minutes} min le ${new Date(record.start).toLocaleDateString('fr-BE')}`;
  if (store === 'studyblocks' && record.date) return `${record.kind === 'pause' ? 'pause' : 'session d\'étude'} du ${record.date} à ${record.start || '?'}`;
  if (typeof record.title === 'string') return `« ${record.title.slice(0, 50)} »`;
  if (typeof record.name === 'string') return `« ${record.name.slice(0, 50)} »`;
  if (typeof record.text === 'string') return `« ${record.text.slice(0, 50)}${record.text.length > 50 ? '…' : ''} »`;
  return record.label || record.id;
}

function planLine({ name, rows, local, merge }) {
  const kept = merge.kept.length;
  const details = [
    plural(merge.added.length, 'ajout', 'ajouts'),
    plural(merge.updated.length, 'mise à jour', 'mises à jour'),
    `${merge.identical} identique${merge.identical > 1 ? 's' : ''}`,
  ];
  if (kept) details.push(`${plural(kept, 'élément gardé', 'éléments gardés')} car différent et au moins aussi récent ici`);
  return h('li', null,
    h('strong', null, title(name)),
    h('span', null, `Fichier : ${countText(name, rows)}. Sur l'iPad : ${countText(name, local)}.`),
    h('span', null, `Fusion : ${details.join(', ')}.`),
    kept && name !== 'journal' ? h('small', null, `Gardés : ${merge.kept.slice(0, 5).map((r) => label(name, r)).join(' ; ')}${kept > 5 ? '…' : ''}`) : null);
}

const QUESTIONS = {
  merge: ['Fusionner ?', 'Les éléments du fichier sont ajoutés. En cas de différence, la modification la plus récente gagne.', 'Fusionner'],
  replace: ['Remplacer les données ?', 'Les données actuelles sont remplacées par celles du fichier. Ce qui n\'est pas dans le fichier disparaît.', 'Remplacer'],
};

export function importCard(app) {
  const result = h('div', { 'aria-live': 'polite' });

  async function apply(dump, mode) {
    const [heading, message, confirmLabel] = QUESTIONS[mode];
    const sure = await confirmModal({ title: heading, message: `${message} Un instantané de l'état actuel est créé avant.`, confirmLabel, danger: mode === 'replace' });
    if (!sure) return;
    try {
      await takeSnapshot('before-import', app.version.id);
      await applyBackup(dump, mode);
      // Photos (0.17.0) : dans leur propre base ; celles du fichier sont ajoutées (Fusionner) ou remplacent celles de l'iPad.
      if (readMedia(dump.media)) await importMedia(dump.media, mode);
      flash(mode === 'merge' ? 'Sauvegarde fusionnée.' : 'Données remplacées par la sauvegarde.');
      window.location.reload();
    } catch (e) {
      toastError(new Error(`Import impossible, rien n'a été modifié : ${e.message}`));
    }
  }

  async function show(file) {
    fill(result, h('p', null, 'Lecture du fichier…'));
    try {
      const dump = parseBackup(await file.text());
      const { plans, untouched } = await analyze(dump);
      const from = dump.appVersion ? ` (version ${dump.appVersion})` : '';
      fill(result, h('div', { class: 'preview-box' },
        h('p', null, h('strong', null, `Sauvegarde créée ${whenText(dump.exportedAt)}${from}`)),
        h('p', null, `Contenu : ${summary(dump.stores)}${readMedia(dump.media) ? ` ; ${plural(readMedia(dump.media).photos.length, 'photo', 'photos')}` : ''}.`),
        h('ul', { class: 'plans' }, plans.filter((p) => p.rows.length || p.local.length).map(planLine)),
        untouched.length ? hint(`Absent du fichier, donc non modifié : ${untouched.map(title).join(', ')}.`) : null,
        h('div', { class: 'actions' },
          button('Fusionner', () => apply(dump, 'merge')),
          button('Remplacer', () => apply(dump, 'replace'), { kind: 'secondary' }),
          button('Annuler', () => fill(result), { kind: 'secondary' }))));
    } catch (e) {
      fill(result, notice(e.message, 'ko'));
    }
  }

  const input = h('input', { type: 'file', 'aria-label': 'Choisir un fichier de sauvegarde' });
  input.addEventListener('change', () => {
    const file = input.files[0];
    input.value = '';
    if (file) show(file);
  });
  return card('2. Restaurer depuis un fichier',
    h('p', null, 'Choisis un fichier de sauvegarde. Rien ne change avant ta confirmation.'),
    h('div', { class: 'actions' }, input), result);
}
