// Extras : suivi sportif — séances (type, durée, distance), semaine en cours, 8 dernières semaines, par type.
import { h } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey, longDate } from '../../core/dates.js';
import { button, card, hint } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { form, input, area, group } from '../studies/editors.js';
import { SPORTS, weekTotals, lastWeeks, byKind, streakWeeks, hoursText, km, mondayOf, shiftDay } from './model.js';

export function openWorkoutEditor(w = {}) {
  const value = { kind: w.kind || 'Course' };
  const date = input({ type: 'date', value: w.date || dayKey(), 'aria-label': 'Date' });
  const minutes = input({ type: 'number', min: '1', max: '600', inputmode: 'numeric', value: w.minutes ? String(w.minutes) : '', placeholder: '45', 'aria-label': 'Durée (min)' });
  const distance = input({ type: 'text', inputmode: 'decimal', value: w.distance ? String(w.distance).replace('.', ',') : '', placeholder: 'facultatif', 'aria-label': 'Distance (km)' });
  const other = input({ type: 'text', maxlength: '40', value: SPORTS.includes(value.kind) ? '' : value.kind, placeholder: 'Autre sport (facultatif)', 'aria-label': 'Autre sport' });
  const note = area('Note', w.note || '', 2, 500);
  form(w.id ? 'Séance de sport' : 'Nouvelle séance', () => [
    group('Sport', choices(SPORTS.map((s) => [s, s]), SPORTS.includes(value.kind) ? value.kind : 'Autre', (k) => { value.kind = k; }, 'Sport')),
    other,
    h('div', { class: 'fields' }, field('Date', date), field('Durée (min)', minutes), field('Distance (km)', distance)),
    h('label', { class: 'field' }, h('span', null, 'Note'), note),
  ], async () => {
    const kind = value.kind === 'Autre' && other.value.trim() ? other.value.trim() : value.kind;
    const fields = { date: date.value, kind, minutes: Number(minutes.value), distance: distance.value, note: note.value };
    if (w.id) await dispatch('workouts.update', { id: w.id, fields });
    else await dispatch('workouts.add', fields);
  }, w.id ? { remove: async () => {
    await dispatch('workouts.trash', { id: w.id });
    toast('Séance supprimée.', { actionLabel: 'Annuler', onAction: () => dispatch('workouts.restore', { id: w.id }).catch(toastError) });
  } } : {});
}

export function sportView(d) {
  const today = dayKey();
  const week = weekTotals(d.workouts, mondayOf(today));
  const weeks = lastWeeks(d.workouts, today, 8);
  const top = Math.max(60, ...weeks.map((x) => x.minutes));
  const monthStart = `${today.slice(0, 7)}-01`;
  const kinds = byKind(d.workouts, monthStart, today);
  const recent = d.workouts.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  const streak = streakWeeks(d.workouts, today);
  return h('div', { class: 'flow' },
    h('div', { class: 'actions' }, button('Nouvelle séance', () => openWorkoutEditor(), { symbol: 'plus', 'data-action': 'new-workout' })),
    card('Cette semaine', h('div', { class: 'ex-stats', 'data-week': `${week.count}|${week.minutes}` },
      h('p', null, h('strong', null, String(week.count)), h('small', null, `séance${week.count > 1 ? 's' : ''}`)),
      h('p', null, h('strong', null, hoursText(week.minutes)), h('small', null, 'de sport')),
      week.distance ? h('p', null, h('strong', null, km(week.distance)), h('small', null, 'parcourus')) : null,
      h('p', null, h('strong', null, String(streak)), h('small', null, `semaine${streak > 1 ? 's' : ''} d'affilée`)))),
    card('Les 8 dernières semaines', h('div', { class: 'ex-weeks' }, weeks.map((x) => {
      const col = h('div', { class: `ex-week${x.monday === mondayOf(today) ? ' ex-now' : ''}`, 'data-minutes': String(x.minutes) },
        h('span', { class: 'ex-bar' }), h('small', null, x.minutes ? hoursText(x.minutes) : '–'), h('small', null, new Date(`${x.monday}T12:00:00`).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })));
      col.querySelector('.ex-bar').style.height = `${Math.max(2, Math.round((x.minutes / top) * 100))}%`;
      return col;
    }))),
    kinds.length ? card('Ce mois-ci, par sport', h('ul', { class: 'ex-kinds' }, kinds.map((k) => h('li', null, h('span', null, k.kind), h('small', null, `${k.count} séance${k.count > 1 ? 's' : ''} · ${hoursText(k.minutes)}`))))) : null,
    card('Dernières séances', recent.length ? h('ul', { class: 'ex-list' }, recent.map((w) => h('li', { 'data-workout': w.id },
      h('button', { type: 'button', class: 'ex-main', onClick: () => openWorkoutEditor(w) },
        h('strong', null, `${w.kind} · ${hoursText(w.minutes)}${w.distance ? ` · ${km(w.distance)}` : ''}`),
        h('small', null, `${longDate(new Date(`${w.date}T12:00:00`))}${w.note ? ` · ${w.note}` : ''}`)))))
      : hint('Aucune séance pour l\'instant.')));
}

export { shiftDay };
