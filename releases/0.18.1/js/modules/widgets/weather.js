// Bloc « Météo » : actuelle et prévisions. S : l'essentiel ; M : 3 jours ; L : 5 jours.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { everyMinute } from '../../core/clock.js';
import { timeText } from '../../core/dates.js';
import { ensureWeather, weatherPlace, weatherState, describeCode } from '../../data/weather.js';
import { icon } from '../../ui/icons.js';
import { button, linkButton, notice } from '../../ui/page.js';

const DAYS = { S: 0, M: 3, L: 5 };
const dayName = (date, first) => (first ? 'Auj.' : new Date(`${date}T12:00:00`).toLocaleDateString('fr-BE', { weekday: 'short' }).replace('.', ''));
const degrees = (value) => (value === null ? '–' : `${value}°`);

function forecast(days, count) {
  return h('ul', { class: 'days' }, days.slice(0, count).map((day, i) => h('li', null,
    h('small', null, dayName(day.date, i === 0)), icon(describeCode(day.code).symbol),
    h('strong', null, degrees(day.max)), h('small', null, degrees(day.min)),
    day.rain !== null && day.rain >= 30 ? h('small', { class: 'rain' }, `${Math.round(day.rain)} %`) : null)));
}

export function render(body, { size }) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Météo'), view);

  function paint() {
    const place = weatherPlace();
    const { data, at, error, loading } = weatherState();
    if (!place) {
      fill(view, h('p', null, 'Choisis une ville pour voir la météo.'), linkButton('Choisir une ville', '#/reglages/meteo', { symbol: 'sun' }));
      return;
    }
    if (!data) {
      fill(view, error
        ? [notice(`Météo indisponible : ${error}`, 'warn'), button('Réessayer', () => ensureWeather(true), { kind: 'secondary' })]
        : h('p', null, loading ? 'Chargement…' : 'En attente de la météo…'));
      return;
    }
    const now = describeCode(data.current.code, data.current.isDay);
    const detail = [data.current.feels !== null ? `Ressenti ${data.current.feels}°` : null,
      data.current.wind !== null ? `Vent ${data.current.wind} km/h` : null].filter(Boolean).join(' · ');
    fill(view,
      h('div', { class: 'now' }, icon(now.symbol), h('strong', { class: 'temp' }, `${data.current.temp}°`),
        h('div', { class: 'now-text' }, h('span', null, now.label), h('small', null, place.name))),
      size !== 'S' && detail ? h('small', { class: 'detail' }, detail) : null,
      DAYS[size] ? forecast(data.days, DAYS[size]) : null,
      size !== 'S' ? h('small', { class: 'source' },
        `${error ? 'Hors connexion : relevé de ' : 'Relevé de '}${timeText(new Date(at))} · Open-Meteo.com`) : null);
  }

  paint();
  const stopWeather = on('weather', paint);
  // Ville changée, retirée ou rétablie (annulation) pendant que le bloc est affiché.
  const stopPlace = on('settings', (id) => { if (id === 'weather') { paint(); ensureWeather().catch(console.error); } });
  const stopClock = everyMinute(() => ensureWeather().catch(console.error));
  return () => { stopWeather(); stopPlace(); stopClock(); };
}
