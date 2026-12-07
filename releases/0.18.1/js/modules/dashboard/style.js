// Style d'un bloc de l'accueil (0.17.0) : fond (couleur, dégradé, photo avec voile), couleur du texte,
// icône, police, taille du texte, hauteur, arrondi, titre, éléments masqués, nombre d'éléments.
// Réglage « widget:<id> » ; tout est vérifié ici (valeurs connues seulement) et appliqué par des
// variables CSS et des attributs : rien de lourd à calculer pendant l'affichage.
import { getSetting } from '../../data/settings.js';
import { photoUrl } from '../../data/media.js';
import { contrast } from '../../core/theme.js';
import { cleanGlyph, cleanColor, glyph } from '../../ui/glyph.js';
import { fontFamily, knownFont } from '../../ui/fonts.js';
import { h } from '../../core/dom.js';

export const BACKGROUNDS = [['', 'Celui du thème'], ['color', 'Couleur'], ['gradient', 'Dégradé'], ['photo', 'Photo']];
export const ANGLES = [['180', 'Vers le bas'], ['90', 'Vers la droite'], ['135', 'En diagonale'], ['45', 'Vers le haut']];
export const VEILS = [['0', 'Aucun'], ['25', 'Léger'], ['45', 'Moyen'], ['65', 'Fort']];
export const TONES = [['dark', 'Sombre'], ['light', 'Clair']];
export const SCALES = [['0.85', 'Petit'], ['1', 'Normal'], ['1.15', 'Grand'], ['1.3', 'Très grand']];
export const HEIGHTS = [['', 'Selon le contenu'], ['tall', 'Haute'], ['taller', 'Très haute']];
export const RADII = [['', 'Comme le thème'], ['square', 'Peu arrondie'], ['round', 'Très arrondie']];
export const COUNTS = [[0, 'Selon la taille'], [2, '2'], [3, '3'], [5, '5'], [8, '8'], [12, '12']];

// Éléments qu'un bloc peut masquer (les boutons et le titre valent pour tous les blocs).
export const PARTS = {
  clock: [['date', 'Date']],
  weather: [['details', 'Ressenti et vent'], ['forecast', 'Prévisions'], ['source', 'Heure du relevé']],
  agenda: [['date', 'Date'], ['free', 'Prochain créneau libre'], ['gauge', 'Jauge de la journée']],
  tasks: [['rings', 'Anneaux de progression']],
  habits: [['rings', 'Anneaux de progression']],
  studies: [['rings', 'Anneaux des matières'], ['list', 'À surveiller']],
  kitchen: [['shop', 'Courses'], ['urgent', 'À consommer vite']],
  extras: [['departure', 'Avant de partir'], ['plants', 'Plantes'], ['next', 'Prochain rendez-vous'], ['sport', 'Sport']],
  music: [['sounds', 'Sons d\'ambiance']],
  shortcuts: [['labels', 'Noms des rubriques']],
};
// Blocs dont on peut choisir le nombre de lignes.
export const COUNTABLE = ['agenda', 'tasks', 'notes', 'studies', 'reminders', 'music'];

const pick = (list, value, fallback = list[0][0]) => (list.some(([id]) => String(id) === String(value)) ? String(value) : String(fallback));
export const settingKey = (id) => `widget:${id}`;

export function cleanStyle(given = {}, id = '') {
  const s = given && typeof given === 'object' ? given : {};
  const parts = (PARTS[id] || []).map(([p]) => p).concat('buttons');
  const bg = pick(BACKGROUNDS, s.bg);
  return {
    bg,
    color: cleanColor(s.color),
    color2: cleanColor(s.color2),
    angle: pick(ANGLES, s.angle),
    photo: typeof s.photo === 'string' ? s.photo.slice(0, 60) : '',
    veil: pick(VEILS, s.veil, '25'),
    tone: pick(TONES, s.tone),
    text: cleanColor(s.text),
    font: knownFont(s.font) ? s.font : '',
    scale: pick(SCALES, s.scale, '1'),
    height: pick(HEIGHTS, s.height),
    radius: pick(RADII, s.radius),
    title: s.title !== false,
    icon: cleanGlyph(s.icon),
    hide: Array.isArray(s.hide) ? [...new Set(s.hide.filter((p) => parts.includes(p)))] : [],
    count: COUNTABLE.includes(id) && COUNTS.some(([n]) => n === Number(s.count)) ? Number(s.count) : 0,
  };
}

