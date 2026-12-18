// Calendrier de tout le blocus (0.19.0, demande du 18/12) : un jour par colonne, les cases en lignes.
// Glisser une session ou une pause vers une case (case prise : les deux s'échangent) ; toucher = fenêtre
// de l'élément ; « Déplacer » par touchers en secours ; « Annuler » après chaque déplacement.
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { openModal, closeModal } from '../../ui/modal.js';
import { button, hint, card } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices } from '../agenda/editor.js';
import { group } from '../studies/editors.js';
import { leaves, subjectLabel } from '../studies/model.js';
import { paint, shortDate } from '../studies/ui.js';
import { start as startTimer, current as runningTimer } from '../time/engine.js';
import { hoursText, length } from './model.js';
import {
  daysOf, dayGrid, gridOf, specialOf, specialLabel, layoutDay, exact, timeScale, caseText, topicLabel,
  partOf, isReview, PART_SHORT, PARTS, chapterStatus, chapterCounts, shiftPlan,
} from './grid.js';
import { openBlockEditor, openPauseEditor, openGridEditor, openSpecialEditor, removeWithUndo } from './editors.js';
import { enableDrag } from './drag.js';
import { openPrint } from './print.js';

let stopDrag = null;
export function stopCalendar() {
  if (stopDrag) stopDrag();
  stopDrag = null;
}

const short = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const weekday = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('fr-BE', { weekday: 'short' }).replace('.', '');
const dateNum = (day) => new Date(`${day}T12:00:00`).getDate();
const monthShort = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('fr-BE', { month: 'short' }).replace('.', '');

// Texte d'un chapitre dans une session : « relire · début » etc.
export function goalText(block, id) {
  const bits = [];
  if (isReview(block, id)) bits.push('relire');
  const part = PART_SHORT[partOf(block, id)];
  if (part) bits.push(part);
  return bits.join(' · ');
}

// Déplacement (glisser, « Déplacer », échange) : la session prend les heures de la case ; si la case est prise,
// l'occupant part à la place quittée. Toast « Annuler ».
function placeInto(ctx, id, target) {
  const src = ctx.byId.get(id);
  if (!src) return;
  const to = { date: target.day, start: target.start, end: target.end };
  if (src.date === to.date && src.start === to.start && src.end === to.end) return;
  const from = ctx.cellOf.get(id) || { day: src.date, start: src.start, end: src.end };
  const occupants = (ctx.cellItems.get(`${target.day}#${target.index}`) || []).filter((b) => b.id !== id);
  const moves = [{ id, ...to }];
  if (occupants.length) moves.push({ id: occupants[0].id, date: from.day, start: from.start, end: from.end });
  dispatch('studyblocks.place', { moves }).then(({ before }) => {
    toast(occupants.length ? 'Les deux éléments ont échangé leur place.' : 'Déplacé.', {
      actionLabel: 'Annuler', onAction: () => dispatch('studyblocks.place', { moves: before }).catch(toastError),
    });
  }).catch(toastError);
}

