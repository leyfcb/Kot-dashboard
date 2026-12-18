// Les thèmes sont des données : une liste de couleurs appliquées en variables CSS.
import { getSetting } from '../data/settings.js';
import { on } from './bus.js';
import { everyMinute } from './clock.js';
import { timeText, dayKey } from './dates.js';
import { photoUrl } from '../data/media.js';
import { fontFamily } from '../ui/fonts.js';

// Blocs du tableau de bord qui ont une couleur de tuile (thèmes à l'habillage « bento »).
export const TILE_IDS = ['reminders', 'clock', 'weather', 'agenda', 'tasks', 'habits', 'studies', 'notes', 'backup', 'shortcuts', 'blocus', 'time', 'budget', 'kitchen', 'extras', 'music'];
// Couleurs en boucle sur les blocs.
function cycle(colors) {
  return Object.fromEntries(TILE_IDS.map((id, i) => [id, colors[i % colors.length]]));
}
// Lueur colorée sur une surface sombre (comme Bento nuit) : couleurs « r,g,b ».
function glow(colors, surface) {
  return Object.fromEntries(TILE_IDS.map((id, i) => {
    const a = colors[i % colors.length];
    const b = colors[(i + 1) % colors.length];
    return [id, `linear-gradient(135deg, rgba(${a},0.34), rgba(${b},0.14)), ${surface}`];
  }));
}

