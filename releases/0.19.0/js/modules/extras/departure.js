// Extras : « Avant de quitter le kot » — liste à cocher, remise à zéro chaque jour, modifiable.
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { openModal } from '../../ui/modal.js';
import { button, card, hint } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { area } from '../studies/editors.js';
import { departureConfig, checkedToday } from './model.js';

export function departureList(onChange) {
  const box = h('div', { class: 'flow' });
  const paint = () => {
    const c = departureConfig();
    const today = dayKey();
    const done = checkedToday(c, today);
    const all = c.items.length && c.items.every((x) => done.has(x.id));
    fill(box,
      h('p', { class: `ex-progress${all ? ' ex-all' : ''}`, 'data-done': String(c.items.filter((x) => done.has(x.id)).length), 'data-total': String(c.items.length) },
        all ? 'Tout est bon, bonne journée !' : `${c.items.filter((x) => done.has(x.id)).length} / ${c.items.length} vérifiés`),
      h('ul', { class: 'ex-checks' }, c.items.map((x) => h('li', null, h('button', {
        type: 'button', class: `ex-check${done.has(x.id) ? ' ex-on' : ''}`, 'aria-pressed': String(done.has(x.id)), 'data-item': x.id,
        onClick: () => dispatch('departure.toggle', { id: x.id, day: today }).then(() => { paint(); if (onChange) onChange(); }).catch(toastError),
      }, h('i'), x.text)))));
  };
  paint();
  return { box, paint };
}

function openItemsEditor() {
  const c = departureConfig();
  const list = area('Éléments', c.items.map((x) => x.text).join('\n'), 9, 3000);
  openModal('Modifier la liste', (close) => [
    h('label', { class: 'field' }, h('span', null, 'Un élément par ligne'), list),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }), button('Enregistrer', async () => {
      const texts = list.value.split('\n').map((t) => t.trim()).filter(Boolean);
      // On garde l'identifiant d'un élément inchangé (sa case cochée aujourd'hui reste).
      const items = texts.map((t, i) => (c.items.find((x) => x.text === t) || { id: `d${Date.now().toString(36)}${i}`, text: t }));
      try {
        await dispatch('departure.setItems', { items });
        close();
      } catch (e) { toastError(e); }
    }, { 'data-action': 'save-departure' })),
  ]);
}

// Fenêtre rapide depuis l'accueil.
export function openDeparture(onChange) {
  const list = departureList(onChange);
  openModal('Avant de quitter le kot', (close) => [list.box, h('div', { class: 'actions end' }, button('Fermer', close, { 'data-action': 'close-departure' }))]);
}

export function departureView() {
  const list = departureList();
  return h('div', { class: 'flow' },
    card('Avant de quitter le kot', list.box,
      h('div', { class: 'actions' },
        button('Tout décocher', () => dispatch('departure.reset').then(list.paint).catch(toastError), { kind: 'secondary', 'data-action': 'reset-departure' }),
        button('Modifier la liste', openItemsEditor, { kind: 'secondary', symbol: 'edit', 'data-action': 'edit-departure' })),
      hint('Les cases se décochent d\'elles-mêmes le lendemain. Raccourci : bloc « Au kot » de l\'accueil.')));
}
