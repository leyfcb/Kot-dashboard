// Dessin d'un écran du tableau de veille (mode « Tableau de veille » et éditeur).
// Les éléments reprennent les blocs de l'accueil (détail compact / normal / détaillé = taille S / M / L) ;
// quelques éléments propres à la veille : heure (3 styles), date, cours en cours et suivant, échéances,
// compte à rebours, texte libre, pictogramme. Une seule mise à jour par minute ; les données arrivent par le bus.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { everyMinute } from '../../core/clock.js';
import { dayKey, longDate, timeText } from '../../core/dates.js';
import { widgetById } from '../../core/widgets.js';
import { all, isLive } from '../../data/repo.js';
import { photoUrl } from '../../data/media.js';
import { glyph } from '../../ui/glyph.js';
import { fontFamily } from '../../ui/fonts.js';
import { textOn } from '../../core/theme.js';
import { COLS, ROWS, kindInfo } from './model.js';

const NS = 'http://www.w3.org/2000/svg';
const call = (stop) => { try { stop(); } catch (e) { console.error(e); } };
const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 86400000);
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMinutes = (date) => date.getHours() * 60 + date.getMinutes();

// Occurrences du jour : événements, calendriers importés, éléments des études et rendez-vous (comme l'agenda).
export async function todayItems(now = new Date()) {
  const [{ occurrences }, { importedEvents }, { studyEvents }] = await Promise.all([
    import('../agenda/model.js'), import('../agenda/imported.js'), import('../studies/agenda.js')]);
  const events = (await all('events')).filter(isLive).concat(await importedEvents(), await studyEvents());
  const day = dayKey(now);
  return occurrences(events, day, day);
}

// Jour de cours : un cours importé, une séance d'étude ou un événement « Cours » aujourd'hui.
export async function isClassDay(now = new Date()) {
  const { isImported } = await import('../agenda/imported.js');
  return (await todayItems(now)).some((o) => o.category === 'course' || isImported(o.event) || (o.event.studies && o.event.studies.kind === 'session'));
}

function analog(svgHost) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'vb-analog');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    svg.append(el);
    return el;
  };
  add('circle', { cx: '50', cy: '50', r: '46', class: 'vb-face' });
  for (let i = 0; i < 12; i += 1) add('line', { x1: '50', y1: '8', x2: '50', y2: i % 3 ? '13' : '17', class: 'vb-tick', transform: `rotate(${i * 30} 50 50)` });
  const hour = add('line', { x1: '50', y1: '50', x2: '50', y2: '27', class: 'vb-hand vb-hour' });
  const minute = add('line', { x1: '50', y1: '50', x2: '50', y2: '14', class: 'vb-hand vb-minute' });
  add('circle', { cx: '50', cy: '50', r: '3', class: 'vb-pin' });
  svgHost.append(svg);
  return (now) => {
    hour.setAttribute('transform', `rotate(${(now.getHours() % 12) * 30 + now.getMinutes() / 2} 50 50)`);
    minute.setAttribute('transform', `rotate(${now.getMinutes() * 6} 50 50)`);
  };
}

const SELF_SIZED = new Set(['clock', 'date']);
const zoom = (item) => Number(item.scale) || 1;

