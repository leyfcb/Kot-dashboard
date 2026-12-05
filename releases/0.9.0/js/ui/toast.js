// Message bref en bas de l'écran, avec une action facultative (« Annuler »).
import { h } from '../core/dom.js';
import { button } from './page.js';

let current = null;
let timer = null;

function dismiss() {
  clearTimeout(timer);
  if (current) current.remove();
  current = null;
}

export function toast(message, { actionLabel, onAction, kind, duration = 5000 } = {}) {
  dismiss();
  let region = document.getElementById('toasts');
  if (!region) {
    region = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(region);
  }
  current = h('div', { class: kind ? `toast ${kind}` : 'toast' }, h('span', null, message),
    actionLabel ? button(actionLabel, () => { dismiss(); onAction(); }, { kind: 'secondary' }) : null);
  region.append(current);
  timer = setTimeout(dismiss, kind === 'ko' ? duration * 2 : duration);
}

export const toastError = (error) => toast(error.message || String(error), { kind: 'ko' });

// Message à afficher après un rechargement de l'application.
const FLASH = 'kot.flash';
export function flash(message) {
  try { sessionStorage.setItem(FLASH, message); } catch (e) { /* non essentiel */ }
}
export function showFlash() {
  try {
    const message = sessionStorage.getItem(FLASH);
    sessionStorage.removeItem(FLASH);
    if (message) toast(message);
  } catch (e) { /* non essentiel */ }
}
