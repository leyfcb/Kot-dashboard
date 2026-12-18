// Créneaux proposés d'un toucher (demande du 05/12) : séances de cours (Études) et sessions d'étude (Blocus),
// plus la durée des pauses du Blocus. Tout est modifiable (réglage « slots », journalisé).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { getSetting } from '../../data/settings.js';
import { openModal } from '../../ui/modal.js';
import { button, hint } from '../../ui/page.js';
import { toast } from '../../ui/toast.js';
import { field } from '../agenda/editor.js';
import { cleanGrid, DEFAULT_GRID } from '../blocus/grid.js';

const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;
const slot = (start, end, label = '') => ({ start, end, label });
export const DEFAULT_SLOTS = {
  courses: [slot('08:30', '10:30'), slot('10:45', '12:45'), slot('14:00', '16:00'), slot('16:15', '18:15'), slot('18:30', '20:30')],
  blocus: [slot('08:30', '10:30'), slot('11:00', '13:00'), slot('14:30', '16:30'), slot('17:00', '19:00'), slot('20:00', '22:00', 'Soirée')],
  pause: 30,
  lunch: 90,
};
export const MAX_SLOTS = 8;

function cleanList(list, fallback, name) {
  if (!Array.isArray(list)) return fallback.map((s) => ({ ...s }));
  return list.slice(0, MAX_SLOTS).map((s, i) => {
    if (!s || !HOUR.test(s.start) || !HOUR.test(s.end)) throw new Error(`${name}, créneau ${i + 1} : heures non reconnues.`);
    if (s.end <= s.start) throw new Error(`${name}, créneau ${i + 1} : la fin est avant le début.`);
    return { start: s.start, end: s.end, label: String(s.label || '').trim().slice(0, 20) };
  }).sort((a, b) => a.start.localeCompare(b.start));
}
const minutes = (v, d, name) => {
  if (v === undefined || v === null || v === '') return d;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 5 || n > 240) throw new Error(`${name} : entre 5 et 240 minutes.`);
  return n;
};

// Contrôle complet (lève une erreur expliquée) ; valeurs absentes = valeurs de départ.
// grid (0.19.0) : cases proposées aux prochains blocus ; absentes = cases de départ du calendrier.
export function cleanSlots(saved = {}) {
  const out = {
    courses: cleanList(saved.courses, DEFAULT_SLOTS.courses, 'Cours'),
    blocus: cleanList(saved.blocus, DEFAULT_SLOTS.blocus, 'Blocus'),
    pause: minutes(saved.pause, DEFAULT_SLOTS.pause, 'Pause'),
    lunch: minutes(saved.lunch, DEFAULT_SLOTS.lunch, 'Pause de midi'),
  };
  if (Array.isArray(saved.grid) && saved.grid.length) out.grid = cleanGrid(saved.grid);
  return out;
}
// Cases d'un nouveau blocus.
export function defaultGrid() {
  const g = slots().grid;
  return (g && g.length ? g : DEFAULT_GRID).map((c) => ({ ...c }));
}
export function slots() {
  try { return cleanSlots(getSetting('slots', {})); } catch (e) { return cleanSlots({}); }
}
export const slotLabel = (s) => s.label || `${s.start.replace(/^0/, '')}–${s.end.replace(/^0/, '')}`;

// Boutons de créneaux pour une fenêtre de saisie : un toucher remplit début et fin.
export function slotButtons(list, start, end) {
  const box = h('div', { class: 'chips', role: 'group', 'aria-label': 'Créneaux' });
  const paint = () => fill(box, list.map((s) => h('button', {
    type: 'button', class: 'choice', 'aria-pressed': String(start.value === s.start && end.value === s.end),
    onClick: () => { start.value = s.start; end.value = s.end; paint(); },
  }, slotLabel(s))));
  start.addEventListener('change', paint);
  end.addEventListener('change', paint);
  paint();
  return box;
}

// Fenêtre « Créneaux » : which = 'courses' ou 'blocus'.
export function openSlotsEditor(which) {
  const current = slots();
  const rows = current[which].map((s) => ({ ...s }));
  const list = h('div', { class: 'slot-rows' });
  const time = (value, label) => h('input', { type: 'time', step: '300', value, 'aria-label': label });
  const paint = () => fill(list, rows.map((r, i) => {
    const start = time(r.start, `Début du créneau ${i + 1}`);
    const end = time(r.end, `Fin du créneau ${i + 1}`);
    const label = h('input', { type: 'text', maxlength: '20', value: r.label, placeholder: 'Nom (facultatif)', 'aria-label': `Nom du créneau ${i + 1}` });
    start.addEventListener('change', () => { r.start = start.value; });
    end.addEventListener('change', () => { r.end = end.value; });
    label.addEventListener('input', () => { r.label = label.value; });
    return h('div', { class: 'slot-row' }, start, h('span', null, '–'), end, label,
      button('', () => { rows.splice(i, 1); paint(); }, { kind: 'secondary', symbol: 'close', 'aria-label': `Retirer le créneau ${i + 1}` }));
  }));
  paint();
  const pause = h('input', { type: 'number', min: '5', max: '240', step: '5', value: String(current.pause), 'aria-label': 'Durée de la pause (minutes)' });
  const lunch = h('input', { type: 'number', min: '5', max: '240', step: '5', value: String(current.lunch), 'aria-label': 'Durée de la pause de midi (minutes)' });
  // 0.19.0 : les créneaux du blocus sont remplacés par les cases du calendrier ; il reste la durée des boutons « Pause ».
  const pausesOnly = which === 'blocus';
  openModal(pausesOnly ? 'Durée des pauses' : 'Créneaux des séances de cours', (close) => {
    const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
    const addRow = button('Ajouter un créneau', () => {
      if (rows.length >= MAX_SLOTS) return;
      const last = rows[rows.length - 1];
      rows.push(last ? { start: last.end, end: last.end, label: '' } : { start: '08:30', end: '10:30', label: '' });
      paint();
    }, { kind: 'secondary', symbol: 'plus' });
    return [
      pausesOnly ? hint('Durée des boutons « Pause » et « Pause de midi » de la vue Jour. Les cases du calendrier (pauses comprises) se règlent avec « Cases ».')
        : hint('Ces boutons remplissent les heures d\'un toucher ; tu peux toujours taper d\'autres heures.'),
      pausesOnly ? null : list, pausesOnly ? null : h('div', { class: 'actions' }, addRow),
      which === 'blocus' ? h('div', { class: 'fields' }, field('Pause (minutes)', pause), field('Pause de midi (minutes)', lunch)) : null,
      problem,
      h('div', { class: 'actions end' },
        button('Valeurs de départ', () => { rows.splice(0, rows.length, ...DEFAULT_SLOTS[which].map((s) => ({ ...s }))); pause.value = String(DEFAULT_SLOTS.pause); lunch.value = String(DEFAULT_SLOTS.lunch); paint(); }, { kind: 'secondary' }),
        button('Fermer', close, { kind: 'secondary' }),
        button('Enregistrer', async () => {
          try {
            const next = { ...getSetting('slots', {}), [which]: rows };
            if (which === 'blocus') { next.pause = pause.value; next.lunch = lunch.value; }
            await dispatch('slots.set', cleanSlots(next));
            toast('Créneaux enregistrés.');
            close();
          } catch (e) {
            problem.hidden = false;
            problem.textContent = `Non enregistré : ${e.message}`;
          }
        })),
    ];
  });
}
