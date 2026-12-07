// Registre des rubriques. Une rubrique masquée n'est pas chargée ; ses données restent.
// « soon » : rubrique pas encore développée. « aliases » : anciennes adresses encore acceptées.
import { getSetting } from '../data/settings.js';

export const MODULES = [
  { id: 'home', path: 'accueil', label: 'Accueil', icon: 'home', color: '#8b9aff', core: true, load: () => import('../modules/home.js') },
  { id: 'studies', path: 'etudes', label: 'Études', icon: 'studies', color: '#b58cff', load: () => import('../modules/studies/index.js'), plan: 'Matières, cours, TP, synthèses, travaux, évaluations' },
  { id: 'exams', path: 'blocus', label: 'Blocus', icon: 'exams', color: '#ff8fab', load: () => import('../modules/blocus/index.js'), plan: 'Sessions d\'étude, examens, avancement, bilan' },
  { id: 'agenda', path: 'agenda', label: 'Agenda', icon: 'agenda', color: '#38bdf8', load: () => import('../modules/agenda/index.js'), plan: 'Jour, semaine, mois, créneaux libres' },
  { id: 'tasks', path: 'taches', label: 'Tâches', icon: 'tasks', color: '#7cc4ff', load: () => import('../modules/tasks/index.js'), plan: 'Priorités, sous-tâches, récurrence, statistiques' },
  { id: 'habits', path: 'habitudes', label: 'Habitudes', icon: 'habits', color: '#4ade9a', load: () => import('../modules/habits/index.js'), plan: 'Séries, statistiques, suspension sans perte' },
  { id: 'kitchen', path: 'cuisine', label: 'Cuisine', icon: 'kitchen', color: '#ff9f5a', load: () => import('../modules/kitchen/index.js'), plan: 'Repas, courses, recettes, placards' },
  { id: 'budget', path: 'budget', label: 'Budget', icon: 'budget', color: '#ffc861', load: () => import('../modules/budget/index.js'), plan: 'Dépenses, revenus, budget du mois' },
  { id: 'time', path: 'temps', label: 'Temps', icon: 'time', color: '#f07ac2', load: () => import('../modules/time/index.js'), plan: 'Chrono, Pomodoro, temps par matière' },
  { id: 'notes', path: 'notes', label: 'Notes rapides', icon: 'notes', color: '#ffd978', load: () => import('../modules/notes.js'), plan: 'Notes, corbeille, brouillon conservé' },
  { id: 'extras', path: 'extras', label: 'Extras', icon: 'extras', color: '#c4d97a', load: () => import('../modules/extras/index.js'), plan: 'Avant de partir, rendez-vous, plantes, sport' },
  { id: 'ambient', path: 'ambiance', label: 'Ambiance', icon: 'moon', color: '#7fd6e0', load: () => import('../modules/music/index.js').then((m) => ({ render: m.renderAmbient })), plan: 'Paysages animés, veille, sons' },
  { id: 'music', path: 'musique', label: 'Musique', icon: 'music', color: '#ff8c95', load: () => import('../modules/music/index.js'), plan: 'Raccourcis Spotify, sons, mode Musique' },
  { id: 'more', path: 'rubriques', label: 'Rubriques', icon: 'more', color: '#abb1d6', aliases: ['plus'], core: true, load: () => import('../modules/sections.js') },
  { id: 'settings', path: 'reglages', label: 'Réglages', icon: 'settings', color: '#abb1d6', core: true, load: () => import('../modules/settings/index.js'), plan: 'Thèmes, météo, sauvegarde, versions, confidentialité' },
];

export const moduleById = (id) => MODULES.find((m) => m.id === id);
export const moduleByPath = (path) => MODULES.find((m) => m.path === path || (m.aliases || []).includes(path));
export const isEnabled = (module) => module.core === true || getSetting(`module:${module.id}`, { enabled: true }).enabled !== false;
export const visible = (filter) => MODULES.filter((m) => isEnabled(m) && filter(m));
