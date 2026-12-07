// Fenêtre « Style du bloc » (0.17.0), ouverte depuis « Personnaliser ». Aperçu immédiat ; rien n'est
// enregistré avant « Enregistrer » ; chaque enregistrement est annulable (Réglages > Historique).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { widgetById } from '../../core/widgets.js';
import { openModal } from '../../ui/modal.js';
import { button, hint, toggle } from '../../ui/page.js';
import { colorPicker } from '../../ui/colors.js';
import { glyph } from '../../ui/glyph.js';
import { FONTS } from '../../ui/fonts.js';
import { photoUrl } from '../../data/media.js';
import {
  BACKGROUNDS, ANGLES, VEILS, TONES, SCALES, HEIGHTS, RADII, COUNTS, PARTS, COUNTABLE,
  widgetStyle, cleanStyle, applyStyle, decorateTitle,
} from './style.js';

const TABS = [['bg', 'Fond'], ['text', 'Texte'], ['icon', 'Icône'], ['shape', 'Forme'], ['content', 'Contenu']];

function seg(options, value, onPick, label) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([id, text]) => h('button', {
    type: 'button', 'aria-pressed': String(String(id) === String(value)), 'data-value': String(id), onClick: (e) => {
      e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      onPick(id);
    },
  }, text)));
}
const row = (label, control) => h('div', { class: 'field' }, h('span', null, label), control);

