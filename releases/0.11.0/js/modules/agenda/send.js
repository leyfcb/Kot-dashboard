// Fenêtre « Envoyer vers Calendrier ». Rien n'est synchronisé : on ouvre un fichier.
import { h } from '../../core/dom.js';
import { openModal } from '../../ui/modal.js';
import { button, linkButton, hint, notice } from '../../ui/page.js';
import { shareFile } from '../../ui/share.js';
import { toastError } from '../../ui/toast.js';
import { calendarFile } from './ics.js';
import { dayKey } from '../../core/dates.js';

// events : liste sans doublon des éléments à envoyer.
export function openSend(title, events) {
  const count = events.length;
  let url = '';
  openModal(title, (close) => {
    if (!count) {
      return [h('p', null, 'Aucun élément à envoyer pour cette période.'), h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }))];
    }
    const file = calendarFile(events, `kot-agenda-${dayKey()}`);
    url = URL.createObjectURL(file);
    // Méthode qui a fonctionné sur l'iPad mini 4 : ouvrir le fichier.
    const open = linkButton('Ouvrir dans Calendrier', url, { symbol: 'agenda' });
    open.setAttribute('target', '_blank');
    open.setAttribute('rel', 'noopener');
    const result = h('p', { class: 'hint', 'aria-live': 'polite' });
    return [
      h('p', null, count > 1 ? `${count} éléments dans un seul fichier.` : `1 élément : « ${events[0].title} ».`),
      h('div', { class: 'actions' }, open,
        button('Partager le fichier', () => {
          shareFile(file).then((outcome) => {
            if (outcome !== 'cancelled') result.textContent = 'Fichier transmis. Dans Fichiers, touche-le pour l\'ajouter à Calendrier.';
          }).catch(toastError);
        }, { kind: 'secondary', symbol: 'share' })),
      result,
      notice('Ce n\'est pas une synchronisation : une modification faite ensuite dans KOT n\'arrive pas dans Calendrier. Renvoyer le même élément peut créer un doublon.', 'warn'),
      hint('Si « Ouvrir » ne propose rien, utilise « Partager », puis « Enregistrer dans Fichiers ».'),
      h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })),
    ];
  }, () => { if (url) setTimeout(() => URL.revokeObjectURL(url), 60000); });
}