// Éléments propres à la veille. Chacun reçoit (corps, élément, taille d'une case en px) et renvoie sa fonction d'arrêt.
const OWN = {
  clock(body, item, cell) {
    if (item.style === 'analog') {
      const box = h('div', { class: 'vb-analog-box' });
      body.append(box);
      const set = analog(box);
      return everyMinute(set);
    }
    const time = h('p', { class: `vb-clock ${item.style}` });
    // Hauteur de la case × agrandissement choisi, mais jamais plus large que la case (« 10:00 » ≈ 2,8 fois la taille).
    time.style.fontSize = `${Math.round(Math.min(item.h * cell.h * 0.62 * zoom(item), (item.w * cell.w - 24) / 2.9))}px`;
    body.append(time);
    return everyMinute((now) => { time.textContent = timeText(now); });
  },
  date(body, item, cell) {
    const line = h('p', { class: 'vb-date' });
    line.style.fontSize = `${Math.round(Math.min(item.h * cell.h * 0.42 * zoom(item), (item.w * cell.w - 24) / (item.detail === 'L' ? 15 : 12.5)))}px`;
    body.append(line);
    return everyMinute((now) => {
      line.textContent = item.detail === 'L' ? now.toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : longDate(now);
    });
  },
  nextclass(body, item) {
    const box = h('div', { class: 'vb-list' });
    body.append(h('h2', null, 'Cours'), box);
    let turn = 0;
    async function paint() {
      turn += 1;
      const mine = turn;
      const now = new Date();
      const minute = toMinutes(now);
      const list = (await todayItems(now)).filter((o) => o.start !== null && o.category !== 'rest');
      if (mine !== turn) return;
      const current = list.find((o) => o.start <= minute && o.end > minute);
      const next = list.filter((o) => o.start > minute).slice(0, item.detail === 'L' ? 3 : 1);
      fill(box,
        current ? h('p', { class: 'vb-now' }, h('small', null, `En cours jusqu'à ${hhmm(current.end)}`), h('strong', null, current.title)) : null,
        next.map((o) => h('p', null, h('small', null, `${o === next[0] ? 'Ensuite' : 'Puis'} à ${hhmm(o.start)}`), h('strong', null, o.title))),
        !current && !next.length ? h('p', null, 'Plus rien de prévu aujourd\'hui.') : null);
    }
    paint().catch(console.error);
    const offData = on('data', (store) => { if (['events', 'calendars', 'sessions', 'subjects', 'evals', 'works', 'blocus', 'studyblocks', 'appointments'].includes(store)) paint().catch(console.error); });
    let first = true;
    const offClock = everyMinute(() => { if (!first) paint().catch(console.error); first = false; });
    return () => { offData(); offClock(); };
  },
  deadlines(body, item) {
    const box = h('div', { class: 'vb-list' });
    body.append(h('h2', null, 'Échéances'), box);
    const room = { S: 3, M: 5, L: 8 }[item.detail];
    async function paint() {
      const today = dayKey();
      const [subjects, evals, works] = await Promise.all(['subjects', 'evals', 'works'].map((s) => all(s)));
      const names = new Map(subjects.filter(isLive).map((s) => [s.id, s.code || s.name]));
      const list = evals.filter((e) => isLive(e) && e.date >= today && !e.result).map((e) => ({ date: e.date, title: `${e.kind === 'exam' ? 'Examen' : 'Interro'}${e.title ? ` : ${e.title}` : ''}`, subject: names.get(e.subject) }))
        .concat(works.filter((w) => isLive(w) && w.due >= today && !w.done).map((w) => ({ date: w.due, title: w.title, subject: names.get(w.subject) })))
        .sort((a, b) => a.date.localeCompare(b.date)).slice(0, room);
      fill(box, list.length ? list.map((x) => {
        const n = daysBetween(today, x.date);
        return h('p', null, h('small', null, `${n === 0 ? 'Aujourd\'hui' : n === 1 ? 'Demain' : `Dans ${n} j`}${x.subject ? ` · ${x.subject}` : ''}`), h('strong', null, x.title));
      }) : h('p', null, 'Aucune échéance à venir.'));
    }
    paint().catch(console.error);
    const offData = on('data', (store) => { if (['subjects', 'evals', 'works'].includes(store)) paint().catch(console.error); });
    let first = true;
    const offClock = everyMinute(() => { if (!first) paint().catch(console.error); first = false; });
    return () => { offData(); offClock(); };
  },
  countdown(body, item, cell) {
    const big = h('p', { class: 'vb-count' });
    big.style.fontSize = `${Math.round(Math.min(item.h * cell.h * 0.5, (item.w * cell.w) / 4))}px`;
    body.append(item.label ? h('h2', null, item.label) : null, big);
    return everyMinute(() => {
      if (!item.date) { big.textContent = 'Choisis une date'; return; }
      const n = daysBetween(dayKey(), item.date);
      big.textContent = n > 0 ? `J-${n}` : (n === 0 ? 'Aujourd\'hui' : 'Passé');
    });
  },
  text(body, item, cell) {
    const p = h('p', { class: 'vb-text' }, item.note || 'Ton texte ici');
    p.style.fontSize = `${Math.round(Math.min(item.h * cell.h * 0.36, 44))}px`;
    body.append(item.label ? h('h2', null, item.label) : null, p);
    return null;
  },
  glyph(body, item, cell) {
    const g = glyph(item.icon || { k: 'e', c: '✨' }, { size: Math.round(Math.min(item.w * cell.w, item.h * cell.h) * 0.62) });
    if (g) body.append(h('div', { class: 'vb-glyph' }, g));
    return null;
  },
};

// Texte clair sur fond sombre, foncé sur fond clair (couleur ou dégradé clairs, photo sous voile blanc).
function tone(bg) {
  if (bg.kind === 'theme') return 'on-theme';
  const light = (color) => textOn(color) !== '#ffffff';
  if (bg.kind === 'color' && light(bg.color)) return 'on-light';
  if (bg.kind === 'gradient' && light(bg.color) && light(bg.color2)) return 'on-light';
  if (bg.kind === 'photo' && bg.tone === 'light' && Number(bg.veil) >= 45) return 'on-light';
  return 'on-dark';
}

