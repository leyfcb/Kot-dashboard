// Dates en français, calculées dans le fuseau de l'appareil.
const LOCALE = 'fr-BE';
const pad = (n) => String(n).padStart(2, '0');
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export const dayKey = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const fileStamp = (date = new Date()) => `${dayKey(date)}-${pad(date.getHours())}${pad(date.getMinutes())}`;
export const timeText = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;
export const longDate = (date) => capitalize(date.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }));

// « 2026-12-01 » devient « 1 décembre 2026 ».
export const dayText = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

// Nombre de jours calendaires écoulés entre un instant et aujourd'hui.
export function daysSince(instant, now = new Date()) {
  const start = new Date(instant);
  const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((b - a) / 86400000);
}

// « aujourd'hui à 08:45 », « hier à 21:00 », « le 28 novembre à 10:00 ».
export function whenText(instant, now = new Date()) {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return 'à une date inconnue';
  const at = `à ${timeText(date)}`;
  const days = daysSince(date, now);
  if (days === 0) return `aujourd'hui ${at}`;
  if (days === 1) return `hier ${at}`;
  const options = { day: 'numeric', month: 'long' };
  if (date.getFullYear() !== now.getFullYear()) options.year = 'numeric';
  return `le ${date.toLocaleDateString(LOCALE, options)} ${at}`;
}
