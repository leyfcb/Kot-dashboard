// KOT Dashboard : point d'entrée de la version.
import { data } from './data/db.js';
import { loadSettings } from './data/settings.js';
import { versionSnapshot, dailySnapshot } from './data/snapshots.js';
import { registerActions } from './core/register.js';
import { startTheme } from './core/theme.js';
import { everyMinute } from './core/clock.js';
import { startIdle } from './core/idle.js';
import { startLag } from './core/lag.js';
import { dayKey } from './core/dates.js';
import { createRouter } from './core/router.js';
import { moduleById, moduleByPath, isEnabled } from './core/modules.js';
import { buildShell } from './ui/nav.js';
import { closeModal } from './ui/modal.js';
import { toastError, showFlash } from './ui/toast.js';

async function resolve({ section, page }, app) {
  const module = moduleByPath(section) || moduleById('home');
  if (!isEnabled(module) || module.soon) {
    const placeholder = await import('./modules/placeholder.js');
    return (element) => placeholder.render(element, module);
  }
  const view = await module.load();
  return (element) => view.render(element, app, page);
}

const snapshotError = (e) => toastError(new Error(`Instantané impossible : ${e.message}`));

export async function start(ctx) {
  // Si la base ne s'ouvre pas, l'erreur remonte au lanceur (mode secours).
  await data.open();
  // Copie des données avant que cette version ne modifie quoi que ce soit.
  let problem = null;
  try { await versionSnapshot(ctx.version.id); } catch (e) { problem = e; }
  await loadSettings();
  registerActions();
  startTheme();

  const shell = buildShell(ctx.root);
  const router = createRouter(shell.outlet, (path) => resolve(path, ctx), (path) => {
    const module = moduleByPath(path.section) || moduleById('home');
    shell.select(module.id);
    document.title = `${module.label} · KOT`;
  });
  window.addEventListener('hashchange', closeModal);

  if (!(await router.render())) {
    window.history.replaceState(null, '', '#/accueil');
    if (!(await router.render())) throw new Error('La page d\'accueil ne peut pas s\'afficher.');
  }
  ctx.confirmBoot();

  window.addEventListener('unhandledrejection', (event) => {
    toastError(new Error(`Erreur : ${(event.reason && event.reason.message) || event.reason}`));
  });
  // Demande à Safari de ne pas effacer les données (sans garantie).
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  showFlash();
  startIdle();
  startLag();
  if (problem) snapshotError(problem);
  let done = '';
  let busy = false;
  everyMinute(() => {
    const today = dayKey();
    if (done === today || busy) return;
    busy = true;
    dailySnapshot(ctx.version.id)
      .then((made) => { if (made) done = today; })
      .catch((e) => { done = today; snapshotError(e); })
      .finally(() => { busy = false; });
  });
}
