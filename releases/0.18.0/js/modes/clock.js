// Mode Horloge : grande heure, date et météo, sur fond sobre. Un toucher ferme (voir core/modes.js).
import { h, fill } from '../core/dom.js';
import { on } from '../core/bus.js';
import { everyMinute } from '../core/clock.js';
import { longDate, timeText } from '../core/dates.js';
import { clockConfig } from '../core/clock-config.js';
import { isDay, themeConfig } from '../core/theme.js';
import { ensureWeather, weatherPlace, weatherState, describeCode } from '../data/weather.js';
import { icon } from '../ui/icons.js';

// Léger déplacement à chaque minute, pour que les chiffres ne restent pas figés au même endroit.
const SHIFTS = [[0, 0], [18, -12], [-18, 12], [12, 18], [-12, -18], [24, 0], [-24, 0], [0, 24], [0, -24]];

export function weatherLine(config) {
  const { data } = weatherState();
  const place = weatherPlace();
  if (!config.showWeather || !place || !data) return null;
  const now = describeCode(data.current.code, data.current.isDay);
  const today = data.days[0];
  return h('div', { class: 'mode-weather' },
    icon(now.symbol),
    h('span', { class: 'mode-temp' }, `${data.current.temp}°`),
    h('span', null, `${now.label} · ${place.name}`),
    today && today.max !== null && today.min !== null ? h('small', null, `${today.min}° / ${today.max}°`) : null);
}

export function render(overlay) {
  const config = clockConfig();
  overlay.classList.add('clock-mode', config.background === 'theme' ? 'on-theme' : 'on-black');
  const time = h('p', { class: 'mode-time' });
  const date = h('p', { class: 'mode-date', hidden: !config.showDate });
  const weather = h('div', { class: 'mode-weather-box' });
  const content = h('div', { class: 'mode-content' }, time, date, weather,
    h('p', { class: 'mode-hint' }, 'Touche l\'écran pour revenir au tableau de bord.'));
  overlay.append(content);

  const paintWeather = () => fill(weather, weatherLine(config));
  const stopClock = everyMinute((now) => {
    time.textContent = timeText(now);
    date.textContent = longDate(now);
    const [x, y] = SHIFTS[(now.getHours() * 60 + now.getMinutes()) % SHIFTS.length];
    content.style.transform = `translate(${x}px, ${y}px)`;
    overlay.classList.toggle('dim', config.dim === 'auto' && !isDay(themeConfig(), now));
    ensureWeather().catch(console.error);
  });
  paintWeather();
  const stopWeather = on('weather', paintWeather);
  return () => { stopClock(); stopWeather(); };
}
