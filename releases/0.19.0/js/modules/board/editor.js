// Éditeur du tableau de veille (0.18.0) : plein écran, l'écran réel au milieu (aperçu exact).
// Toucher un élément le choisit ; en bas : déplacer, agrandir, détail, style, retirer. Rien n'est enregistré
// avant « Enregistrer » (journalisé, annulable dans Réglages > Historique).
import { h, fill } from '../../core/dom.js';
import { dispatch } from '../../core/actions.js';
import { openModal } from '../../ui/modal.js';
import { button, hint, toggle } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { colorPicker } from '../../ui/colors.js';
import { glyphField } from '../../ui/glyph-field.js';
import { FONTS } from '../../ui/fonts.js';
import { photoUrl } from '../../data/media.js';
import { toast } from '../../ui/toast.js';
import {
  COLS, ROWS, KINDS, kindInfo, DETAILS, CLOCK_STYLES, ITEM_BGS, SCALES, BG_KINDS, SCENE_IDS,
  cleanScreen, cleanItem, boardConfig,
} from './model.js';
import { renderScreen } from './render.js';

const SCENE_NAMES = { auto: 'Selon l\'heure', dawn: 'Aube', day: 'Collines', sea: 'Mer', forest: 'Forêt', night: 'Nuit' };

function seg(options, value, onPick, label) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([id, text]) => h('button', {
    type: 'button', 'aria-pressed': String(String(id) === String(value)), 'data-value': String(id), onClick: (e) => {
      e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      onPick(id);
    },
  }, text)));
}
const row = (label, control) => h('div', { class: 'field' }, h('span', null, label), control);
const tool = (label, symbol, onClick, text = '') => h('button', { type: 'button', class: 'btn secondary tool', 'aria-label': label, title: label, onClick }, symbol ? icon(symbol) : null, text);
const fonts = (value, onPick) => h('div', { class: 'font-list', role: 'group', 'aria-label': 'Police' }, FONTS.map(([fid, label, family]) => {
  const el = h('button', { type: 'button', class: 'choice', 'aria-pressed': String(fid === value), 'data-font': fid || 'theme', onClick: (e) => {
    e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    onPick(fid);
  } }, label);
  if (family) el.style.fontFamily = family;
  return el;
}));

// Première place libre pour un élément de w × h cases (sinon en haut à gauche).
function freeSpot(items, w, h) {
  const taken = (x, y) => items.some((i) => x < i.x + i.w && x + w > i.x && y < i.y + i.h && y + h > i.y);
  for (let y = 0; y + h <= ROWS; y += 1) for (let x = 0; x + w <= COLS; x += 1) if (!taken(x, y)) return { x, y, w, h };
  return null;
}
// Place pour un nouvel élément : sa taille habituelle, sinon plus petite ; sinon par-dessus, en haut à gauche.
function placeFor(items, w, h) {
  return freeSpot(items, w, h) || freeSpot(items, Math.min(w, 3), Math.min(h, 2)) || freeSpot(items, 2, 1) || freeSpot(items, 1, 1);
}

