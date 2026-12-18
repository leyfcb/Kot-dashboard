// Tableau de veille (0.18.0) : écran de veille composé librement sur une grille de 12 × 8 cases.
// Réglage « veille:board » : { screens: [écran], rules: { default, morning, classday, evening, blocus } }.
// Écran : { id, name, bg: { kind: theme|color|gradient|photo|scene, color, color2, angle, photo, veil, tone, scene },
//           text, font, items: [élément] }.
// Élément : { id, kind, x, y, w, h, detail: S|M|L, style: clock|…, bg: glass|none|color, color, text, font, scale,
//             icon, label, date, note }. Tout est vérifié ici : une valeur inconnue revient à sa valeur de départ.
import { getSetting } from '../../data/settings.js';
import { cleanGlyph, cleanColor } from '../../ui/glyph.js';
import { knownFont } from '../../ui/fonts.js';

export const BOARD_KEY = 'veille:board';
export const COLS = 12;
export const ROWS = 8;

// [type, nom, largeur, hauteur, page ouverte d'un toucher, bloc de l'accueil réutilisé]
export const KINDS = [
  ['clock', 'Heure', 5, 3, '', ''],
  ['date', 'Date', 4, 1, '#/agenda', ''],
  ['weather', 'Météo', 4, 3, '#/reglages/meteo', 'weather'],
  ['nextclass', 'Cours en cours et suivant', 4, 2, '#/agenda', ''],
  ['today', 'Aujourd\'hui (agenda)', 4, 4, '#/agenda', 'agenda'],
  ['tasks', 'Tâches', 4, 4, '#/taches', 'tasks'],
  ['deadlines', 'Échéances et examens', 4, 3, '#/etudes', ''],
  ['habits', 'Habitudes du jour', 4, 3, '#/habitudes', 'habits'],
  ['reminders', 'À ne pas oublier', 4, 3, '#/agenda', 'reminders'],
  ['studies', 'Études', 6, 3, '#/etudes', 'studies'],
  ['blocus', 'Blocus du jour', 4, 3, '#/blocus', 'blocus'],
  ['budget', 'Budget', 3, 3, '#/budget', 'budget'],
  ['meals', 'Repas et courses', 4, 3, '#/cuisine', 'kitchen'],
  ['extras', 'Au kot', 4, 3, '#/extras', 'extras'],
  ['timer', 'Minuteur et temps', 3, 3, '#/temps', 'time'],
  ['music', 'Musique', 4, 3, '#/musique', 'music'],
  ['notes', 'Notes', 4, 3, '#/notes', 'notes'],
  ['countdown', 'Compte à rebours', 3, 2, '', ''],
  ['text', 'Texte libre', 4, 1, '', ''],
  ['glyph', 'Pictogramme', 2, 2, '', ''],
];
export const kindInfo = (kind) => KINDS.find(([k]) => k === kind);
export const CLOCK_STYLES = [['big', 'Grands chiffres'], ['thin', 'Chiffres fins'], ['analog', 'Aiguilles']];
export const DETAILS = [['S', 'Compact'], ['M', 'Normal'], ['L', 'Détaillé']];
export const ITEM_BGS = [['glass', 'Voile'], ['none', 'Aucun'], ['color', 'Couleur']];
export const SCALES = [['0.85', 'Petit'], ['1', 'Normal'], ['1.2', 'Grand'], ['1.45', 'Très grand']];
export const BG_KINDS = [['theme', 'Thème'], ['color', 'Couleur'], ['gradient', 'Dégradé'], ['photo', 'Photo'], ['scene', 'Paysage animé']];
export const SCENE_IDS = ['auto', 'dawn', 'day', 'sea', 'forest', 'night'];
export const CONTEXTS = [['default', 'Par défaut'], ['morning', 'Le matin (6 h – 11 h)'], ['classday', 'Un jour de cours'], ['evening', 'Le soir et la nuit (18 h – 6 h)'], ['blocus', 'Pendant un blocus']];

const pick = (list, value, fallback = list[0][0]) => (list.some(([id]) => id === value) ? value : fallback);
const clamp = (n, low, high) => Math.max(low, Math.min(high, Math.round(Number(n) || 0)));
const text = (v, max) => String(v === undefined || v === null ? '' : v).trim().slice(0, max);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function cleanItem(i, n = 0) {
  if (!i || typeof i !== 'object' || !kindInfo(i.kind)) return null;
  const [, , dw, dh] = kindInfo(i.kind);
  const w = clamp(i.w || dw, 1, COLS);
  const h = clamp(i.h || dh, 1, ROWS);
  return {
    id: typeof i.id === 'string' && /^[a-z0-9-]{1,40}$/.test(i.id) ? i.id : `i${Date.now().toString(36)}${n}`,
    kind: i.kind,
    x: clamp(i.x, 0, COLS - w), y: clamp(i.y, 0, ROWS - h), w, h,
    detail: pick(DETAILS, i.detail, 'M'),
    style: pick(CLOCK_STYLES, i.style),
    bg: pick(ITEM_BGS, i.bg),
    color: cleanColor(i.color),
    text: cleanColor(i.text),
    font: knownFont(i.font) ? i.font : '',
    scale: pick(SCALES, String(i.scale), '1'),
    icon: cleanGlyph(i.icon),
    label: text(i.label, 60),
    date: DAY.test(i.date) ? i.date : '',
    note: text(i.note, 240),
  };
}

