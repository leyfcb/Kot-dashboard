// Lecture d'un fichier de calendrier (.ics), par exemple exporté du Calendrier du Mac.
// Calcul pur : renvoie des éléments simples (un par jour), à l'heure de l'iPad.
// Les répétitions sont développées sur une période limitée autour d'aujourd'hui.
import { dayKey } from '../../core/dates.js';
import { addDays, addMonths, daysBetween, toDate } from './model.js';

export const PAST_DAYS = 60;
export const FUTURE_DAYS = 400;
const MAX_ITEMS = 6000;
const MAX_SPAN = 62;
const pad = (n) => String(n).padStart(2, '0');
const WEEKDAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

// Lignes « repliées » : une ligne qui commence par une espace continue la précédente.
function unfold(text) {
  const lines = [];
  String(text).replace(/\r\n?/g, '\n').split('\n').forEach((line) => {
    if ((line.charAt(0) === ' ' || line.charAt(0) === '\t') && lines.length) lines[lines.length - 1] += line.slice(1);
    else if (line.trim()) lines.push(line);
  });
  return lines;
}

// « NOM;PARAM=x;PARAM2="a:b":valeur »
function property(line) {
  let quoted = false;
  let cut = -1;
  for (let i = 0; i < line.length; i += 1) {
    const c = line.charAt(i);
    if (c === '"') quoted = !quoted;
    else if (c === ':' && !quoted) { cut = i; break; }
  }
  if (cut < 0) return null;
  const head = line.slice(0, cut).split(';');
  const params = {};
  head.slice(1).forEach((part) => {
    const eq = part.indexOf('=');
    if (eq > 0) params[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1).replace(/^"|"$/g, '');
  });
  const name = head[0].toUpperCase().replace(/^[A-Z0-9-]+\./, '');
  return { name, params, value: line.slice(cut + 1) };
}

export const unescapeText = (value) => String(value || '')
  .replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();

// Composants VEVENT avec leurs propriétés ; nom et fuseau du calendrier.
export function parseCalendar(text) {
  // Tolérances : marque d'ordre d'octets, lignes vides ou texte avant le début du calendrier.
  const lines = unfold(String(text).replace(/^\uFEFF/, ''));
  const first = lines.findIndex((line) => /^BEGIN:VCALENDAR/i.test(line.trim()));
  if (first < 0) {
    if (/^\s*<|<html/i.test(String(text).slice(0, 400))) throw new Error('Ce fichier est une page web, pas un calendrier : réexporte-le depuis l\'app Calendrier du Mac.');
    throw new Error('Ce fichier n\'est pas un calendrier (.ics) : il ne contient pas « BEGIN:VCALENDAR ».');
  }
  lines.splice(0, first);
  const events = [];
  const info = { name: '', zone: '' };
  const stack = [];
  let current = null;
  lines.forEach((line) => {
    const prop = property(line);
    if (!prop) return;
    if (prop.name === 'BEGIN') {
      stack.push(prop.value.toUpperCase());
      if (prop.value.toUpperCase() === 'VEVENT') current = { props: {}, exdates: [], rdates: [] };
      return;
    }
    if (prop.name === 'END') {
      const done = stack.pop();
      if (done === 'VEVENT' && current) { events.push(current); current = null; }
      return;
    }
    const where = stack[stack.length - 1];
    if (where === 'VCALENDAR') {
      if (prop.name === 'X-WR-CALNAME') info.name = unescapeText(prop.value);
      if (prop.name === 'X-WR-TIMEZONE') info.zone = prop.value.trim();
    } else if (where === 'VEVENT' && current) {
      if (prop.name === 'EXDATE') current.exdates.push(prop);
      else if (prop.name === 'RDATE') current.rdates.push(prop);
      else if (!current.props[prop.name]) current.props[prop.name] = prop;
    }
  });
  return { info, events };
}

// Décalage d'un fuseau (en minutes) à un instant donné ; null si le fuseau est inconnu.
const formats = {};
function zoneOffset(instant, zone) {
  try {
    if (!formats[zone]) {
      formats[zone] = new Intl.DateTimeFormat('en-US', {
        timeZone: zone, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
      });
    }
    const parts = {};
    formats[zone].formatToParts(new Date(instant)).forEach((p) => { parts[p.type] = p.value; });
    const hour = Number(parts.hour) % 24;
    const wall = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), hour, Number(parts.minute), Number(parts.second));
    return Math.round((wall - instant) / 60000);
  } catch (e) {
    return null;
  }
}