export const THEMES = {
  bento: {
    label: 'Bento', scheme: 'light', look: 'bento', accent: '#2a2340', add: '#f0502d', chart: '#5b3fd9', bg: '#f2eee8', surface: '#ffffff', soft: '#e9e5f0', line: '#d9d2e0', text: '#2a2340', muted: '#5a4d69', nav: '#ffffff',
    // Couleur de fond de chaque bloc du tableau de bord.
    tiles: { reminders: '#ffe08a', clock: '#ffe1d6', weather: '#d6ebff', agenda: '#fbddea', tasks: '#e4efd0', habits: '#cdefea', studies: '#e9dcff', notes: '#ffefc2', backup: '#d2f2e3', shortcuts: '#e6deff', blocus: '#ffd9e4', time: '#fde2f3', budget: '#fff0c7', kitchen: '#ffe4cc', extras: '#eef5d6', music: '#ffe0e4' },
  },
  'bento-nuit': {
    label: 'Bento nuit', scheme: 'dark', look: 'bento', vivid: true, accent: '#ffd54a', add: '#e11d63', chart: '#b79bff', bg: '#140f24', surface: '#231b3d', soft: '#34285c', line: '#4d3e80', text: '#f8f5ff', muted: '#d3c9f0', nav: '#1d1634',
    tiles: {
      reminders: 'linear-gradient(135deg, rgba(180,83,9,0.42), rgba(194,65,12,0.2)), #231b3d',
      clock: 'linear-gradient(135deg, rgba(190,24,93,0.42), rgba(147,51,234,0.2)), #231b3d',
      weather: 'linear-gradient(135deg, rgba(29,78,216,0.42), rgba(3,105,161,0.2)), #231b3d',
      agenda: 'linear-gradient(135deg, rgba(124,58,237,0.42), rgba(67,56,202,0.2)), #231b3d',
      tasks: 'linear-gradient(135deg, rgba(4,120,87,0.42), rgba(21,128,61,0.2)), #231b3d',
      habits: 'linear-gradient(135deg, rgba(190,18,60,0.42), rgba(194,65,12,0.2)), #231b3d',
      studies: 'linear-gradient(135deg, rgba(91,33,182,0.42), rgba(14,116,144,0.2)), #231b3d',
      blocus: 'linear-gradient(135deg, rgba(190,18,60,0.42), rgba(157,23,77,0.2)), #231b3d',
      time: 'linear-gradient(135deg, rgba(162,28,175,0.42), rgba(190,24,93,0.2)), #231b3d',
      budget: 'linear-gradient(135deg, rgba(180,83,9,0.42), rgba(161,98,7,0.2)), #231b3d',
      kitchen: 'linear-gradient(135deg, rgba(194,65,12,0.42), rgba(154,52,18,0.2)), #231b3d',
      extras: 'linear-gradient(135deg, rgba(101,163,13,0.4), rgba(77,124,15,0.2)), #231b3d',
      music: 'linear-gradient(135deg, rgba(225,29,72,0.4), rgba(190,24,93,0.2)), #231b3d',
      notes: 'linear-gradient(135deg, rgba(162,28,175,0.42), rgba(190,24,93,0.2)), #231b3d',
      backup: 'linear-gradient(135deg, rgba(15,118,110,0.42), rgba(14,116,144,0.2)), #231b3d',
      shortcuts: 'linear-gradient(135deg, rgba(55,48,163,0.42), rgba(109,40,217,0.2)), #231b3d',
    },
  },
  soleil: { label: 'Soleil', scheme: 'light', look: 'soleil', accent: '#2a2340', add: '#f0502d', chart: '#5b3fd9', bg: '#fff6e8', surface: '#ffffff', soft: '#fbebd3', line: '#ecddc4', text: '#2a2340', muted: '#6b5e7a', nav: '#ffffff' },
  nuit: { label: 'Nuit', scheme: 'dark', accent: '#8b9aff', bg: '#0f1226', surface: '#1a1f3d', soft: '#272d55', line: '#343b6b', text: '#eef0ff', muted: '#abb1d6', nav: '#151936' },
  ocean: { label: 'Océan', scheme: 'dark', accent: '#38bdf8', bg: '#071b2a', surface: '#0e2b41', soft: '#173c58', line: '#215174', text: '#e8f6ff', muted: '#9fc6de', nav: '#0a2335' },
  foret: { label: 'Forêt', scheme: 'dark', accent: '#5fd39a', bg: '#0d1d16', surface: '#162e24', soft: '#204033', line: '#2e5744', text: '#ecf8f0', muted: '#a8c9b6', nav: '#11251d' },
  jour: { label: 'Jour', scheme: 'light', accent: '#5163e0', bg: '#f1f2f9', surface: '#ffffff', soft: '#e6e8f5', line: '#d2d5ea', text: '#171b35', muted: '#4f5577', nav: '#ffffff' },
  pastel: { label: 'Pastel', scheme: 'light', accent: '#b565c9', bg: '#faf3f8', surface: '#ffffff', soft: '#f3e5ef', line: '#e6d1df', text: '#2d1f33', muted: '#6a5671', nav: '#fffafd' },
  // 0.18.0 : quatre thèmes très différents ; ils règlent aussi la police, les arrondis, les bordures, les ombres, l'espacement.
  neon: {
    label: 'Néon', scheme: 'dark', look: 'bento', vivid: true, accent: '#22d3ee', add: '#ec4899', chart: '#22d3ee', bg: '#07061a', surface: '#13112e', soft: '#221f4a', line: '#353170', text: '#f4f6ff', muted: '#b9bce8', nav: '#0d0b24',
    radius: 'round', tiles: glow(['34,211,238', '244,114,182', '163,230,53', '167,139,250', '251,191,36', '45,212,191'], '#13112e'),
  },
  papier: { label: 'Papier', scheme: 'light', accent: '#9c4a22', chart: '#9c4a22', bg: '#f5efe3', surface: '#fffcf5', soft: '#efe6d6', line: '#ddd0b8', text: '#2b241c', muted: '#6b5d4c', nav: '#fffcf5', font: 'serif', radius: 'square', border: 'thin' },
  sorbet: {
    label: 'Sorbet', scheme: 'light', look: 'bento', accent: '#3a1d4a', add: '#ff4f81', chart: '#e0457b', bg: '#fff4f6', surface: '#ffffff', soft: '#ffe3ea', line: '#f3cdd8', text: '#3a1d4a', muted: '#6e4b7a', nav: '#ffffff',
    font: 'rounded', radius: 'round', shadow: 'soft', tiles: cycle(['#ffc4d6', '#c8f2dc', '#fff1a8', '#ffd8bf', '#e3d4ff', '#c9e9ff']),
  },
  ardoise: { label: 'Ardoise', scheme: 'dark', accent: '#f5a524', chart: '#f5a524', bg: '#17191d', surface: '#22262c', soft: '#2e333b', line: '#3b414b', text: '#eef1f5', muted: '#a9b0bb', nav: '#1c1f24', font: 'avenir', radius: 'square', border: 'none', density: 'compact' },
};

export const ACCENTS = [
  { id: 'theme', label: 'Du thème' },
  { id: 'indigo', label: 'Indigo', color: '#7c8cff' },
  { id: 'bleu', label: 'Bleu', color: '#38bdf8' },
  { id: 'vert', label: 'Vert', color: '#4ade9a' },
  { id: 'jaune', label: 'Jaune', color: '#ffc861' },
  { id: 'orange', label: 'Orange', color: '#ff9f5a' },
  { id: 'rouge', label: 'Rouge', color: '#ff7a85' },
  { id: 'rose', label: 'Rose', color: '#f07ac2' },
  { id: 'violet', label: 'Violet', color: '#b58cff' },
];

