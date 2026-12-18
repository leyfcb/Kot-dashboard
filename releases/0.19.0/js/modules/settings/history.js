// Historique des changements de réglages, avec annulation.
import { h, fill } from '../../core/dom.js';
import { history, undo, JOURNAL_LIMIT } from '../../core/actions.js';
import { whenText } from '../../core/dates.js';
import { button, card, hint, pageHeader } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';

export async function render(page) {
  const list = h('ul', { class: 'entries' });

  async function paint() {
    const rows = await history();
    fill(list, rows.length ? rows.map((row) => h('li', null,
      h('div', null, h('strong', null, row.label), h('small', null, whenText(row.createdAt))),
      row.undoneAt ? h('span', { class: 'tag' }, 'Annulé') : null,
      row.canUndo ? button('Annuler', async () => {
        try {
          await undo(row.id);
          toast('Changement annulé.');
        } catch (e) { toastError(e); }
        await paint().catch(toastError);
      }, { kind: 'secondary' }) : null)) : h('li', null, 'Aucun changement de réglage pour l\'instant.'));
  }

  page.append(pageHeader('Historique des réglages', { back: '#/reglages' }),
    card(null, hint(`Les ${JOURNAL_LIMIT} derniers changements d'apparence et de rubriques. Pour un même réglage, annule d'abord le plus récent. Les notes supprimées, elles, vont dans la corbeille.`), list));
  await paint();
}