// Heure murale d'un fuseau → instant. Sans fuseau reconnu : heure de l'iPad.
function wallToInstant(w, zone) {
  if (zone && zone !== 'local') {
    const guess = Date.UTC(w.y, w.m - 1, w.d, w.hh, w.mm, w.ss);
    const first = zoneOffset(guess, zone);
    if (first !== null) {
      const second = zoneOffset(guess - first * 60000, zone);
      return guess - (second === null ? first : second) * 60000;
    }
  }
  return new Date(w.y, w.m - 1, w.d, w.hh, w.mm, w.ss).getTime();
}

// Une valeur de date : { allDay, day (AAAA-MM-JJ, dans le fuseau d'origine), wall, zone }.
function readDate(prop, fallbackZone) {
  if (!prop) return null;
  const value = prop.value.trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value);
  if (!m) return null;
  const w = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]), hh: Number(m[4] || 0), mm: Number(m[5] || 0), ss: Number(m[6] || 0) };
  const day = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4] || prop.params.VALUE === 'DATE') return { allDay: true, day, wall: w, zone: '' };
  const zone = m[7] ? 'UTC' : (prop.params.TZID || fallbackZone || 'local');
  return { allDay: false, day, wall: w, zone };
}

// Durée ISO (P1D, PT1H30M, P2W) en minutes.
function readDuration(prop) {
  if (!prop) return null;
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(prop.value.trim());
  if (!m) return null;
  const total = (Number(m[2] || 0) * 7 + Number(m[3] || 0)) * 1440 + Number(m[4] || 0) * 60 + Number(m[5] || 0);
  return m[1] === '-' ? 0 : total;
}

function readRule(prop) {
  if (!prop) return null;
  const rule = {};
  prop.value.split(';').forEach((part) => {
    const eq = part.indexOf('=');
    if (eq > 0) rule[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1).toUpperCase();
  });
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(rule.FREQ)) return { unsupported: true };
  return {
    freq: rule.FREQ,
    interval: Math.max(1, Number(rule.INTERVAL) || 1),
    count: rule.COUNT ? Number(rule.COUNT) : 0,
    until: rule.UNTIL ? `${rule.UNTIL.slice(0, 4)}-${rule.UNTIL.slice(4, 6)}-${rule.UNTIL.slice(6, 8)}` : '',
    byDay: rule.BYDAY ? rule.BYDAY.split(',').map((d) => {
      const x = /^([+-]?\d+)?([A-Z]{2})$/.exec(d);
      return x && WEEKDAYS[x[2]] !== undefined ? { n: x[1] ? Number(x[1]) : 0, day: WEEKDAYS[x[2]] } : null;
    }).filter(Boolean) : [],
    byMonthDay: rule.BYMONTHDAY ? rule.BYMONTHDAY.split(',').map(Number).filter((n) => n) : [],
    byMonth: rule.BYMONTH ? rule.BYMONTH.split(',').map(Number).filter((n) => n >= 1 && n <= 12) : [],
    weekStart: WEEKDAYS[rule.WKST] !== undefined ? WEEKDAYS[rule.WKST] : 1,
  };
}

const monthIndex = (day) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
const lastDayOf = (day) => Number(addDays(addMonths(`${day.slice(0, 7)}-01`, 1), -1).slice(8, 10));

// Le jour « day » correspond-il au jour du mois demandé par la règle ?
function monthDayMatches(rule, day, start) {
  const date = toDate(day);
  const dom = date.getDate();
  if (rule.byDay.length) {
    return rule.byDay.some(({ n, day: weekday }) => {
      if (date.getDay() !== weekday) return false;
      if (!n) return true;
      if (n > 0) return Math.ceil(dom / 7) === n;
      return Math.ceil((lastDayOf(day) - dom + 1) / 7) === -n;
    });
  }
  if (rule.byMonthDay.length) return rule.byMonthDay.some((n) => (n > 0 ? dom === n : dom === lastDayOf(day) + n + 1));
  return dom === toDate(start).getDate();
}

