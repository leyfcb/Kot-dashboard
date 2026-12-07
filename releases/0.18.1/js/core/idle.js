// Veille automatique : après un moment sans toucher, ouvre le mode choisi.
// Elle ne tourne que tant que l'application est ouverte au premier plan : iPadOS ne permet
// ni de garder l'écran allumé, ni de le rallumer (voir la page de réglages).
import { getSetting } from '../data/settings.js';
import { on } from './bus.js';
import { openMode, modeOpen } from './modes.js';
import { current as runningTimer } from '../modules/time/engine.js';

export const IDLE_CHOICES = [1, 2, 5, 10, 15, 30, 60];
export const IDLE_MODES = { board: 'Tableau de veille', clock: 'Horloge', ambient: 'Ambiance' };
// 0.18.0 : le tableau de veille devient la veille par défaut (demande du 07/12 : « refonte de l'écran de veille »).
export const IDLE_DEFAULTS = { enabled: true, minutes: 10, mode: 'board' };
const RECHECK_MS = 30000;

export function idleConfig(saved = getSetting('idle', {})) {
  const config = { ...IDLE_DEFAULTS, ...saved };
  config.enabled = config.enabled !== false;
  if (!IDLE_CHOICES.includes(config.minutes)) config.minutes = IDLE_DEFAULTS.minutes;
  if (!IDLE_MODES[config.mode]) config.mode = IDLE_DEFAULTS.mode;
  return config;
}

// Les modules (minuteur, recette, concentration) déclarent ici qu'il ne faut pas s'endormir.
const busy = new Set();
export function keepAwake(predicate) {
  busy.add(predicate);
  return () => busy.delete(predicate);
}
// Une fenêtre, un sélecteur d'icône ou de photo (.gp) ou l'éditeur du tableau de veille (.vb-edit) ouverts : pas de veille.
const occupied = () => modeOpen() || Boolean(document.querySelector('.modal, .gp, .vb-edit')) || Array.from(busy).some((p) => p());

let last = Date.now();
let timer = null;

function arm() {
  clearTimeout(timer);
  const config = idleConfig();
  if (!config.enabled || document.hidden) return;
  timer = setTimeout(check, Math.max(config.minutes * 60000 - (Date.now() - last), 1000));
}

function check() {
  const config = idleConfig();
  if (!config.enabled) return;
  if (Date.now() - last < config.minutes * 60000 - 500) {
    arm();
    return;
  }
  if (occupied()) {
    timer = setTimeout(check, RECHECK_MS);
    return;
  }
  // Un minuteur tourne : la veille montre le mode Étude (le minuteur reste visible) au lieu de l'horloge.
  openMode(runningTimer() ? 'study' : config.mode).catch(console.error).then(arm);
}

// Un toucher note seulement l'heure : le minuteur vérifie à l'échéance.
const touched = () => { last = Date.now(); };

export function startIdle() {
  ['pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll'].forEach((type) => {
    window.addEventListener(type, touched, { capture: true, passive: true });
  });
  document.addEventListener('visibilitychange', () => { touched(); arm(); });
  on('settings', (id) => { if (id === 'idle') { touched(); arm(); } });
  on('mode', (id) => { if (id === null) { touched(); arm(); } });
  arm();
}
