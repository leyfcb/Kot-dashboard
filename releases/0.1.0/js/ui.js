// Petits outils d'interface et mémoire des résultats de test.
import * as db from './db.js';

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  Object.entries(props || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === false) return;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value === true ? '' : value);
  });
  children.flat().forEach((child) => {
    if (child === null || child === undefined || child === false) return;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  });
  return el;
}

export function button(label, onClick, secondary) {
  return h('button', { type: 'button', class: secondary ? 'btn secondary' : 'btn', onClick }, label);
}

export const results = new Map();
export const order = [];
let listener = () => {};
export function onResults(fn) { listener = fn; }

export async function loadResults() {
  try {
    (await db.getAll('results')).forEach((r) => results.set(r.id, r));
  } catch (e) {
    console.warn('Résultats précédents illisibles', e);
  }
}

const LABELS = { ok: '✓ Réussi', ko: '✕ Échec', warn: '! À voir', todo: '○ À faire' };

export function card(parent, id, title, help) {
  const badge = h('span', { class: 'badge' });
  const detail = h('p', { class: 'detail', 'aria-live': 'polite' });
  const actions = h('div', { class: 'actions' });
  const question = h('div', { class: 'question' });
  parent.append(h('article', { class: 'card', 'data-test': id },
    h('header', null, h('h3', null, title), badge),
    help ? h('p', { class: 'help' }, help) : null,
    actions, question, detail));
  order.push({ id, title });

  function paint() {
    const r = results.get(id);
    const status = r ? r.status : 'todo';
    badge.className = `badge ${status}`;
    badge.textContent = LABELS[status];
    if (r) detail.textContent = r.detail;
  }
  const api = {
    actions,
    // Enregistre le résultat immédiatement.
    set(status, text) {
      const row = { id, title, status, detail: text || '', at: Date.now() };
      results.set(id, row);
      paint();
      listener();
      db.put('results', row).catch((e) => { detail.textContent = `Non enregistré : ${e.message}`; });
    },
    info(text) { detail.textContent = text; },
    // Question posée à l'utilisateur pour ce que l'app ne peut pas vérifier seule.
    ask(label, choices) {
      question.replaceChildren(h('p', null, label), h('div', { class: 'actions' },
        choices.map(([text, status, note]) => button(text, () => api.set(status, note), true))));
    },
  };
  paint();
  return api;
}

export const yesNo = (c, label, yes, no) => c.ask(label, [['Oui', 'ok', yes], ['Non', 'ko', no]]);
