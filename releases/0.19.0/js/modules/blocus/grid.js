// Calendrier du blocus (0.19.0) : cases horaires, jours spéciaux, place de chaque élément,
// parts de chapitre, chapitres étudiés et relus, « Décaler la suite », pauses mises d'office.
// Calcul pur, aucune écriture, aucun accès à la page (essayable hors du navigateur).

const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MAX_CASES = 12;
export const minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const box = (start, end, kind = 'study', label = '') => ({ start, end, kind, label });

// Cases de départ demandées le 18/12 (le « etc. » : souper puis soirée, comme les anciens créneaux).
export const DEFAULT_GRID = [
  box('08:30', '10:30'), box('10:30', '11:00', 'pause', 'Pause'), box('11:00', '13:00'),
  box('13:00', '14:30', 'pause', 'Pause de midi'), box('14:30', '16:30'), box('16:30', '17:00', 'pause', 'Pause'),
  box('17:00', '19:00'), box('19:00', '20:00', 'pause', 'Souper'), box('20:00', '22:00', 'study', 'Soirée'),
];
export const CASE_KINDS = [['study', 'Étude'], ['pause', 'Pause']];

// Contrôle d'une liste de cases ; empty : liste vide permise (jour de repos).
export function cleanGrid(list, { empty = false, name = 'Case' } = {}) {
  if (!Array.isArray(list)) throw new Error('Cases non reconnues.');
  if (list.length > MAX_CASES) throw new Error(`${MAX_CASES} cases au plus.`);
  const out = list.map((c, i) => {
    if (!c || !HOUR.test(c.start) || !HOUR.test(c.end)) throw new Error(`${name} ${i + 1} : heures non reconnues.`);
    if (c.end <= c.start) throw new Error(`${name} ${i + 1} : la fin est avant le début.`);
    return { start: c.start, end: c.end, kind: c.kind === 'pause' ? 'pause' : 'study', label: String(c.label || '').trim().slice(0, 20) };
  }).sort((a, b) => a.start.localeCompare(b.start));
  for (let i = 1; i < out.length; i += 1) {
    if (out[i].start < out[i - 1].end) throw new Error(`Les cases ${out[i - 1].start}–${out[i - 1].end} et ${out[i].start}–${out[i].end} se chevauchent.`);
  }
  if (!out.length && !empty) throw new Error('Garde au moins une case.');
  return out;
}
export const caseText = (c) => `${c.start.replace(/^0/, '')}–${c.end.replace(/^0/, '')}`;

