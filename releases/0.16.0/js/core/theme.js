// Les thèmes sont des données : une liste de couleurs appliquées en variables CSS.
import { getSetting } from '../data/settings.js';
import { on } from './bus.js';
import { everyMinute } from './clock.js';
import { timeText } from './dates.js';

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

// Réglage complété et vérifié : une valeur inconnue revient au réglage de base.
export function themeConfig(saved = getSetting('theme', {})) {
  const config = { ...DEFAULTS, ...saved };
  ['theme', 'dayTheme', 'nightTheme'].forEach((key) => { if (!THEMES[config[key]]) config[key] = DEFAULTS[key]; });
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

export function activeThemeId(config, now = new Date()) {
  if (!config.auto) return config.theme;
  return isDay(config, now) ? config.dayTheme : config.nightTheme;
}

let applied = '';

const TILES = [...new Set(Object.values(THEMES).flatMap((theme) => Object.keys(theme.tiles || {})))];

// Habillage propre à certains thèmes : formes (data-look), fonds des blocs et bouton « + ».
function dress(root, theme, ownAccent) {
  if (theme.look) root.setAttribute('data-look', theme.look);
  else root.removeAttribute('data-look');
  root.toggleAttribute('data-vivid', theme.vivid === true);
  TILES.forEach((id) => {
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
}

export function applyTheme(now = new Date()) {
  const config = themeConfig();
  const theme = THEMES[activeThemeId(config, now)];
  const chosen = (ACCENTS.find((a) => a.id === config.accent) || {}).color;
  const accent = chosen || theme.accent;
  const key = `${theme.label}|${config.accent}`;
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

export function startTheme() {
  applied = '';
  applyTheme();
  on('settings', (id) => { if (id === 'theme') applyTheme(); });
  everyMinute((now) => applyTheme(now));
}
