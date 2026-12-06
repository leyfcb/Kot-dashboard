// Rubrique Budget (J10) : saisie rapide, restant du mois, répartition, alimentation, comparaison, historique.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { all, isLive } from '../../data/repo.js';
import { pageHeader, button, card, hint } from '../../ui/page.js';
import { icon } from '../../ui/icons.js';
import { ring } from '../../ui/charts.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { input, group } from '../studies/editors.js';
import { config, parseAmount, money, monthSummary, lastMonths, shiftMonth, monthLabel, thisMonth } from './model.js';
import { openEntryEditor, openBudgetSettings, catChoices, today } from './editors.js';

const state = { month: '', type: 'expense', category: '' };
const color = (el, c) => { el.style.setProperty('--cat', c); return el; };

function quickAdd(c) {
  const list = () => (state.type === 'income' ? c.incomes : c.expenses);
  if (!list().some((x) => x.id === state.category)) state.category = list()[0].id;
  const amount = input({ type: 'text', inputmode: 'decimal', placeholder: '0,00', 'aria-label': 'Montant en euros' });
  const date = input({ type: 'date', value: today(), 'aria-label': 'Date' });
  const note = input({ type: 'text', maxlength: '120', placeholder: 'Note (facultatif)', 'aria-label': 'Note' });
  const catBox = h('div');
  const paintCats = () => fill(catBox, group('Catégorie', catChoices(list(), state.category, (id) => { state.category = id; })));
  paintCats();
  const problem = h('p', { class: 'notice ko', hidden: true });
  const save = async () => {
    try {
      const cents = parseAmount(amount.value);
      await dispatch('money.add', { type: state.type, amount: cents, category: state.category, date: date.value, note: note.value });
      toast(`${state.type === 'income' ? 'Revenu' : 'Dépense'} de ${money(cents)} ajouté${state.type === 'income' ? '' : 'e'}.`);
    } catch (e) {
      problem.hidden = false;
      problem.textContent = `Non enregistré : ${e.message}`;
    }
  };
  amount.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  return card('Ajouter',
    group('Type', choices([['expense', 'Dépense'], ['income', 'Revenu']], state.type, (t) => { state.type = t; state.category = ''; if (!list().some((x) => x.id === state.category)) state.category = list()[0].id; paintCats(); }, 'Type')),
    h('div', { class: 'fields' }, field('Montant (€)', amount), field('Date', date)),
    catBox, note, problem,
    h('div', { class: 'actions' }, button('Ajouter', save, { symbol: 'plus', 'data-action': 'add-money' })));
}

function summary(s, c) {
  const pct = (part) => (s.spent ? Math.round((part / s.spent) * 100) : 0);
  return card(null, h('div', { class: 'bd-top' },
    c.monthly ? ring({ done: Math.round(s.spent / 100), total: Math.round(c.monthly / 100), label: 'Dépensé', note: 'sur le budget du mois', unit: '€', tone: s.spent > c.monthly ? 'ko' : 'main' }) : null,
    h('div', { class: 'bd-facts' },
      h('p', { class: `bd-left${s.left < 0 ? ' bd-neg' : ''}`, 'data-left': String(s.left) }, h('small', null, s.hasBudget ? 'Restant sur le budget' : 'Restant (revenus − dépenses)'), h('strong', null, money(s.left))),
      h('p', null, `Dépenses : ${money(s.spent)} · Revenus : ${money(s.earned)}`),
      h('p', { class: 'bd-food-line' }, icon('kitchen'), ` Alimentation : ${money(s.food)}${s.spent ? ` (${pct(s.food)} % des dépenses)` : ''}`),
      c.monthly ? null : hint('Fixe un budget mensuel dans ⚙ pour suivre ce qu\'il reste.'))));
}

function breakdown(s) {
  const used = s.byCat.filter((x) => x.total || x.limit).sort((a, b) => b.total - a.total);
  if (!used.length) return card('Où part mon argent', hint('Aucune dépense ce mois-ci.'));
  const barEl = h('div', { class: 'bd-stack', 'aria-hidden': 'true' }, used.filter((x) => x.total).map((x) => {
    const el = color(h('i'), x.cat.color);
    el.style.width = `${(x.total / s.spent) * 100}%`;
    return el;
  }));
  return card('Où part mon argent', barEl, h('ul', { class: 'bd-cats-list' }, used.map((x) => {
    const over = x.limit && x.total > x.limit;
    const row = h('li', { 'data-cat': x.cat.id, class: over ? 'bd-over' : '' },
      h('i', { class: 'bd-dot' }), h('span', null, x.cat.label),
      h('strong', null, money(x.total)),
      h('small', null, x.limit ? `${over ? 'dépassé : ' : ''}plafond ${money(x.limit)}` : (s.spent ? `${Math.round((x.total / s.spent) * 100)} %` : '')));
    if (x.limit) {
      const meter = h('span', { class: 'bd-meter' }, h('b'));
      meter.firstChild.style.width = `${Math.min(100, (x.total / x.limit) * 100)}%`;
      row.append(meter);
    }
    return color(row, x.cat.color);
  })));
}

