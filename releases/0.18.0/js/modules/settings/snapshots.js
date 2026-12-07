// Instantanés : liste, création, restauration.
import { h, fill } from '../../core/dom.js';
import { whenText } from '../../core/dates.js';
import { listSnapshots, takeSnapshot, restoreSnapshot, REASONS, KEEP_DAILY, KEEP_OTHER } from '../../data/snapshots.js';
import { confirmModal } from '../../ui/modal.js';
import { flash, toast, toastError } from '../../ui/toast.js';
import { button, card, hint, pageHeader } from '../../ui/page.js';

export async function render(page, app) {
  const list = h('ul', { class: 'entries' });

  async function restore(snapshot) {
    const sure = await confirmModal({
      title: 'Restaurer cet instantané ?',
      message: `Les données actuelles seront remplacées par celles enregistrées ${whenText(snapshot.at)}. Un instantané de l'état actuel est créé avant.`,
      confirmLabel: 'Restaurer', danger: true,
    });
    if (!sure) return;
    try {
      await restoreSnapshot(snapshot.id, app.version.id);
      flash('Instantané restauré.');
      window.location.reload();
    } catch (e) { toastError(new Error(`Restauration impossible, rien n'a été modifié : ${e.message}`)); }
  }

  async function paint() {
    const rows = await listSnapshots();
    fill(list, rows.length ? rows.map((s) => h('li', { 'data-reason': s.reason },
      h('div', null, h('strong', null, REASONS[s.reason] || s.reason),
        h('small', null, `${whenText(s.at)} · version ${s.appVersion}`), h('small', null, s.summary)),
      button('Restaurer', () => restore(s), { kind: 'secondary' }))) : h('li', null, 'Aucun instantané pour l\'instant.'));
  }

  const create = button('Créer un instantané maintenant', async () => {
    try {
      const made = await takeSnapshot('manual', app.version.id);
      toast(made ? 'Instantané créé.' : 'Il n\'y a encore rien à copier.');
      await paint();
    } catch (e) { toastError(e); }
  }, { symbol: 'copy' });

  page.append(pageHeader('Instantanés', { back: '#/reglages' }),
    h('div', { class: 'stack' },
      card(null, h('p', null, 'Des copies de tes données, gardées dans l\'application pour revenir en arrière après une erreur.'),
        h('div', { class: 'actions' }, create),
        hint(`Gardés : les ${KEEP_DAILY} derniers instantanés quotidiens et les ${KEEP_OTHER} derniers des autres. Ils disparaissent si l'application est supprimée : enregistre aussi des fichiers.`)),
      card('Disponibles', list)));
  await paint();
}