function weekOf(day, weekStart) {
  const back = (toDate(day).getDay() - weekStart + 7) % 7;
  return addDays(day, -back);
}

function matches(rule, day, start) {
  if (rule.freq === 'DAILY') {
    if (daysBetween(start, day) % rule.interval) return false;
    return !rule.byDay.length || rule.byDay.some((b) => b.day === toDate(day).getDay());
  }
  if (rule.freq === 'WEEKLY') {
    if ((daysBetween(weekOf(start, rule.weekStart), weekOf(day, rule.weekStart)) / 7) % rule.interval) return false;
    const days = rule.byDay.length ? rule.byDay.map((b) => b.day) : [toDate(start).getDay()];
    return days.includes(toDate(day).getDay());
  }
  if (rule.freq === 'MONTHLY') {
    if ((monthIndex(day) - monthIndex(start)) % rule.interval) return false;
    return monthDayMatches(rule, day, start);
  }
  // YEARLY
  if ((Number(day.slice(0, 4)) - Number(start.slice(0, 4))) % rule.interval) return false;
  const months = rule.byMonth.length ? rule.byMonth : [Number(start.slice(5, 7))];
  if (!months.includes(Number(day.slice(5, 7)))) return false;
  if (!rule.byDay.length && !rule.byMonthDay.length) return day.slice(8, 10) === start.slice(8, 10);
  return monthDayMatches(rule, day, start);
}

// Jours (dans le fuseau d'origine) où la série a lieu, compris entre from et to.
export function expandDays(rule, start, from, to) {
  const days = [];
  const end = rule.until && rule.until < to ? rule.until : to;
  // Avec COUNT, il faut compter depuis le début ; sinon on peut partir de la fenêtre.
  let day = rule.count ? start : (from > start ? from : start);
  let seen = 0;
  let guard = 0;
  while (day <= end && guard < 9000) {
    guard += 1;
    if (matches(rule, day, start)) {
      seen += 1;
      if (rule.count && seen > rule.count) break;
      if (day >= from) days.push(day);
    }
    day = addDays(day, 1);
  }
  return days;
}

const withDay = (w, day) => ({ ...w, y: Number(day.slice(0, 4)), m: Number(day.slice(5, 7)), d: Number(day.slice(8, 10)) });
const localTime = (instant) => { const t = new Date(instant); return `${pad(t.getHours())}:${pad(t.getMinutes())}`; };

// Une occurrence → un ou plusieurs éléments d'un jour (à l'heure de l'iPad).
function pieces(base, startWall, length, allDay, zone) {
  const out = [];
  if (allDay) {
    const span = Math.min(Math.max(1, Math.round(length / 1440)), MAX_SPAN);
    const first = `${startWall.y}-${pad(startWall.m)}-${pad(startWall.d)}`;
    for (let i = 0; i < span; i += 1) out.push({ ...base, date: addDays(first, i), allDay: true, start: '', end: '' });
    return out;
  }
  const a = wallToInstant(startWall, zone);
  const b = a + Math.max(length, 0) * 60000;
  const firstDay = dayKey(new Date(a));
  const lastDay = dayKey(new Date(Math.max(a, b - 60000)));
  const span = Math.min(daysBetween(firstDay, lastDay), MAX_SPAN);
  if (span <= 0) {
    let start = localTime(a);
    let end = length > 0 ? localTime(b) : start;
    if (end <= start) end = start < '23:44' ? localTime(a + 15 * 60000) : '23:59';
    if (end <= start) { start = '23:44'; end = '23:59'; }
    return [{ ...base, date: firstDay, allDay: false, start, end }];
  }
  out.push({ ...base, date: firstDay, allDay: false, start: localTime(a) > '23:44' ? '23:44' : localTime(a), end: '23:59' });
  for (let i = 1; i < span; i += 1) out.push({ ...base, date: addDays(firstDay, i), allDay: true, start: '', end: '' });
  const end = localTime(b);
  if (end > '00:00') out.push({ ...base, date: addDays(firstDay, span), allDay: false, start: '00:00', end: end < '00:15' ? '00:15' : end });
  return out;
}

