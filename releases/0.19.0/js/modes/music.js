// Mode Musique (J12) : grande heure, raccourcis Spotify et sons d'ambiance, lisibles de loin.
// Un toucher sur le fond ferme (comme les autres modes) ; les boutons ne ferment pas.
import { h, fill } from '../core/dom.js';
import { everyMinute } from '../core/clock.js';
import { longDate, timeText } from '../core/dates.js';
import { musicConfig } from '../modules/music/model.js';
import { playlistTile, soundButtons } from '../modules/music/index.js';

export function render(overlay) {
  overlay.classList.add('music-mode', 'on-theme');
  const time = h('p', { class: 'mode-time mu-time' });
  const date = h('p', { class: 'mode-date' });
  const c = musicConfig();
  const sounds = soundButtons();
  const tiles = h('div', { class: 'mu-grid mu-big' }, c.playlists.length
    ? c.playlists.slice(0, 8).map((p) => playlistTile(p, { edit: false }))
    : h('p', null, 'Ajoute tes playlists dans Musique (Rubriques).'));
  // Les liens et boutons gardent la page ouverte ; un toucher ailleurs ferme le mode.
  [tiles, sounds.box].forEach((el) => el.addEventListener('click', (e) => e.stopPropagation()));
  overlay.append(h('div', { class: 'mode-content mu-content' }, time, date, tiles, sounds.box,
    h('p', { class: 'mode-hint' }, 'Touche le fond pour revenir au tableau de bord.')));
  const stopClock = everyMinute((now) => {
    time.textContent = timeText(now);
    date.textContent = longDate(now);
  });
  return () => { stopClock(); sounds.off(); };
}
