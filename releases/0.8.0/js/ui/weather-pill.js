// Météo en bref dans la barre haute. Absente tant qu'aucune ville n'est choisie ou sans relevé récent.
import { h, fill } from '../core/dom.js';
import { on } from '../core/bus.js';
import { everyMinute } from '../core/clock.js';
import { timeText } from '../core/dates.js';
import { ensureWeather, weatherPlace, weatherState, describeCode } from '../data/weather.js';
import { icon } from './icons.js';

const OLD_MS = 60 * 60 * 1000; // Au-delà, l'heure du relevé est écrite à côté de la température.
const GONE_MS = 6 * 60 * 60 * 1000; // Au-delà, une température n'a plus de sens : la pastille disparaît.

export function weatherPill() {
  const pill = h('a', { class: 'bar-pill bar-weather', href: '#/reglages/meteo' });

  function paint() {
    const { data, at } = weatherState();
    const age = Date.now() - at;
    pill.hidden = !weatherPlace() || !data || age > GONE_MS;
    if (pill.hidden) return;
    const now = describeCode(data.current.code, data.current.isDay);
    const read = age > OLD_MS ? timeText(new Date(at)) : null;
    fill(pill, icon(now.symbol), h('strong', null, `${data.current.temp}°`), read ? h('small', null, read) : null);
    pill.setAttribute('aria-label', `Météo : ${now.label}, ${data.current.temp} degrés${read ? `, relevé de ${read}` : ''}`);
  }

  const refresh = () => ensureWeather().catch(console.error);
  on('weather', paint);
  on('settings', (id) => { if (id === 'weather') { paint(); refresh(); } });
  everyMinute(() => { paint(); refresh(); });
  return pill;
}
