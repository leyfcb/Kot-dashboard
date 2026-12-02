// Menu « Modes » : ouvre un mode en un toucher.
import { h } from '../core/dom.js';
import { MODES, openMode } from '../core/modes.js';
import { openModal } from './modal.js';
import { chip } from './icons.js';
import { linkButton } from './page.js';
import { toastError } from './toast.js';

function row(mode, close) {
  const content = [chip(mode.icon, mode.color), h('span', { class: 'row-text' }, h('strong', null, mode.label), h('small', null, mode.detail))];
  if (mode.milestone) {
    return h('div', { class: 'row soon', 'aria-label': `${mode.label} (pas encore disponible)` }, content, h('span', { class: 'tag' }, `Bientôt · ${mode.milestone}`));
  }
  return h('button', { type: 'button', class: 'row', onClick: () => { close(); openMode(mode.id).catch(toastError); } }, content);
}

export function openModesMenu() {
  openModal('Modes', (close) => [
    h('p', { class: 'hint' }, 'Un toucher sur l\'écran ramène au tableau de bord.'),
    h('div', { class: 'list' }, MODES.map((mode) => row(mode, close))),
    h('div', { class: 'actions end' }, linkButton('Réglages de la veille', '#/reglages/veille', { kind: 'secondary' })),
  ]);
}
