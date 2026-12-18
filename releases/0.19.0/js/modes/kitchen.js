// Mode Cuisine (J11, cahier des charges §6) : recette étape par étape en grand, portions ajustables,
// ingrédients à cocher, minuteurs (plusieurs à la fois, gardés sur l'appareil), bip à la fin (KOT ouvert).
// Contrairement aux autres modes, un toucher sur le fond ne ferme pas : mains occupées, il faut « Quitter ».
import { h, fill } from '../core/dom.js';
import { dispatch } from '../core/actions.js';
import { dayKey } from '../core/dates.js';
import { openMode, closeMode } from '../core/modes.js';
import { all, isLive } from '../data/repo.js';
import { toastError } from '../ui/toast.js';
import { beep, unlock } from '../modules/time/engine.js';
import { clock } from '../modules/time/model.js';
import { amountText, timeText, slotLabel } from '../modules/kitchen/model.js';

const KEY = 'kot.kitchenTimers';
let pending = null;

// Ouvrir le mode sur une recette (depuis la fiche, un repas, l'accueil).
export function cook(choice) {
  pending = choice;
  return openMode('kitchen');
}

function readTimers() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter((t) => t && t.end && Date.now() - t.end < 3600000) : [];
  } catch (e) { return []; }
}
function saveTimers(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* minuteurs non gardés : rien de grave */ }
}

function big(label, action, attrs = {}) {
  return h('button', { type: 'button', class: 'k-mode-btn', ...attrs, onClick: () => Promise.resolve(action()).catch(toastError) }, label);
}

