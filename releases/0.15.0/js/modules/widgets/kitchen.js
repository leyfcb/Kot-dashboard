// Bloc « Repas » : repas du jour (avec « Cuisiner »), liste de courses, à consommer vite.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dayKey } from '../../core/dates.js';
import { all, isLive } from '../../data/repo.js';
import { linkButton } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { money } from '../budget/model.js';
import { config, slotLabel, SLOTS, expiringSoon } from '../kitchen/model.js';

const STORES = ['groceries', 'recipes', 'meals', 'pantry'];

export async function render(body) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Repas'), view);
  async function paint() {
    const [groceries, recipes, meals, pantry] = await Promise.all(STORES.map((s) => all(s).then((rows) => rows.filter(isLive))));
    const c = config();
    const today = dayKey();
    const order = SLOTS.map(([id]) => id);
    const todays = meals.filter((m) => m.date === today).sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
    const open = groceries.filter((g) => !g.done);
    const cost = open.reduce((s, g) => s + (g.price || 0), 0);
    const urgent = expiringSoon(pantry, today, c.soon);
    const cookable = todays.find((m) => !m.cooked && recipes.some((r) => r.id === m.recipe));
    fill(view,
      todays.length ? h('ul', { class: 'w-meals' }, todays.map((m) => {
        const r = recipes.find((x) => x.id === m.recipe);
        return h('li', { class: m.cooked ? 'w-ok' : '' }, h('small', null, slotLabel(m.slot)), h('span', null, r ? r.title : (m.title || 'Recette supprimée')));
      })) : h('p', null, 'Rien de prévu aujourd\'hui.'),
      cookable ? h('button', {
        type: 'button', class: 'btn', 'data-action': 'w-cook',
        onClick: () => import('../../modes/kitchen.js').then((mode) => mode.cook({ recipe: cookable.recipe, meal: cookable.id, servings: cookable.servings })).catch(toastError),
      }, `Cuisiner : ${recipes.find((r) => r.id === cookable.recipe).title}`) : null,
      h('p', { class: 'w-shop', 'data-open': String(open.length) }, open.length ? `Courses : ${open.length} à acheter${cost ? ` · ~${money(cost)}` : ''}` : 'Liste de courses vide.'),
      urgent.length ? h('p', { class: 'w-urgent' }, `À consommer vite : ${urgent.slice(0, 3).map((p) => p.name).join(', ')}${urgent.length > 3 ? '…' : ''}`) : null,
      h('div', { class: 'actions' }, linkButton('Repas', '#/cuisine', { kind: 'secondary' }), linkButton('Courses', '#/cuisine/courses', { kind: 'secondary' })));
  }
  await paint();
  const offData = on('data', (store) => { if (STORES.includes(store)) paint().catch(toastError); });
  const offSettings = on('settings', (id) => { if (id === 'kitchen') paint().catch(toastError); });
  return () => { offData(); offSettings(); };
}