function paintBackground(layer, bg) {
  layer.className = `vb-bg ${bg.kind}`;
  if (bg.kind === 'color') layer.style.background = bg.color;
  if (bg.kind === 'gradient') layer.style.background = `linear-gradient(${bg.angle}deg, ${bg.color}, ${bg.color2})`;
  if (bg.kind === 'photo' && bg.photo) {
    photoUrl(bg.photo).then((url) => { if (url) layer.style.backgroundImage = `url("${url}")`; }).catch(console.error);
    const veil = h('div', { class: `vb-veil ${bg.tone}` });
    veil.style.opacity = String(Number(bg.veil) / 100);
    layer.append(veil);
  }
  if (bg.kind === 'scene') {
    import('../../modes/ambient-scenes.js').then(async (scenes) => {
      const { sceneFor } = await import('../music/model.js');
      layer.prepend(scenes.sceneElement(bg.scene === 'auto' ? sceneFor(new Date().getHours()) : bg.scene));
    }).catch(console.error);
  }
}

// options : { editing, selected, onPick(id), open(page) } ; renvoie la fonction d'arrêt.
export function renderScreen(host, screen, { editing = false, selected = '', onPick, open } = {}) {
  const stops = [];
  let stopped = false;
  const layer = h('div', { class: 'vb-bg' });
  const grid = h('div', { class: 'vb-grid' });
  const root = h('div', { class: `vb-screen ${tone(screen.bg)}${editing ? ' editing' : ''}` }, layer, grid);
  if (screen.text) root.style.setProperty('--vb-text', screen.text);
  if (screen.font) root.style.fontFamily = fontFamily(screen.font);
  paintBackground(layer, screen.bg);
  host.append(root);
  const box = grid.getBoundingClientRect();
  const cell = { w: Math.max(40, (box.width || host.clientWidth || 1000) / COLS), h: Math.max(30, (box.height || host.clientHeight || 700) / ROWS) };
  screen.items.forEach((item) => {
    const [, label, , , target, widgetId] = kindInfo(item.kind);
    const body = h('div', { class: 'vb-body widget-body' });
    const el = h('section', { class: `vb-item bg-${item.bg}${item.id === selected ? ' selected' : ''}`, 'data-kind': item.kind, 'data-item': item.id, 'data-detail': item.detail }, body);
    el.style.gridColumn = `${item.x + 1} / span ${item.w}`;
    el.style.gridRow = `${item.y + 1} / span ${item.h}`;
    if (item.bg === 'color' && item.color) el.style.background = item.color;
    // Couleur de texte automatique et lisible sur une case colorée (sauf couleur choisie).
    if (item.text) el.style.color = item.text;
    else if (item.bg === 'color' && item.color) el.classList.add(textOn(item.color) === '#ffffff' ? 'ink-light' : 'ink-dark');
    if (item.font) el.style.fontFamily = fontFamily(item.font);
    // L'heure et la date calculent leur taille elles-mêmes (agrandies sans jamais dépasser la case).
    if (item.scale !== '1' && !SELF_SIZED.has(item.kind)) el.style.setProperty('--vb-zoom', item.scale);
    if (item.icon && item.kind !== 'glyph') {
      const mark = glyph(item.icon, { size: 26 });
      if (mark) el.append(h('div', { class: 'vb-icon' }, mark));
    }
    // Zone touchable par-dessus l'élément : ouvre la rubrique (ou choisit l'élément dans l'éditeur).
    const hit = h('button', { type: 'button', class: 'vb-hit', 'aria-label': editing ? `Choisir : ${label}` : (target ? `Ouvrir : ${label}` : label) });
    hit.addEventListener('click', (event) => {
      if (editing) { event.stopPropagation(); if (onPick) onPick(item.id); return; }
      if (!target) return;
      event.stopPropagation();
      if (open) open(target);
    });
    el.append(hit);
    grid.append(el);
    try {
      if (OWN[item.kind]) {
        const stop = OWN[item.kind](body, item, cell);
        if (typeof stop === 'function') stops.push(stop);
      } else if (widgetId) {
        widgetById(widgetId).load()
          .then((m) => m.render(body, { size: item.detail, options: {} }))
          .then((stop) => { if (typeof stop === 'function') { if (stopped) call(stop); else stops.push(stop); } })
          .catch((e) => { console.error(e); fill(body, h('p', null, 'Indisponible')); });
      }
    } catch (e) {
      console.error(e);
      fill(body, h('p', null, 'Indisponible'));
    }
  });
  return () => { stopped = true; stops.splice(0).forEach(call); root.remove(); };
}
