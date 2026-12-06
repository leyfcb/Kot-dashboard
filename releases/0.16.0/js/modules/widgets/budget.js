// Bloc « Budget » : restant du mois, dépenses, alimentation.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { all, isLive } from '../../data/repo.js';
import { linkButton } from '../../ui/page.js';
import { bar } from '../../ui/charts.js';
import { toastError } from '../../ui/toast.js';
import { config, monthSummary, money, thisMonth } from '../budget/model.js';

export async function render(body) {
  const view = h('div', { class: 'flow' });
  body.append(h('h2', null, 'Budget'), view);
  async function paint() {
    const c = config();
    const s = monthSummary((await all('money')).filter(isLive), thisMonth(), c);
    fill(view,
      h('p', { class: `w-money${s.left < 0 ? ' w-neg' : ''}`, 'data-left': String(s.left) }, h('small', null, s.hasBudget ? 'Restant ce mois-ci' : 'Revenus − dépenses ce mois-ci'), h('strong', null, money(s.left))),
      c.monthly ? bar({ done: Math.round(s.spent / 100), total: Math.round(c.monthly / 100), label: 'Dépensé', unit: '€', tone: s.spent > c.monthly ? 'ko' : 'main' }) : h('p', null, `Dépenses : ${money(s.spent)}`),
      h('p', null, `Alimentation : ${money(s.food)}`),
      h('div', { class: 'actions' }, linkButton('Ajouter ou voir', '#/budget', { kind: 'secondary' })));
  }
  await paint();
  const offData = on('data', (store) => { if (store === 'money') paint().catch(toastError); });
  const offSettings = on('settings', (id) => { if (id === 'budget') paint().catch(toastError); });
  return () => { offData(); offSettings(); };
}
