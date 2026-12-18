// Blocus : écrans (liste, planning et avancement, bilan figé).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { dayKey } from '../../core/dates.js';
import { confirmModal } from '../../ui/modal.js';
import { pageHeader, button, hint, card } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { ring, bar } from '../../ui/charts.js';
import { toast, toastError } from '../../ui/toast.js';
import { mediumDay, daysBetween } from '../agenda/model.js';
import { paint, shortDate, dueText } from '../studies/ui.js';
import { subjectLabel } from '../studies/model.js';
import { progress, summarize, currentBlocus, inBlocus, hoursText, length, dayEnd, later } from './model.js';
import { openBlocusEditor, openBlockEditor, openPauseEditor, openGridEditor } from './editors.js';
import { slots, openSlotsEditor } from '../studies/slots.js';
import { dayGrid, freeStudyCase, topicLabel } from './grid.js';
import { renderCalendar, stopCalendar, goalText } from './calendar.js';
import { bySubject as timeBySubject } from '../time/model.js';
import { start as startTimer, current as runningTimer } from '../time/engine.js';

const range = (b) => `du ${shortDate(b.from)} au ${shortDate(b.to)}`;
const hours = (minutes) => Math.round((minutes / 60) * 10) / 10;

// Matières proposées : celles de la période du blocus (ou de la période affichée), non archivées.
function subjectsFor(blocus, studies) {
  const period = blocus.period || (studies.period ? studies.period.id : '');
  return studies.allSubjects.filter((s) => !s.archived && (!period || !s.period || s.period === period))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ----- Liste -----
export function renderList(page, data) {
  const today = dayKey();
  const period = data.studies.period ? data.studies.period.id : '';
  page.append(pageHeader('Blocus', {
    back: '#/rubriques',
    subtitle: 'Planifie tes sessions d\'étude et suis ton avancement',
    actions: button('Nouveau blocus', () => openBlocusEditor(null, { period }), { symbol: 'plus', 'data-action': 'new-blocus' }),
  }));
  if (!data.list.length) {
    page.append(card(null,
      h('p', null, 'Crée un blocus avec ses dates (du début des révisions au dernier examen).'),
      hint('Les examens saisis dans Études (évaluations « Examen ») apparaîtront sur sa frise. Tu places toi-même tes sessions d\'étude, jour par jour.')));
  }
  const current = currentBlocus(data.list, today);
  const row = (b) => {
    const p = progress(b, data.blocks, data.studies.allSubjects, data.studies.chapters, data.studies.evals, today);
    const detail = b.closed ? `Clôturé · ${b.summary ? `${b.summary.done}/${b.summary.planned} sessions faites` : ''}` : `${p.done}/${p.planned} sessions faites · ${p.exams.length} examen${p.exams.length > 1 ? 's' : ''}`;
    return h('a', { class: `row bl-row${b === current ? ' bl-current' : ''}`, href: `#/blocus/${b.id}`, 'data-blocus': b.id },
      icon('exams'),
      h('span', { class: 'row-text' }, h('strong', null, b.name), h('small', null, `${range(b)} · ${detail}`)),
      b === current ? h('span', { class: 'tag' }, inBlocus(b, today) ? 'En cours' : 'À venir') : null,
      icon('next'));
  };
  const open = data.list.filter((b) => !b.closed);
  const closed = data.list.filter((b) => b.closed);
  if (open.length) page.append(card('Blocus', h('div', { class: 'bl-list' }, open.map(row))));
  if (closed.length) page.append(card('Blocus clôturés (bilans)', h('div', { class: 'bl-list' }, closed.map(row))));
  if (data.trashed.length) {
    page.append(card('Supprimés', h('ul', { class: 'bl-trash' }, data.trashed.map((b) => h('li', null,
      h('span', null, `${b.name} (${range(b)})`),
      button('Restaurer', () => dispatch('blocus.restore', { id: b.id }).catch(toastError), { kind: 'secondary' }))))));
  }
}

// ----- Un blocus -----
function frise(blocus, p, state, onPick, today) {
  const max = Math.max(240, ...p.perDay.map((d) => d.minutesPlanned));
  return h('div', { class: 'bl-frise', role: 'group', 'aria-label': 'Frise du blocus' }, p.perDay.map((d) => {
    const date = new Date(`${d.day}T12:00:00`);
    const el = h('button', {
      type: 'button',
      class: ['bl-day', d.day === state.selected ? 'bl-picked' : '', d.day === today ? 'bl-now' : '', d.exams.length ? 'bl-exam' : '', date.getDay() === 1 ? 'bl-monday' : ''].filter(Boolean).join(' '),
      'aria-pressed': String(d.day === state.selected),
      'aria-label': `${mediumDay(d.day)} : ${d.planned} session${d.planned > 1 ? 's' : ''}${d.exams.length ? `, ${d.exams.length} examen${d.exams.length > 1 ? 's' : ''}` : ''}`,
      'data-day': d.day,
      onClick: () => onPick(d.day),
    },
    h('small', null, date.toLocaleDateString('fr-BE', { weekday: 'narrow' })),
    h('strong', null, String(date.getDate())),
    h('span', { class: 'bl-gauge' }, h('i', { class: 'bl-planned' }), h('i', { class: 'bl-done' })),
    h('span', { class: 'bl-marks' }, d.exams.map((e) => paint(h('i', { class: 'bl-exam-dot', title: subjectLabel(e.subject) }), e.subject.color))));
    const g = el.querySelector('.bl-gauge');
    g.querySelector('.bl-planned').style.height = `${Math.round((d.minutesPlanned / max) * 100)}%`;
    g.querySelector('.bl-done').style.height = `${Math.round((d.minutesDone / max) * 100)}%`;
    return el;
  }));
}

function pauseRow(pause, blocus) {
  return h('li', { class: 'bl-block bl-pause', 'data-block': pause.id },
    h('button', { type: 'button', class: 'bl-block-main', onClick: () => openPauseEditor(blocus, pause) },
      h('strong', null, `${pause.start}–${pause.end}`),
      h('span', null, `${pause.label} · ${hoursText(length(pause))}`)));
}

function blockRow(block, subject, chapters, open) {
  const targets = block.chapters.map((id) => chapters.get(id)).filter(Boolean);
  const finished = new Set(block.finished || []);
  const el = h('li', { class: `bl-block${block.done ? ' bl-ok' : ''}`, 'data-block': block.id },
    h('div', { class: 'bl-block-body' },
      h('button', { type: 'button', class: 'bl-block-main', onClick: open },
        h('strong', null, `${block.start}–${block.end}`),
        h('span', null, subject ? (subject.code || subject.name) : 'Matière supprimée', h('small', null, ` · ${hoursText(length(block))}${block.topic ? ` · ${topicLabel(block.topic)}` : ''}`)),
        block.note ? h('small', null, block.note) : null),
      targets.length ? h('div', { class: 'bl-chapters', role: 'group', 'aria-label': 'Chapitres de la session : toucher = fini' }, targets.map((c) => h('button', {
        type: 'button', class: finished.has(c.id) ? 'step on' : 'step', 'aria-pressed': String(finished.has(c.id)),
        onClick: () => dispatch('studyblocks.toggleFinished', { id: block.id, chapter: c.id }).catch(toastError),
      }, finished.has(c.id) ? icon('check') : null, c.title, goalText(block, c.id) ? h('small', null, ` (${goalText(block, c.id)})`) : null))) : null),
    runningTimer() ? null : h('button', {
      type: 'button', class: 'step', 'aria-label': `Démarrer le chrono pour la session de ${block.start}`, 'data-action': 'start-block',
      onClick: () => startTimer({ kind: 'chrono', subject: block.subject, block: block.id }).then(() => toast('Chrono lancé : il tourne en haut de l\'écran.')).catch(toastError),
    }, 'Démarrer'),
    h('button', {
      type: 'button', class: block.done ? 'step on' : 'step', 'aria-pressed': String(block.done),
      'aria-label': `Session de ${block.start} faite`,
      onClick: () => dispatch('studyblocks.setDone', { id: block.id, done: !block.done }).catch(toastError),
    }, block.done ? icon('check') : null, 'Fait'));
  return paint(el, subject ? subject.color : '#999');
}

function subjectProgress(s, today, measured = 0) {
  const el = h('div', { class: 'bl-subject', 'data-subject': s.subject.id },
    h('div', { class: 'bl-subject-top' },
      h('strong', null, s.subject.code ? `${s.subject.code} · ${s.subject.name}` : s.subject.name),
      s.exam ? h('small', null, icon('exams'), ` Examen ${dueText(s.exam.date, today)}`) : h('small', null, 'Pas d\'examen sur la frise'),
      measured ? h('small', null, `Temps mesuré (rubrique Temps) : ${hoursText(measured)}`) : null),
    bar({ done: s.done, total: s.planned, label: 'Sessions faites', unit: 'faites' }),
    bar({ done: hours(s.minutesDone), total: hours(s.minutesPlanned), label: 'Heures faites', unit: 'h' }),
    bar({ done: s.chaptersStudied, total: s.chaptersTotal, label: 'Chapitres étudiés pendant le blocus', unit: 'étudiés' }),
    bar({ done: s.chaptersReread || 0, total: s.chaptersTotal, label: 'Chapitres relus', unit: 'relus' }),
    bar({ done: s.chaptersReady, total: s.chaptersTotal, label: 'Chapitres prêts (état dans Études)', unit: 'prêts' }));
  return paint(el, s.subject.color);
}

async function close(blocus, p) {
  const sure = await confirmModal({ title: 'Clôturer le blocus ?', message: 'Le bilan sera figé tel qu\'il est aujourd\'hui. Tu pourras rouvrir le blocus (le bilan sera alors refait à la prochaine clôture).', confirmLabel: 'Clôturer' });
  if (!sure) return;
  try {
    await dispatch('blocus.close', { id: blocus.id, summary: summarize(blocus, p) });
    toast('Blocus clôturé : bilan enregistré.');
  } catch (e) { toastError(e); }
}

function renderSummary(page, blocus) {
  const s = blocus.summary || { planned: 0, done: 0, minutesPlanned: 0, minutesDone: 0, subjects: [] };
  page.append(card('Bilan',
    h('p', { class: 'hint' }, `Figé le ${new Date(s.at || blocus.closedAt).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' })}.`),
    h('div', { class: 'rings' },
      ring({ done: s.done, total: s.planned, label: 'Sessions faites', unit: 'faites' }),
      ring({ done: hours(s.minutesDone), total: hours(s.minutesPlanned), label: 'Heures faites', unit: 'h' }))));
  if (s.subjects.length) {
    page.append(card('Par matière', h('div', { class: 'bl-subjects' }, s.subjects.map((x) => paint(h('div', { class: 'bl-subject' },
      h('div', { class: 'bl-subject-top' }, h('strong', null, x.code ? `${x.code} · ${x.name}` : x.name),
        x.exam ? h('small', null, `Examen le ${shortDate(x.exam.date)}${x.exam.result ? ` · résultat : ${x.exam.result}` : ''}`) : null),
      bar({ done: x.done, total: x.planned, label: 'Sessions faites', unit: 'faites' }),
      bar({ done: hours(x.minutesDone), total: hours(x.minutesPlanned), label: 'Heures faites', unit: 'h' }),
      x.chaptersStudied !== undefined ? bar({ done: x.chaptersStudied, total: x.chaptersTotal, label: 'Chapitres étudiés pendant le blocus', unit: 'étudiés' }) : null,
      x.chaptersReread !== undefined ? bar({ done: x.chaptersReread, total: x.chaptersTotal, label: 'Chapitres relus', unit: 'relus' }) : null,
      bar({ done: x.chaptersReady, total: x.chaptersTotal, label: 'Chapitres prêts à la clôture', unit: 'prêts' })), x.color)))));
  }
}

const TABS = [['calendar', 'Calendrier'], ['day', 'Jour'], ['progress', 'Avancement']];
const prepared = new Set();

// Ancien blocus ouvert pour la première fois dans le calendrier : cases de départ et pauses mises d'office.
function prepare(blocus) {
  if (blocus.closed || (Array.isArray(blocus.grid) && blocus.grid.length) || prepared.has(blocus.id)) return;
  prepared.add(blocus.id);
  dispatch('blocus.setupGrid', { id: blocus.id }).then(({ added }) => {
    if (!added.length) return;
    toast(`Calendrier prêt : ${added.length} pause${added.length > 1 ? 's' : ''} placée${added.length > 1 ? 's' : ''} dans les cases de pause.`, {
      actionLabel: 'Annuler', duration: 8000, onAction: () => dispatch('studyblocks.trashMany', { ids: added }).catch(toastError),
    });
  }).catch(toastError);
}

export function renderBlocus(page, data, blocus, state, repaint) {
  const today = dayKey();
  const subjects = subjectsFor(blocus, data.studies);
  const p = progress(blocus, data.blocks, data.studies.allSubjects, data.studies.chapters, data.studies.evals, today);
  if (!state.selected || !inBlocus(blocus, state.selected) || state.for !== blocus.id) {
    state.selected = inBlocus(blocus, today) ? today : (today < blocus.from ? blocus.from : blocus.to);
    state.for = blocus.id;
    state.tab = state.tab || 'calendar';
    state.scrollLeft = null;
    state.moving = '';
  }
  if (!state.open) state.open = new Set();
  const edit = button('Modifier', () => openBlocusEditor(blocus), { kind: 'secondary' });
  const closeOrOpen = blocus.closed
    ? button('Rouvrir', () => dispatch('blocus.reopen', { id: blocus.id }).catch(toastError), { kind: 'secondary' })
    : button('Clôturer', () => close(blocus, p), { kind: 'secondary' });
  page.append(pageHeader(blocus.name, { back: '#/blocus', subtitle: range(blocus), actions: [edit, closeOrOpen] }));
  if (blocus.closed) {
    stopCalendar();
    renderSummary(page, blocus);
    return;
  }
  prepare(blocus);
  const tab = TABS.some(([k]) => k === state.tab) ? state.tab : 'calendar';
  page.append(h('div', { class: 'bl-tabs', role: 'group', 'aria-label': 'Vue du blocus' }, TABS.map(([k, label]) => h('button', {
    type: 'button', class: 'choice', 'aria-pressed': String(k === tab), 'data-tab': k,
    onClick: () => { if (state.tab !== k) { state.tab = k; state.moving = ''; repaint(); } },
  }, label))));

  const measured = timeBySubject(data.logs, blocus.from, blocus.to);
  const chapters = new Map(data.studies.chapters.map((c) => [c.id, c]));
  const bySubject = new Map(data.studies.allSubjects.map((s) => [s.id, s]));
  const all = data.blocks.filter((b) => b.blocus === blocus.id);
  const studyAll = all.filter((b) => b.kind !== 'pause');

  if (tab === 'calendar') {
    renderCalendar(page, {
      data, blocus, state, repaint, today, subjects, exams: p.exams,
      blocks: all, studyBlocks: studyAll, chapters, allChapters: data.studies.chapters, bySubject, allSubjects: data.studies.allSubjects,
      openDay: (d) => { state.selected = d; state.tab = 'day'; repaint(); },
    });
    if (blocus.note) page.append(card('Note', h('p', null, blocus.note)));
    return;
  }
  stopCalendar();

  if (tab === 'progress') {
    const next = p.nextExam;
    page.append(card(null, h('div', { class: 'bl-top' },
      h('div', { class: 'rings' },
        ring({ done: p.done, total: p.planned, label: 'Sessions faites', note: 'sur tout le blocus', unit: 'faites' }),
        ring({ done: p.doneSoFar, total: p.dueSoFar, label: 'Jusqu\'à aujourd\'hui', unit: 'faites' })),
      h('div', { class: 'bl-facts' },
        h('p', null, h('strong', null, hoursText(p.minutesDone)), ` faites sur ${hoursText(p.minutesPlanned)} prévues`),
        next ? paint(h('p', { class: 'bl-next' }, icon('exams'), ` ${next.record.title || 'Examen'} · ${next.subject.code || next.subject.name} : ${dueText(next.record.date, today)}${daysBetween(today, next.record.date) >= 7 ? ` (dans ${daysBetween(today, next.record.date)} j)` : ''}`), next.subject.color)
          : hint(p.exams.length ? 'Examens terminés.' : 'Aucun examen entre ces dates : ajoute-les dans Études (évaluation « Examen »).')))));
    page.append(card('Avancement par matière', p.bySubject.length
      ? h('div', { class: 'bl-subjects' }, p.bySubject.map((s) => subjectProgress(s, today, measured.get(s.subject.id) || 0)))
      : hint('Planifie une session d\'étude ou ajoute un examen dans Études : l\'avancement de chaque matière apparaîtra ici.')));
    if (blocus.note) page.append(card('Note', h('p', null, blocus.note)));
    return;
  }

  // ----- Jour (vue d'origine) -----
  const pick = (d) => { state.selected = d; repaint(); };
  const strip = frise(blocus, p, state, pick, today);
  // Le jour choisi reste visible dans la frise (elle défile seule).
  requestAnimationFrame(() => {
    const picked = strip.querySelector('.bl-picked');
    if (picked) strip.scrollLeft = Math.max(0, picked.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + picked.offsetWidth / 2);
  });
  page.append(card('Frise', strip,
    h('p', { class: 'hint' }, 'Barre claire : heures prévues ; barre pleine : heures faites ; point : examen. Touche un jour pour le planifier.')));

  const dayItems = all.filter((b) => b.date === state.selected).sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const dayExams = p.exams.filter((e) => e.record.date === state.selected);
  const presets = slots();
  const last = dayEnd(all, state.selected);
  // 0.19.0 : les pauses sont mises d'office ; un bouton « Pause » se place juste après la dernière session du jour.
  const lastStudy = dayEnd(studyAll, state.selected);
  // Nouvelle session : première case d'étude libre du jour, sinon après le dernier élément.
  const nextTimes = () => {
    const free = freeStudyCase(dayGrid(blocus, state.selected), dayItems);
    if (free) return { start: free.start, end: free.end };
    if (!last) return {};
    return { start: last, end: later(last, 120) || '23:59' };
  };
  const addPause = (label, minutes) => {
    if (!lastStudy) { toast('Place d\'abord une session ce jour-là : la pause se met juste après.', { kind: 'ko' }); return; }
    const end = later(lastStudy, minutes);
    if (!end) { toast('Plus de place ce jour-là.', { kind: 'ko' }); return; }
    if (dayItems.some((b) => b.start < end && b.end > lastStudy)) {
      toast('Il y a déjà quelque chose juste après la dernière session (une pause mise d\'office ?). Glisse la pause voulue dans le calendrier.', { kind: 'ko' });
      return;
    }
    dispatch('studyblocks.add', { blocus: blocus.id, kind: 'pause', label, date: state.selected, start: lastStudy, end }).catch(toastError);
  };
  const openBlock = (b) => () => openBlockEditor(blocus, subjects, data.studies.chapters, b, {}, studyAll);
  page.append(card(mediumDay(state.selected),
    dayExams.map((e) => paint(h('p', { class: 'bl-exam-line' }, icon('exams'), ` Examen · ${subjectLabel(e.subject)}${e.record.start ? ` à ${e.record.start}` : ''}${e.record.title ? ` · ${e.record.title}` : ''}`), e.subject.color)),
    dayItems.length ? h('ul', { class: 'bl-blocks' }, dayItems.map((b) => (b.kind === 'pause' ? pauseRow(b, blocus) : blockRow(b, bySubject.get(b.subject), chapters, openBlock(b)))))
      : hint('Rien de prévu ce jour-là.'),
    h('div', { class: 'actions' },
      button('Ajouter une session d\'étude', () => openBlockEditor(blocus, subjects, data.studies.chapters, null, { date: state.selected, ...nextTimes() }, studyAll), { symbol: 'plus', 'data-action': 'new-block' }),
      button(`Pause (${hoursText(presets.pause)})`, () => addPause('Pause', presets.pause), { kind: 'secondary', 'data-action': 'pause' }),
      button(`Pause de midi (${hoursText(presets.lunch)})`, () => addPause('Pause de midi', presets.lunch), { kind: 'secondary', 'data-action': 'lunch' }),
      button('Cases', () => openGridEditor(blocus), { kind: 'secondary', 'data-action': 'blocus-grid' }),
      button('Durée des pauses', () => openSlotsEditor('blocus'), { kind: 'secondary', 'data-action': 'blocus-slots' }))));
  if (blocus.note) page.append(card('Note', h('p', null, blocus.note)));
}