// ----- Fenêtres -----
function shiftModal(ctx, from, preset = {}) {
  let scope = preset.scope || 'subject';
  let step = preset.step || 'case';
  const subject = ctx.bySubject.get(from.subject);
  const code = subject ? (subject.code || subject.name) : 'cette matière';
  const exams = new Map();
  ctx.exams.forEach((e) => { if (!exams.has(e.subject.id)) exams.set(e.subject.id, e.record.date); });
  openModal('Décaler la suite', (close) => {
    const preview = h('div', { class: 'bl-shift', 'aria-live': 'polite' });
    let plan = { moves: [], stuck: [] };
    const go = button('Décaler', async () => {
      if (!plan.moves.length) return;
      go.disabled = true;
      try {
        const { before } = await dispatch('studyblocks.place', { moves: plan.moves.map((m) => ({ id: m.id, ...m.to })) });
        close();
        toast(`${plan.moves.length} session${plan.moves.length > 1 ? 's' : ''} décalée${plan.moves.length > 1 ? 's' : ''}.`, {
          actionLabel: 'Annuler', onAction: () => dispatch('studyblocks.place', { moves: before }).catch(toastError),
        });
      } catch (e) { go.disabled = false; toastError(e); }
    }, { 'data-action': 'shift-go' });
    const show = () => {
      plan = shiftPlan(ctx.blocus, ctx.blocks, from, { scope, step });
      const late = plan.moves.filter((m) => {
        const b = ctx.byId.get(m.id);
        const exam = b && exams.get(b.subject);
        return exam && m.to.date > exam;
      });
      const line = (m) => {
        const b = ctx.byId.get(m.id);
        const s = b && ctx.bySubject.get(b.subject);
        return h('li', null, h('strong', null, s ? (s.code || s.name) : ''), ` ${shortDate(m.from.date)} ${m.from.start} → ${shortDate(m.to.date)} ${m.to.start}`);
      };
      go.disabled = !plan.moves.length;
      go.textContent = plan.moves.length ? `Décaler (${plan.moves.length})` : 'Décaler';
      fill(preview,
        plan.moves.length ? h('p', null, `${plan.moves.length} session${plan.moves.length > 1 ? 's' : ''} recule${plan.moves.length > 1 ? 'nt' : ''} ; les pauses ne bougent pas.`)
          : h('p', null, 'Rien à décaler.'),
        plan.moves.length ? h('ul', { class: 'bl-shift-list' }, plan.moves.slice(0, 8).map(line), plan.moves.length > 8 ? h('li', null, `… et ${plan.moves.length - 8} autres`) : null) : null,
        plan.stuck.length ? h('p', { class: 'notice ko' }, `${plan.stuck.length} session${plan.stuck.length > 1 ? 's n\'ont' : ' n\'a'} plus de place avant la fin du blocus : ${plan.stuck.length > 1 ? 'elles restent' : 'elle reste'} où ${plan.stuck.length > 1 ? 'elles sont' : 'elle est'}.`) : null,
        late.length ? h('p', { class: 'notice ko' }, `Attention : ${late.length} session${late.length > 1 ? 's tomberaient' : ' tomberait'} après l'examen de sa matière.`) : null);
    };
    show();
    return [
      hint(`À partir de la session ${code} du ${shortDate(from.date)} à ${from.start}.`),
      group('Quelles sessions', choices([['subject', `Celles de ${code}`], ['all', 'Toutes']], scope, (v) => { scope = v; show(); }, 'Quelles sessions')),
      group('De combien', choices([['case', 'D\'une case'], ['day', 'D\'un jour']], step, (v) => { step = v; show(); }, 'De combien')),
      hint(step === 'case' ? 'Chaque session prend la case d\'étude libre suivante.' : 'Chaque session passe à la même case un jour suivant (jours de repos sautés).'),
      preview,
      h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' }), go),
    ];
  });
}

