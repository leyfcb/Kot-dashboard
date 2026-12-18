// Rubrique Temps (J9) : chrono, Pomodoro, minuteur ; temps par matière cette semaine, objectifs, historique.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { all, isLive } from '../../data/repo.js';
import { openModal } from '../../ui/modal.js';
import { pageHeader, button, card, hint } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { bar } from '../../ui/charts.js';
import { toast, toastError } from '../../ui/toast.js';
import { openMode } from '../../core/modes.js';
import { choices, field } from '../agenda/editor.js';
import { form, input, area, group } from '../studies/editors.js';
import { paint } from '../studies/ui.js';
import { hoursText } from '../blocus/model.js';
import { KINDS, PHASES, TIMER_PRESETS, config, weekOf, bySubject, total, logDay, clock, inRange } from './model.js';
import { current, elapsed, remaining, start, pause, resume, stop, skip, restore } from './engine.js';

const subjectName = (s) => (s ? (s.code || s.name) : 'Sans matière');

async function load() {
  const [subjects, logs] = await Promise.all([all('subjects'), all('timelogs')]);
  return {
    subjects: subjects.filter((s) => isLive(s) && !s.archived).sort((a, b) => a.name.localeCompare(b.name)),
    logs: logs.filter(isLive).sort((a, b) => b.start - a.start),
  };
}

// ----- Démarrer -----
const choice = { kind: 'pomodoro', subject: '', minutes: 25 };
function starter(data) {
  const minutes = h('input', { type: 'number', min: '1', max: '600', value: String(choice.minutes), 'aria-label': 'Minutes du minuteur', inputmode: 'numeric' });
  minutes.addEventListener('input', () => { choice.minutes = Number(minutes.value) || 1; });
  const presets = h('div', { class: 'chips' }, TIMER_PRESETS.map((m) => h('button', { type: 'button', class: 'choice', onClick: () => { choice.minutes = m; minutes.value = String(m); } }, `${m} min`)));
  const timerBox = h('div', { hidden: choice.kind !== 'timer' }, group('Durée', presets), field('Minutes', minutes));
  const c = config();
  return card('Démarrer',
    group('Type', choices(Object.entries(KINDS), choice.kind, (k) => { choice.kind = k; timerBox.hidden = k !== 'timer'; }, 'Type')),
    group('Matière', choices([['', 'Sans matière']].concat(data.subjects.map((s) => [s.id, s.code || s.name, s.color])), choice.subject, (id) => { choice.subject = id; }, 'Matière')),
    timerBox,
    hint(`Pomodoro : ${c.work} min de travail, ${c.short} min de pause, ${c.long} min toutes les ${c.every} séries (Réglages du temps). Le temps de travail est enregistré pour la matière.`),
    h('div', { class: 'actions' }, button('Démarrer', () => start(choice).catch(toastError), { symbol: 'plus', 'data-action': 'start' })));
}

// ----- En cours -----
function running(data) {
  const s = current();
  const sub = data.subjects.find((x) => x.id === s.subject);
  const big = h('div', { class: 'tm-big', 'aria-live': 'off' });
  const paintTime = () => {
    const st = current();
    if (!st) return;
    const left = remaining(st);
    big.textContent = clock(left === null ? elapsed(st) : left);
  };
  paintTime();
  const el = h('section', { class: `card tm-running${s.kind === 'pomodoro' && s.phase !== 'work' ? ' tm-break' : ''}`, 'data-running': s.kind },
    h('p', { class: 'tm-what' }, `${KINDS[s.kind]}${s.kind === 'pomodoro' ? ` · ${PHASES[s.phase]} · série ${s.cycle + (s.phase === 'work' ? 1 : 0)}` : ''} · ${subjectName(sub)}${s.paused ? ' · en pause' : ''}`),
    big,
    h('div', { class: 'actions' },
      s.paused ? button('Reprendre', resume, { 'data-action': 'resume' }) : button('Pause', pause, { kind: 'secondary', 'data-action': 'pause' }),
      s.kind === 'pomodoro' ? button(s.phase === 'work' ? 'Passer à la pause' : 'Reprendre le travail', () => skip().catch(toastError), { kind: 'secondary', 'data-action': 'skip' }) : null,
      button('Arrêter et enregistrer', () => stop(true).then((made) => { if (made) toast(`${made.minutes} min enregistrées.`); }).catch(toastError), { 'data-action': 'stop' }),
      button('Annuler', () => stop(false).catch(toastError), { kind: 'secondary', 'data-action': 'discard' }),
      button('Mode Étude', () => openMode('study').catch(toastError), { kind: 'secondary', symbol: 'modes' })));
  if (sub) paint(el, sub.color);
  return { el, tick: paintTime };
}

