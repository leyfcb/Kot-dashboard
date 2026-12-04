// Registre des rubriques. Une rubrique masquée n'est pas chargée ; ses données restent.
// « milestone » : rubrique pas encore développée.
import { getSetting } from '../data/settings.js';

export const MODULES = [
  { id: 'home', path: 'accueil', label: 'Accueil', icon: 'home', color: '#8b9aff', nav: true, core: true, load: () => import('../modules/home.js') },
  { id: 'studies', path: 'etudes', label: 'Études', icon: 'studies', color: '#b58cff', nav: true, milestone: 'J5', plan: 'Matières, cours, TP, synthèses, exercices, échéances et progression.' },
  { id: 'agenda', path: 'agenda', label: 'Agenda', icon: 'agenda', color: '#38bdf8', nav: true, milestone: 'J3', plan: 'Tâches, calendrier et priorités.' },
  { id: 'habits', path: 'habitudes', label: 'Habitudes', icon: 'habits', color: '#4ade9a', nav: true, milestone: 'J4', plan: 'Habitudes à cocher, séries et statistiques.' },
  { id: 'kitchen', path: 'cuisine', label: 'Cuisine', icon: 'kitchen', color: '#ff9f5a', nav: true, milestone: 'J9', plan: 'Recettes, repas, liste de courses et mode Cuisine.' },
  { id: 'budget', path: 'budget', label: 'Budget', icon: 'budget', color: '#ffc861', nav: true, milestone: 'J10', plan: 'Revenus, dépenses et budget par catégorie.' },
  { id: 'time', path: 'temps', label: 'Temps', icon: 'time', color: '#f07ac2', nav: true, milestone: 'J7', plan: 'Chronomètre, minuteurs, Pomodoro et temps par matière.' },
  { id: 'notes', path: 'notes', label: 'Notes rapides', icon: 'notes', color: '#ffd978', load: () => import('../modules/notes.js') },
  { id: 'ambient', path: 'ambiance', label: 'Ambiance', icon: 'moon', color: '#7fd6e0', milestone: 'J8', plan: 'Écran d\'ambiance, photos, paysages et sons.' },
  { id: 'music', path: 'musique', label: 'Musique', icon: 'music', color: '#ff8c95', milestone: 'J11', plan: 'Raccourcis vers tes playlists et mode Musique.' },
  { id: 'more', path: 'plus', label: 'Plus', icon: 'more', color: '#abb1d6', nav: true, core: true, load: () => import('../modules/more.js') },
  { id: 'settings', path: 'reglages', label: 'Réglages', icon: 'settings', color: '#abb1d6', core: true, load: () => import('../modules/settings/index.js') },
];

export const moduleById = (id) => MODULES.find((m) => m.id === id);
export const moduleByPath = (path) => MODULES.find((m) => m.path === path);
export const isEnabled = (module) => module.core === true || getSetting(`module:${module.id}`, { enabled: true }).enabled !== false;
export const visible = (filter) => MODULES.filter((m) => isEnabled(m) && filter(m));