function blockSheet(ctx, block) {
  const subject = ctx.bySubject.get(block.subject);
  const title = `${subject ? (subject.code || subject.name) : 'Session'} · ${shortDate(block.date)} · ${block.start}–${block.end}`;
  openModal(title, (close) => {
    const finished = new Set(block.finished || []);
    const chapterRows = block.chapters.map((id) => ctx.chapters.get(id)).filter(Boolean).map((c) => {
      const el = h('button', {
        type: 'button', class: finished.has(c.id) ? 'step on bl-sheet-ch' : 'step bl-sheet-ch', 'aria-pressed': String(finished.has(c.id)), 'data-chapter': c.id,
        onClick: () => {
          const on = !finished.has(c.id);
          dispatch('studyblocks.toggleFinished', { id: block.id, chapter: c.id }).then(() => {
            if (on) finished.add(c.id); else finished.delete(c.id);
            el.setAttribute('aria-pressed', String(on));
            el.classList.toggle('on', on);
          }).catch(toastError);
        },
      }, icon('check'), h('span', null, c.title), goalText(block, c.id) ? h('small', null, ` · ${goalText(block, c.id)}`) : null);
      return el;
    });
    let done = block.done === true;
    const doneBtn = h('button', {
      type: 'button', class: done ? 'step on' : 'step', 'aria-pressed': String(done), 'data-action': 'sheet-done',
      onClick: () => dispatch('studyblocks.setDone', { id: block.id, done: !done }).then(() => {
        done = !done;
        doneBtn.setAttribute('aria-pressed', String(done));
        doneBtn.classList.toggle('on', done);
      }).catch(toastError),
    }, icon('check'), 'Session faite');
    return [
      subject ? paint(h('p', { class: 'bl-sheet-subject' }, subjectLabel(subject), block.topic ? ` · ${topicLabel(block.topic)}` : ''), subject.color) : null,
      chapterRows.length ? group('Chapitres (toucher = fait)', h('div', { class: 'bl-sheet-chapters' }, chapterRows)) : hint(block.topic ? topicLabel(block.topic) : 'Aucun chapitre choisi : « Modifier » pour en ajouter.'),
      block.note ? h('p', null, block.note) : null,
      h('div', { class: 'actions' }, doneBtn,
        runningTimer() ? null : button('Démarrer le chrono', () => {
          close();
          startTimer({ kind: 'chrono', subject: block.subject, block: block.id }).then(() => toast('Chrono lancé : il tourne en haut de l\'écran.')).catch(toastError);
        }, { kind: 'secondary', 'data-action': 'sheet-start' })),
      h('div', { class: 'actions' },
        button('Modifier', () => { close(); openBlockEditor(ctx.blocus, ctx.subjects, ctx.allChapters, block, {}, ctx.studyBlocks); }, { kind: 'secondary', 'data-action': 'sheet-edit' }),
        button('Déplacer', () => { close(); ctx.setMoving(block.id); }, { kind: 'secondary', 'data-action': 'sheet-move' }),
        button('Décaler la suite', () => { close(); shiftModal(ctx, block); }, { kind: 'secondary', 'data-action': 'sheet-shift' }),
        button('Supprimer', () => { close(); removeWithUndo('studyblocks', block, 'La session d\'étude'); }, { kind: 'danger', 'data-action': 'sheet-remove' })),
      h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })),
    ];
  });
}

function pauseSheet(ctx, pause) {
  openModal(`${pause.label || 'Pause'} · ${shortDate(pause.date)} · ${pause.start}–${pause.end}`, (close) => [
    h('div', { class: 'actions' },
      button('Modifier', () => { close(); openPauseEditor(ctx.blocus, pause); }, { kind: 'secondary', 'data-action': 'sheet-edit' }),
      button('Déplacer', () => { close(); ctx.setMoving(pause.id); }, { kind: 'secondary', 'data-action': 'sheet-move' }),
      button('Supprimer', () => { close(); removeWithUndo('studyblocks', pause, 'La pause'); }, { kind: 'danger', 'data-action': 'sheet-remove' })),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })),
  ]);
}

function emptySheet(ctx, day, c) {
  openModal(`${shortDate(day)} · ${caseText(c)}`, (close) => [
    h('div', { class: 'actions' },
      button('Session d\'étude', () => { close(); openBlockEditor(ctx.blocus, ctx.subjects, ctx.allChapters, null, { date: day, start: c.start, end: c.end }, ctx.studyBlocks); }, { symbol: 'plus', 'data-action': 'empty-study' }),
      button(c.kind === 'pause' && c.label ? c.label : 'Pause', () => {
        close();
        dispatch('studyblocks.add', { blocus: ctx.blocus.id, kind: 'pause', label: c.kind === 'pause' && c.label ? c.label : 'Pause', date: day, start: c.start, end: c.end }).catch(toastError);
      }, { kind: 'secondary', 'data-action': 'empty-pause' })),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })),
  ]);
}