const STATES = {
  dark: { ok: '#4ade9a', warn: '#ffc861', ko: '#ff8c95' },
  light: { ok: '#12683d', warn: '#7a4e00', ko: '#a81d35' },
};

// Couleurs d'état des graphiques : plus vives que celles du texte, distinctes aussi en cas de daltonisme.
const FILLS = {
  dark: { ok: '#17a98f', warn: '#c9920e', ko: '#e5484d' },
  light: { ok: '#0e9f6e', warn: '#c77700', ko: '#b3261e' },
};

export const DEFAULTS = { theme: 'bento', accent: 'theme', auto: false, dayTheme: 'bento', nightTheme: 'nuit', dayStart: '07:00', nightStart: '20:00' };
const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex) => {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}
function mix(color, other, part) {
  const target = channels(other);
  return `#${channels(color).map((v, i) => Math.round(v + (target[i] - v) * part).toString(16).padStart(2, '0')).join('')}`;
}
export const textOn = (color) => (contrast(color, '#ffffff') >= contrast(color, '#0b0e20') ? '#ffffff' : '#0b0e20');

// Version de la couleur lisible comme texte sur tous les fonds du thème.
function ink(color, theme) {
  const toward = theme.scheme === 'light' ? '#000000' : '#ffffff';
  let result = color;
  for (let part = 0; part <= 1; part += 0.05) {
    result = mix(color, toward, part);
    if ([theme.bg, theme.surface, theme.soft, ...Object.values(theme.tiles || {}).filter((v) => v.startsWith('#'))].every((back) => contrast(result, back) >= 4.5)) break;
  }
  return result;
}

// ---- Thèmes personnels (0.18.0) -------------------------------------------------------------
// Réglage « themes:custom » : { list: [ { id, name, base, bg, surface, text, accent, accent2, tiles, tileColor,
// backdrop, font, radius, border, shadow, density } ] }. Un thème personnel s'utilise comme les autres : « custom:<id> ».
export const CUSTOM_KEY = 'themes:custom';
export const SCHEDULE_KEY = 'themes:schedule';
export const RADII = [['', 'Comme le thème de départ'], ['square', 'Peu arrondis'], ['normal', 'Arrondis'], ['round', 'Très arrondis']];
export const BORDERS = [['', 'Comme le thème de départ'], ['none', 'Aucune'], ['thin', 'Fine'], ['thick', 'Épaisse']];
export const SHADOWS = [['', 'Comme le thème de départ'], ['none', 'Aucune'], ['soft', 'Légère'], ['strong', 'Marquée']];
export const DENSITIES = [['', 'Comme le thème de départ'], ['compact', 'Serré'], ['normal', 'Normal'], ['airy', 'Aéré']];
export const TILE_MODES = [['base', 'Comme le thème de départ'], ['pastel', 'Couleurs douces'], ['color', 'Une seule couleur'], ['none', 'Sans couleur']];
const PASTELS = ['#ffd6d6', '#ffe4cc', '#fff0c7', '#d2f2e3', '#d6ebff', '#e6deff', '#fde2f3', '#cdefea'];
const HEX = /^#[0-9a-f]{6}$/i;
const color = (v) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : '');
const pick = (list, v) => (list.some(([id]) => id === v) ? v : list[0][0]);
const FONT_IDS = ['', 'rounded', 'serif', 'avenir', 'futura', 'gill', 'optima', 'didot', 'baskerville', 'palatino', 'georgia', 'typewriter', 'mono', 'copperplate', 'chalk', 'marker', 'noteworthy', 'bradley'];

export function cleanBackdrop(b) {
  if (!b || typeof b !== 'object' || !['color', 'gradient', 'photo'].includes(b.kind)) return null;
  const clean = {
    kind: b.kind, color: color(b.color), color2: color(b.color2),
    angle: ['180', '90', '135', '45'].includes(String(b.angle)) ? String(b.angle) : '180',
    photo: typeof b.photo === 'string' ? b.photo.slice(0, 60) : '',
    veil: ['0', '25', '45', '65'].includes(String(b.veil)) ? String(b.veil) : '25',
    tone: b.tone === 'light' ? 'light' : 'dark',
  };
  if (clean.kind !== 'photo' && !clean.color) return null;
  if (clean.kind === 'photo' && !clean.photo) return null;
  return clean;
}