// ----- Semaine -----
function week(data) {
  const { from, to } = weekOf();
  const today = dayKey();
  const per = bySubject(data.logs, from, to);
  const goals = config().goals;
  const ids = new Set([...per.keys()].concat(Object.keys(goals)));
  const rows = data.subjects.filter((s) => ids.has(s.id)).map((s) => {
    const done = per.get(s.id) || 0;
    const goal = goals[s.id] || 0;
    const el = h('div', { class: 'tm-subject', 'data-subject': s.id },
      goal ? bar({ done: Math.round(done / 6) / 10, total: goal / 60, label: s.code ? `${s.code} · ${s.name}` : s.name, unit: 'h', tone: done >= goal ? 'ok' : 'main' })
        : h('p', null, h('strong', null, s.code ? `${s.code} · ${s.name}` : s.name), ` : ${hoursText(done)}`));
    return paint(el, s.color);
  });
  if (per.get('')) rows.push(h('p', { class: 'tm-subject' }, h('strong', null, 'Sans matière'), ` : ${hoursText(per.get(''))}`));
  const todayMin = total(data.logs.filter((l) => logDay(l) === today));
  const weekMin = total(data.logs.filter((l) => inRange(l, from, to)));
  return card('Cette semaine',
    h('p', { class: 'tm-totals' }, h('strong', null, hoursText(todayMin)), ' aujourd\'hui · ', h('strong', null, hoursText(weekMin)), ' cette semaine'),
    rows.length ? h('div', { class: 'tm-subjects' }, rows) : hint('Aucun temps cette semaine. Démarre un chrono ou un Pomodoro, ou ajoute un temps oublié.'),
    h('div', { class: 'actions' },
      button('Objectifs par matière', () => openGoals(data), { kind: 'secondary', 'data-action': 'goals' }),
      button('Ajouter un temps', () => openLogEditor(data, null), { kind: 'secondary', symbol: 'plus', 'data-action': 'add-log' })));
}

// ----- Historique -----
function history(data) {
  const list = data.logs.slice(0, 30);
  return card('Historique', list.length ? h('ul', { class: 'tm-logs' }, list.map((l) => {
    const s = data.subjects.find((x) => x.id === l.subject);
    const d = new Date(l.start);
    const row = h('li', null, h('button', { type: 'button', class: 'tm-log', 'data-log': l.id, onClick: () => openLogEditor(data, l) },
      h('strong', null, hoursText(l.minutes)),
      h('span', null, `${subjectName(s)} · ${KINDS[l.kind]}`),
      h('small', null, `${d.toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' })} à ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}${l.note ? ` · ${l.note}` : ''}`)));
    return s ? paint(row, s.color) : row;
  })) : hint('Rien d\'enregistré pour l\'instant.'));
}

// ----- Fenêtres -----
function openLogEditor(data, log) {
  const isNew = !log;
  const value = { subject: '', kind: 'chrono', minutes: 60, note: '', ...(log || {}) };
  const d = log ? new Date(log.start) : new Date();
  const date = input({ type: 'date', value: dayKey(d), 'aria-label': 'Jour' });
  const at = input({ type: 'time', value: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, 'aria-label': 'Début' });
  const minutes = input({ type: 'number', min: '1', max: '960', value: String(value.minutes), 'aria-label': 'Durée en minutes', inputmode: 'numeric' });
  const note = area('Note', value.note, 2, 300);
  form(isNew ? 'Ajouter un temps' : 'Temps enregistré', () => [
    group('Matière', choices([['', 'Sans matière']].concat(data.subjects.map((s) => [s.id, s.code || s.name, s.color])), value.subject, (id) => { value.subject = id; }, 'Matière')),
    h('div', { class: 'fields' }, field('Jour', date), field('Début', at), field('Durée (minutes)', minutes)),
    note,
  ], async () => {
    const begin = new Date(`${date.value}T${at.value || '00:00'}:00`).getTime();
    const m = Number(minutes.value);
    const fields = { subject: value.subject, kind: value.kind, start: begin, end: begin + m * 60000, minutes: m, note: note.value, block: value.block || '' };
    if (isNew) await dispatch('timelogs.add', fields);
    else await dispatch('timelogs.update', { id: log.id, fields });
  }, { remove: isNew ? null : async () => {
    await dispatch('timelogs.trash', { id: log.id });
    toast('Supprimé.', { actionLabel: 'Annuler', onAction: () => dispatch('timelogs.restore', { id: log.id }).catch(toastError) });
  } });
}