function dayMenu(ctx, day) {
  const first = ctx.studyBlocks.filter((b) => b.date === day).sort((a, b) => a.start.localeCompare(b.start))[0];
  const exams = ctx.exams.filter((e) => e.record.date === day).map((e) => ({ start: e.record.start }));
  const special = specialOf(ctx.blocus, day);
  openModal(`${shortDate(day)}${special ? ` · ${specialLabel(special)}` : ''}`, (close) => [
    h('div', { class: 'actions' },
      button('Voir la journée', () => { close(); ctx.openDay(day); }, { kind: 'secondary', 'data-action': 'day-open' }),
      button('Jour spécial…', () => { close(); openSpecialEditor(ctx.blocus, day, exams, shortDate(day)); }, { kind: 'secondary', 'data-action': 'day-special' }),
      first ? button('Décaler d\'un jour à partir d\'ici', () => { close(); shiftModal(ctx, first, { scope: 'all', step: 'day' }); }, { kind: 'secondary', 'data-action': 'day-shift' }) : null,
      button('Remettre les pauses', () => {
        close();
        dispatch('blocus.fillPauses', { id: ctx.blocus.id, days: [day] }).then(({ added }) => toast(added.length ? `${added.length} pause${added.length > 1 ? 's' : ''} ajoutée${added.length > 1 ? 's' : ''}.` : 'Les cases de pause sont déjà occupées.')).catch(toastError);
      }, { kind: 'secondary', 'data-action': 'day-pauses' })),
    h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })),
  ]);
}

// ----- Grille -----
function itemEl(ctx, b, c) {
  const pause = b.kind === 'pause';
  const subject = pause ? null : ctx.bySubject.get(b.subject);
  const compact = ctx.state.compact;
  const lines = [];
  if (!pause && !compact) {
    if (b.topic) lines.push(h('small', { class: 'bc-topic' }, topicLabel(b.topic)));
    b.chapters.map((id) => ctx.chapters.get(id)).filter(Boolean).slice(0, 3).forEach((ch) => {
      const goal = goalText(b, ch.id);
      lines.push(h('small', { class: (b.finished || []).includes(ch.id) ? 'bc-ch bc-ch-ok' : 'bc-ch' }, short(ch.title, 26), goal ? ` (${goal})` : ''));
    });
    if (b.chapters.length > 3) lines.push(h('small', { class: 'bc-ch' }, `+ ${b.chapters.length - 3}`));
  }
  const name = pause ? (compact ? '' : (b.label || 'Pause')) : (subject ? (subject.code || subject.name) : '?');
  const el = h('button', {
    type: 'button',
    class: ['bc-item', pause ? 'bc-pause-item' : 'bc-study-item', b.done ? 'bc-done' : '', ctx.state.moving === b.id ? 'bc-moving' : ''].filter(Boolean).join(' '),
    'data-drag': b.id,
    'data-block': b.id,
    'aria-label': pause ? `${b.label || 'Pause'} ${b.start}–${b.end}` : `${subject ? subjectLabel(subject) : 'Session'} ${b.start}–${b.end}${b.done ? ', faite' : ''}`,
    onClick: (event) => {
      event.stopPropagation();
      if (ctx.state.moving) { ctx.moveTo(c, b); return; }
      if (pause) pauseSheet(ctx, b); else blockSheet(ctx, b);
    },
  },
  h('strong', null, h('span', { class: 'bc-name' }, name), b.done ? icon('check') : null),
  c && !exact(c.case, b) && !compact ? h('small', { class: 'bc-time' }, `${b.start}–${b.end}`) : null,
  lines);
  if (subject) paint(el, subject.color);
  return el;
}

