// Bloc « Notes rapides » : S, 1 note ; M, 3 ; L, 5.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { all, isLive } from '../../data/repo.js';
import { openNoteEditor } from '../../ui/note-editor.js';
import { button, linkButton } from '../../ui/page.js';

const COUNT = { S: 1, M: 3, L: 5 };

export async function render(body, { size, options: chosen = {} }) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Notes rapides'), view);

  async function paint() {
    const rows = (await all('notes')).filter(isLive).sort((a, b) => b.updatedAt - a.updatedAt);
    fill(view,
      rows.length
        ? h('ul', { class: 'excerpts' }, rows.slice(0, chosen.count || COUNT[size]).map((n) => h('li', null, h('p', { class: 'clamp' }, n.text))))
        : h('p', null, 'Aucune note.'),
      h('div', { class: 'actions' },
        button('Nouvelle note', () => openNoteEditor(), { symbol: 'plus' }),
        linkButton(rows.length > COUNT[size] ? `Tout voir (${rows.length})` : 'Ouvrir', '#/notes', { kind: 'secondary' })));
  }

  await paint();
  return on('data', (store) => { if (store === 'notes') paint().catch(console.error); });
}
