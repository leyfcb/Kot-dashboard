// Choix d'une photo (0.17.0) : celles déjà dans KOT, ou une nouvelle prise dans l'app Photos.
// S'ouvre par-dessus une fenêtre de saisie sans la fermer. Renvoie l'id choisi, null (« Aucune photo ») ou undefined.
import { h, fill } from '../core/dom.js';
import { button } from './page.js';
import { listPhotos, addPhoto, removePhoto, photoUrl, MAX_PHOTOS } from '../data/media.js';

const mega = (bytes) => `${(bytes / 1048576).toFixed(1).replace('.', ',')} Mo`;

export function openPhotoPicker({ title = 'Choisir une photo', current = '', allowNone = true } = {}) {
  return new Promise((resolve) => {
    let chosen = current || '';
    let confirming = '';
    const grid = h('div', { class: 'ph-grid' });
    const status = h('p', { class: 'hint' });
    const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
    const file = h('input', { type: 'file', accept: 'image/*', class: 'sr-only', 'aria-label': 'Ajouter une photo' });
    const overlay = h('div', { class: 'gp', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
    const onKey = (event) => { if (event.key === 'Escape') { event.stopPropagation(); finish(undefined); } };
    function finish(value) {
      overlay.remove();
      window.removeEventListener('keydown', onKey, true);
      resolve(value);
    }
    const fail = (e) => { problem.hidden = false; problem.textContent = e.message; };

    async function paint() {
      const list = await listPhotos();
      const total = list.reduce((s, p) => s + (p.size || 0), 0);
      status.textContent = list.length
        ? `${list.length} photo${list.length > 1 ? 's' : ''} sur ${MAX_PHOTOS} · ${mega(total)}. Chaque photo est réduite à l'import pour rester légère.`
        : 'Aucune photo pour l\'instant : ajoute-en une depuis l\'app Photos.';
      const tiles = await Promise.all(list.map(async (p) => {
        const img = h('img', { alt: '', src: (await photoUrl(p.id, { thumb: true })) || '', decoding: 'async' });
        const pick = h('button', {
          type: 'button', class: 'ph-item', 'aria-pressed': String(p.id === chosen), 'aria-label': `Photo ${p.name || ''}`, 'data-photo': p.id,
          onClick: () => { chosen = p.id; confirming = ''; paint().catch(fail); },
        }, img);
        const remove = confirming === p.id
          ? button('Confirmer', async () => {
            try { await removePhoto(p.id); if (chosen === p.id) chosen = ''; confirming = ''; await paint(); } catch (e) { fail(e); }
          }, { kind: 'danger', 'data-action': 'photo-remove-confirm' })
          : button('Retirer', () => { confirming = p.id; paint().catch(fail); }, { kind: 'secondary', 'data-action': 'photo-remove' });
        return h('div', { class: 'ph-tile' }, pick, remove);
      }));
      fill(grid, tiles);
    }

    file.addEventListener('change', async () => {
      const picked = file.files && file.files[0];
      file.value = '';
      if (!picked) return;
      problem.hidden = true;
      status.textContent = 'Réduction de la photo…';
      try {
        chosen = await addPhoto(picked);
        await paint();
      } catch (e) { fail(e); paint().catch(fail); }
    });

    overlay.append(h('div', { class: 'gp-box' },
      h('div', { class: 'gp-head' }, h('h2', null, title), h('div', { class: 'actions' },
        allowNone ? button('Aucune photo', () => finish(null), { kind: 'secondary', 'data-action': 'photo-none' }) : null,
        button('Fermer', () => finish(undefined), { kind: 'secondary' }),
        button('Choisir', () => finish(chosen || undefined), { 'data-action': 'photo-choose' }))),
      h('div', { class: 'actions' }, h('label', { class: 'btn secondary', 'data-action': 'photo-add' }, 'Ajouter une photo', file)),
      problem, status, grid));
    window.addEventListener('keydown', onKey, true);
    document.body.append(overlay);
    paint().catch(fail);
  });
}
