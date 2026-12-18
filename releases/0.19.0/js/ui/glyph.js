// Icônes choisies dans la bibliothèque (0.17.0) : une icône Lucide (son dessin est copié dans le réglage,
// la bibliothèque n'est donc jamais chargée pour l'afficher) ou un émoji de l'iPad.
// Enregistrement : { k: 'l', n: nom, s: forme } ou { k: 'e', c: émoji }, avec l'apparence
// { color, size, stroke, shape, bg }. Le dessin est reconstruit élément par élément, en liste blanche :
// jamais de innerHTML, même si un fichier de sauvegarde a été modifié à la main.
import { icon } from './icons.js';

const NS = 'http://www.w3.org/2000/svg';
export const SVG_TAGS = ['path', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'rect'];
export const SVG_ATTRIBUTES = ['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points'];
export const GLYPH_SIZES = [['s', 'Petite', 20], ['m', 'Moyenne', 28], ['l', 'Grande', 40], ['xl', 'Très grande', 60]];
export const STROKES = [['1.5', 'Fin'], ['2', 'Normal'], ['2.5', 'Épais']];
export const SHAPES = [['', 'Simple'], ['round', 'Pastille ronde'], ['square', 'Pastille carrée']];

const HEX = /^#[0-9a-f]{6}$/i;
const SAFE_VALUE = /^[0-9a-zA-Z .,-]*$/;
export const cleanColor = (value) => (typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : '');

function cleanShape(shape) {
  if (!Array.isArray(shape) || !shape.length || shape.length > 60) return null;
  const parts = [];
  for (const part of shape) {
    if (!Array.isArray(part) || !Number.isInteger(part[0]) || !SVG_TAGS[part[0]] || part.length > SVG_ATTRIBUTES.length + 1) return null;
    const values = part.slice(1).map((v) => (v === null || v === undefined || v === '' ? null : String(v)));
    if (values.some((v) => v !== null && (v.length > 3000 || !SAFE_VALUE.test(v)))) return null;
    parts.push([part[0], ...values]);
  }
  return parts;
}

// Renvoie une icône sûre, ou null.
export function cleanGlyph(g) {
  if (!g || typeof g !== 'object') return null;
  const look = {
    color: cleanColor(g.color),
    size: GLYPH_SIZES.some(([id]) => id === g.size) ? g.size : 'm',
    stroke: STROKES.some(([id]) => id === g.stroke) ? g.stroke : '2',
    shape: SHAPES.some(([id]) => id === g.shape) ? g.shape : '',
    bg: cleanColor(g.bg),
  };
  if (g.k === 'e' && typeof g.c === 'string' && g.c.length && g.c.length <= 16 && !/[<>&"]/.test(g.c)) {
    return { k: 'e', c: g.c, ...look };
  }
  if (g.k === 'l' && typeof g.n === 'string' && /^[a-z0-9-]{1,60}$/.test(g.n)) {
    const s = cleanShape(g.s);
    if (s) return { k: 'l', n: g.n, s, ...look };
  }
  return null;
}

export const sameGlyph = (a, b) => Boolean(a && b && a.k === b.k && (a.k === 'e' ? a.c === b.c : a.n === b.n));

function drawLucide(shape, stroke) {
  const svg = document.createElementNS(NS, 'svg');
  [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', stroke], ['stroke-linecap', 'round'],
    ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['focusable', 'false']].forEach(([k, v]) => svg.setAttribute(k, v));
  shape.forEach((part) => {
    const el = document.createElementNS(NS, SVG_TAGS[part[0]]);
    part.slice(1).forEach((value, i) => { if (value !== null) el.setAttribute(SVG_ATTRIBUTES[i], value); });
    svg.append(el);
  });
  return svg;
}

// Élément affichable. options : { size (px, remplace la taille choisie), label }.
export function glyph(g, options = {}) {
  const clean = cleanGlyph(g);
  const el = document.createElement('span');
  el.className = 'glyph';
  if (!clean) return null;
  const px = options.size || (GLYPH_SIZES.find(([id]) => id === clean.size) || GLYPH_SIZES[1])[2];
  el.style.setProperty('--g-size', `${px}px`);
  if (clean.color) el.style.setProperty('--g-color', clean.color);
  if (clean.shape) {
    el.classList.add(`glyph-${clean.shape}`);
    if (clean.bg) el.style.setProperty('--g-bg', clean.bg);
  }
  if (clean.k === 'e') {
    el.classList.add('glyph-emoji');
    el.textContent = clean.c;
  } else {
    el.append(drawLucide(clean.s, clean.stroke));
  }
  if (options.label) {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', options.label);
  } else {
    el.setAttribute('aria-hidden', 'true');
  }
  return el;
}

// Icône d'une rubrique, d'une catégorie… : celle choisie, sinon l'icône maison donnée.
export const glyphOr = (g, fallback, options) => glyph(g, options) || icon(fallback);