export function cleanCustom(t, i = 0) {
  if (!t || typeof t !== 'object') return null;
  const id = typeof t.id === 'string' && /^[a-z0-9-]{1,40}$/.test(t.id) ? t.id : `t${Date.now().toString(36)}${i}`;
  return {
    id,
    name: String(t.name || 'Mon thème').trim().slice(0, 30) || 'Mon thème',
    base: THEMES[t.base] ? t.base : 'bento',
    bg: color(t.bg), surface: color(t.surface), text: color(t.text), accent: color(t.accent), accent2: color(t.accent2),
    tiles: pick(TILE_MODES, t.tiles), tileColor: color(t.tileColor),
    backdrop: cleanBackdrop(t.backdrop),
    font: FONT_IDS.includes(t.font) ? t.font : '',
    radius: pick(RADII, t.radius), border: pick(BORDERS, t.border), shadow: pick(SHADOWS, t.shadow), density: pick(DENSITIES, t.density),
  };
}

export function customThemes(saved = getSetting(CUSTOM_KEY, {})) {
  const list = saved && Array.isArray(saved.list) ? saved.list : [];
  const seen = new Set();
  return list.slice(0, 12).map(cleanCustom).filter((t) => t && !seen.has(t.id) && seen.add(t.id));
}

// Thème complet calculé à partir d'un thème personnel : couleurs dérivées lisibles.
export function buildCustom(c) {
  const base = THEMES[c.base] || THEMES.bento;
  const bg = c.bg || base.bg;
  const surface = c.surface || base.surface;
  let text = c.text || base.text;
  if (contrast(text, surface) < 4.5) text = textOn(surface);
  const scheme = luminance(bg) < 0.3 ? 'dark' : 'light';
  let tiles;
  if (c.tiles === 'color' && c.tileColor) tiles = cycle([c.tileColor]);
  else if (c.tiles === 'pastel') tiles = scheme === 'dark' ? cycle(PASTELS.map((p) => mix(p, surface, 0.72))) : cycle(PASTELS);
  else if (c.tiles === 'base') tiles = base.tiles;
  const look = tiles ? 'bento' : (c.tiles === 'none' ? undefined : base.look);
  return {
    label: c.name, scheme, look, vivid: look === 'bento' && scheme === 'dark' && luminance(surface) < 0.2,
    accent: c.accent || base.accent, add: c.accent2 || base.add, chart: c.accent || base.chart,
    bg, surface, text, soft: mix(surface, text, 0.09), line: mix(surface, text, 0.2), muted: mix(text, surface, 0.3), nav: surface,
    tiles, backdrop: c.backdrop,
    font: c.font || base.font, radius: c.radius || base.radius, border: c.border || base.border, shadow: c.shadow || base.shadow, density: c.density || base.density,
    custom: c.id,
  };
}

export function themeById(id, list = customThemes()) {
  if (THEMES[id]) return THEMES[id];
  if (typeof id === 'string' && id.startsWith('custom:')) {
    const found = list.find((t) => `custom:${t.id}` === id);
    if (found) return buildCustom(found);
  }
  return null;
}
export const themeLabel = (id) => (themeById(id) || THEMES.bento).label;
// Tous les thèmes proposés : ceux de départ puis les thèmes personnels.
export const allThemes = () => Object.entries(THEMES).map(([id, t]) => [id, t])
  .concat(customThemes().map((c) => [`custom:${c.id}`, buildCustom(c)]));

// Réglage complété et vérifié : une valeur inconnue revient au réglage de base.
export function themeConfig(saved = getSetting('theme', {})) {
  const config = { ...DEFAULTS, ...saved };
  const list = customThemes();
  ['theme', 'dayTheme', 'nightTheme'].forEach((key) => { if (!themeById(config[key], list)) config[key] = DEFAULTS[key]; });
  ['dayStart', 'nightStart'].forEach((key) => { if (!HOUR.test(config[key])) config[key] = DEFAULTS[key]; });
  if (!ACCENTS.some((a) => a.id === config.accent)) config.accent = 'theme';
  config.auto = config.auto === true;
  return config;
}

// Vrai entre le début du jour et le début de la nuit réglés dans l'apparence.
export function isDay(config, now = new Date()) {
  const time = timeText(now);
  const { dayStart, nightStart } = config;
  return dayStart <= nightStart
    ? time >= dayStart && time < nightStart
    : time >= dayStart || time < nightStart;
}

