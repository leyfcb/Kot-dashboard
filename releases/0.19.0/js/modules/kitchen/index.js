// Rubrique Cuisine (J11) : Repas de la semaine, Courses, Recettes, Placards ; fiche d'une recette (#/cuisine/<id>).
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { all, isLive } from '../../data/repo.js';
import { pageHeader, button } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { toastError } from '../../ui/toast.js';
import { config as budgetConfig } from '../budget/model.js';
import { config } from './model.js';
import { openKitchenSettings } from './editors.js';
import { mealsView, openMealPicker, openShoppingFromMeals } from './meals.js';
import { groceriesView } from './groceries.js';
import { recipesView, recipePage } from './recipes.js';
import { pantryView } from './pantry.js';

const TABS = [['', 'Repas'], ['courses', 'Courses'], ['recettes', 'Recettes'], ['placards', 'Placards']];
const STORES = ['groceries', 'recipes', 'meals', 'pantry'];

export async function loadKitchen() {
  const [groceries, recipes, meals, pantry] = await Promise.all(STORES.map((s) => all(s).then((rows) => rows.filter(isLive))));
  return { groceries, recipes, meals, pantry, config: config() };
}

export function cook(recipe, meal = null) {
  return import('../../modes/kitchen.js').then((m) => m.cook({ recipe: recipe.id, meal: meal ? meal.id : '', servings: meal ? meal.servings : recipe.servings })).catch(toastError);
}

export function render(page, app, sub = '') {
  async function draw() {
    const d = await loadKitchen();
    const y = window.scrollY;
    const tab = TABS.some(([id]) => id === sub) ? sub : null;
    if (tab === null) {
      const recipe = d.recipes.find((r) => r.id === sub);
      if (recipe) {
        recipePage(page, recipe, d, { cook, plan: (r) => openMealPicker(d, { date: dayKey(), slot: d.config.slots[d.config.slots.length - 1] || 'dinner', recipe: r }) });
      } else fill(page, h('div', { class: 'kitchen' }, pageHeader('Recette introuvable', { back: '#/cuisine/recettes' }), h('p', { class: 'notice' }, 'Cette recette a été supprimée.')));
      window.scrollTo(0, y);
      return;
    }
    const gear = button('', () => openKitchenSettings(budgetConfig().expenses), { kind: 'secondary', 'aria-label': 'Réglages de la cuisine', 'data-action': 'kitchen-settings' });
    gear.classList.add('icon-only');
    gear.append(icon('settings'));
    const open = d.groceries.filter((g) => !g.done).length;
    const tabs = h('nav', { class: 'seg k-tabs', 'aria-label': 'Cuisine' }, TABS.map(([id, label]) => h('a', {
      class: 'k-tab', href: id ? `#/cuisine/${id}` : '#/cuisine', 'aria-current': id === tab ? 'page' : null,
    }, id === 'courses' && open ? `${label} (${open})` : label)));
    const redraw = () => draw().catch(toastError);
    const body = tab === 'courses' ? groceriesView(d, { fromMeals: () => openShoppingFromMeals(d) })
      : tab === 'recettes' ? recipesView(d)
        : tab === 'placards' ? pantryView(d)
          : mealsView(d, { cook, redraw });
    fill(page, h('div', { class: 'kitchen' },
      pageHeader('Cuisine', { back: '#/rubriques', subtitle: 'Repas, courses, recettes et placards', actions: gear }),
      tabs, body));
    window.scrollTo(0, y);
  }
  const redraw = () => draw().catch(toastError);
  const offData = on('data', (store) => { if (STORES.includes(store)) redraw(); });
  const offSettings = on('settings', (id) => { if (id === 'kitchen') redraw(); });
  return draw().then(() => () => { offData(); offSettings(); });
}
