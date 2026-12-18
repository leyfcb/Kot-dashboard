// Fichier pour l'application Calendrier : un seul .ics pour plusieurs éléments.
// Les heures sont « flottantes » : l'iPad les lit dans son propre fuseau.
import { addDays, minutes } from './model.js';

const pad = (n) => String(n).padStart(2, '0');
const compact = (key) => key.replace(/-/g, '');
const clock = (time) => `${time.slice(0, 2)}${time.slice(3, 5)}00`;
const escape = (text) => String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Lignes de 75 octets au plus (les lettres accentuées en comptent deux).
export function fold(line) {
  const parts = [];
  let current = '';
  let size = 0;
  Array.from(line).forEach((char) => {
    const code = char.codePointAt(0);
    const weight = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
    if (size + weight > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += weight;
  });
  parts.push(current);
  return parts.join('\r\n ');
}

function stampUtc(now) {
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
}

function alarm(event) {
  if (!event.alert) return [];
  const value = Number(event.alert);
  // « La veille » d'une journée entière : à 18 h le jour précédent.
  const trigger = event.allDay ? (value >= 1440 ? '-PT6H' : '') : (value >= 1440 ? '-P1D' : `-PT${value}M`);
  if (!trigger) return [];
  return ['BEGIN:VALARM', `TRIGGER:${trigger}`, 'ACTION:DISPLAY', `DESCRIPTION:${escape(event.title)}`, 'END:VALARM'];
}

function vevent(event, now) {
  const lines = ['BEGIN:VEVENT', `UID:${event.id}@kot-dashboard`, `DTSTAMP:${stampUtc(now)}`];
  if (event.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${compact(event.date)}`, `DTEND;VALUE=DATE:${compact(addDays(event.date, 1))}`);
  } else {
    lines.push(`DTSTART:${compact(event.date)}T${clock(event.start)}`, `DTEND:${compact(event.date)}T${clock(event.end)}`);
  }
  if (event.repeat === 'weekly') {
    const until = event.until ? `;UNTIL=${compact(event.until)}${event.allDay ? '' : 'T235959'}` : '';
    lines.push(`RRULE:FREQ=WEEKLY${until}`);
  }
  lines.push(`SUMMARY:${escape(event.title)}`);
  if (event.note) lines.push(`DESCRIPTION:${escape(event.note)}`);
  return lines.concat(alarm(event), 'END:VEVENT');
}

const order = (a, b) => a.date.localeCompare(b.date) || (a.allDay ? 0 : minutes(a.start)) - (b.allDay ? 0 : minutes(b.start));

export function calendarText(events, now = new Date()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KOT Dashboard//Agenda//FR', 'CALSCALE:GREGORIAN'];
  events.slice().sort(order).forEach((event) => lines.push(...vevent(event, now)));
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

export const calendarFile = (events, name) => new File([calendarText(events)], `${name}.ics`, { type: 'text/calendar' });
