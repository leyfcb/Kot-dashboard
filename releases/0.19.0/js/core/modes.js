// Modes plein écran : un toucher les ferme et ramène au tableau de bord.
// Un mode « soon » n'est pas encore développé : il est listé, jamais ouvert.
import { h } from './dom.js';
import { emit } from './bus.js';

export const MODES = [
  { id: 'clock', label: 'Horloge', icon: 'time', color: '#8b9aff', detail: 'Grande horloge, date et météo', load: () => import('../modes/clock.js') },
  { id: 'study', label: 'Étude', icon: 'studies', color: '#b58cff', detail: 'Minuteur, matière, session du blocus', load: () => import('../modes/study.js') },
  { id: 'ambient', label: 'Ambiance', icon: 'moon', color: '#7fd6e0', detail: 'Paysages animés, heure et météo', load: () => import('../modes/ambient.js') },
  { id: 'kitchen', label: 'Cuisine', icon: 'kitchen', color: '#ff9f5a', detail: 'Recette pas à pas et minuteurs', load: () => import('../modes/kitchen.js') },
  { id: 'board', label: 'Tableau de veille', icon: 'modes', color: '#ffc861', detail: 'Heure, agenda, tâches… à composer soi-même', load: () => import('../modes/board.js') },
  { id: 'music', label: 'Musique', icon: 'music', color: '#ff8c95', detail: 'Playlists et sons d\'ambiance', load: () => import('../modes/music.js') },
];

let current = null;
let opening = false;

export const modeOpen = () => opening || current !== null;

export async function openMode(id) {
  const mode = MODES.find((m) => m.id === id);
  if (!mode || mode.soon) throw new Error('Ce mode n\'est pas encore disponible.');
  if (modeOpen()) return;
  opening = true;
  try {
    const view = await mode.load();
    const overlay = h('div', { class: 'mode', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Mode ${mode.label}`, tabindex: '-1' });
    const stop = view.render(overlay);
    const close = () => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      stop();
      current = null;
      emit('mode', null);
      if (window.location.hash !== '#/accueil') window.location.hash = '#/accueil';
    };
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    // « click » et non « pointerdown » : sinon le toucher qui ferme activerait le bouton situé dessous.
    overlay.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    document.body.append(overlay);
    overlay.focus();
    current = close;
    emit('mode', id);
  } finally {
    opening = false;
  }
}

export function closeMode() {
  if (current) current();
}