export const widgetStyle = (id) => cleanStyle(getSetting(settingKey(id), {}), id);
export const isPlain = (s) => !s.bg && !s.text && !s.font && s.scale === '1' && !s.height && !s.radius && s.title && !s.icon && !s.hide.length && !s.count;

// Couleur de texte la plus lisible sur toutes les couleurs données.
const DARK = '#0b0e20';
function readable(colors) {
  const worst = (ink) => Math.min(...colors.map((c) => contrast(c, ink)));
  return worst('#ffffff') >= worst(DARK) ? '#ffffff' : DARK;
}
function inks(element, fg) {
  const light = fg === '#ffffff' || contrast(fg, '#ffffff') < contrast(fg, DARK);
  element.style.setProperty('--text', fg);
  element.style.setProperty('--ink', fg);
  element.style.setProperty('--muted', light ? 'rgba(255, 255, 255, .78)' : 'rgba(11, 14, 32, .68)');
  element.style.setProperty('--line', light ? 'rgba(255, 255, 255, .3)' : 'rgba(11, 14, 32, .2)');
  element.style.setProperty('--soft', light ? 'rgba(255, 255, 255, .16)' : 'rgba(255, 255, 255, .6)');
  element.style.color = fg;
}

// Applique le style au bloc (élément tout juste créé). Le fond photo arrive dès qu'il est lu.
export function applyStyle(element, s) {
  if (isPlain(s)) return;
  element.classList.add('w-styled');
  let fg = s.text;
  if (s.bg === 'color' && s.color) {
    element.style.background = s.color;
    fg = fg || readable([s.color]);
  } else if (s.bg === 'gradient' && s.color) {
    const second = s.color2 || s.color;
    element.style.background = `linear-gradient(${s.angle}deg, ${s.color}, ${second})`;
    fg = fg || readable([s.color, second]);
  } else if (s.bg === 'photo' && s.photo) {
    const veil = Number(s.veil);
    element.classList.add('w-has-photo');
    if (!veil) element.classList.add('w-shadow');
    const layer = h('div', { class: 'w-photo', 'aria-hidden': 'true' });
    const cover = h('div', { class: `w-veil ${s.tone}`, 'aria-hidden': 'true' });
    cover.style.opacity = String(veil / 100);
    // Ajoutés après le contenu (position absolue, sous le texte) : l'espacement des cartes reste inchangé.
    element.append(layer, cover);
    photoUrl(s.photo, { size: 'mid' }).then((url) => { if (url) layer.style.backgroundImage = `url("${url}")`; }).catch(console.error);
    fg = fg || (s.tone === 'light' && veil ? DARK : '#ffffff');
  }
  if (fg) inks(element, fg);
  if (s.font) element.style.setProperty('--w-font', fontFamily(s.font));
  if (s.font) element.dataset.font = s.font;
  if (s.scale !== '1') {
    element.dataset.scale = s.scale;
    element.style.setProperty('--w-zoom', s.scale);
  }
  if (s.height) element.dataset.height = s.height;
  if (s.radius) element.dataset.radius = s.radius;
  const hide = s.hide.concat(s.title ? [] : ['title']);
  if (hide.length) element.dataset.hide = hide.join(' ');
}

// Après le dessin du bloc : l'icône devant le titre (ou seule, si le titre est masqué).
export function decorateTitle(body, s) {
  if (!s.icon) return;
  const title = Array.from(body.children).find((el) => el.tagName === 'H2');
  const mark = glyph(s.icon);
  if (!mark) return;
  mark.classList.add('w-glyph');
  if (title) {
    const text = h('span', { class: 'w-title-text' });
    while (title.firstChild) text.append(title.firstChild);
    title.append(mark, text);
    title.classList.add('w-title');
  } else {
    body.prepend(h('div', { class: 'w-title' }, mark));
  }
}
