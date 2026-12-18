// Notes rapides : premières vraies données de l'application (avec corbeille).
import { h, fill } from '../core/dom.js';
import { on } from '../core/bus.js';
import { whenText } from '../core/dates.js';
import { dispatch } from '../core/actions.js';
import { all, isLive, isTrashed } from '../data/repo.js';
import { plural } from '../data/format.js';
import { openNoteEditor } from '../ui/note-editor.js';
import { confirmModal } from '../ui/modal.js';
import { toast, toastError } from '../ui/toast.js';
import { button, card, hint, pageHeader } from '../ui/page.js';

const run = (name, params) => dispatch(name, params).catch(toastError);

async function remove(note) {
  try {
    await dispatch('notes.trash', { id: note.id });
    toast('Note mise à la corbeille.', { actionLabel: 'Annuler', onAction: () => run('notes.restore', { id: note.id }) });
  } catch (e) { toastError(e); }
}

async function emptyTrash(count) {
  const sure = await confirmModal({
    title: 'Vider la corbeille ?',
    message: `${plural(count, 'note sera effacée', 'notes seront effacées')} définitivement. Les anciens fichiers et instantanés les contiennent encore.`,
    confirmLabel: 'Vider', danger: true,
  });
  if (sure) run('notes.emptyTrash');
}

const noteCard = (note, actions) => h('article', { class: 'card note' },
  h('p', { class: 'note-text' }, note.text),
  h('div', { class: 'note-foot' }, h('small', null, `Modifiée ${whenText(note.updatedAt)}`), h('div', { class: 'actions' }, actions)));

export async function render(page) {
  const list = h('div', { class: 'grid' });
  const bin = h('div', { class: 'stack' });
  let binOpen = false;
  page.append(pageHeader('Notes rapides', {
    back: '#/rubriques', actions: button('Nouvelle note', () => openNoteEditor(), { symbol: 'plus' }),
  }), list, bin);

  async function paint() {
    const rows = await all('notes');
    const live = rows.filter(isLive).sort((a, b) => b.updatedAt - a.updatedAt);
    const trashed = rows.filter(isTrashed).sort((a, b) => b.deletedAt - a.deletedAt);
    fill(list, live.length
      ? live.map((note) => noteCard(note, [
        button('Modifier', () => openNoteEditor(note), { kind: 'secondary' }),
        button('Supprimer', () => remove(note), { kind: 'secondary' }),
      ]))
      : card(null, h('p', null, 'Aucune note.'), hint('Le bouton + en haut en crée une depuis n\'importe quelle page.')));
    fill(bin);
    if (!trashed.length) {
      binOpen = false;
      return;
    }
    bin.append(button(`${binOpen ? 'Fermer la corbeille' : 'Corbeille'} (${trashed.length})`, () => { binOpen = !binOpen; paint().catch(toastError); }, { kind: 'secondary', 'aria-expanded': String(binOpen) }));
    if (!binOpen) return;
    bin.append(h('div', { class: 'grid' }, trashed.map((note) => noteCard(note,
      button('Restaurer', () => run('notes.restore', { id: note.id }), { kind: 'secondary' })))),
    button('Vider la corbeille', () => emptyTrash(trashed.length), { kind: 'danger' }));
  }

  const off = on('data', (store) => { if (store === 'notes') paint().catch(toastError); });
  await paint();
  return off;
}