function dayColumn(ctx, day, scale) {
  const grid = dayGrid(ctx.blocus, day);
  const items = ctx.blocks.filter((b) => b.date === day);
  const { cells, loose } = layoutDay(grid, items);
  const special = specialOf(ctx.blocus, day);
  const exams = ctx.exams.filter((e) => e.record.date === day);
  const head = h('button', {
    type: 'button', class: 'bc-head', 'data-day-head': day,
    'aria-label': `${shortDate(day)}${special ? `, ${specialLabel(special)}` : ''}${exams.length ? `, ${exams.length} examen${exams.length > 1 ? 's' : ''}` : ''} : options du jour`,
    onClick: () => dayMenu(ctx, day),
  },
  h('small', null, weekday(day)),
  h('strong', null, String(dateNum(day)), ctx.state.compact ? null : h('span', null, ` ${monthShort(day)}`)),
  special && !ctx.state.compact ? h('span', { class: 'bc-special' }, specialLabel(special)) : null,
  exams.length ? h('span', { class: 'bc-exams' }, exams.map((e) => paint(h('i', { class: 'bc-exam', title: subjectLabel(e.subject) }, ctx.state.compact ? '' : `${e.subject.code || short(e.subject.name, 6)}${e.record.start ? ` ${e.record.start}` : ''}`), e.subject.color))) : null);
  const body = h('div', { class: 'bc-body' });
  body.style.height = `${scale.bottom - scale.top}px`;
  cells.forEach((cell) => {
    const top = scale.at(cell.case.start) - scale.top;
    const height = Math.max(18, scale.at(cell.case.end) - scale.at(cell.case.start));
    const el = h('div', {
      class: ['bc-cell', cell.case.kind === 'pause' ? 'bc-cell-pause' : 'bc-cell-study', cell.items.length ? '' : 'bc-free'].filter(Boolean).join(' '),
      'data-cell': '1', 'data-day': day, 'data-case': String(cell.index), 'data-start': cell.case.start, 'data-end': cell.case.end,
    },
    cell.items.length ? cell.items.map((b) => itemEl(ctx, b, cell)) : h('button', {
      type: 'button', class: 'bc-add', 'aria-label': `${shortDate(day)} ${caseText(cell.case)} : case libre`,
      onClick: () => { if (ctx.state.moving) ctx.moveTo(cell); else emptySheet(ctx, day, cell.case); },
    }, ctx.state.compact || cell.case.kind === 'pause' ? '' : '+'));
    el.style.top = `${top}px`;
    el.style.height = `${height}px`;
    if (cell.items.length > 1) el.classList.add('bc-many');
    body.append(el);
  });
  const col = h('div', { class: ['bc-day', day === ctx.today ? 'bc-today' : '', day < ctx.today ? 'bc-past' : '', special && special.kind === 'rest' ? 'bc-rest' : ''].filter(Boolean).join(' '), 'data-day': day }, head, body);
  if (special && !grid.length) body.append(h('p', { class: 'bc-rest-label' }, specialLabel(special)));
  if (loose.length) col.append(h('div', { class: 'bc-loose', 'aria-label': 'Hors des cases' }, loose.map((b) => itemEl(ctx, b, null))));
  return { col, cells };
}

