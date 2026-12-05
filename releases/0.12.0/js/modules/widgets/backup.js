// Bloc « Sauvegarde » : rappelle de sauvegarder dans un fichier.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { daysSince, whenText } from '../../core/dates.js';
import { getMeta } from '../../data/db.js';
import { buildDump } from '../../data/backup.js';
import { isEmpty } from '../../data/format.js';
import { linkButton, notice } from '../../ui/page.js';

export const BACKUP_EVERY_DAYS = 7;

async function backupState() {
  const last = await getMeta('lastBackupAt');
  if (last) {
    const late = daysSince(last) >= BACKUP_EVERY_DAYS;
    return { kind: late ? 'warn' : 'ok', late, text: `Dernière sauvegarde ${whenText(last)}.${late ? ' Pense à en refaire une.' : ''}` };
  }
  if (isEmpty(await buildDump())) return { kind: '', late: false, text: 'Rien à sauvegarder pour l\'instant.' };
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
