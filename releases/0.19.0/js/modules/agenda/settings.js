// Réglages de l'agenda et corbeille.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { all, isTrashed } from '../../data/repo.js';
import { openModal } from '../../ui/modal.js';
import { button, hint } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { config, mediumDay } from './model.js';
import { field } from './editor.js';

export function openAgendaSettings() {
  let off = null;
  const body = h('div', { class: 'flow' });
  openModal('Réglages de l\'agenda', (close) => {
    const change = (values) => dispatch('agenda.set', values).catch((e) => { toastError(e); paint().catch(toastError); });
    const select = (label, key, options, current) => {
      const el = h('select', { 'aria-label': label, onChange: (e) => change({ [key]: Number(e.target.value) }) },
        options.map(([value, text]) => h('option', { value: String(value) }, text)));
      el.value = String(current);
      return field(label, el);
    };
    const time = (label, key, current) => field(label, h('input', { type: 'time', value: current, 'aria-label': label, onChange: (e) => { if (e.target.value) change({ [key]: e.target.value.slice(0, 5) }); } }));

    async function paint() {
      const now = config();
      const trashed = (await all('events')).filter(isTrashed).sort((a, b) => b.deletedAt - a.deletedAt);
      fill(body,
        h('div', { class: 'fields' },
          time('La journée affichée commence à', 'from', now.from),
          time('Elle finit à', 'to', now.to),
          select('Seuil d\'heures prévues par jour', 'limit', [4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => [n, `${n} h`]), now.limit),
          select('« À ne pas oublier » : prévenir', 'horizon', [[1, '1 jour avant'], [3, '3 jours avant'], [7, '7 jours avant'], [14, '14 jours avant'], [30, '30 jours avant']], now.horizon),
          select('« À ne pas oublier » : lignes visibles', 'lines', [[3, '3'], [5, '5'], [8, '8'], [12, '12'], [50, 'Toutes']], now.lines)),
        hint('Chaque changement est inscrit à l\'historique des réglages et peut être annulé.'),
        trashed.length ? h('h3', null, `Corbeille (${trashed.length})`) : null,
        trashed.length ? h('ul', { class: 'entries' }, trashed.slice(0, 20).map((event) => h('li', null,
          h('div', null, h('strong', null, event.title), h('small', null, mediumDay(event.date))),
          button('Restaurer', () => dispatch('events.restore', { id: event.id }).catch(toastError), { kind: 'secondary' })))) : null,
        h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })));
    }

    const first = on('settings', (id) => { if (id === 'agenda') paint().catch(toastError); });
    const second = on('data', (store) => { if (store === 'events') paint().catch(toastError); });
    off = () => { first(); second(); };
    paint().catch(toastError);
    return body;
  }, () => { if (off) off(); });
}