// ----- Chapitres par matière (demande du 18/12 : faits, restants ; étudié puis relu) -----
function chaptersCard(ctx) {
  const status = chapterStatus(ctx.studyBlocks);
  const ids = new Set(ctx.studyBlocks.map((b) => b.subject).concat(ctx.exams.map((e) => e.subject.id)));
  const list = ctx.subjects.concat(ctx.allSubjects.filter((s) => ids.has(s.id) && !ctx.subjects.includes(s))).filter((s) => ids.has(s.id));
  if (!list.length) return card('Chapitres par matière', hint('Place une session d\'étude avec des chapitres : le compte des chapitres étudiés et relus apparaîtra ici.'));
  const rows = list.map((s) => {
    const leafs = leaves(ctx.allChapters.filter((c) => c.subject === s.id)).sort((a, b) => (a.order || 0) - (b.order || 0));
    const n = chapterCounts(leafs, status);
    const open = ctx.state.open.has(s.id);
    const exam = ctx.exams.find((e) => e.subject.id === s.id && e.record.date >= ctx.today) || ctx.exams.find((e) => e.subject.id === s.id);
    const el = h('div', { class: 'bl-chap', 'data-subject': s.id },
      h('div', { class: 'bl-chap-top' },
        h('strong', null, subjectLabel(s)),
        exam ? h('small', null, `Examen ${shortDate(exam.record.date)}`) : null),
      n.total ? h('p', { class: 'bl-chap-counts', 'data-counts': `${n.studied}/${n.reread}/${n.total}` },
        h('span', null, h('b', null, `${n.studied}/${n.total}`), ' étudiés'),
        h('span', null, h('b', null, `${n.reread}/${n.total}`), ' relus'),
        n.started ? h('span', null, h('b', null, String(n.started)), ` commencé${n.started > 1 ? 's' : ''}`) : null,
        h('span', null, `reste ${n.toStudy} à étudier, ${n.toReread} à relire`)) : null,
      leafs.length ? button(open ? 'Masquer les chapitres' : 'Voir les chapitres', () => {
        if (open) ctx.state.open.delete(s.id); else ctx.state.open.add(s.id);
        ctx.repaint();
      }, { kind: 'secondary', 'data-action': 'chapters-toggle' }) : hint('Aucun chapitre : Études > la matière > « Table des matières rapide ».'),
      open ? h('ul', { class: 'bl-chap-list' }, leafs.map((c) => {
        const st = status.get(c.id) || { studied: false, reread: false, started: false, planned: [] };
        const next = st.planned.find((x) => x.date >= ctx.today) || st.planned[0];
        const mark = st.reread ? 'Relu' : st.studied ? 'Étudié' : st.started ? 'Commencé' : 'À étudier';
        return h('li', { class: st.reread ? 'bl-ch-reread' : st.studied ? 'bl-ch-studied' : st.started ? 'bl-ch-started' : 'bl-ch-todo', 'data-chapter': c.id },
          h('span', { class: 'bl-ch-mark' }, mark),
          h('span', { class: 'bl-ch-title' }, c.title),
          h('small', null, next ? `${next.review ? 'relecture' : 'prévu'} ${shortDate(next.date)}`
            : st.reread ? '' : st.studied ? 'relecture pas placée' : st.started ? 'suite pas placée' : 'pas placé'));
      })) : null);
    return paint(el, s.color);
  });
  return card('Chapitres par matière', h('div', { class: 'bl-chaps' }, rows),
    hint('Étudié : coché « fait » dans une session « étudier » (en entier ou la fin). Relu : coché dans une session « relire ».'));
}