// screen : écran à modifier (copie) ; isNew : ajouté à l'enregistrement.
export function openBoardEditor(screen, { isNew = false } = {}) {
  let draft = cleanScreen(JSON.parse(JSON.stringify(screen)));
  let selected = '';
  let stop = () => {};
  const stage = h('div', { class: 'vb-stage' });
  const tools = h('div', { class: 'vb-tools' });
  const name = h('input', { type: 'text', maxlength: '30', value: draft.name, 'aria-label': 'Nom du tableau', autocomplete: 'off' });
  name.addEventListener('input', () => { draft.name = name.value; });
  const root = h('div', { class: 'vb-edit', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Modifier le tableau de veille' });
  const close = () => { stop(); root.remove(); window.removeEventListener('resize', redraw); };
  const item = () => draft.items.find((i) => i.id === selected);
  const update = (patch) => {
    draft.items = draft.items.map((i) => (i.id === selected ? cleanItem({ ...i, ...patch }) : i));
    redraw();
  };

  function redraw() {
    stop();
    stage.replaceChildren();
    stop = renderScreen(stage, draft, { editing: true, selected, onPick: (id) => { selected = id; redraw(); } });
    paintTools();
  }

  function paintTools() {
    const it = item();
    if (!it) {
      fill(tools, hint(`${draft.items.length} élément${draft.items.length > 1 ? 's' : ''}. Touche un élément pour le déplacer, l'agrandir ou changer son style ; « Ajouter » pour en mettre un nouveau.`));
      return;
    }
    const [, label, , , , widgetId] = kindInfo(it.kind);
    fill(tools,
      h('strong', null, label),
      tool('Vers la gauche', 'back', () => update({ x: it.x - 1 })),
      tool('Vers la droite', 'next', () => update({ x: it.x + 1 })),
      tool('Vers le haut', '', () => update({ y: it.y - 1 }), '↑'),
      tool('Vers le bas', '', () => update({ y: it.y + 1 }), '↓'),
      tool('Moins large', '', () => update({ w: it.w - 1 }), '↔−'),
      tool('Plus large', '', () => update({ w: Math.min(COLS - it.x, it.w + 1) }), '↔+'),
      tool('Moins haut', '', () => update({ h: it.h - 1 }), '↕−'),
      tool('Plus haut', '', () => update({ h: Math.min(ROWS - it.y, it.h + 1) }), '↕+'),
      widgetId || ['nextclass', 'deadlines', 'date'].includes(it.kind) ? seg(DETAILS, it.detail, (detail) => update({ detail }), 'Niveau de détail') : null,
      it.kind === 'clock' ? seg(CLOCK_STYLES, it.style, (style) => update({ style }), 'Style de l\'heure') : null,
      button('Style…', () => openItemStyle(it), { kind: 'secondary', 'data-action': 'vb-item-style' }),
      button('Retirer', () => { draft.items = draft.items.filter((i) => i.id !== it.id); selected = ''; redraw(); }, { kind: 'danger', 'data-action': 'vb-item-remove' }),
      button('Fini', () => { selected = ''; redraw(); }, { kind: 'secondary' }));
  }

  function openItemStyle(it) {
    let v = { ...it };
    openModal(`Style : ${kindInfo(it.kind)[1]}`, (closeStyle) => [
      row('Fond de l\'élément', seg(ITEM_BGS, v.bg, (bg) => { v.bg = bg; }, 'Fond de l\'élément')),
      row('Couleur du fond (si « Couleur »)', colorPicker(v.color, (color) => { v.color = color; }, { label: 'Couleur du fond de l\'élément' })),
      row('Couleur du texte', colorPicker(v.text, (text) => { v.text = text; }, { auto: 'Celle de l\'écran', label: 'Couleur du texte de l\'élément' })),
      row('Taille du texte', seg(SCALES, v.scale, (scale) => { v.scale = scale; }, 'Taille du texte de l\'élément')),
      row('Police', fonts(v.font, (font) => { v.font = font; })),
      glyphField(v.icon, (g) => { v.icon = g; }, { label: it.kind === 'glyph' ? 'Pictogramme' : 'Icône (coin de l\'élément)', title: 'Icône de l\'élément' }),
      ['countdown', 'text'].includes(it.kind) ? row('Titre', h('input', { type: 'text', maxlength: '60', value: v.label, 'aria-label': 'Titre', onInput: (e) => { v.label = e.target.value; } })) : null,
      it.kind === 'countdown' ? row('Date', h('input', { type: 'date', value: v.date, 'aria-label': 'Date', onChange: (e) => { v.date = e.target.value; } })) : null,
      it.kind === 'text' ? row('Texte', h('textarea', { rows: '3', maxlength: '240', 'aria-label': 'Texte', value: v.note, onInput: (e) => { v.note = e.target.value; } })) : null,
      h('div', { class: 'actions end' }, button('Fermer', closeStyle, { kind: 'secondary' }),
        button('Appliquer', () => { closeStyle(); update(v); }, { 'data-action': 'vb-style-apply' })),
    ]);
  }

  function openBackground() {
    let b = { ...draft.bg };
    let text = draft.text;
    let font = draft.font;
    let dim = draft.dim;
    openModal('Fond et texte du tableau', (closeBg) => {
      const extra = h('div', { class: 'stack' });
      const paintExtra = async () => {
        const parts = [];
        if (b.kind === 'color' || b.kind === 'gradient') parts.push(row(b.kind === 'gradient' ? 'Première couleur' : 'Couleur', colorPicker(b.color, (c) => { b.color = c; }, { label: 'Couleur du fond du tableau' })));
        if (b.kind === 'gradient') parts.push(row('Seconde couleur', colorPicker(b.color2, (c) => { b.color2 = c; }, { label: 'Seconde couleur du tableau' })));
        if (b.kind === 'photo') {
          const thumb = b.photo ? await photoUrl(b.photo, { thumb: true }) : null;
          parts.push(h('div', { class: 'style-row' },
            thumb ? h('img', { class: 'style-thumb', src: thumb, alt: 'Photo choisie', width: '96', height: '72' }) : h('span', { class: 'hint' }, 'Aucune photo'),
            button('Choisir une photo', async () => {
              const { openPhotoPicker } = await import('../../ui/photos.js');
              const picked = await openPhotoPicker({ current: b.photo, allowNone: false });
              if (picked) { b.photo = picked; paintExtra(); }
            }, { kind: 'secondary', 'data-action': 'vb-photo' })),
          row('Voile', seg([['0', 'Aucun'], ['25', 'Léger'], ['45', 'Moyen'], ['65', 'Fort']], b.veil, (veil) => { b.veil = veil; }, 'Voile du tableau')));
        }
        if (b.kind === 'scene') parts.push(row('Paysage', seg(SCENE_IDS.map((id) => [id, SCENE_NAMES[id]]), b.scene, (scene) => { b.scene = scene; }, 'Paysage')));
        fill(extra, parts);
      };
      paintExtra();
      return [
        row('Fond', seg(BG_KINDS, b.kind, (kind) => { b.kind = kind; paintExtra(); }, 'Fond du tableau')),
        extra,
        row('Couleur du texte', colorPicker(text, (c) => { text = c; }, { auto: 'Automatique', label: 'Couleur du texte du tableau' })),
        row('Police', fonts(font, (f) => { font = f; })),
        h('div', { class: 'setting' }, h('div', null, h('strong', null, 'Atténuer la nuit'), h('small', null, 'Entre le début de la nuit et le début du jour (Apparence).')),
          (() => { const sw = toggle('Atténuer la nuit', dim, (value) => { dim = value; sw.setAttribute('aria-checked', String(value)); }); return sw; })()),
        h('div', { class: 'actions end' }, button('Fermer', closeBg, { kind: 'secondary' }),
          button('Appliquer', () => { closeBg(); draft = cleanScreen({ ...draft, bg: b, text, font, dim }); redraw(); }, { 'data-action': 'vb-bg-apply' })),
      ];
    });
  }

  function openAdd() {
    openModal('Ajouter un élément', (closeAdd) => [
      h('div', { class: 'vb-kinds' }, KINDS.map(([kind, label, w, hgt]) => button(label, () => {
        const spot = placeFor(draft.items, w, hgt);
        if (!spot) toast('Plus de place libre : l\'élément est posé par-dessus. Déplace-le, ou retire ou rétrécis un autre élément.');
        const added = cleanItem({ kind, x: 0, y: 0, w, h: hgt, ...(spot || {}), bg: kind === 'clock' || kind === 'date' ? 'none' : 'glass' }, draft.items.length);
        draft.items = draft.items.concat(added);
        selected = added.id;
        closeAdd();
        redraw();
      }, { kind: 'secondary', 'data-kind': kind }))),
      hint('Les éléments reprennent les blocs de l\'accueil ; le niveau de détail choisit leur taille (compact, normal, détaillé).'),
      h('div', { class: 'actions end' }, button('Fermer', closeAdd, { kind: 'secondary' })),
    ]);
  }

  async function save() {
    draft = cleanScreen({ ...draft, name: name.value });
    const config = boardConfig();
    const screens = isNew ? config.screens.concat(draft) : config.screens.map((s) => (s.id === draft.id ? draft : s));
    await dispatch('veille.set', { screens, rules: config.rules });
    close();
    toast('Tableau de veille enregistré.');
  }

  root.append(
    h('div', { class: 'vb-top' }, name,
      button('Ajouter', openAdd, { symbol: 'plus', 'data-action': 'vb-add' }),
      button('Fond et texte', openBackground, { kind: 'secondary', 'data-action': 'vb-bg' }),
      h('span', { class: 'grow' }),
      button('Annuler', close, { kind: 'secondary', 'data-action': 'vb-cancel' }),
      button('Enregistrer', () => save().catch((e) => toast(`Non enregistré : ${e.message}`)), { 'data-action': 'vb-save' })),
    stage, tools);
  document.body.append(root);
  window.addEventListener('resize', redraw);
  redraw();
  return close;
}
