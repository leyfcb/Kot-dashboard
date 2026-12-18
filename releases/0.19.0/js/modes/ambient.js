// Mode Ambiance (J12, cahier des charges §9-10) : paysage animé en plein écran, grande horloge, date, météo.
// Ouvert par la veille ou à la main. Un toucher ferme (comme le mode Horloge) ; le son éventuel continue
// jusqu'à ce qu'on l'arrête dans Musique (iPadOS ne laisse démarrer un son qu'après un toucher).
import { h, fill } from '../core/dom.js';
import { on } from '../core/bus.js';
import { everyMinute } from '../core/clock.js';
import { longDate, timeText } from '../core/dates.js';
import { clockConfig } from '../core/clock-config.js';
import { ensureWeather } from '../data/weather.js';
import { ambientConfig, sceneAt } from '../modules/music/model.js';
import { play, playing, soundLabel } from '../core/sound.js';
import { weatherLine } from './clock.js';
import { sceneElement } from './ambient-scenes.js';

// Démarré depuis un bouton (toucher) : le son réglé peut partir. Depuis la veille : seulement s'il jouait déjà.
let withSound = false;
export function openWithSound() { withSound = true; }

export function render(overlay) {
  const config = ambientConfig();
  overlay.classList.add('ambient-mode', 'on-black');
  const stage = h('div', { class: 'am-stage' });
  const time = h('p', { class: 'mode-time am-time' });
  const date = h('p', { class: 'mode-date am-date', hidden: !config.showDate });
  const weather = h('div', { class: 'mode-weather-box' });
  const sound = h('p', { class: 'am-sound' });
  const content = h('div', { class: 'mode-content am-content' }, time, date, weather, sound);
  overlay.append(stage, content);

  if (withSound && config.sound && !playing()) {
    try { play(config.sound); } catch (e) { /* son indisponible : l'ambiance reste */ }
  }
  withSound = false;

  let shown = '';
  const showScene = (id) => {
    if (id === shown) return;
    shown = id;
    const next = sceneElement(id);
    const old = stage.firstElementChild;
    stage.append(next);
    // Fondu enchaîné : l'ancien paysage s'efface, puis disparaît.
    if (old) {
      old.classList.add('am-out');
      setTimeout(() => old.remove(), 2500);
    }
  };
  const paintSound = () => { sound.textContent = playing() ? `♪ ${soundLabel(playing())}` : ''; };
  const paintWeather = () => fill(weather, weatherLine({ ...clockConfig(), showWeather: config.showWeather }));
  const stopClock = everyMinute((now) => {
    time.textContent = timeText(now);
    date.textContent = longDate(now);
    showScene(sceneAt(config, now));
    if (config.showWeather) ensureWeather().catch(console.error);
  });
  paintWeather();
  paintSound();
  const stopWeather = on('weather', paintWeather);
  const stopSound = on('sound', paintSound);
  overlay.dataset.scene = shown;
  return () => { stopClock(); stopWeather(); stopSound(); };
}
