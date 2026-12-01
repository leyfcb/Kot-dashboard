// Accueil provisoire : heure, sauvegarde, notes. Le tableau de bord arrive en J2.
import { h, fill } from '../core/dom.js';
import { on } from '../core/bus.js';
import { everyMinute } from '../core/clock.js';
import { daysSince, longDate, timeText, whenText } from '../core/dates.js';
import { MODULES, moduleById, isEnabled } from '../core/modules.js';
import { all, isLive } from '../data/repo.js';
import { getMeta } from '../data/db.js';
import { buildDump } from '../data/backup.js';
import { isEmpty } from '../data/format.js';
import { openNoteEditor } from '../ui/note-editor.js';
import { button, card, hint, linkButton, notice, pageHeader } from '../ui/page.js';
import { icon } from '../ui/icons.js';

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

export async function render(page) {
  const time = h('p', { class: 'clock' });
  const date = h('p', { class: 'today' });
  const backup = h('div', { class: 'flow' });
  const notes = h('div', { class: 'flow' });
  const grid = h('div', { class: 'grid' });
  const soon = MODULES.filter((m) => m.milestone && isEnabled(m));

  page.append(
    pageHeader('Accueil', { actions: h('a', { class: 'btn secondary', href: '#/reglages' }, icon('settings'), 'Réglages') }),
    h('div', { class: 'hero' }, time, date),
    grid);
  grid.append(card('Sauvegarde', backup));
  if (isEnabled(moduleById('notes'))) grid.append(card('Notes rapides', notes));
  grid.append(card('En construction',
    h('p', null, 'Le tableau de bord personnalisable, la météo et le mode Horloge arrivent au jalon J2.'),
    soon.length ? h('ul', { class: 'plan' }, soon.map((m) => h('li', { class: 'tag' }, `${m.label} · ${m.milestone}`))) : null,
    hint('Les rubriques en pointillés dans le menu ne sont pas encore utilisables.')));

  async function paintBackup() {
    const state = await backupState();
    fill(backup, state.kind ? notice(state.text, state.kind) : h('p', null, state.text),
      h('div', { class: 'actions' }, linkButton('Sauvegarder', '#/reglages/donnees', { kind: state.late ? '' : 'secondary', symbol: 'save' })));
  }

  async function paintNotes() {
    const rows = (await all('notes')).filter(isLive).sort((a, b) => b.updatedAt - a.updatedAt);
    fill(notes,
      rows.length
        ? h('ul', { class: 'excerpts' }, rows.slice(0, 3).map((n) => h('li', null, h('p', { class: 'clamp' }, n.text))))
        : h('p', null, 'Aucune note.'),
      h('div', { class: 'actions' },
        button('Nouvelle note', () => openNoteEditor(), { symbol: 'plus' }),
        linkButton(rows.length > 3 ? `Tout voir (${rows.length})` : 'Ouvrir', '#/notes', { kind: 'secondary' })));
  }

  const stopClock = everyMinute((now) => {
    time.textContent = timeText(now);
    date.textContent = longDate(now);
  });
  const stopData = on('data', (store) => {
    if (store === 'notes') paintNotes().catch(console.error);
    paintBackup().catch(console.error);
  });
  await Promise.all([paintBackup(), paintNotes()]);
  return () => { stopClock(); stopData(); };
}
