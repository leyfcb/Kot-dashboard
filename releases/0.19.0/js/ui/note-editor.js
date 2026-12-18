// Rédaction d'une note. Le brouillon est gardé si l'application est fermée en route.
import { h } from '../core/dom.js';
import { dispatch } from '../core/actions.js';
import { NOTE_LIMIT } from '../core/register.js';
import { openModal } from './modal.js';
import { button } from './page.js';
import { toast } from './toast.js';

const DRAFT = 'kot.draft.note';
const readDraft = () => { try { return localStorage.getItem(DRAFT) || ''; } catch (e) { return ''; } };
const writeDraft = (text) => {
  try {
    if (text) localStorage.setItem(DRAFT, text);
    else localStorage.removeItem(DRAFT);
  } catch (e) { /* le brouillon n'est qu'un confort */ }
};

// Sans argument : nouvelle note.
export function openNoteEditor(note) {
  const isNew = !note;
  const area = h('textarea', { rows: '6', maxlength: String(NOTE_LIMIT), 'aria-label': 'Texte de la note', value: isNew ? readDraft() : note.text });
  openModal(isNew ? 'Nouvelle note' : 'Modifier la note', (close) => {
    const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
    if (isNew) area.addEventListener('input', () => writeDraft(area.value));
    const save = button('Enregistrer', async () => {
      save.disabled = true;
      try {
        if (isNew) await dispatch('notes.add', { text: area.value });
        else await dispatch('notes.update', { id: note.id, text: area.value });
        if (isNew) writeDraft('');
        close();
        toast('Note enregistrée.');
      } catch (e) {
        save.disabled = false;
        problem.hidden = false;
        problem.textContent = `Non enregistrée : ${e.message}`;
      }
    });
    return [area, problem, h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }), save)];
  });
  // Immédiatement, dans le toucher : sinon l'iPad n'ouvre pas le clavier.
  area.focus();
}
