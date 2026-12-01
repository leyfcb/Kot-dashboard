// Mise à jour, retour arrière, mode secours.
import * as db from './db.js';
import { h, card, button, yesNo, results } from './ui.js';

const BASE = '0.1.2';
const NEXT = '0.1.3';
const BROKEN = '0.1.9';

async function miseAJour(grid, ctx) {
  const c = card(grid, 'update', 'Mise à jour et retour arrière',
    `Installe la ${NEXT} (la couleur change), puis reviens à la ${BASE}. Tes réponses doivent rester.`);
  const here = ctx.version.id;
  const target = here === BASE ? NEXT : BASE;
  c.actions.append(button(here === BASE ? `Installer la ${NEXT}` : `Revenir à la ${BASE}`, () => {
    c.info('Téléchargement complet avant activation…');
    ctx.switchTo(target).catch((e) => c.info(`Impossible (connexion requise la première fois) : ${e.message}`));
  }));
  if (here === NEXT) {
    await db.setMeta('saw-next', true);
    c.set('todo', `Version ${NEXT} active. Reviens maintenant à la ${BASE}.`);
  } else if (await db.getMeta('saw-next')) {
    c.set('ok', 'Passage à la nouvelle version et retour réussis, données conservées.');
  }
}

async function secours(grid, ctx) {
  const c = card(grid, 'rescue', 'Mode secours',
    'Charge une version volontairement en panne. Sur l\'écran de secours, touche « Revenir à la version… ».');
  c.actions.append(button('Simuler une panne', () => {
    ctx.prepare(BROKEN)
      .then(() => db.setMeta('rescue-pending', true))
      .then(() => ctx.switchTo(BROKEN))
      .catch((e) => c.info(`Impossible : ${e.message}`));
  }));
  if (await db.getMeta('rescue-pending')) {
    await db.setMeta('rescue-pending', false);
    c.set('ok', 'Retour depuis une version en panne réussi.');
  }
}

function page(grid) {
  const c = card(grid, 'recovery', 'Page de secours',
    'Exporte les données sans passer par l\'application. Enregistre le fichier dans Fichiers, puis reviens ici.');
  c.actions.append(h('a', { class: 'btn', href: 'recovery.html' }, 'Ouvrir la page'));
  if (!results.has('recovery')) yesNo(c, 'Le fichier a-t-il été enregistré ?', 'Export de secours enregistré.', 'Export de secours impossible.');
}

export function register(grid, ctx) {
  miseAJour(grid, ctx).catch((e) => console.warn(e));
  secours(grid, ctx).catch((e) => console.warn(e));
  page(grid);
}