// ---- Ambiances programmées (0.18.0) ----------------------------------------------------------
// Réglage « themes:schedule » : { rules: [ { id, kind: season|dates|blocus|time, season, from, to, theme } ] }.
// La première règle qui s'applique choisit le thème ; sinon le thème habituel (ou jour et nuit).
export const SEASONS = { winter: ['Hiver', '12-21', '03-19'], spring: ['Printemps', '03-20', '06-20'], summer: ['Été', '06-21', '09-21'], autumn: ['Automne', '09-22', '12-20'] };
export const RULE_KINDS = [['season', 'Saison'], ['dates', 'Période de l\'année'], ['blocus', 'Pendant un blocus'], ['time', 'Heures de la journée']];
const MONTH_DAY = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function cleanRule(r, i = 0) {
  if (!r || typeof r !== 'object' || !RULE_KINDS.some(([k]) => k === r.kind) || typeof r.theme !== 'string') return null;
  const rule = { id: typeof r.id === 'string' && r.id ? r.id.slice(0, 40) : `r${Date.now().toString(36)}${i}`, kind: r.kind, theme: r.theme.slice(0, 60) };
  if (r.kind === 'season') {
    if (!SEASONS[r.season]) return null;
    rule.season = r.season;
  }
  if (r.kind === 'dates') {
    if (!MONTH_DAY.test(r.from) || !MONTH_DAY.test(r.to)) return null;
    Object.assign(rule, { from: r.from, to: r.to });
  }
  if (r.kind === 'time') {
    if (!HOUR.test(r.from) || !HOUR.test(r.to)) return null;
    Object.assign(rule, { from: r.from, to: r.to });
  }
  return rule;
}
export const scheduleConfig = (saved = getSetting(SCHEDULE_KEY, {})) => ({
  rules: (saved && Array.isArray(saved.rules) ? saved.rules : []).slice(0, 20).map(cleanRule).filter(Boolean),
});
const within = (value, from, to, last = true) => (from <= to ? value >= from && (last ? value <= to : value < to) : value >= from || (last ? value <= to : value < to));

let blocusNow = false;
export function ruleMatches(rule, now = new Date(), blocus = blocusNow) {
  const md = dayKey(now).slice(5);
  if (rule.kind === 'season') return within(md, SEASONS[rule.season][1], SEASONS[rule.season][2]);
  if (rule.kind === 'dates') return within(md, rule.from, rule.to);
  if (rule.kind === 'time') return within(timeText(now), rule.from, rule.to, false);
  return rule.kind === 'blocus' && blocus;
}
export function scheduledTheme(now = new Date(), list = customThemes()) {
  const rule = scheduleConfig().rules.find((r) => themeById(r.theme, list) && ruleMatches(r, now));
  return rule ? rule.theme : null;
}

export function activeThemeId(config, now = new Date()) {
  const scheduled = scheduledTheme(now);
  if (scheduled) return scheduled;
  if (!config.auto) return config.theme;
  return isDay(config, now) ? config.dayTheme : config.nightTheme;
}

let applied = '';

// Habillage propre à certains thèmes : formes (data-look), fonds des blocs et bouton « + ».
function dress(root, theme, ownAccent) {
  if (theme.look) root.setAttribute('data-look', theme.look);
  else root.removeAttribute('data-look');
  root.toggleAttribute('data-vivid', theme.vivid === true);
  TILE_IDS.forEach((id) => {
    if (theme.tiles && theme.tiles[id]) root.style.setProperty(`--tile-${id}`, theme.tiles[id]);
    else root.style.removeProperty(`--tile-${id}`);
  });
  if (ownAccent && theme.add) {
    root.style.setProperty('--add', theme.add);
    root.style.setProperty('--on-add', '#ffffff');
  } else {
    root.style.removeProperty('--add');
    root.style.removeProperty('--on-add');
  }
  // 0.18.0 : formes, police et espacement (attributs lus par css/custom.css).
  ['radius', 'border', 'shadow', 'density', 'font'].forEach((key) => {
    if (theme[key] && theme[key] !== 'normal') root.setAttribute(`data-${key}`, theme[key]);
    else root.removeAttribute(`data-${key}`);
  });
  if (theme.font) root.style.setProperty('--app-font', fontFamily(theme.font));
  else root.style.removeProperty('--app-font');
  backdrop(theme.backdrop || null);
}

