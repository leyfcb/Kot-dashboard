// Diagnostic J0 : point d'entrée de la version.
import { h, button, loadResults, results, order, onResults } from './ui.js';
import * as device from './tests-device.js';
import * as versions from './tests-version.js';
import * as files from './tests-files.js';
import * as media from './tests-media.js';
import * as touch from './tests-touch.js';

const SECTIONS = [
  ['Installation et données', device],
  ['Mises à jour et secours', versions],
  ['Fichiers, calendrier, photos', files],
  ['Son, minuteurs, musique, météo', media],
  ['Toucher et affichage', touch],
];
const MARKS = { ok: '[OK]', ko: '[ÉCHEC]', warn: '[À VOIR]', todo: '[À FAIRE]' };

export const isStandalone = () => window.navigator.standalone === true
  || window.matchMedia('(display-mode: standalone)').matches;

function buildReport(version) {
  const lines = [
    'KOT DASHBOARD — rapport de test J0',
    `Date : ${new Date().toLocaleString('fr-BE')}`,
    `Version : ${version.id}`,
    `Navigateur : ${navigator.userAgent}`,
    `Écran : ${window.screen.width}×${window.screen.height} @${window.devicePixelRatio}x · fenêtre ${window.innerWidth}×${window.innerHeight}`,
    `Ouvert depuis l'icône : ${isStandalone() ? 'oui' : 'non'}`,
    '',
  ];
  order.forEach(({ id, title }) => {
    const r = results.get(id);
    lines.push(`${MARKS[r ? r.status : 'todo']} ${title}${r && r.detail ? ` — ${r.detail}` : ''}`);
  });
  return lines.join('\n');
}

function reportSection(version) {
  const area = h('textarea', { readonly: true, rows: '14', 'aria-label': 'Rapport de test' });
  const note = h('p', { class: 'detail', 'aria-live': 'polite' });
  const refresh = () => { area.value = buildReport(version); };
  const copy = () => {
    refresh();
    const manual = () => { area.focus(); area.select(); note.textContent = 'Sélectionne le texte puis « Copier ».'; };
    if (!navigator.clipboard) { manual(); return; }
    navigator.clipboard.writeText(area.value)
      .then(() => { note.textContent = 'Rapport copié. Colle-le dans la conversation Claude.'; })
      .catch(manual);
  };
  const share = () => {
    refresh();
    if (!navigator.share) { copy(); return; }
    navigator.share({ text: area.value }).catch(() => {});
  };
  const el = h('section', { id: 'rapport' },
    h('h2', null, 'Rapport à m\'envoyer'),
    h('div', { class: 'card' },
      h('p', { class: 'help' }, 'Il ne contient ni photo, ni ville, ni donnée personnelle.'),
      h('div', { class: 'actions' }, button('Copier le rapport', copy), button('Partager', share, true)),
      note, area));
  return { el, refresh };
}

export async function start(ctx) {
  await loadResults();
  const progress = h('p', { class: 'progress' });
  const report = reportSection(ctx.version);
  const header = h('header', { class: 'top' },
    h('div', null,
      h('h1', null, 'KOT · Test de ton iPad'),
      h('p', { class: 'version' }, `Version ${ctx.version.id} — ${ctx.version.label}`)),
    progress,
    button('Rapport', () => { report.refresh(); report.el.scrollIntoView(); }));

  const main = h('main', null);
  if (!isStandalone()) {
    main.append(h('div', { class: 'banner' },
      h('strong', null, 'Installe d\'abord l\'application. '),
      'Dans Safari : bouton Partager, puis « Sur l\'écran d\'accueil ». Ouvre ensuite KOT depuis son icône : ses données sont séparées de celles de Safari.'));
  }

  const update = () => {
    const done = order.filter(({ id }) => results.has(id) && results.get(id).status !== 'todo').length;
    progress.textContent = `${done} / ${order.length} vérifiés`;
    report.refresh();
  };

  ctx.root.append(header, main);
  SECTIONS.forEach(([title, module]) => {
    const grid = h('div', { class: 'grid' });
    main.append(h('section', null, h('h2', null, title), grid));
    try {
      module.register(grid, ctx);
    } catch (e) {
      grid.append(h('p', { class: 'banner' }, `Section en erreur : ${e.message}`));
    }
  });
  main.append(report.el);
  onResults(update);
  update();
  ctx.confirmBoot();
}
