// Habitudes : pastille à cocher, fiche (séries, taux, calendrier visuel), saisie.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { all, isLive } from '../../data/repo.js';
import { openModal, confirmModal } from '../../ui/modal.js';
import { button, hint } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { ring, bar } from '../../ui/charts.js';
import { toast, toastError } from '../../ui/toast.js';
import { addDays, mondayOf, mediumDay, toDate } from '../agenda/model.js';
import { choices, field } from '../agenda/editor.js';
import { swatches } from '../tasks/ui.js';
import { glyph } from '../../ui/glyph.js';
import { glyphField } from '../../ui/glyph-field.js';
import {
  COLORS, KINDS, WEEKDAY_NAMES, count, isDone, cell, streak, bestStreak, rate, frequencyText, targetText, weekCount,
} from './model.js';

const group = (label, control) => h('div', { class: 'field' }, h('span', null, label), control);
export const findHabit = async (id) => (await all('habits')).filter(isLive).find((x) => x.id === id);
const CELL_TEXT = { done: 'fait', part: 'commencé', missed: 'manqué', open: 'à faire', paused: 'suspendu', free: 'pas prévu', before: 'avant le début', future: 'à venir' };

// Un toucher : +1 (jusqu'à l'objectif), puis remise à zéro. Avec « Annuler ».
export async function tap(habit, day = dayKey()) {
  const before = count(habit, day);
  const next = before >= habit.target ? 0 : before + 1;
  try {
    await dispatch('habits.log', { id: habit.id, day, count: next });
    if (next >= habit.target && before < habit.target) {
      const s = streak({ ...habit, log: { ...habit.log, [day]: next } }, dayKey());
      toast(s.value > 1 ? `Bravo ! Série : ${s.value} ${s.unit}.` : 'Fait.', { actionLabel: 'Annuler', onAction: () => dispatch('habits.log', { id: habit.id, day, count: before }).catch(toastError) });
    }
  } catch (e) { toastError(e); }
}

// Pastille d'accueil : cercle coloré qui se remplit, nom en dessous.
export function pill(habit, day = dayKey()) {
  const n = count(habit, day);
  const done = n >= habit.target;
  const week = habit.frequency.kind === 'weekly' ? `${Math.min(weekCount(habit, mondayOf(day)), habit.frequency.times)}/${habit.frequency.times} sem.` : '';
  const el = h('li', { class: done ? 'habit-pill done' : 'habit-pill', 'data-habit': habit.id },
    h('button', {
      type: 'button', class: 'habit-dot', 'aria-pressed': String(done),
      'aria-label': `${habit.name} : ${done ? 'fait' : 'à faire'}${habit.target > 1 ? `, ${n} sur ${habit.target}` : ''}. Toucher pour ${done ? 'remettre à zéro' : 'cocher'}.`,
      onClick: () => tap(habit, day),
    }, done ? icon('check') : (habit.target > 1 ? h('span', null, `${n}/${habit.target}`) : (habit.icon ? glyph({ ...habit.icon, shape: '' }, { size: 24 }) : null))),
    h('button', { type: 'button', class: 'habit-name', onClick: () => openHabitSheet(habit.id) }, habit.name, week ? h('small', null, week) : null));
  el.style.setProperty('--habit', habit.color);
  if (habit.target > 1 && !done) el.style.setProperty('--part', `${Math.round((n * 100) / habit.target)}%`);
  return el;
}

// Calendrier visuel : 7 lignes (lun → dim), une colonne par semaine.
export function heatmap(habit, weeks = 16, today = dayKey()) {
  const first = addDays(mondayOf(today), -7 * (weeks - 1));
  const grid = h('div', { class: 'heatmap', role: 'img', 'aria-label': `${habit.name} : ${weeks} dernières semaines` });
  grid.style.setProperty('--habit', habit.color);
  for (let w = 0; w < weeks; w += 1) {
    const col = h('div', { class: 'heat-col' });
    for (let d = 0; d < 7; d += 1) {
      const day = addDays(first, w * 7 + d);
      const state = cell(habit, day, today);
      col.append(h('i', { class: `heat s-${state}`, title: `${mediumDay(day)} : ${CELL_TEXT[state]}` }));
    }
    grid.append(col);
  }
  return h('div', { class: 'heat-wrap' },
    h('div', { class: 'heat-days', 'aria-hidden': 'true' }, ['L', '', 'M', '', 'V', '', 'D'].map((x) => h('span', null, x))), grid);
}