function compare(entries, c) {
  const months = lastMonths(entries, state.month, 6, c);
  const max = Math.max(1, ...months.map((m) => m.spent));
  return card('Comparaison des mois', h('div', { class: 'bd-months' }, months.map((m) => {
    const col = h('button', { type: 'button', class: `bd-month${m.month === state.month ? ' bd-current' : ''}`, 'data-month': m.month, onClick: () => { state.month = m.month; window.dispatchEvent(new Event('kot-budget-repaint')); } },
      h('span', { class: 'bd-col' }, h('i', { class: 'bd-col-all' }), h('i', { class: 'bd-col-food' })),
      h('strong', null, money(m.spent).replace(/,00\s?€/, ' €')),
      h('small', null, new Date(`${m.month}-15T12:00:00`).toLocaleDateString('fr-BE', { month: 'short' })));
    col.querySelector('.bd-col-all').style.height = `${(m.spent / max) * 100}%`;
    col.querySelector('.bd-col-food').style.height = `${(m.food / max) * 100}%`;
    return col;
  })), hint('Barre claire : toutes les dépenses ; barre foncée : alimentation. Touche un mois pour l\'ouvrir.'));
}

function history(s, c) {
  const cats = c.expenses.concat(c.incomes);
  if (!s.entries.length) return card('Historique du mois', hint('Rien d\'enregistré ce mois-ci.'));
  return card('Historique du mois', h('ul', { class: 'bd-entries' }, s.entries.map((e) => {
    const cat = cats.find((x) => x.id === e.category);
    return color(h('li', null, h('button', { type: 'button', class: 'bd-entry', 'data-entry': e.id, onClick: () => openEntryEditor(e) },
      h('span', null, h('strong', null, cat ? cat.label : 'Catégorie supprimée'), h('small', null, `${new Date(`${e.date}T12:00:00`).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' })}${e.note ? ` · ${e.note}` : ''}`)),
      h('strong', { class: e.type === 'income' ? 'bd-in' : 'bd-out' }, `${e.type === 'income' ? '+' : '−'}${money(e.amount)}`))), cat ? cat.color : '#94a3b8');
  })));
}

export function render(page) {
  if (!state.month) state.month = thisMonth();
  async function draw() {
    const entries = (await all('money')).filter(isLive);
    const c = config();
    const s = monthSummary(entries, state.month, c);
    const y = window.scrollY;
    const gear = button('', openBudgetSettings, { kind: 'secondary', 'aria-label': 'Réglages du budget', 'data-action': 'budget-settings' });
    gear.classList.add('icon-only');
    gear.append(icon('settings'));
    const nav = h('div', { class: 'bd-nav' },
      button('‹', () => { state.month = shiftMonth(state.month, -1); draw().catch(toastError); }, { kind: 'secondary', 'aria-label': 'Mois précédent', 'data-action': 'prev-month' }),
      h('strong', { class: 'bd-month-name' }, monthLabel(state.month)),
      button('›', () => { state.month = shiftMonth(state.month, 1); draw().catch(toastError); }, { kind: 'secondary', 'aria-label': 'Mois suivant', 'data-action': 'next-month' }),
      state.month !== thisMonth() ? button('Ce mois-ci', () => { state.month = thisMonth(); draw().catch(toastError); }, { kind: 'secondary' }) : null);
    fill(page, h('div', { class: 'budget' },
      pageHeader('Budget', { back: '#/rubriques', subtitle: 'Saisie à la main, rien n\'est relié à ta banque', actions: gear }),
      nav, summary(s, c), quickAdd(c), breakdown(s), compare(entries, c), history(s, c)));
    window.scrollTo(0, y);
  }
  const redraw = () => draw().catch(toastError);
  const offData = on('data', (store) => { if (store === 'money') redraw(); });
  const offSettings = on('settings', (id) => { if (id === 'budget') redraw(); });
  window.addEventListener('kot-budget-repaint', redraw);
  return draw().then(() => () => { offData(); offSettings(); window.removeEventListener('kot-budget-repaint', redraw); });
}