// ----- Jours spéciaux -----
export const SPECIAL_KINDS = [
  ['rest', 'Repos'], ['morning', 'Matin seulement'], ['afternoon', 'Après-midi seulement'], ['exam', 'Jour d\'examen'], ['custom', 'Autre horaire'],
];
export const specialLabel = (s) => (s.label || (SPECIAL_KINDS.find(([k]) => k === s.kind) || SPECIAL_KINDS[4])[1]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function cleanSpecial(list, from = '', to = '9999-12-31') {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  list.forEach((s) => {
    if (!s || !DAY.test(s.date) || s.date < from || s.date > to || seen.has(s.date)) return;
    seen.add(s.date);
    out.push({
      date: s.date,
      kind: SPECIAL_KINDS.some(([k]) => k === s.kind) ? s.kind : 'custom',
      label: String(s.label || '').trim().slice(0, 30),
      grid: cleanGrid(s.grid || [], { empty: true }),
    });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 120);
}
export const gridOf = (blocus) => (Array.isArray(blocus.grid) && blocus.grid.length ? blocus.grid : DEFAULT_GRID);
export const specialOf = (blocus, day) => (blocus.special || []).find((s) => s.date === day) || null;
export function dayGrid(blocus, day) {
  const s = specialOf(blocus, day);
  return s ? s.grid : gridOf(blocus);
}
const overlap = (a1, a2, b1, b2) => Math.max(0, Math.min(minutesOf(a2), minutesOf(b2)) - Math.max(minutesOf(a1), minutesOf(b1)));
// Cases proposées pour un jour spécial (modifiables ensuite). exams : [{ start }] du jour.
export function presetFor(kind, grid, exams = []) {
  const copy = grid.map((c) => ({ ...c }));
  if (kind === 'rest') return [];
  if (kind === 'morning') return copy.filter((c) => c.end <= '13:00');
  if (kind === 'afternoon') return copy.filter((c) => c.start >= '13:00');
  if (kind === 'exam') {
    const busy = exams.filter((e) => HOUR.test(e.start || '')).map((e) => [e.start, hhmm(Math.min(23 * 60 + 59, minutesOf(e.start) + 180))]);
    return copy.filter((c) => !busy.some(([s, e]) => overlap(c.start, c.end, s, e) > 0));
  }
  return copy;
}

// ----- Place de chaque élément dans les cases d'un jour -----
// Même début et même fin, sinon la case qu'il recouvre le plus ; sinon « hors case ».
export function caseIndexOf(grid, item) {
  let best = -1;
  let most = 0;
  grid.forEach((c, i) => {
    if (best >= 0 && grid[best].start === item.start && grid[best].end === item.end) return;
    if (c.start === item.start && c.end === item.end) { best = i; most = Infinity; return; }
    const o = overlap(c.start, c.end, item.start, item.end);
    if (o > most) { most = o; best = i; }
  });
  return best;
}
export function layoutDay(grid, items) {
  const cells = grid.map((c, index) => ({ case: c, index, items: [] }));
  const loose = [];
  items.slice().sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end)).forEach((item) => {
    const i = caseIndexOf(grid, item);
    if (i < 0) loose.push(item);
    else cells[i].items.push(item);
  });
  return { cells, loose };
}
export const exact = (c, item) => c.start === item.start && c.end === item.end;

// Hauteur des lignes : les cases du blocus définissent l'échelle ; un jour spécial s'y aligne par l'heure.
export function timeScale(grid, { study = 72, pause = 36, perMinute = 0.4 } = {}) {
  const knots = [];
  let y = 0;
  const add = (t, h) => { knots.push([minutesOf(t), y]); y += h; };
  const list = grid.length ? grid : DEFAULT_GRID;
  const first = minutesOf(list[0].start);
  if (first > 0) {
    knots.push([0, 0]);
    y = Math.round(Math.min(first * perMinute, 24));
  }
  list.forEach((c, i) => {
    const len = minutesOf(c.end) - minutesOf(c.start);
    const h = c.kind === 'pause' ? Math.max(pause, Math.min(56, Math.round(len * 0.45))) : Math.max(study * 0.75, Math.min(study * 1.25, Math.round(study * (len / 120))));
    add(c.start, h);
    const next = list[i + 1];
    const end = minutesOf(c.end);
    if (next && minutesOf(next.start) > end) {
      knots.push([end, y]);
      y += Math.max(8, Math.min(40, Math.round((minutesOf(next.start) - end) * perMinute)));
    }
  });
  const last = minutesOf(list[list.length - 1].end);
  knots.push([last, y]);
  if (last < 24 * 60) knots.push([24 * 60, y + Math.round(Math.min((24 * 60 - last) * perMinute, 24))]);
  const total = knots[knots.length - 1][1];
  const at = (t) => {
    const m = typeof t === 'number' ? t : minutesOf(t);
    for (let i = 1; i < knots.length; i += 1) {
      const [m1, y1] = knots[i];
      const [m0, y0] = knots[i - 1];
      if (m <= m1) return Math.round(y0 + ((m - m0) / Math.max(1, m1 - m0)) * (y1 - y0));
    }
    return total;
  };
  // Haut de la grille : début de la première case (rien avant n'est montré, sauf un jour spécial plus tôt).
  return { at, total, top: at(list[0].start), bottom: at(list[list.length - 1].end) };
}

