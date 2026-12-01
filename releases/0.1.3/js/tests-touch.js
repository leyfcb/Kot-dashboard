// Déplacement au doigt, fluidité, orientations.
import * as db from './db.js';
import { h, card, button } from './ui.js';

function glisser(grid) {
  const c = card(grid, 'drag', 'Déplacer un bloc', 'Fais glisser le bloc jusqu\'à la zone en pointillés (futur tableau de bord).');
  const block = h('div', { class: 'drag-block' }, 'Bloc');
  const target = h('div', { class: 'drag-target' }, 'Ici');
  c.actions.append(h('div', { class: 'drag-zone' }, block, target));
  let origin = null;
  block.addEventListener('pointerdown', (e) => {
    origin = { x: e.clientX, y: e.clientY };
    block.setPointerCapture(e.pointerId);
  });
  block.addEventListener('pointermove', (e) => {
    if (origin) block.style.transform = `translate(${e.clientX - origin.x}px, ${e.clientY - origin.y}px)`;
  });
  const end = (e) => {
    if (!origin) return;
    origin = null;
    const box = target.getBoundingClientRect();
    const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
    block.style.transform = '';
    if (inside) c.set('ok', 'Le déplacement au doigt fonctionne.');
    else c.info('Pas encore dans la zone, réessaie.');
  };
  block.addEventListener('pointerup', end);
  block.addEventListener('pointercancel', () => { origin = null; block.style.transform = ''; c.info('Geste interrompu par l\'iPad.'); });
}

function fluidite(grid) {
  const c = card(grid, 'fps', 'Fluidité des animations', '40 formes animées pendant 4 secondes.');
  const stage = h('div', { class: 'stage' });
  let running = false;
  c.actions.append(button('Mesurer', () => {
    if (running) return;
    running = true;
    const dots = Array.from({ length: 40 }, () => h('i', null));
    stage.replaceChildren(...dots);
    const times = [];
    const start = performance.now();
    const frame = (now) => {
      times.push(now);
      dots.forEach((d, i) => {
        const a = now / 500 + i / 3;
        d.style.transform = `translate(${(i / 40) * (stage.clientWidth - 16)}px, ${30 + Math.sin(a) * 28}px)`;
      });
      if (now - start < 4000) { requestAnimationFrame(frame); return; }
      running = false;
      stage.replaceChildren();
      if (times.length < 2) { c.set('warn', 'Mesure impossible, recommence en restant sur l\'écran.'); return; }
      const gaps = times.slice(1).map((t, i) => t - times[i]);
      const fps = Math.round(1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
      c.set(fps >= 45 ? 'ok' : 'warn', `${fps} images/s, plus longue image ${Math.round(Math.max(...gaps))} ms.`);
    };
    requestAnimationFrame(frame);
  }), stage);
}

function orientation(grid) {
  const c = card(grid, 'orientation2', 'Paysage et portrait',
    'Tourne l\'iPad dans les deux sens (désactive le verrou de rotation). Vérifie que rien ne dépasse.');
  const note = async () => {
    // Lues ensemble, avant toute attente : elles correspondent au même instant.
    const width = window.innerWidth;
    const height = window.innerHeight;
    const seen = (await db.getMeta('orientations2')) || {};
    seen[height > width ? 'portrait' : 'paysage'] = `${width}×${height}`;
    await db.setMeta('orientations2', seen);
    const text = Object.entries(seen).map(([k, v]) => `${k} ${v}`).join(', ');
    c.set(seen.paysage && seen.portrait ? 'ok' : 'todo', `Vu : ${text}.`);
  };
  const safe = () => note().catch((e) => c.info(e.message));
  let timer = null;
  const later = () => { clearTimeout(timer); timer = setTimeout(safe, 700); };
  window.addEventListener('resize', later);
  window.addEventListener('orientationchange', later);
  safe();
}

export function register(grid) {
  glisser(grid);
  fluidite(grid);
  orientation(grid);
}
