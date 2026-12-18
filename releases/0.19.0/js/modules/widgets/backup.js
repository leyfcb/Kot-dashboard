// Bloc « Sauvegarde » : rappelle de sauvegarder dans un fichier.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { daysSince, whenText } from '../../core/dates.js';
import { getMeta } from '../../data/db.js';
import { data, PRIVATE_STORES } from '../../data/db.js';
import { linkButton, notice } from '../../ui/page.js';

export const BACKUP_EVERY_DAYS = 7;

// Y a-t-il quelque chose à sauvegarder ? Avant la 0.14.2, toute la base était relue à chaque toucher
// (très lent sur l'iPad mini 4) ; on compte maintenant les éléments, une fois qu'il y en a, on ne recompte plus.
let filled = false;
async function hasData() {
  if (filled) return true;
  const names = (await data.storeNames()).filter((n) => !PRIVATE_STORES.includes(n));
  const counts = await data.transaction(names, 'readonly', (tx, done) => {
    const found = {};
    names.forEach((n) => { const r = tx.objectStore(n).count(); r.onsuccess = () => { found[n] = r.result; }; });
    done(found);
  });
  filled = Object.values(counts).some((c) => c > 0);
  return filled;
}

async function backupState() {
  const last = await getMeta('lastBackupAt');
  if (last) {
    const late = daysSince(last) >= BACKUP_EVERY_DAYS;
    return { kind: late ? 'warn' : 'ok', late, text: `Dernière sauvegarde ${whenText(last)}.${late ? ' Pense à en refaire une.' : ''}` };
  }
  if (!(await hasData())) return { kind: '', late: false, text: 'Rien à sauvegarder pour l\'instant.' };
  return { kind: 'warn', late: true, text: 'Aucune sauvegarde dans un fichier pour l\'instant.' };
}

export async function render(body) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Sauvegarde'), view);

  async function paint() {
    const state = await backupState();
    fill(view, state.kind ? notice(state.text, state.kind) : h('p', null, state.text),
      h('div', { class: 'actions' }, linkButton('Sauvegarder', '#/reglages/donnees', { kind: state.late ? '' : 'secondary', symbol: 'save' })));
  }

  await paint();
  return on('data', () => paint().catch(console.error));
}