export function render(overlay) {
  overlay.classList.add('on-theme', 'kitchen-mode');
  const top = h('div', { class: 'k-mode-top' });
  const timersBox = h('div', { class: 'k-mode-timers', 'aria-live': 'polite' });
  const body = h('div', { class: 'k-mode-body' });
  const bottom = h('div', { class: 'k-mode-bottom' });
  const content = h('div', { class: 'k-mode-content' }, top, timersBox, body, bottom);
  // Aucun toucher ne ferme le mode par accident.
  content.addEventListener('click', (e) => e.stopPropagation());
  overlay.append(content);

  const choice = pending;
  pending = null;
  let recipe = null;
  let meal = null;
  let servings = 1;
  let step = 0;
  const ticked = new Set();
  let timers = readTimers();

  const quit = big('Quitter', () => closeMode(), { 'data-action': 'kitchen-quit', class: 'k-mode-btn k-quit' });

  function paintTimers() {
    const t = Date.now();
    let rang = false;
    timers.forEach((x) => {
      if (!x.done && x.end <= t) { x.done = true; rang = true; }
    });
    if (rang) { saveTimers(timers); beep(); }
    fill(timersBox, timers.map((x) => h('button', {
      type: 'button', class: `k-timer${x.done ? ' k-ring' : ''}`, 'data-timer': x.id,
      'aria-label': x.done ? `${x.label} terminé : retirer` : `${x.label} : arrêter`,
      onClick: () => { timers = timers.filter((y) => y.id !== x.id); saveTimers(timers); paintTimers(); },
    }, h('strong', null, x.done ? 'Terminé !' : clock(x.end - t)), h('small', null, x.label))));
  }

  function startTimer(minutes, label) {
    unlock();
    timers = timers.concat([{ id: `t${Date.now().toString(36)}`, label, end: Date.now() + minutes * 60000 }]);
    saveTimers(timers);
    paintTimers();
  }

  function paintPicker(recipes, meals) {
    const today = dayKey();
    const todays = meals.filter((m) => m.date === today && m.recipe && recipes.some((r) => r.id === m.recipe));
    const pick = (r, m) => { recipe = r; meal = m || null; servings = m ? m.servings : r.servings; step = 0; paint(); };
    fill(top, h('h1', { class: 'k-mode-title' }, 'Que cuisines-tu ?'), quit);
    fill(body, recipes.length ? h('div', { class: 'k-mode-pick' },
      todays.length ? h('h2', null, 'Aujourd\'hui') : null,
      todays.map((m) => {
        const r = recipes.find((x) => x.id === m.recipe);
        return big(`${slotLabel(m.slot)} : ${r.title}`, () => pick(r, m), { 'data-pick': r.id });
      }),
      h('h2', null, 'Recettes'),
      recipes.slice().sort((a, b) => (b.favorite - a.favorite) || a.title.localeCompare(b.title, 'fr')).map((r) => big(`${r.favorite ? '★ ' : ''}${r.title}`, () => pick(r), { 'data-pick': r.id })))
      : h('p', { class: 'k-mode-text' }, 'Aucune recette : crée-en une dans Cuisine > Recettes.'));
    fill(bottom);
  }

  function paint() {
    const steps = recipe.steps;
    const last = steps.length;
    const factor = servings / Math.max(1, recipe.servings);
    fill(top, h('h1', { class: 'k-mode-title' }, recipe.title), quit);
    if (step === 0) {
      fill(body, h('div', { class: 'k-mode-ingredients' },
        h('div', { class: 'k-mode-servings' },
          big('−', () => { if (servings > 1) { servings -= 1; paint(); } }, { 'aria-label': 'Une portion de moins', 'data-action': 'fewer' }),
          h('strong', { 'data-servings': String(servings) }, `${servings} portion${servings > 1 ? 's' : ''}`),
          big('+', () => { if (servings < 24) { servings += 1; paint(); } }, { 'aria-label': 'Une portion de plus', 'data-action': 'more' })),
        recipe.ingredients.length ? h('ul', null, recipe.ingredients.map((i, n) => {
          const q = amountText({ qty: i.qty == null ? null : i.qty * factor, unit: i.unit });
          return h('li', null, h('button', {
            type: 'button', class: `k-ing${ticked.has(n) ? ' k-got' : ''}`, 'aria-pressed': String(ticked.has(n)),
            onClick: () => { if (ticked.has(n)) ticked.delete(n); else ticked.add(n); paint(); },
          }, q ? h('strong', null, `${q} `) : null, i.name));
        })) : h('p', { class: 'k-mode-text' }, 'Pas d\'ingrédients notés.')));
    } else {
      const s = steps[step - 1];
      fill(body, h('div', { class: 'k-mode-step', 'data-step': String(step) },
        h('p', { class: 'k-mode-count' }, `Étape ${step} sur ${last}`),
        h('p', { class: 'k-mode-text' }, s.text),
        s.minutes ? big(`⏱ Lancer ${timeText(s.minutes)}`, () => startTimer(s.minutes, `Étape ${step}`), { 'data-action': 'step-timer' }) : null));
    }
    const done = async () => {
      if (meal) await dispatch('meals.setCooked', { id: meal.id, cooked: true });
      closeMode();
    };
    fill(bottom,
      big('‹ Précédent', () => { step -= 1; paint(); }, { 'data-action': 'prev-step', disabled: step === 0 }),
      step < last ? big(step === 0 ? 'Commencer ›' : 'Suivant ›', () => { step += 1; paint(); }, { 'data-action': 'next-step', class: 'k-mode-btn k-main' })
        : big(meal ? 'Terminé : repas fait' : 'Terminé', done, { 'data-action': 'cook-done', class: 'k-mode-btn k-main' }));
  }

  Promise.all([all('recipes'), all('meals')]).then(([rs, ms]) => {
    const recipes = rs.filter(isLive);
    const meals = ms.filter(isLive);
    recipe = choice ? recipes.find((r) => r.id === choice.recipe) || null : null;
    meal = choice && choice.meal ? meals.find((m) => m.id === choice.meal) || null : null;
    if (recipe) { servings = (choice && choice.servings) || recipe.servings; paint(); } else paintPicker(recipes, meals);
  }).catch(toastError);
  fill(top, h('h1', { class: 'k-mode-title' }, 'Cuisine'), quit);
  paintTimers();
  const second = setInterval(paintTimers, 1000);
  return () => clearInterval(second);
}
