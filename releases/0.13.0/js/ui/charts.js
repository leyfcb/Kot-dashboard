// Graphiques de progression : anneau (SVG), barre et barre segmentée (éléments simples).
// Les comptes réels d'abord, le pourcentage seulement en complément ; rien à compter = aucun chiffre inventé.
// Aucune couleur ici : « tone » (main, ok, warn, ko, idle, planned) renvoie aux variables du thème (css/charts.css).
import { h } from '../core/dom.js';

const SVG = 'http://www.w3.org/2000/svg';
const RADIUS = 24; // anneau dans une grille 60 × 60
const STROKE = 7;
const LENGTH = 2 * Math.PI * RADIUS;
const NOTHING = 'Rien à compter';

const positive = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
export const figure = (n) => n.toLocaleString('fr-BE', { maximumFractionDigits: 2 });

// Compte nettoyé : done garde sa vraie valeur (même au-delà du total) ; ratio (0 à 1) sert au dessin.
export function tally(done, total) {
  const all = positive(total);
  const part = positive(done);
  return { done: part, total: all, ratio: all ? Math.min(part / all, 1) : 0, empty: !all };
}

// 100 % seulement quand tout est fait, jamais 0 % quand quelque chose est fait.
export function percent(done, total) {
  const t = tally(done, total);
  if (t.empty) return null;
  const value = Math.floor((t.done / t.total) * 100 + 1e-9);
  return t.done > 0 && value === 0 ? 1 : value;
}

// Part dessinée : un travail incomplet ne doit jamais paraître terminé.
export const drawn = (ratio) => (ratio >= 1 ? 1 : Math.min(ratio, 0.98));

function detail(t, note, showPercent) {
  if (t.empty) return note || NOTHING;
  return [note, showPercent ? `${percent(t.done, t.total)} %` : ''].filter(Boolean).join(' · ');
}

function shape(tag, attributes, text) {
  const el = document.createElementNS(SVG, tag);
  Object.entries(attributes).forEach(([key, value]) => el.setAttribute(key, value));
  if (text !== undefined) el.textContent = text;
  return el;
}

// Les bouts arrondis dépassent d'une demi-épaisseur de chaque côté : on les retire de la longueur.
function arc(ratio) {
  const base = { class: 'ring-arc', cx: 30, cy: 30, r: RADIUS, transform: 'rotate(-90 30 30)' };
  if (ratio >= 1) return shape('circle', base);
  const dash = Math.max(drawn(ratio) * LENGTH - STROKE, 0.01);
  return shape('circle', { ...base, 'stroke-dasharray': `${dash.toFixed(2)} ${LENGTH.toFixed(2)}`, 'stroke-dashoffset': -STROKE / 2 });
}

// Anneau : « 25/40 » au centre, nom et précision en dessous. size : s, m ou l.
export function ring({ done, total, label, note, unit, tone, size = 'm', showPercent = false }) {
  const t = tally(done, total);
  const more = detail(t, note, showPercent);
  const count = t.empty ? '–' : `${figure(t.done)}/${figure(t.total)}`;
  const text = Math.min(12, 64 / count.length);
  const art = shape('svg', { class: 'ring-art', viewBox: '0 0 60 60', 'aria-hidden': 'true', focusable: 'false' });
  art.append(shape('circle', { class: 'ring-track', cx: 30, cy: 30, r: RADIUS }));
  if (t.ratio > 0) art.append(arc(t.ratio));
  art.append(shape('text', { class: 'ring-count', x: 30, y: (30 + text * 0.35).toFixed(1), 'text-anchor': 'middle', 'font-size': text.toFixed(1) }, count));
  const spoken = [label, t.empty ? '' : `${figure(t.done)} sur ${figure(t.total)}${unit ? ` ${unit}` : ''}`, more].filter(Boolean).join(', ');
  return h('div', { class: `ring ring-${size}`, 'data-tone': tone, role: 'img', 'aria-label': spoken },
    art, label ? h('span', { class: 'ring-label' }, label) : null, more ? h('small', null, more) : null);
}

// Plusieurs anneaux côte à côte.
export const rings = (items) => h('div', { class: 'rings' }, items.map(ring));

// Barre : nom à gauche, « 25 / 40 » à droite, jauge en dessous.
export function bar({ done, total, label, note, unit, tone, showPercent = false }) {
  const t = tally(done, total);
  const value = t.empty ? '' : `${figure(t.done)} / ${figure(t.total)}${unit ? ` ${unit}` : ''}`;
  const more = detail(t, note, showPercent);
  const fill = t.ratio > 0 ? h('span', { class: 'meter-fill' }) : null;
  if (fill) fill.style.width = `${(drawn(t.ratio) * 100).toFixed(2)}%`;
  return h('div', { class: 'meter', 'data-tone': tone },
    h('div', { class: 'meter-head' }, h('span', { class: 'meter-label' }, label), h('span', { class: 'meter-value' }, value)),
    h('div', { class: 'meter-track', 'aria-hidden': 'true' }, fill),
    more ? h('small', null, more) : null);
}

function piece(className, tone, weight) {
  const el = h('span', { class: className, 'data-tone': tone });
  el.style.flexGrow = String(weight);
  return el;
}

// Barre segmentée : parts = [{ label, count, tone }]. total facultatif : le reste demeure vide.
export function segmented({ parts, total, label, note, unit }) {
  const list = parts.map((p) => ({ ...p, count: positive(p.count) }));
  const sum = list.reduce((s, p) => s + p.count, 0);
  const all = Math.max(positive(total), sum);
  const suffix = unit ? ` ${unit}` : '';
  // Poids ramenés sur 100 : avec un total inférieur à 1, flex ne remplirait pas la barre.
  const pieces = all ? list.filter((p) => p.count > 0).map((p) => piece('split-part', p.tone, (p.count / all) * 100)) : [];
  if (all > sum) pieces.push(piece('split-rest', undefined, ((all - sum) / all) * 100));
  const more = all ? note : note || NOTHING;
  return h('div', { class: 'split' },
    h('div', { class: 'meter-head' }, h('span', { class: 'meter-label' }, label),
      h('span', { class: 'meter-value' }, all ? `Total : ${figure(all)}${suffix}` : '')),
    h('div', { class: 'split-bar', 'aria-hidden': 'true' }, pieces),
    all ? h('ul', { class: 'split-legend' }, list.map((p) => h('li', null,
      h('i', { class: 'split-key', 'data-tone': p.tone, 'aria-hidden': 'true' }), h('span', null, p.label),
      h('strong', null, `${figure(p.count)}${suffix}`)))) : null,
    more ? h('small', null, more) : null);
}