// Fond de l'application (couleur, dégradé ou photo réduite + voile) : un calque fixe sous le contenu.
let backdropKey = '';
function backdrop(b) {
  const key = b ? JSON.stringify(b) : '';
  if (key === backdropKey) return;
  backdropKey = key;
  const root = document.documentElement;
  let layer = document.querySelector('.kot-backdrop');
  if (!b) {
    if (layer) layer.remove();
    root.removeAttribute('data-backdrop');
    return;
  }
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'kot-backdrop';
    layer.setAttribute('aria-hidden', 'true');
    document.body.prepend(layer);
  }
  layer.replaceChildren();
  layer.style.background = '';
  if (b.kind === 'color') layer.style.background = b.color;
  if (b.kind === 'gradient') layer.style.background = `linear-gradient(${b.angle}deg, ${b.color}, ${b.color2 || b.color})`;
  if (b.kind === 'photo') {
    const veil = document.createElement('div');
    veil.className = `kot-veil ${b.tone}`;
    veil.style.opacity = String(Number(b.veil) / 100);
    layer.append(veil);
    photoUrl(b.photo).then((url) => { if (url && backdropKey === key) layer.style.backgroundImage = `url("${url}")`; }).catch(console.error);
  }
  root.setAttribute('data-backdrop', b.kind);
}

// preview : thème complet à montrer tout de suite (éditeur de thème) ; sans preview, le thème réglé.
let previewing = null;
export function applyTheme(now = new Date(), shown = null) {
  if (shown) previewing = shown;
  const preview = previewing;
  const config = themeConfig();
  const id = activeThemeId(config, now);
  const theme = preview || themeById(id) || THEMES.bento;
  const chosen = (ACCENTS.find((a) => a.id === config.accent) || {}).color;
  const accent = chosen || theme.accent;
  const key = preview ? `preview|${JSON.stringify(preview)}` : `${id}|${config.accent}|${theme.custom ? JSON.stringify(theme) : ''}`;
  if (key === applied) return;
  applied = key;
  const states = STATES[theme.scheme];
  const fills = FILLS[theme.scheme];
  const readable = ink(accent, theme);
  const variables = {
    bg: theme.bg, surface: theme.surface, soft: theme.soft, line: theme.line, text: theme.text,
    muted: theme.muted, nav: theme.nav, accent, 'on-accent': textOn(accent), ink: readable,
    ok: states.ok, warn: states.warn, ko: states.ko,
    'warn-bg': mix(states.warn, theme.surface, 0.84), 'ko-bg': mix(states.ko, theme.surface, 0.85),
    // Graphiques : couleur propre au thème, sauf si une autre couleur a été choisie.
    chart: (!chosen && theme.chart) || readable,
    'fill-ok': fills.ok, 'fill-warn': fills.warn, 'fill-ko': fills.ko, 'fill-idle': mix(theme.muted, theme.surface, 0.45),
  };
  const root = document.documentElement;
  Object.entries(variables).forEach(([name, value]) => root.style.setProperty(`--${name}`, value));
  root.style.setProperty('color-scheme', theme.scheme);
  dress(root, theme, !chosen);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.bg);
}

// Blocus en cours (pour la règle « Pendant un blocus ») : lu au démarrage et à chaque changement des blocus.
async function readBlocus() {
  if (!scheduleConfig().rules.some((r) => r.kind === 'blocus')) { blocusNow = false; return; }
  const { all, isLive } = await import('../data/repo.js');
  const today = dayKey();
  const active = (await all('blocus')).some((b) => isLive(b) && !b.closed && b.from <= today && b.to >= today);
  if (active !== blocusNow) {
    blocusNow = active;
    applied = '';
    applyTheme();
  }
}

export function startTheme() {
  applied = '';
  applyTheme();
  readBlocus().catch(console.error);
  on('settings', (id) => {
    if (id === 'theme' || id === CUSTOM_KEY || id === SCHEDULE_KEY) { applied = ''; applyTheme(); }
    if (id === SCHEDULE_KEY) readBlocus().catch(console.error);
  });
  on('data', (store) => { if (store === 'blocus') readBlocus().catch(console.error); });
  // Une photo de fond retirée : le calque est redessiné.
  on('media', () => { backdropKey = ''; applied = ''; applyTheme(); });
  everyMinute((now) => applyTheme(now));
}

// Remet le thème réglé (après un aperçu).
export function resetTheme() {
  previewing = null;
  applied = '';
  applyTheme();
}
