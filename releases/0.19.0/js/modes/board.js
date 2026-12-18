// Mode « Tableau de veille » (0.18.0) : l'écran choisi selon le moment (matin, soir, jour de cours, blocus).
// Toucher un élément ouvre sa rubrique ; toucher ailleurs ferme la veille (voir core/modes.js).
import { on } from '../core/bus.js';
import { everyMinute } from '../core/clock.js';
import { dayKey } from '../core/dates.js';
import { closeMode } from '../core/modes.js';
import { isDay, themeConfig } from '../core/theme.js';
import { all, isLive } from '../data/repo.js';
import { BOARD_KEY, boardConfig, chooseScreen, contextOf } from '../modules/board/model.js';
import { renderScreen, isClassDay } from '../modules/board/render.js';

// Léger déplacement à chaque minute (l'image ne reste pas figée au même endroit).
const SHIFTS = [[0, 0], [6, -4], [-6, 4], [4, 6], [-4, -6]];

// « Essayer » depuis les réglages : montre cet écran-là, une fois, au lieu de celui du moment.
let trial = '';
export function tryScreen(id) { trial = id; }

export function render(overlay) {
  overlay.classList.add('board-mode');
  let stop = () => {};
  let shown = '';
  let size = '';
  let dimmed = false;
  const context = { classday: false, blocus: false };
  const open = (target) => {
    closeMode();
    window.location.hash = target;
  };

  function show(force = false) {
    const config = boardConfig();
    const now = new Date();
    const screen = (trial && config.screens.find((x) => x.id === trial)) || chooseScreen(config, contextOf(now, context));
    const key = `${screen.id}|${JSON.stringify(screen)}`;
    const dims = `${window.innerWidth}x${window.innerHeight}`;
    if (!force && key === shown && dims === size) return;
    stop();
    shown = key;
    size = dims;
    stop = renderScreen(overlay, screen, { open });
    dimmed = screen.dim;
  }

  async function readContext() {
    const today = dayKey();
    const blocus = (await all('blocus')).some((b) => isLive(b) && !b.closed && b.from <= today && b.to >= today);
    const classday = await isClassDay();
    if (blocus !== context.blocus || classday !== context.classday) {
      Object.assign(context, { blocus, classday });
      show();
    }
  }

  show(true);
  readContext().catch(console.error);
  const offClock = everyMinute((now) => {
    show();
    const [x, y] = SHIFTS[now.getMinutes() % SHIFTS.length];
    const screen = overlay.querySelector('.vb-grid');
    if (screen) screen.style.transform = `translate(${x}px, ${y}px)`;
    // Atténué la nuit (début du jour et de la nuit réglés dans Apparence), si l'écran le demande.
    overlay.classList.toggle('dim', dimmed && !isDay(themeConfig(), now));
  });
  const offSettings = on('settings', (id) => { if (id === BOARD_KEY) show(true); });
  const offData = on('data', (store) => { if (['events', 'calendars', 'sessions', 'blocus'].includes(store)) readContext().catch(console.error); });
  const turned = () => show();
  window.addEventListener('resize', turned);
  return () => { trial = ''; stop(); offClock(); offSettings(); offData(); window.removeEventListener('resize', turned); };
}