export function cleanBackground(b) {
  const s = b && typeof b === 'object' ? b : {};
  return {
    kind: pick(BG_KINDS, s.kind),
    color: cleanColor(s.color) || '#0f1226', color2: cleanColor(s.color2) || '#2a2f6b',
    angle: ['180', '90', '135', '45'].includes(String(s.angle)) ? String(s.angle) : '180',
    photo: typeof s.photo === 'string' ? s.photo.slice(0, 60) : '',
    veil: ['0', '25', '45', '65'].includes(String(s.veil)) ? String(s.veil) : '45',
    tone: s.tone === 'light' ? 'light' : 'dark',
    scene: SCENE_IDS.includes(s.scene) ? s.scene : 'auto',
  };
}

export function cleanScreen(s, n = 0) {
  if (!s || typeof s !== 'object') return null;
  return {
    id: typeof s.id === 'string' && /^[a-z0-9-]{1,40}$/.test(s.id) ? s.id : `s${Date.now().toString(36)}${n}`,
    name: text(s.name, 30) || 'Mon tableau',
    bg: cleanBackground(s.bg),
    text: cleanColor(s.text),
    font: knownFont(s.font) ? s.font : '',
    dim: s.dim !== false,
    items: (Array.isArray(s.items) ? s.items : []).slice(0, 24).map(cleanItem).filter(Boolean),
  };
}

// Modèles proposés : Minimaliste, Informatif, Personnalisé (vide, à composer).
export const PRESETS = [['minimal', 'Minimaliste'], ['info', 'Informatif'], ['blank', 'Personnalisé (vide)']];
export function presetScreen(id, name) {
  const at = (kind, x, y, w, h, extra = {}) => ({ kind, x, y, w, h, ...extra });
  const items = {
    minimal: [at('clock', 2, 1, 8, 4, { detail: 'L', bg: 'none', scale: '1.45' }), at('date', 3, 5, 6, 1, { bg: 'none', scale: '1.2' }), at('weather', 4, 6, 4, 2, { detail: 'S', bg: 'none' })],
    info: [at('clock', 0, 0, 4, 2, { bg: 'none' }), at('date', 0, 2, 4, 1, { bg: 'none' }), at('weather', 0, 3, 4, 2, { detail: 'S' }),
      at('nextclass', 0, 5, 4, 3), at('today', 4, 0, 4, 5), at('tasks', 8, 0, 4, 4, { detail: 'S' }), at('habits', 8, 4, 4, 4, { detail: 'S' }),
      at('deadlines', 4, 5, 4, 3, { detail: 'S' })],
    blank: [at('clock', 4, 3, 4, 2, { bg: 'none' })],
  }[id] || [];
  return cleanScreen({ name: name || (PRESETS.find(([p]) => p === id) || PRESETS[0])[1], bg: { kind: id === 'minimal' ? 'scene' : 'theme' }, items });
}

export function boardConfig(saved = getSetting(BOARD_KEY, null)) {
  const s = saved && typeof saved === 'object' ? saved : {};
  const seen = new Set();
  let screens = (Array.isArray(s.screens) ? s.screens : []).slice(0, 10).map(cleanScreen).filter((x) => x && !seen.has(x.id) && seen.add(x.id));
  if (!screens.length) screens = [{ ...presetScreen('info'), id: 'info' }, { ...presetScreen('minimal'), id: 'minimal' }];
  const ids = screens.map((x) => x.id);
  const given = s.rules && typeof s.rules === 'object' ? s.rules : {};
  const rules = Object.fromEntries(CONTEXTS.map(([key]) => [key, ids.includes(given[key]) ? given[key] : (key === 'default' ? ids[0] : '')]));
  return { screens, rules };
}

// Contexte du moment : matin, soir, jour de cours, blocus (les deux derniers lus dans les données).
export function contextOf(now, { classday = false, blocus = false } = {}) {
  const hour = now.getHours();
  return { morning: hour >= 6 && hour < 11, evening: hour >= 18 || hour < 6, classday, blocus };
}
// Priorité : blocus, puis jour de cours, puis matin ou soir, sinon l'écran par défaut.
export function chooseScreen(config, ctx) {
  const order = ['blocus', 'classday', 'morning', 'evening'];
  const key = order.find((k) => ctx[k] && config.rules[k]);
  const id = key ? config.rules[key] : config.rules.default;
  return config.screens.find((s) => s.id === id) || config.screens[0];
}