// ----- Sessions : type, parts de chapitre, étudier ou relire -----
export const TOPICS = [['', 'Chapitres'], ['revision', 'Révision générale'], ['exercises', 'Exercices'], ['mock', 'Examen blanc'], ['catchup', 'Rattrapage']];
export const topicLabel = (id) => (TOPICS.find(([k]) => k === id) || TOPICS[0])[1];
export const PARTS = [['all', 'En entier'], ['start', 'Le début'], ['half', 'Jusqu\'à la moitié'], ['end', 'La fin']];
export const PART_SHORT = { all: '', start: 'début', half: 'moitié', end: 'fin' };
export const partOf = (block, chapter) => ((block.parts || {})[chapter] || 'all');
export const isReview = (block, chapter) => (block.review || []).includes(chapter);
export function cleanParts(parts, chapters) {
  const out = {};
  if (parts && typeof parts === 'object') {
    chapters.forEach((c) => { if (PART_SHORT[parts[c]] !== undefined && parts[c] !== 'all') out[c] = parts[c]; });
  }
  return out;
}

// État de chaque chapitre dans un blocus (sessions d'étude du blocus seulement).
// étudié : coché dans une session « étudier » en entier ou jusqu'à la fin ; commencé : coché pour le début ou la moitié ;
// relu : coché dans une session « relire » ; prévu : visé dans une session où il n'est pas coché.
export function chapterStatus(blocks) {
  const out = new Map();
  const get = (id) => {
    if (!out.has(id)) out.set(id, { studied: false, started: false, reread: false, planned: [] });
    return out.get(id);
  };
  blocks.filter((b) => b.kind !== 'pause').forEach((b) => (b.chapters || []).forEach((id) => {
    const s = get(id);
    const ticked = (b.finished || []).includes(id);
    if (!ticked) { s.planned.push({ date: b.date, start: b.start, review: isReview(b, id), part: partOf(b, id) }); return; }
    if (isReview(b, id)) s.reread = true;
    else if (['all', 'end'].includes(partOf(b, id))) s.studied = true;
    else s.started = true;
  }));
  out.forEach((s) => s.planned.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)));
  return out;
}
export function chapterCounts(leafs, status) {
  const of = (c) => status.get(c.id) || { studied: false, started: false, reread: false, planned: [] };
  const studied = leafs.filter((c) => of(c).studied).length;
  const reread = leafs.filter((c) => of(c).reread).length;
  const started = leafs.filter((c) => !of(c).studied && of(c).started).length;
  return { total: leafs.length, studied, reread, started, toStudy: leafs.length - studied, toReread: leafs.length - reread };
}

// ----- Jours -----
const toUTC = (day) => Date.parse(`${day}T00:00:00Z`);
export const nextDay = (day, n = 1) => new Date(toUTC(day) + n * 86400000).toISOString().slice(0, 10);
export function daysOf(blocus) {
  const out = [];
  for (let d = blocus.from; d <= blocus.to && out.length < 400; d = nextDay(d)) out.push(d);
  return out;
}

