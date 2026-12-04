// Blocs du tableau de bord. Un bloc suit sa rubrique : masquée, il disparaît (ses données restent).
import { moduleById, isEnabled } from './modules.js';

// size : taille de départ. lead : bloc nouveau placé en tête d'une disposition déjà enregistrée.
export const WIDGETS = [
  { id: 'reminders', label: 'À ne pas oublier', module: 'home', size: 'L', lead: true, load: () => import('../modules/widgets/reminders.js') },
  { id: 'agenda', label: 'Aujourd\'hui', module: 'agenda', size: 'M', load: () => import('../modules/widgets/agenda.js') },
  { id: 'clock', label: 'Heure et date', module: 'home', size: 'M', load: () => import('../modules/widgets/clock.js') },
  { id: 'weather', label: 'Météo', module: 'home', size: 'M', load: () => import('../modules/widgets/weather.js') },
  { id: 'notes', label: 'Notes rapides', module: 'notes', size: 'M', load: () => import('../modules/widgets/notes.js') },
  { id: 'backup', label: 'Sauvegarde', module: 'home', size: 'M', load: () => import('../modules/widgets/backup.js') },
  { id: 'shortcuts', label: 'Raccourcis', module: 'home', size: 'L', load: () => import('../modules/widgets/shortcuts.js') },
];

export const widgetById = (id) => WIDGETS.find((w) => w.id === id);
export const widgetEnabled = (widget) => isEnabled(moduleById(widget.module));
