// Bloc « Musique » (J12) : raccourcis Spotify et sons d'ambiance d'un toucher.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { linkButton } from '../../ui/page.js';
import { musicConfig } from '../music/model.js';
import { playlistTile, soundButtons } from '../music/index.js';

export async function render(body, { options: chosen = {} } = {}) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Musique'), view);
  let sounds = null;
  function paint() {
    if (sounds) sounds.off();
    const c = musicConfig();
    sounds = soundButtons();
    fill(view,
      c.playlists.length ? h('div', { class: 'mu-grid mu-small' }, c.playlists.slice(0, chosen.count || 4).map((p) => playlistTile(p, { edit: false })))
        : h('a', { class: 'btn', href: 'spotify:' }, 'Ouvrir Spotify'),
      sounds.box,
      h('div', { class: 'actions' }, linkButton('Musique', '#/musique', { kind: 'secondary' })));
  }
  paint();
  const off = on('settings', (id) => { if (id === 'music') paint(); });
  return () => { off(); if (sounds) sounds.off(); };
}