export async function removeHabit(habit) {
  const sure = await confirmModal({
    title: 'Supprimer l\'habitude ?', message: `« ${habit.name} » et son historique iront dans la corbeille (restaurables). Pour une pause, utilise plutôt « Suspendre ».`,
    confirmLabel: 'Supprimer', danger: true,
  });
  if (!sure) return;
  try {
    await dispatch('habits.trash', { id: habit.id });
    toast('Habitude supprimée.', { actionLabel: 'Annuler', onAction: () => dispatch('habits.restore', { id: habit.id }).catch(toastError) });
  } catch (e) { toastError(e); }
}

export function openHabitSheet(id) {
  let off = null;
  const body = h('div', { class: 'flow' });
  openModal('Habitude', (close) => {
    async function paint() {
      const habit = await findHabit(id);
      if (!habit) { close(); return; }
      const today = dayKey();
      const s = streak(habit, today);
      const r7 = rate(habit, 7, today);
      const r30 = rate(habit, 30, today);
      const r90 = rate(habit, 90, today);
      const days = [6, 5, 4, 3, 2, 1, 0].map((n) => addDays(today, -n));
      const dayButton = (day) => {
        const state = cell(habit, day, today);
        const n = count(habit, day);
        return h('button', {
          type: 'button', class: `day-check s-${state}`, 'aria-pressed': String(isDone(habit, day)),
          'aria-label': `${mediumDay(day)} : ${CELL_TEXT[state]}${habit.target > 1 ? `, ${n} sur ${habit.target}` : ''}`,
          onClick: () => tap(habit, day),
        }, h('small', null, toDate(day).toLocaleDateString('fr-BE', { weekday: 'short' })), h('strong', null, String(toDate(day).getDate())),
        habit.target > 1 && n ? h('span', null, `${n}/${habit.target}`) : null);
      };
      const tone = (x) => (!x.total ? 'idle' : (x.done / x.total >= 0.8 ? 'ok' : (x.done / x.total >= 0.5 ? 'warn' : 'ko')));
      const week = habit.frequency.kind === 'weekly' ? 'semaines réussies' : 'jours faits';
      const head = h('div', { class: 'habit-head' }, (habit.icon && glyph({ ...habit.icon, color: habit.icon.color || habit.color }, { size: 34 })) || h('i', { class: 'dot big' }), h('div', null, h('h3', null, habit.name),
        h('small', null, [frequencyText(habit), targetText(habit), habit.paused ? 'suspendue' : ''].filter(Boolean).join(' · '))));
      head.style.setProperty('--dot', habit.color);
      fill(body,
        head,
        habit.paused ? hint('Suspendue : les jours de pause ne comptent ni comme faits ni comme manqués.') : null,
        h('div', { class: 'habit-figures' },
          h('div', { class: 'figure' }, h('strong', null, String(s.value)), h('small', null, `${s.unit} de série`)),
          h('div', { class: 'figure' }, h('strong', null, String(bestStreak(habit, today))), h('small', null, 'meilleure série')),
          ring({ done: r30.done, total: r30.total, label: '30 jours', unit: week, size: 's', tone: tone(r30), showPercent: true })),
        h('h3', null, 'Ces 7 derniers jours'),
        h('div', { class: 'day-checks' }, days.map(dayButton)),
        hint('Touche un jour pour le cocher ou le décocher (un oubli d\'hier se rattrape).'),
        h('h3', null, 'Taux de réussite'),
        bar({ done: r7.done, total: r7.total, label: '7 derniers jours', unit: week, tone: tone(r7), showPercent: true }),
        bar({ done: r90.done, total: r90.total, label: '90 derniers jours', unit: week, tone: tone(r90), showPercent: true }),
        h('h3', null, 'Calendrier'),
        heatmap(habit, 16, today),
        h('div', { class: 'heat-legend' }, ['done', 'part', 'missed', 'free', 'paused'].map((k) => h('span', null, h('i', { class: `heat s-${k}` }), CELL_TEXT[k]))),
        habit.note ? h('p', { class: 'note-text' }, habit.note) : null,
        h('div', { class: 'actions' },
          button(habit.paused ? 'Reprendre' : 'Suspendre', () => dispatch('habits.setPaused', { id: habit.id, paused: !habit.paused, day: today }).catch(toastError), { kind: 'secondary' }),
          button('Modifier', () => { close(); openHabitEditor(habit); }, { kind: 'secondary', symbol: 'edit' }),
          button('Supprimer', () => { close(); removeHabit(habit); }, { kind: 'danger' })),
        h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })));
      body.style.setProperty('--habit', habit.color);
    }
    off = on('data', (store) => { if (store === 'habits') paint().catch(toastError); });
    paint().catch(toastError);
    return body;
  }, () => { if (off) off(); });
}