// Lit le texte d'un fichier .ics. Renvoie { name, items, stats }.
// ownSuffix : identifiants des éléments que KOT a lui-même envoyés (ignorés, pour éviter les doublons).
export function readCalendar(text, { today = dayKey(), ownSuffix = '@kot-dashboard' } = {}) {
  const { info, events } = parseCalendar(text);
  const from = addDays(today, -PAST_DAYS);
  const to = addDays(today, FUTURE_DAYS);
  const stats = { events: events.length, kot: 0, cancelled: 0, outside: 0, repeating: 0, unsupported: 0, invalid: 0 };
  const zoneOf = (prop) => (prop ? readDate(prop, info.zone) : null);
  // Occurrences modifiées d'une série : UID + jour d'origine.
  const overrides = new Map();
  events.forEach((e) => {
    if (e.props['RECURRENCE-ID'] && e.props.UID) {
      const original = zoneOf(e.props['RECURRENCE-ID']);
      if (original) overrides.set(`${e.props.UID.value}|${original.day}`, true);
    }
  });
  const items = [];
  // Un élément illisible est compté et ignoré : il ne bloque pas le reste du fichier.
  events.forEach((e) => {
    try { readEvent(e); } catch (error) { stats.invalid += 1; }
  });
  function readEvent(e) {
    const uid = e.props.UID ? e.props.UID.value.trim() : '';
    if (uid && uid.slice(-ownSuffix.length) === ownSuffix) { stats.kot += 1; return; }
    if (e.props.STATUS && e.props.STATUS.value.trim().toUpperCase() === 'CANCELLED') { stats.cancelled += 1; return; }
    const start = zoneOf(e.props.DTSTART);
    if (!start) { stats.invalid += 1; return; }
    const endDate = zoneOf(e.props.DTEND);
    let length;
    if (endDate) {
      const a = Date.UTC(start.wall.y, start.wall.m - 1, start.wall.d, start.wall.hh, start.wall.mm);
      const b = Date.UTC(endDate.wall.y, endDate.wall.m - 1, endDate.wall.d, endDate.wall.hh, endDate.wall.mm);
      length = Math.round((b - a) / 60000);
      if (!start.allDay && endDate.zone !== start.zone) {
        length = Math.round((wallToInstant(endDate.wall, endDate.zone) - wallToInstant(start.wall, start.zone)) / 60000);
      }
    } else {
      const d = readDuration(e.props.DURATION);
      length = d !== null ? d : (start.allDay ? 1440 : 0);
    }
    const base = {
      uid,
      title: unescapeText(e.props.SUMMARY && e.props.SUMMARY.value) || 'Sans titre',
      place: unescapeText(e.props.LOCATION && e.props.LOCATION.value).slice(0, 200),
    };
    base.title = base.title.slice(0, 160);
    let days = [start.day];
    const rule = e.props['RECURRENCE-ID'] ? null : readRule(e.props.RRULE);
    if (rule && rule.unsupported) stats.unsupported += 1;
    else if (rule) {
      stats.repeating += 1;
      days = expandDays(rule, start.day, addDays(from, -MAX_SPAN), to);
      e.rdates.forEach((p) => p.value.split(',').forEach((v) => {
        const extra = readDate({ value: v, params: p.params }, info.zone);
        if (extra && !days.includes(extra.day)) days.push(extra.day);
      }));
      const skip = new Set();
      e.exdates.forEach((p) => p.value.split(',').forEach((v) => {
        const gone = readDate({ value: v, params: p.params }, info.zone);
        if (gone) skip.add(gone.day);
      }));
      days = days.filter((day) => !skip.has(day) && !overrides.has(`${uid}|${day}`));
    }
    let kept = 0;
    days.forEach((day) => {
      pieces(base, withDay(start.wall, day), length, start.allDay, start.zone).forEach((item) => {
        if (item.date < from || item.date > to) return;
        kept += 1;
        items.push(item);
      });
    });
    if (!kept) stats.outside += 1;
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || '') || a.title.localeCompare(b.title));
  if (items.length > MAX_ITEMS) {
    stats.cut = items.length - MAX_ITEMS;
    items.length = MAX_ITEMS;
  }
  return { name: info.name, items, stats, from, to };
}