export function renderCalendar(page, ctx) {
  stopCalendar();
  const { state, blocus } = ctx;
  const days = daysOf(blocus);
  const scale = timeScale(gridOf(blocus), state.compact ? { study: 44, pause: 20 } : {});
  // Échelle commune : un jour spécial plus tôt ou plus tard que les cases agrandit la grille.
  const specials = (blocus.special || []).flatMap((s) => s.grid);
  if (specials.length) {
    const minTop = Math.min(scale.top, ...specials.map((c) => scale.at(c.start)));
    const maxBottom = Math.max(scale.bottom, ...specials.map((c) => scale.at(c.end)));
    scale.top = minTop;
    scale.bottom = maxBottom;
  }
  ctx.byId = new Map(ctx.blocks.map((b) => [b.id, b]));
  ctx.cellOf = new Map();
  ctx.cellItems = new Map();
  ctx.setMoving = (id) => { state.moving = id; ctx.repaint(); };
  ctx.moveTo = (cell, other) => {
    const id = state.moving;
    state.moving = '';
    ctx.repaint();
    if (!id || (other && other.id === id)) return;
    if (!cell) { toast('Cet élément est hors des cases : choisis une case.', { kind: 'ko' }); return; }
    placeInto(ctx, id, { day: cell.day, index: cell.index, start: cell.case.start, end: cell.case.end });
  };

  const columns = days.map((d) => {
    const { col, cells } = dayColumn(ctx, d, scale);
    cells.forEach((cell) => {
      cell.day = d;
      ctx.cellItems.set(`${d}#${cell.index}`, cell.items);
      cell.items.forEach((b) => ctx.cellOf.set(b.id, { day: d, index: cell.index, start: cell.case.start, end: cell.case.end }));
    });
    return col;
  });
  // Repères des heures (colonne collée à gauche).
  const times = h('div', { class: 'bc-times', 'aria-hidden': 'true' }, h('div', { class: 'bc-times-head' }));
  const ticks = h('div', { class: 'bc-times-body' });
  ticks.style.height = `${scale.bottom - scale.top}px`;
  gridOf(blocus).forEach((c) => {
    const tick = h('span', { class: c.kind === 'pause' ? 'bc-tick bc-tick-pause' : 'bc-tick' }, c.start.replace(/^0/, ''));
    tick.style.top = `${scale.at(c.start) - scale.top}px`;
    ticks.append(tick);
  });
  times.append(ticks);
  const gridEl = h('div', { class: state.compact ? 'bc-grid bc-compact' : 'bc-grid' }, times, columns);
  const scroller = h('div', { class: 'bc-scroll', role: 'region', 'aria-label': 'Calendrier du blocus' }, gridEl);
  scroller.addEventListener('scroll', () => { state.scrollLeft = scroller.scrollLeft; }, { passive: true });

  const view = h('button', {
    type: 'button', class: state.compact ? 'step on' : 'step', 'aria-pressed': String(Boolean(state.compact)), 'data-action': 'cal-compact',
    onClick: () => { state.compact = !state.compact; state.scrollLeft = null; ctx.repaint(); },
  }, 'Tout le blocus');
  const moving = state.moving ? ctx.byId.get(state.moving) : null;
  const subjectOf = (b) => (b && b.kind !== 'pause' ? ctx.bySubject.get(b.subject) : null);
  page.append(card(null,
    h('div', { class: 'bc-tools' },
      view,
      button('Cases', () => openGridEditor(blocus), { kind: 'secondary', 'data-action': 'blocus-grid' }),
      button('PDF du planning', () => openPrint(ctx), { kind: 'secondary', symbol: 'share', 'data-action': 'blocus-pdf' })),
    moving ? h('div', { class: 'notice bc-move-bar', role: 'status' },
      h('span', null, `Touche la case où mettre ${moving.kind === 'pause' ? 'la pause' : `la session ${subjectOf(moving) ? (subjectOf(moving).code || subjectOf(moving).name) : ''}`} (${shortDate(moving.date)} ${moving.start}).`),
      button('Annuler', () => ctx.setMoving(''), { kind: 'secondary', 'data-action': 'move-cancel' }))
      : hint('Pose le doigt sur une session ou une pause, puis glisse-la vers une case (case prise : les deux s\'échangent). Touche-la pour la modifier, touche un jour pour ses options.'),
    scroller));
  page.append(chaptersCard(ctx));

  stopDrag = enableDrag(scroller, {
    onStart: () => { closeModal(); },
    onDrop: (id, cellEl) => {
      if (state.moving) state.moving = '';
      placeInto(ctx, id, { day: cellEl.getAttribute('data-day'), index: Number(cellEl.getAttribute('data-case')), start: cellEl.getAttribute('data-start'), end: cellEl.getAttribute('data-end') });
    },
  });
  // Défilement conservé d'un affichage à l'autre ; au départ : aujourd'hui (ou le début).
  requestAnimationFrame(() => {
    if (!scroller.isConnected) return;
    if (Number.isFinite(state.scrollLeft)) { scroller.scrollLeft = state.scrollLeft; return; }
    const target = scroller.querySelector('.bc-today') || null;
    const times = scroller.querySelector('.bc-times');
    if (target) {
      const gap = target.getBoundingClientRect().left - scroller.getBoundingClientRect().left - (times ? times.offsetWidth : 0);
      scroller.scrollLeft = Math.max(0, scroller.scrollLeft + gap);
    }
  });
}

export { PARTS };
