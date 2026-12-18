// Bloc « Heure et date ».
import { h } from '../../core/dom.js';
import { everyMinute } from '../../core/clock.js';
import { longDate, timeText } from '../../core/dates.js';

export function render(body, { size }) {
  const time = h('p', { class: 'clock' });
  const date = h('p', { class: 'today', hidden: size === 'S' });
  body.append(time, date);
  return everyMinute((now) => {
    time.textContent = timeText(now);
    date.textContent = longDate(now);
  });
}
