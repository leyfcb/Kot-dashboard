// Sauvegarde dans un fichier.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { fileStamp, whenText } from '../../core/dates.js';
import { buildDump } from '../../data/backup.js';
import { serialize, summary, isEmpty } from '../../data/format.js';
import { getMeta, setMeta } from '../../data/db.js';
import { shareFile } from '../../ui/share.js';
import { toast, toastError } from '../../ui/toast.js';
import { button, card, hint, linkRow, notice, pageHeader } from '../../ui/page.js';
import { importCard } from './import.js';

function exportCard(app) {
  const status = h('p', null);
  const content = h('p', { class: 'hint' });
  const question = h('div', { 'aria-live': 'polite' });
  let file = null;
  let turn = 0;
  // Le partage doit partir directement du toucher : aucun « await » avant shareFile.
  const save = button('Enregistrer une sauvegarde', () => {
    shareFile(file).then((outcome) => { if (outcome !== 'cancelled') ask(); }).catch(toastError);
  }, { symbol: 'save', disabled: true });

  function ask() {
    fill(question, h('p', { class: 'question' }, 'Le fichier est-il bien enregistré dans Fichiers ?'),
      h('div', { class: 'actions' },
        button('Oui, il est enregistré', async () => {
          try {
            await setMeta('lastBackupAt', Date.now());
            fill(question);
            await paintStatus();
            toast('Sauvegarde notée.');
          } catch (e) { toastError(e); }
        }),
        button('Non', () => fill(question, notice('Rien n\'est noté. Réessaie et choisis « Enregistrer dans Fichiers ».', 'warn')), { kind: 'secondary' })));
  }

  async function paintStatus() {
    const last = await getMeta('lastBackupAt');
    status.textContent = last ? `Dernière sauvegarde ${whenText(last)}.` : 'Aucune sauvegarde dans un fichier pour l\'instant.';
  }

  async function prepare() {
    turn += 1;
    const mine = turn;
    save.disabled = true;
    const dump = await buildDump(app.version.id);
    if (mine !== turn) return;
    file = new File([serialize(dump)], `kot-sauvegarde-${fileStamp()}.json`, { type: 'application/json' });
    content.textContent = isEmpty(dump) ? 'Il n\'y a encore rien à sauvegarder.' : `Le fichier contient : ${summary(dump.stores)}.`;
    save.disabled = isEmpty(dump);
  }

  const element = card('1. Enregistrer une sauvegarde', status, content,
    h('div', { class: 'actions' }, save), question,
    hint('Dans le menu de partage, choisis « Enregistrer dans Fichiers », puis iCloud Drive. Le fichier n\'est pas chiffré.'));
  const ready = Promise.all([paintStatus(), prepare()]);
  const offs = ['data', 'settings'].map((event) => on(event, () => prepare().catch(toastError)));
  return { element, ready, stop: () => offs.forEach((off) => off()) };
}

export async function render(page, app) {
  const save = exportCard(app);
  page.append(pageHeader('Sauvegarde et restauration', { back: '#/reglages' }),
    h('div', { class: 'stack' }, save.element, importCard(app),
      h('div', { class: 'list two' },
        linkRow({ href: '#/reglages/instantanes', symbol: 'copy', color: '#38bdf8', title: 'Instantanés', detail: 'Copies gardées sur cet iPad' }),
        linkRow({ href: '#/reglages/confidentialite', symbol: 'shield', color: '#7fd6e0', title: 'Confidentialité', detail: 'Où sont tes données' })),
      notice('Application en construction : garde une copie ailleurs de tout ce qui est important, tant que l\'export et la restauration ne sont pas vérifiés sur ton iPad.', 'warn')));
  await save.ready;
  return save.stop;
}
