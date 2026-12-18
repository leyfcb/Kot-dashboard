// Liste des actions disponibles, avec contrôle des paramètres.
import { defineAction } from './actions.js';
import { ACCENTS, DEFAULTS, themeConfig, themeLabel, CUSTOM_KEY, SCHEDULE_KEY, customThemes, scheduleConfig } from './theme.js';
import { moduleById, isEnabled } from './modules.js';
import { getSetting, setSetting } from '../data/settings.js';
import { add, update, trash, untrash, emptyTrash } from '../data/repo.js';
import { registerBoardActions } from './register-board.js';
import { registerSettingActions } from './register-settings.js';
import { registerAgendaActions } from './register-agenda.js';
import { registerTaskActions } from './register-tasks.js';
import { registerStudiesActions } from './register-studies.js';
import { registerBlocusActions } from './register-blocus.js';
import { registerTimeActions } from './register-time.js';
import { registerBudgetActions } from './register-budget.js';
import { registerKitchenActions } from './register-kitchen.js';
import { registerExtrasActions } from './register-extras.js';
import { LOOK_KEY, cleanLooks } from '../ui/module-look.js';

export const NOTE_LIMIT = 5000;

function noteText(value) {
  const text = String(value || '').trim();
  if (!text) throw new Error('La note est vide.');
  if (text.length > NOTE_LIMIT) throw new Error(`La note dépasse ${NOTE_LIMIT} caractères.`);
  return text;
}

function describeTheme(change) {
  const accent = ACCENTS.find((a) => a.id === change.accent);
  if (change.accent) return `Couleur principale : ${accent.label}`;
  if (change.auto !== undefined) return `Thème jour / nuit automatique ${change.auto ? 'activé' : 'désactivé'}`;
  if (change.theme) return `Thème : ${themeLabel(change.theme)}`;
  if (change.dayTheme) return `Thème de jour : ${themeLabel(change.dayTheme)}`;
  if (change.nightTheme) return `Thème de nuit : ${themeLabel(change.nightTheme)}`;
  if (change.dayStart) return `Début du jour : ${change.dayStart}`;
  return `Début de la nuit : ${change.nightStart}`;
}

export function registerActions() {
  defineAction('theme.set', {
    check(change) {
      const next = themeConfig({ ...themeConfig(), ...change });
      const refused = Object.keys(change).filter((key) => !(key in DEFAULTS) || next[key] !== change[key]);
      if (refused.length || !Object.keys(change).length) throw new Error('Réglage de thème non reconnu.');
      return change;
    },
    key: () => 'theme',
    current: () => themeConfig(),
    describe: describeTheme,
    async run(change) {
      const now = themeConfig();
      if (Object.keys(change).every((key) => now[key] === change[key])) return false;
      await setSetting('theme', { ...getSetting('theme', {}), ...now, ...change });
      return true;
    },
    revert: (previous) => setSetting('theme', previous),
  });

  defineAction('modules.setEnabled', {
    check({ id, enabled }) {
      const module = moduleById(id);
      if (!module || module.core) throw new Error('Cette rubrique ne peut pas être masquée.');
      return { id, enabled: enabled === true };
    },
    key: ({ id }) => `module:${id}`,
    current: ({ id }) => ({ enabled: isEnabled(moduleById(id)) }),
    describe: ({ id, enabled }) => `Rubrique « ${moduleById(id).label} » ${enabled ? 'affichée' : 'masquée'}`,
    async run({ id, enabled }) {
      if (isEnabled(moduleById(id)) === enabled) return false;
      await setSetting(`module:${id}`, { enabled });
      return true;
    },
    revert: (previous, key) => setSetting(key, previous),
  });

  // Thèmes personnels et ambiances programmées (0.18.0) : listes entières, journalisées et annulables.
  defineAction('themes.setCustom', {
    check: ({ list }) => ({ list: customThemes({ list }) }),
    key: () => CUSTOM_KEY,
    current: () => getSetting(CUSTOM_KEY, null),
    describe: ({ list }) => `Thèmes personnels : ${list.length ? list.map((t) => t.name).join(', ') : 'aucun'}`,
    async run({ list }) {
      if (JSON.stringify(customThemes()) === JSON.stringify(list)) return false;
      await setSetting(CUSTOM_KEY, { list });
      return true;
    },
    revert: (previous, key) => setSetting(key, previous),
  });
  defineAction('themes.setSchedule', {
    check: ({ rules }) => scheduleConfig({ rules }),
    key: () => SCHEDULE_KEY,
    current: () => getSetting(SCHEDULE_KEY, null),
    describe: ({ rules }) => `Ambiances programmées : ${rules.length} règle${rules.length > 1 ? 's' : ''}`,
    async run({ rules }) {
      if (JSON.stringify(scheduleConfig().rules) === JSON.stringify(rules)) return false;
      await setSetting(SCHEDULE_KEY, { rules });
      return true;
    },
    revert: (previous, key) => setSetting(key, previous),
  });

  // Icône et couleur d'une rubrique (0.17.0). icon ou color à null : celle d'origine.
  defineAction('modules.look', {
    check({ id, icon, color }) {
      const module = moduleById(id);
      if (!module) throw new Error('Rubrique inconnue.');
      return { id, look: cleanLooks({ [id]: { icon, color } })[id] || null };
    },
    key: () => LOOK_KEY,
    current: () => getSetting(LOOK_KEY, null),
    describe: ({ id, look }) => `Rubrique « ${moduleById(id).label} » : ${look ? 'icône ou couleur modifiée' : 'icône et couleur d\'origine'}`,
    async run({ id, look }) {
      const now = cleanLooks(getSetting(LOOK_KEY, {}));
      const next = { ...now };
      if (look) next[id] = look; else delete next[id];
      if (JSON.stringify(next) === JSON.stringify(now)) return false;
      await setSetting(LOOK_KEY, next);
      return true;
    },
    revert: (previous, key) => setSetting(key, previous),
  });

  registerBoardActions();
  registerSettingActions();
  registerAgendaActions();
  registerTaskActions();
  registerStudiesActions();
  registerBlocusActions();
  registerTimeActions();
  registerBudgetActions();
  registerKitchenActions();
  registerExtrasActions();

  // Contenu : pas de journal, la corbeille protège des suppressions.
  defineAction('notes.add', { run: ({ text }) => add('notes', { text: noteText(text) }) });
  defineAction('notes.update', { run: ({ id, text }) => { const clean = noteText(text); return update('notes', id, () => ({ text: clean })); } });
  defineAction('notes.trash', { run: ({ id }) => trash('notes', id) });
  defineAction('notes.restore', { run: ({ id }) => untrash('notes', id) });
  defineAction('notes.emptyTrash', { run: () => emptyTrash('notes') });
}