export function openStyleEditor(id) {
  const widget = widgetById(id);
  if (!widget) return;
  let style = widgetStyle(id);
  let tab = 'bg';
  const preview = h('div', { class: 'style-preview' });
  const tabs = h('div', { class: 'seg style-tabs', role: 'group', 'aria-label': 'Réglages du style' });
  const panel = h('div', { class: 'stack' });
  const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
  const set = (change, repaint = false) => {
    style = cleanStyle({ ...style, ...change }, id);
    showPreview();
    if (repaint) paint();
  };

  function showPreview() {
    const body = h('div', { class: 'widget-body' }, h('h2', null, widget.label),
      h('p', null, 'Exemple de texte du bloc'), h('small', null, 'Texte secondaire'));
    const card = h('section', { class: 'card widget size-m', 'data-widget': id }, body);
    applyStyle(card, style);
    decorateTitle(body, style);
    fill(preview, card);
  }

  async function photoBox() {
    const thumb = style.photo ? await photoUrl(style.photo, { thumb: true }) : null;
    return h('div', { class: 'style-row' },
      thumb ? h('img', { class: 'style-thumb', src: thumb, alt: 'Photo choisie', width: '96', height: '72' }) : h('span', { class: 'hint' }, 'Aucune photo choisie'),
      button(style.photo ? 'Changer de photo' : 'Choisir une photo', async () => {
        const { openPhotoPicker } = await import('../../ui/photos.js');
        const picked = await openPhotoPicker({ current: style.photo, allowNone: false });
        if (picked) set({ photo: picked }, true);
      }, { kind: 'secondary', 'data-action': 'style-photo' }));
  }

  async function paint() {
    fill(tabs, TABS.map(([key, label]) => h('button', {
      type: 'button', 'aria-pressed': String(key === tab), 'data-tab': key, onClick: () => { tab = key; paint(); },
    }, label)));
    let content;
    if (tab === 'bg') {
      content = [row('Fond', seg(BACKGROUNDS, style.bg, (bg) => set({ bg }, true), 'Type de fond'))];
      if (style.bg === 'color') content.push(row('Couleur', colorPicker(style.color, (color) => set({ color }), { label: 'Couleur du fond' })));
      if (style.bg === 'gradient') {
        content.push(row('Première couleur', colorPicker(style.color, (color) => set({ color }), { label: 'Première couleur' })),
          row('Seconde couleur', colorPicker(style.color2, (color2) => set({ color2 }), { label: 'Seconde couleur' })),
          row('Direction', seg(ANGLES, style.angle, (angle) => set({ angle }), 'Direction du dégradé')));
      }
      if (style.bg === 'photo') {
        content.push(await photoBox(),
          row('Voile (lisibilité du texte)', seg(VEILS, style.veil, (veil) => set({ veil }), 'Voile')),
          row('Teinte du voile', seg(TONES, style.tone, (tone) => set({ tone }), 'Teinte du voile')),
          hint('Pas d\'effet de flou : trop lourd pour l\'iPad mini 4. Le voile garde le texte lisible.'));
      }
      if (!style.bg) content.push(hint('Le bloc garde la couleur prévue par le thème.'));
    } else if (tab === 'text') {
      content = [
        row('Couleur du texte', colorPicker(style.text, (text) => set({ text }), { auto: 'Automatique (lisible)', label: 'Couleur du texte' })),
        row('Taille du texte', seg(SCALES, style.scale, (scale) => set({ scale }), 'Taille du texte')),
        row('Police', h('div', { class: 'font-list', role: 'group', 'aria-label': 'Police' }, FONTS.map(([fid, label, family]) => {
          const el = h('button', { type: 'button', class: 'choice', 'aria-pressed': String(fid === style.font), 'data-font': fid || 'theme', onClick: () => set({ font: fid }, true) }, label);
          if (family) el.style.fontFamily = family;
          return el;
        }))),
        hint('Polices déjà installées sur l\'iPad : rien à télécharger.'),
      ];
    } else if (tab === 'icon') {
      content = [
        h('div', { class: 'style-row' },
          style.icon ? glyph(style.icon, { label: 'Icône choisie' }) : h('span', { class: 'hint' }, 'Aucune icône'),
          button(style.icon ? 'Changer d\'icône' : 'Choisir une icône', async () => {
            const { openGlyphPicker } = await import('../../ui/glyph-picker.js');
            const picked = await openGlyphPicker({ title: `Icône du bloc « ${widget.label} »`, current: style.icon });
            if (picked !== undefined) set({ icon: picked }, true);
          }, { kind: 'secondary', 'data-action': 'style-icon' })),
        row('Titre', toggle('Afficher le titre', style.title, (title) => set({ title }, true))),
      ];
    } else if (tab === 'shape') {
      content = [
        row('Hauteur', seg(HEIGHTS, style.height, (height) => set({ height }), 'Hauteur')),
        row('Arrondi', seg(RADII, style.radius, (radius) => set({ radius }), 'Arrondi')),
        hint('La largeur (petit, moyen, grand) et la place se règlent avec les boutons du bloc.'),
      ];
    } else {
      const parts = (PARTS[id] || []).concat([['buttons', 'Boutons']]);
      content = [
        h('ul', { class: 'entries' }, parts.map(([part, label]) => h('li', { 'data-part': part },
          h('div', null, h('strong', null, label)),
          toggle(`Afficher : ${label}`, !style.hide.includes(part), (shown) => set({ hide: shown ? style.hide.filter((p) => p !== part) : style.hide.concat(part) }, true))))),
        COUNTABLE.includes(id) ? row('Nombre de lignes', seg(COUNTS, style.count, (count) => set({ count }), 'Nombre de lignes')) : null,
      ];
    }
    fill(panel, content);
  }

  openModal(`Style : ${widget.label}`, (close) => {
    paint().catch((e) => { problem.hidden = false; problem.textContent = e.message; });
    showPreview();
    const save = async (value) => {
      try {
        await dispatch('widget.style', { id, style: value });
        close();
      } catch (e) {
        problem.hidden = false;
        problem.textContent = `Non enregistré : ${e.message}`;
      }
    };
    return [preview, tabs, panel, problem, h('div', { class: 'actions end' },
      button('Par défaut', () => save(null), { kind: 'secondary', 'data-action': 'style-reset' }),
      button('Fermer', close, { kind: 'secondary' }),
      button('Enregistrer', () => save(style), { 'data-action': 'style-save' }))];
  });
}