function openGoals(data) {
  const goals = config().goals;
  const inputs = data.subjects.map((s) => [s, input({ type: 'number', min: '0', max: '100', step: '0.5', value: goals[s.id] ? String(goals[s.id] / 60) : '', placeholder: '—', 'aria-label': `Objectif de ${s.code || s.name} (heures par semaine)`, inputmode: 'decimal' })]);
  form('Objectifs par matière', () => [
    hint('Heures d\'étude par semaine (du lundi au dimanche). Laisse vide pour ne pas fixer d\'objectif.'),
    data.subjects.length ? h('div', { class: 'tm-goals' }, inputs.map(([s, el]) => field(s.code ? `${s.code} · ${s.name}` : s.name, el))) : hint('Ajoute d\'abord des matières dans Études.'),
  ], async () => {
    const next = {};
    inputs.forEach(([s, el]) => {
      const v = Number(String(el.value).replace(',', '.'));
      if (el.value !== '' && (!Number.isFinite(v) || v < 0 || v > 100)) throw new Error(`${s.code || s.name} : entre 0 et 100 heures.`);
      if (v > 0) next[s.id] = Math.round(v * 60);
    });
    await dispatch('time.set', { goals: next });
  });
}

function openSettings() {
  const c = config();
  const num = (v, label, min, max) => input({ type: 'number', min: String(min), max: String(max), value: String(v), 'aria-label': label, inputmode: 'numeric' });
  const work = num(c.work, 'Travail (minutes)', 5, 120);
  const short = num(c.short, 'Pause courte (minutes)', 1, 60);
  const long = num(c.long, 'Pause longue (minutes)', 1, 90);
  const every = num(c.every, 'Pause longue toutes les (séries)', 2, 10);
  let sound = c.sound;
  form('Réglages du temps', () => [
    h('div', { class: 'fields' }, field('Travail (min)', work), field('Pause courte (min)', short), field('Pause longue (min)', long), field('Pause longue toutes les', every)),
    group('Son', choices([['on', 'Bip à la fin'], ['off', 'Silencieux']], sound ? 'on' : 'off', (v) => { sound = v === 'on'; }, 'Son')),
    hint('Le bip ne sonne que si KOT est ouvert à l\'écran (pas iPad verrouillé).'),
  ], () => dispatch('time.set', { work: Number(work.value), short: Number(short.value), long: Number(long.value), every: Number(every.value), sound }));
}

export function render(page) {
  let turn = 0;
  let tickRun = null;
  let lastKey = '';
  const keyOf = (s) => (s ? `${s.kind}|${s.phase}|${s.paused}|${s.cycle}` : '');
  async function draw() {
    turn += 1;
    const mine = turn;
    await restore();
    const data = await load();
    if (mine !== turn) return;
    const y = window.scrollY;
    const settings = button('', openSettings, { kind: 'secondary', 'aria-label': 'Réglages du temps', 'data-action': 'time-settings' });
    settings.classList.add('icon-only');
    settings.append(icon('settings'));
    const view = h('div', { class: 'time-page' }, pageHeader('Temps', { back: '#/rubriques', subtitle: 'Chrono, Pomodoro, minuteur, temps par matière', actions: settings }));
    tickRun = null;
    lastKey = keyOf(current());
    if (current()) {
      const r = running(data);
      tickRun = r.tick;
      view.append(r.el);
    } else view.append(starter(data));
    view.append(week(data), history(data));
    fill(page, view);
    window.scrollTo(0, y);
  }
  const redraw = () => draw().catch(toastError);
  const offTimer = on('timer', (s) => {
    const key = keyOf(s);
    if (key !== lastKey) { lastKey = key; redraw(); } else if (tickRun) tickRun();
  });
  const offData = on('data', (store) => { if (store === 'timelogs' || store === 'subjects') redraw(); });
  const offSettings = on('settings', (id) => { if (id === 'time') redraw(); });
  return draw().then(() => () => { offTimer(); offData(); offSettings(); });
}
