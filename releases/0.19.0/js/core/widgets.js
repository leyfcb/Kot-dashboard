// Blocs du tableau de bord. Un bloc suit sa rubrique : masquée, il disparaît (ses données restent).
import { moduleById, isEnabled } from './modules.js';

// size : taille de départ. lead : bloc nouveau placé en tête d'une disposition déjà enregistrée ;
// after : sinon, placé juste après ce bloc (au lieu de la fin).
export const WIDGETS = [
  { id: 'reminders', label: 'À ne pas oublier', module: 'home', size: 'L', lead: true, load: () => import('../modules/widgets/reminders.js') },
  { id: 'agenda', label: 'Aujourd\'hui', module: 'agenda', size: 'M', load: () => import('../modules/widgets/agenda.js') },
  { id: 'studies', label: 'Études', module: 'studies', size: 'L', after: 'reminders', load: () => import('../modules/widgets/studies.js') },
  { id: 'tasks', label: 'Tâches', module: 'tasks', size: 'M', after: 'agenda', load: () => import('../modules/widgets/tasks.js') },
  { id: 'habits', label: 'Habitudes', module: 'habits', size: 'M', after: 'tasks', load: () => import('../modules/widgets/habits.js') },
  { id: 'blocus', label: 'Blocus du jour', module: 'exams', size: 'M', after: 'studies', load: () => import('../modules/widgets/blocus.js') },
  { id: 'time', label: 'Temps', module: 'time', size: 'M', after: 'habits', load: () => import('../modules/widgets/time.js') },
  { id: 'budget', label: 'Budget', module: 'budget', size: 'M', after: 'time', load: () => import('../modules/widgets/budget.js') },
  { id: 'kitchen', label: 'Repas', module: 'kitchen', size: 'M', after: 'budget', load: () => import('../modules/widgets/kitchen.js') },
  { id: 'extras', label: 'Au kot', module: 'extras', size: 'M', after: 'kitchen', load: () => import('../modules/widgets/extras.js') },
  { id: 'music', label: 'Musique', module: 'music', size: 'M', after: 'extras', load: () => import('../modules/widgets/music.js') },
  { id: 'clock', label: 'Heure et date', module: 'home', size: 'M', load: () => import('../modules/widgets/clock.js') },
  { id: 'weather', label: 'Météo', module: 'home', size: 'M', load: () => import('../modules/widgets/weather.js') },
  { id: 'notes', label: 'Notes rapides', module: 'notes', size: 'M', load: () => import('../modules/widgets/notes.js') },
  { id: 'backup', label: 'Sauvegarde', module: 'home', size: 'M', load: () => import('../modules/widgets/backup.js') },
  { id: 'shortcuts', label: 'Raccourcis', module: 'home', size: 'L', load: () => import('../modules/widgets/shortcuts.js') },
];

export const widgetById = (id) => WIDGETS.find((w) => w.id === id);
export const widgetEnabled = (widget) => isEnabled(moduleById(widget.module));