let picked = new Date().getSeconds() % COLORS.length;

export function openHabitEditor(habit) {
  const isNew = !habit;
  // Une nouvelle habitude reçoit une autre couleur que la précédente (modifiable).
  if (isNew) picked = (picked + 1) % COLORS.length;
  const value = {
    name: '', color: COLORS[picked], frequency: { kind: 'daily' }, target: 1, unit: '', note: '', start: dayKey(),
    ...(habit || {}),
  };
  const days = new Set(value.frequency.kind === 'days' ? value.frequency.days : [1, 2, 3, 4, 5]);
  let times = value.frequency.kind === 'weekly' ? value.frequency.times : 3;
  let kind = value.frequency.kind;
  const name = h('input', { type: 'text', maxlength: '80', value: value.name, 'aria-label': 'Nom', placeholder: 'Par exemple : lire 20 minutes', autocomplete: 'off' });
  const target = h('input', { type: 'number', min: '1', max: '99', value: String(value.target), 'aria-label': 'Objectif par jour', inputmode: 'numeric' });
  const unit = h('input', { type: 'text', maxlength: '20', value: value.unit, 'aria-label': 'Unité', placeholder: 'verres, pages…', autocomplete: 'off' });
  const note = h('textarea', { rows: '2', maxlength: '500', 'aria-label': 'Pourquoi', placeholder: 'Pourquoi cette habitude ? (facultatif)', value: value.note });
  const dayPick = h('div', { class: 'chips', role: 'group', 'aria-label': 'Jours' });
  const paintDays = () => fill(dayPick, WEEKDAY_NAMES.map(([d, label]) => h('button', {
    type: 'button', class: 'choice', 'aria-pressed': String(days.has(d)), onClick: () => { if (days.has(d)) days.delete(d); else days.add(d); paintDays(); },
  }, label)));
  paintDays();
  const timesPick = choices([1, 2, 3, 4, 5, 6].map((n) => [String(n), `${n} fois`]), String(times), (v) => { times = Number(v); }, 'Fois par semaine');
  const daysGroup = group('Quels jours ?', dayPick);
  const timesGroup = group('Combien de fois par semaine ?', timesPick);
  const showKind = () => { daysGroup.hidden = kind !== 'days'; timesGroup.hidden = kind !== 'weekly'; };
  showKind();

  openModal(isNew ? 'Nouvelle habitude' : 'Modifier l\'habitude', (close) => {
    const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
    const save = button('Enregistrer', async () => {
      save.disabled = true;
      const frequency = kind === 'days' ? { kind, days: Array.from(days) } : (kind === 'weekly' ? { kind, times } : { kind });
      const fields = { name: name.value, color: value.color, icon: value.icon || null, frequency, target: Number(target.value), unit: unit.value, note: note.value, start: value.start };
      try {
        if (isNew) await dispatch('habits.add', fields);
        else await dispatch('habits.update', { id: habit.id, fields });
        close();
        if (isNew) toast('Habitude ajoutée.');
      } catch (e) {
        save.disabled = false;
        problem.hidden = false;
        problem.textContent = `Non enregistrée : ${e.message}`;
      }
    });
    return [
      name,
      group('Couleur', swatches(COLORS, value.color, (c) => { value.color = c; }, 'Couleur')),
      glyphField(value.icon, (g) => { value.icon = g; }, { title: 'Icône de l\'habitude' }),
      group('Fréquence', choices(KINDS, kind, (k) => { kind = k; showKind(); }, 'Fréquence')),
      daysGroup, timesGroup,
      h('div', { class: 'fields' }, field('Objectif par jour', target), field('Unité (facultatif)', unit)),
      hint('Objectif 1 : un toucher suffit. Plus que 1 : chaque toucher ajoute 1 (par exemple 8 verres d\'eau).'),
      note,
      isNew ? null : hint('Changer la fréquence garde l\'historique ; les séries sont recalculées.'),
      problem,
      h('div', { class: 'actions end' },
        isNew ? null : button('Supprimer', () => { close(); removeHabit(habit); }, { kind: 'danger' }),
        button('Fermer', close, { kind: 'secondary' }), save),
    ];
  });
  if (isNew) name.focus();
}
