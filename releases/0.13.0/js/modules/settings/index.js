// Réglages : sommaire et accès aux sous-pages.
import { h } from '../../core/dom.js';
import { whenText } from '../../core/dates.js';
import { THEMES, themeConfig, activeThemeId } from '../../core/theme.js';
import { getMeta } from '../../data/db.js';
import { weatherPlace } from '../../data/weather.js';
import { idleConfig } from '../../core/idle.js';
import { pageHeader, linkRow, notice } from '../../ui/page.js';

const PAGES = {
  apparence: () => import('./appearance.js'),
  graphiques: () => import('./charts-preview.js'),
  donnees: () => import('./data.js'),
  instantanes: () => import('./snapshots.js'),
  rubriques: () => import('./modules.js'),
  historique: () => import('./history.js'),
  meteo: () => import('./weather.js'),
  veille: () => import('./veille.js'),
  version: () => import('./version.js'),
  confidentialite: () => import('./privacy.js'),
};

export async function render(page, app, sub) {
  if (PAGES[sub]) {
    const view = await PAGES[sub]();
    return view.render(page, app);
  }
  if (sub) page.append(notice('Cette page de réglages n\'existe pas.', 'warn'));
  const last = await getMeta('lastBackupAt');
  const config = themeConfig();
  const idle = idleConfig();
  const theme = config.auto ? `Automatique (${THEMES[activeThemeId(config)].label})` : THEMES[config.theme].label;
  const rows = [
    ['apparence', 'palette', '#b58cff', 'Apparence', `Thème : ${theme}`],
    ['meteo', 'sun', '#ffc861', 'Météo', weatherPlace() ? weatherPlace().name : 'Choisir une ville'],
    ['veille', 'modes', '#7fd6e0', 'Écran de veille et modes', idle.enabled ? `Veille après ${idle.minutes === 60 ? '1 heure' : `${idle.minutes} min`}` : 'Veille désactivée'],
    ['donnees', 'save', '#4ade9a', 'Sauvegarde et restauration', last ? `Dernière sauvegarde ${whenText(last)}` : 'Aucune sauvegarde dans un fichier'],
    ['instantanes', 'copy', '#38bdf8', 'Instantanés', 'Revenir à un état antérieur des données'],
    ['rubriques', 'more', '#ff9f5a', 'Rubriques affichées', 'Afficher ou masquer'],
    ['historique', 'history', '#ffc861', 'Historique des réglages', 'Annuler un changement'],
    ['version', 'versions', '#f07ac2', 'Version et test de l\'iPad', `Version ${app.version.id}`],
    ['confidentialite', 'shield', '#7fd6e0', 'Confidentialité', 'Où sont tes données'],
  ];
  page.append(pageHeader('Réglages', { back: '#/rubriques' }),
    h('div', { class: 'list two' }, rows.map(([path, symbol, color, title, detail]) => linkRow({
      href: `#/reglages/${path}`, symbol, color, title, detail,
    }))));
  return null;
}
