// Budget (J10, cahier des charges §7) : dépenses et revenus saisis à la main, budget mensuel, catégories.
// Montants en centimes (entiers). Calcul pur, aucune écriture.
import { dayKey } from '../../core/dates.js';
import { getSetting } from '../../data/settings.js';
import { isDay } from '../agenda/model.js';

let n = 0;
const cid = () => `c${Date.now().toString(36)}${(n += 1).toString(36)}`;
const cat = (id, label, color, food = false) => ({ id, label, color, food });
export const DEFAULT_EXPENSES = [
  cat('food', 'Alimentation', '#34d399', true), cat('home', 'Kot et charges', '#a78bfa'), cat('transport', 'Transport', '#38bdf8'),
  cat('school', 'Études', '#fbbf24'), cat('going', 'Sorties', '#fb7185'), cat('subs', 'Abonnements et téléphone', '#818cf8'),
  cat('clothes', 'Vêtements', '#f472b6'), cat('other', 'Autre', '#94a3b8'),
];
export const DEFAULT_INCOMES = [cat('family', 'Famille', '#34d399'), cat('job', 'Job étudiant', '#38bdf8'), cat('grant', 'Bourse', '#fbbf24'), cat('in-other', 'Autre', '#94a3b8')];
export const COLORS = ['#34d399', '#a78bfa', '#38bdf8', '#fbbf24', '#fb7185', '#818cf8', '#f472b6', '#2dd4bf', '#fb923c', '#a3e635', '#94a3b8'];

// Lit un montant tapé (« 12,50 », « 12.5 », « 12 ») en centimes ; NaN si illisible.
export function parseAmount(text) {
  const clean = String(text || '').replace(/\s|€/g, '').replace(',', '.');
  if (!/^\d{1,6}(\.\d{0,2})?$/.test(clean)) return NaN;
  return Math.round(Number(clean) * 100);
}
export const money = (cents) => (cents / 100).toLocaleString('fr-BE', { style: 'currency', currency: 'EUR' });
export const monthOf = (day) => day.slice(0, 7);
export function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export const monthLabel = (month) => {
  const t = new Date(`${month}-15T12:00:00`).toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

function cleanCategories(list, fallback, kind) {
  if (!Array.isArray(list) || !list.length) return fallback.map((c) => ({ ...c }));
  return list.slice(0, 20).map((c) => {
    const label = String(c.label || '').trim().slice(0, 30);
    if (!label) throw new Error(`Donne un nom à chaque catégorie de ${kind}.`);
    return { id: String(c.id || cid()).slice(0, 40), label, color: COLORS.includes(c.color) ? c.color : COLORS[0], food: c.food === true };
  });
}
const cents = (v) => (Number.isInteger(v) && v >= 0 && v <= 100000000 ? v : 0);

// Réglage « budget » : catégories, budget mensuel (0 = aucun), plafonds par catégorie.
export function config(saved = getSetting('budget', {})) {
  const expenses = cleanCategories(saved.expenses, DEFAULT_EXPENSES, 'dépenses');
  const limits = {};
  Object.entries(saved.limits || {}).forEach(([id, v]) => { if (cents(v) && expenses.some((c) => c.id === id)) limits[id] = v; });
  return { expenses, incomes: cleanCategories(saved.incomes, DEFAULT_INCOMES, 'revenus'), monthly: cents(saved.monthly), limits };
}

export function cleanEntry(f) {
  const e = {
    type: f.type === 'income' ? 'income' : 'expense',
    amount: Number(f.amount),
    category: String(f.category || '').slice(0, 40),
    date: f.date || '',
    note: String(f.note || '').trim().slice(0, 120),
  };
  if (!Number.isInteger(e.amount) || e.amount <= 0) throw new Error('Montant non reconnu (par exemple 12,50).');
  if (e.amount > 100000000) throw new Error('Montant trop grand.');
  if (!isDay(e.date)) throw new Error('Date non reconnue.');
  if (!e.category) throw new Error('Choisis une catégorie.');
  return e;
}

// Résumé d'un mois : dépenses, revenus, par catégorie, alimentation, restant.
export function monthSummary(entries, month, c = config()) {
  const mine = entries.filter((e) => monthOf(e.date) === month);
  const out = mine.filter((e) => e.type === 'expense');
  const inc = mine.filter((e) => e.type === 'income');
  const spent = out.reduce((t, e) => t + e.amount, 0);
  const earned = inc.reduce((t, e) => t + e.amount, 0);
  const byCat = c.expenses.map((cat) => ({ cat, total: out.filter((e) => e.category === cat.id).reduce((t, e) => t + e.amount, 0), limit: c.limits[cat.id] || 0 }));
  const known = new Set(c.expenses.map((x) => x.id));
  const orphan = out.filter((e) => !known.has(e.category)).reduce((t, e) => t + e.amount, 0);
  if (orphan) byCat.push({ cat: { id: '', label: 'Catégorie supprimée', color: '#94a3b8' }, total: orphan, limit: 0 });
  const food = byCat.filter((x) => x.cat.food).reduce((t, x) => t + x.total, 0);
  return {
    entries: mine.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    spent, earned, food, byCat,
    // Restant : budget mensuel moins les dépenses ; sans budget, revenus moins dépenses.
    left: c.monthly ? c.monthly - spent : earned - spent,
    hasBudget: c.monthly > 0,
  };
}

// Les n derniers mois (le plus ancien d'abord) : dépenses et alimentation.
export function lastMonths(entries, month, count = 6, c = config()) {
  const out = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const m = shiftMonth(month, -i);
    const s = monthSummary(entries, m, c);
    out.push({ month: m, spent: s.spent, food: s.food, earned: s.earned });
  }
  return out;
}

export const thisMonth = () => monthOf(dayKey());