// ----- « Décaler la suite » -----
// À partir d'une session : ses suivantes (même matière ou tout le blocus) reculent d'une case d'étude ou d'un jour.
// Les pauses ne bougent jamais. Traitement de la dernière à la première : chacune prend la première place libre
// après la sienne (pour « d'un jour » : la même case un jour suivant). Rien n'est écrasé ; une session sans place reste.
export function shiftPlan(blocus, blocks, from, { scope = 'subject', step = 'case' } = {}) {
  const mine = blocks.filter((b) => b.blocus === blocus.id);
  const days = daysOf(blocus);
  const grids = new Map(days.map((d) => [d, dayGrid(blocus, d)]));
  const occupied = new Map();
  const key = (day, i) => `${day}#${i}`;
  const where = new Map();
  days.forEach((d) => {
    const { cells } = layoutDay(grids.get(d), mine.filter((b) => b.date === d));
    cells.forEach((cell) => cell.items.forEach((item) => {
      where.set(item.id, { day: d, index: cell.index });
      occupied.set(key(d, cell.index), (occupied.get(key(d, cell.index)) || 0) + 1);
    }));
  });
  const order = (b) => `${b.date} ${b.start}`;
  const moving = mine.filter((b) => b.kind !== 'pause' && order(b) >= order(from) && (scope === 'all' || b.subject === from.subject))
    .sort((a, b) => order(b).localeCompare(order(a)) || b.end.localeCompare(a.end));
  const moves = [];
  const stuck = [];
  moving.forEach((b) => {
    const at = where.get(b.id);
    if (!at) { stuck.push(b.id); return; }
    const here = grids.get(at.day)[at.index];
    let target = null;
    for (const d of days) {
      if (d < at.day) continue;
      const grid = grids.get(d);
      if (step === 'day') {
        if (d === at.day) continue;
        const i = grid.findIndex((c) => c.start === here.start && c.end === here.end);
        if (i >= 0 && !occupied.get(key(d, i))) { target = { day: d, index: i }; break; }
      } else {
        const i = grid.findIndex((c, j) => c.kind === 'study' && (d > at.day || c.start > here.start) && !occupied.get(key(d, j)));
        if (i >= 0) { target = { day: d, index: i }; break; }
      }
    }
    if (!target) { stuck.push(b.id); return; }
    const c = grids.get(target.day)[target.index];
    occupied.set(key(at.day, at.index), (occupied.get(key(at.day, at.index)) || 1) - 1);
    occupied.set(key(target.day, target.index), 1);
    moves.push({ id: b.id, from: { date: b.date, start: b.start, end: b.end }, to: { date: target.day, start: c.start, end: c.end } });
  });
  return { moves: moves.reverse(), stuck };
}

// ----- Pauses mises d'office -----
// Pour chaque jour demandé : une pause dans chaque case de pause où rien n'est placé.
export function pausesToAdd(blocus, blocks, days) {
  const mine = blocks.filter((b) => b.blocus === blocus.id);
  const out = [];
  days.forEach((d) => {
    const items = mine.filter((b) => b.date === d);
    dayGrid(blocus, d).forEach((c) => {
      if (c.kind !== 'pause') return;
      if (items.some((b) => overlap(b.start, b.end, c.start, c.end) > 0)) return;
      out.push({ blocus: blocus.id, kind: 'pause', label: c.label || 'Pause', date: d, start: c.start, end: c.end });
    });
  });
  return out;
}

// Nouvelles cases : les éléments placés exactement dans une case modifiée suivent ses nouvelles heures ;
// les pauses d'une case de pause retirée sont retirées. Seuls les jours sans horaire spécial changent.
// changes : [{ from: {start,end}, to: {start,end} }] ; removed : [{ start, end, kind }].
export function regridPlan(blocus, blocks, { changes = [], removed = [] } = {}) {
  const special = new Set((blocus.special || []).map((s) => s.date));
  const mine = blocks.filter((b) => b.blocus === blocus.id && !special.has(b.date));
  const moves = [];
  const drop = [];
  mine.forEach((b) => {
    const change = changes.find((c) => c.from.start === b.start && c.from.end === b.end);
    if (change && (change.to.start !== b.start || change.to.end !== b.end)) {
      moves.push({ id: b.id, from: { date: b.date, start: b.start, end: b.end }, to: { date: b.date, start: change.to.start, end: change.to.end } });
      return;
    }
    if (b.kind === 'pause' && removed.some((r) => r.kind === 'pause' && r.start === b.start && r.end === b.end)) drop.push(b.id);
  });
  return { moves, drop };
}

// Jour spécial : les pauses qui ne tombent dans aucune case de pause du nouvel horaire sont retirées.
export function respecialPlan(grid, items) {
  return items.filter((b) => b.kind === 'pause' && !grid.some((c) => c.kind === 'pause' && overlap(c.start, c.end, b.start, b.end) > 0)).map((b) => b.id);
}

// Première case d'étude libre d'un jour (pour une nouvelle session).
export function freeStudyCase(grid, items) {
  const { cells } = layoutDay(grid, items);
  const cell = cells.find((x) => x.case.kind === 'study' && !x.items.length);
  return cell ? cell.case : null;
}
