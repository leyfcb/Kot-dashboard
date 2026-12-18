// Briques communes des pages.
import { h } from '../core/dom.js';
import { icon, chip } from './icons.js';

export function button(label, onClick, options = {}) {
  const { kind, symbol, ...props } = options;
  return h('button', { ...props, type: 'button', class: kind ? `btn ${kind}` : 'btn', onClick },
    symbol ? icon(symbol) : null, label);
}

export function linkButton(label, href, options = {}) {
  return h('a', { class: options.kind ? `btn ${options.kind}` : 'btn', href }, options.symbol ? icon(options.symbol) : null, label);
}

export function pageHeader(title, { back, subtitle, actions } = {}) {
  return h('header', { class: 'page-head' },
    back ? h('a', { class: 'back', href: back, 'aria-label': 'Retour' }, icon('back')) : null,
    h('div', { class: 'titles' }, h('h1', null, title), subtitle ? h('p', { class: 'sub' }, subtitle) : null),
    actions ? h('div', { class: 'actions' }, actions) : null);
}

export function card(title, ...children) {
  return h('section', { class: 'card' }, title ? h('h2', null, title) : null, children);
}

export const notice = (text, kind) => h('p', { class: kind ? `notice ${kind}` : 'notice' }, text);
export const hint = (text) => h('p', { class: 'hint' }, text);

// Ligne cliquable d'une liste.
export function linkRow({ href, symbol, color, title, detail, tag }) {
  return h('a', { class: 'row', href },
    chip(symbol, color),
    h('span', { class: 'row-text' }, h('strong', null, title), detail ? h('small', null, detail) : null),
    tag ? h('span', { class: 'tag' }, tag) : null,
    icon('next'));
}

// Interrupteur accessible (44 points de haut).
export function toggle(label, checked, onChange) {
  const el = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(checked), 'aria-label': label }, h('i'));
  el.addEventListener('click', () => onChange(el.getAttribute('aria-checked') !== 'true'));
  return el;
}
