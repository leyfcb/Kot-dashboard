// Fenêtres de dialogue (l'élément <dialog> n'existe pas sur Safari 15.0).
import { h } from '../core/dom.js';
import { button } from './page.js';

let closeCurrent = null;

export function closeModal() {
  if (closeCurrent) closeCurrent();
}

// build(close) renvoie le contenu. onClose est appelé quelle que soit la façon de fermer.
export function openModal(title, build, onClose) {
  closeModal();
  const opener = document.activeElement;
  const box = h('div', { class: 'modal-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' });
  const overlay = h('div', { class: 'modal' }, box);
  const onKey = (event) => { if (event.key === 'Escape') close(); };
  function close() {
    if (closeCurrent !== close) return;
    closeCurrent = null;
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove('locked');
    if (opener && opener.isConnected && opener.focus) opener.focus();
    if (onClose) onClose();
  }
  closeCurrent = close;
  box.append(h('h2', null, title), ...[].concat(build(close)).filter(Boolean));
  overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  document.body.classList.add('locked');
  document.body.append(overlay);
  box.focus();
  return close;
}

// Renvoie true seulement si le bouton de confirmation est touché.
export function confirmModal({ title, message, confirmLabel = 'Confirmer', cancelLabel = 'Annuler', danger }) {
  return new Promise((resolve) => {
    let answer = false;
    openModal(title, (close) => [
      h('p', null, message),
      h('div', { class: 'actions end' },
        button(cancelLabel, close, { kind: 'secondary' }),
        button(confirmLabel, () => { answer = true; close(); }, { kind: danger ? 'danger' : '' })),
    ], () => resolve(answer));
  });
}
