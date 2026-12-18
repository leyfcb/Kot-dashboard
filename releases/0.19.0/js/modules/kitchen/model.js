// Cuisine (J11, cahier des charges §5-6) : règles pures, sans affichage.
// Rubriques : groceries (liste de courses), recipes (recettes), meals (repas planifiés), pantry (placards) ;
// réglage « kitchen » (rayons, produits habituels, repas affichés, délai « à consommer vite », catégorie du budget).
import { getSetting } from '../../data/settings.js';
import { parseAmount } from '../budget/model.js';

export const fold = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/\s+/g, ' ').trim();
const text = (value, max) => String(value == null ? '' : value).trim().slice(0, max);
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const cents = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

export const AISLES = [
  { id: 'fruits', label: 'Fruits et légumes', color: '#4ade80' },
  { id: 'bakery', label: 'Pain', color: '#fbbf24' },
  { id: 'dairy', label: 'Frais (lait, fromage, œufs)', color: '#60a5fa' },
  { id: 'meat', label: 'Viande et poisson', color: '#f87171' },
  { id: 'dry', label: 'Épicerie (pâtes, riz, conserves)', color: '#fb923c' },
  { id: 'sweet', label: 'Petit-déjeuner et sucré', color: '#f472b6' },
  { id: 'frozen', label: 'Surgelés', color: '#38bdf8' },
  { id: 'drinks', label: 'Boissons', color: '#a78bfa' },
  { id: 'home', label: 'Hygiène et maison', color: '#94a3b8' },
  { id: 'other', label: 'Autre', color: '#cbd5e1' },
];

export const TAGS = [
  ['quick', 'Rapide'], ['cheap', 'Économique'], ['veggie', 'Végétarien'], ['vegan', 'Végan'],
  ['protein', 'Riche en protéines'], ['batch', 'À préparer d\'avance'], ['breakfast', 'Petit-déjeuner'], ['dessert', 'Dessert'],
];
export const tagLabel = (id) => (TAGS.find(([t]) => t === id) || [id, id])[1];

export const SLOTS = [['breakfast', 'Matin'], ['lunch', 'Midi'], ['dinner', 'Soir'], ['snack', 'Collation']];
export const slotLabel = (id) => (SLOTS.find(([s]) => s === id) || [id, id])[1];

export const PLACES = [['fridge', 'Frigo'], ['freezer', 'Congélateur'], ['cupboard', 'Placards']];
export const placeLabel = (id) => (PLACES.find(([p]) => p === id) || [id, id])[1];

const DEFAULTS = { aisles: AISLES, usual: [], slots: ['lunch', 'dinner'], soon: 3, servings: 1, foodCategory: '' };

export function config() {
  const saved = getSetting('kitchen', {}) || {};
  return cleanConfig({ ...DEFAULTS, ...saved });
}

export function cleanConfig(given) {
  // Les valeurs absentes prennent leur valeur de départ (un premier réglage ne contient pas tout).
  const c = { ...DEFAULTS, ...given };
  const aisles = (Array.isArray(c.aisles) && c.aisles.length ? c.aisles : AISLES).slice(0, 20).map((a, i) => ({
    id: text(a.id, 40) || `a${i}-${Date.now().toString(36)}`,
    label: text(a.label, 40) || 'Rayon',
    color: /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : '#cbd5e1',
  }));
  if (!aisles.some((a) => a.id === 'other')) aisles.push(AISLES[AISLES.length - 1]);
  const usual = (Array.isArray(c.usual) ? c.usual : []).slice(0, 80).map((u) => ({
    name: text(u.name, 80), qty: text(u.qty, 30), aisle: text(u.aisle, 40) || 'other', price: cents(u.price),
  })).filter((u) => u.name);
  const slots = (Array.isArray(c.slots) ? c.slots : DEFAULTS.slots).filter((s) => SLOTS.some(([id]) => id === s));
  return {
    aisles,
    usual,
    slots: slots.length ? SLOTS.map(([id]) => id).filter((id) => slots.includes(id)) : DEFAULTS.slots,
    soon: Number.isFinite(Number(c.soon)) ? Math.max(0, Math.min(14, Math.round(Number(c.soon)))) : DEFAULTS.soon,
    servings: Math.max(1, Math.min(12, Math.round(Number(c.servings)) || 1)),
    foodCategory: text(c.foodCategory, 40),
  };
}

// Rayon deviné d'après le nom (modifiable ensuite). L'ordre compte : « thon en boîte » est de l'épicerie.
const GUESS = [
  ['fruits', ['laitue', 'pomme de terre', 'patate douce']],
  ['frozen', ['surgele', 'glace', 'frite']],
  ['home', ['savon', 'shampo', 'papier', 'eponge', 'lessive', 'vaisselle', 'dentifrice', 'poubelle', 'gel douche', 'deodorant', 'mouchoir', 'essuie']],
  ['sweet', ['chocolat', 'confiture', 'cereale', 'biscuit', 'miel', 'sucre', 'avoine', 'muesli', 'tartiner', 'cacao', 'gaufre', 'speculoos']],
  ['dry', ['conserve', 'boite', 'pelee', 'concentre', 'coulis', ' pate', 'spaghetti', 'penne', 'tagliatelle', 'macaroni', 'nouille', 'lasagne', 'riz', 'semoule', 'quinoa', 'boulgour', 'lentille', 'pois chiche', 'haricot', 'farine', 'sel', 'poivre', 'huile', 'vinaigre', 'epice', 'cumin', 'paprika', 'curry', 'bouillon', 'sauce', 'moutarde', 'ketchup', 'mayonnaise', 'mais', 'olive', 'noix', 'amande', 'cacahuete', 'levure', 'chapelure', 'soja', 'tofu']],
  ['drinks', [' eau', 'jus', 'soda', 'cafe', ' the', 'biere', ' vin ', 'coca', 'sirop', 'limonade']],
  ['bakery', ['pain', 'baguette', 'brioche', 'croissant', 'wrap', 'tortilla', 'pita', 'pistolet']],
  ['dairy', ['lait', 'beurre', 'creme', 'fromage', 'gruyere', 'emmental', 'mozzarella', 'parmesan', 'feta', 'yaourt', 'yogourt', ' oeuf', 'skyr', 'cheddar', 'ricotta', 'mascarpone', 'chevre']],
  ['meat', ['poulet', 'boeuf', 'porc', 'jambon', 'lardon', 'saucisse', 'viande', 'hache', 'dinde', 'poisson', 'saumon', 'thon', 'cabillaud', 'crevette', 'chorizo', 'steak', 'bacon', 'merguez', 'volaille', 'escalope']],
  ['fruits', ['pomme', 'poire', 'banane', 'orange', 'citron', 'tomate', 'oignon', 'echalote', ' ail', 'carotte', 'courgette', 'poivron', 'salade', 'epinard', 'champignon', 'patate', 'brocoli', 'chou', 'poireau', 'avocat', 'concombre', 'aubergine', 'fruit', 'legume', 'persil', 'basilic', 'coriandre', 'ciboulette', 'gingembre', 'potiron', 'courge', 'fraise', 'kiwi', 'raisin', 'mangue', 'ananas', 'radis', 'celeri', 'betterave', 'endive', 'navet', 'menthe']],
];
export function guessAisle(name, aisles = AISLES) {
  const f = ` ${fold(name)} `;
  const found = GUESS.find(([, words]) => words.some((w) => f.includes(w)));
  const id = found ? found[0] : 'other';
  return aisles.some((a) => a.id === id) ? id : 'other';
}

// Quantités : « 200 g pâtes », « 2 oignons », « 1 boîte de tomates ; 0,89 » (après « ; » : prix estimé).
const UNITS = ['kg', 'mg', 'g', 'cl', 'dl', 'ml', 'l', 'càs', 'càc', 'cs', 'cc', 'c. à s.', 'c. à c.', 'cuillères à soupe', 'cuillère à soupe', 'cuillères à café', 'cuillère à café',
  'pincées', 'pincée', 'gousses', 'gousse', 'tranches', 'tranche', 'boîtes', 'boîte', 'sachets', 'sachet', 'pots', 'pot', 'verres', 'verre',
  'tasses', 'tasse', 'bottes', 'botte', 'poignées', 'poignée', 'filets', 'filet', 'paquets', 'paquet', 'briques', 'brique', 'bouteilles', 'bouteille', 'barquettes', 'barquette'];
const number = (raw) => {
  if (!raw) return null;
  if (raw.includes('/')) {
    const [a, b] = raw.split('/').map(Number);
    return b ? a / b : null;
  }
  const n = Number(raw.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export function parseLine(line) {
  const [left, right] = String(line).split(';');
  let rest = text(left, 160).replace(/^[-•*·]\s*/, '');
  let price = 0;
  if (right && right.trim()) {
    const p = parseAmount(right.replace('€', '').trim());
    if (!Number.isFinite(p)) throw new Error(`Prix non reconnu : « ${right.trim()} ».`);
    price = p;
  }
  let qty = null;
  let unit = '';
  const m = rest.match(/^(\d+\/\d+|\d+(?:[.,]\d+)?)\s*/);
  if (m) {
    qty = number(m[1]);
    rest = rest.slice(m[0].length);
    const low = rest.toLowerCase();
    const u = UNITS.find((x) => low.startsWith(x) && (low.length === x.length || /[\s.']/.test(low[x.length])));
    if (u) {
      unit = rest.slice(0, u.length);
      rest = rest.slice(u.length).replace(/^\.?\s*/, '');
    }
    rest = rest.replace(/^(de |d'|d’)/i, '');
  }
  const name = text(rest, 80);
  if (!name) throw new Error(`Nom manquant dans « ${text(line, 40)} ».`);
  return { name, qty, unit, price };
}

export const nice = (n) => {
  if (n == null) return '';
  const r = Math.round(n * 100) / 100;
  return String(r).replace('.', ',');
};
export const amountText = (item) => [nice(item.qty), item.unit].filter(Boolean).join(' ');
export const ingredientText = (item) => [amountText(item), item.name].filter(Boolean).join(' ');

export function parseIngredients(value, aisles = AISLES) {
  return String(value || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 60).map((line) => {
    const it = parseLine(line);
    return { ...it, aisle: guessAisle(it.name, aisles) };
  });
}
export const ingredientsToText = (list) => (list || []).map((i) => `${ingredientText(i)}${i.price ? ` ; ${(i.price / 100).toFixed(2).replace('.', ',')}` : ''}`).join('\n');

// Étapes : une par ligne ; « 10 min » dans le texte devient un minuteur.
export function parseSteps(value) {
  return String(value || '').split('\n').map((l) => text(l.replace(/^\s*(\d+[.)]|[-•*·])\s*/, ''), 600)).filter(Boolean).slice(0, 40).map((t) => {
    const m = fold(t).match(/(\d+(?:[.,]\d+)?)\s*(?:min\b|minutes?\b|mn\b)/) || fold(t).match(/(\d+)\s*h\b/);
    let minutes = 0;
    if (m) minutes = /h\b/.test(m[0]) && !/min/.test(m[0]) ? Number(m[1]) * 60 : Math.round(Number(m[1].replace(',', '.')));
    return { text: t, minutes: Math.max(0, Math.min(600, minutes || 0)) };
  });
}
export const stepsToText = (steps) => (steps || []).map((s) => s.text).join('\n');

const minutes = (v) => Math.max(0, Math.min(1440, Math.round(Number(v)) || 0));

export function cleanRecipe(f) {
  const r = {
    title: text(f.title, 100),
    tags: (Array.isArray(f.tags) ? f.tags : []).filter((t) => TAGS.some(([id]) => id === t)),
    servings: Math.max(1, Math.min(24, Math.round(Number(f.servings)) || 1)),
    prep: minutes(f.prep),
    cook: minutes(f.cook),
    ingredients: (Array.isArray(f.ingredients) ? f.ingredients : []).slice(0, 60).map((i) => ({
      name: text(i.name, 80), qty: Number.isFinite(i.qty) && i.qty > 0 ? i.qty : null, unit: text(i.unit, 30), price: cents(i.price), aisle: text(i.aisle, 40) || 'other',
    })).filter((i) => i.name),
    steps: (Array.isArray(f.steps) ? f.steps : []).slice(0, 40).map((s) => ({ text: text(s.text, 600), minutes: minutes(s.minutes) })).filter((s) => s.text),
    note: text(f.note, 2000),
    favorite: f.favorite === true,
  };
  if (!r.title) throw new Error('Donne un nom à la recette.');
  return r;
}

export const recipeCost = (r) => (r.ingredients || []).reduce((sum, i) => sum + (i.price || 0), 0);
export const costPerServing = (r) => Math.round(recipeCost(r) / Math.max(1, r.servings || 1));
export const totalTime = (r) => (r.prep || 0) + (r.cook || 0);
export const timeText = (min) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}` : `${min} min`);

export function cleanGrocery(f) {
  const g = {
    name: text(f.name, 80),
    qty: text(f.qty, 30),
    aisle: text(f.aisle, 40) || 'other',
    price: cents(f.price),
    note: text(f.note, 200),
    done: f.done === true,
    doneAt: f.done === true ? (Number(f.doneAt) || Date.now()) : 0,
  };
  if (!g.name) throw new Error('Donne un nom au produit.');
  return g;
}

export function cleanMeal(f) {
  const m = {
    date: f.date,
    slot: SLOTS.some(([id]) => id === f.slot) ? f.slot : 'dinner',
    recipe: text(f.recipe, 60),
    title: text(f.title, 100),
    servings: Math.max(1, Math.min(24, Math.round(Number(f.servings)) || 1)),
    note: text(f.note, 300),
    cooked: f.cooked === true,
  };
  if (!isDay(m.date)) throw new Error('Choisis un jour.');
  if (!m.recipe && !m.title) throw new Error('Choisis une recette ou écris ce que tu manges.');
  return m;
}

export function cleanPantry(f) {
  const p = {
    name: text(f.name, 80),
    qty: text(f.qty, 30),
    place: PLACES.some(([id]) => id === f.place) ? f.place : 'cupboard',
    expires: isDay(f.expires) ? f.expires : '',
    note: text(f.note, 200),
  };
  if (!p.name) throw new Error('Donne un nom au produit.');
  return p;
}

// Ligne de courses saisie d'un trait : « 2 l lait ; 1,80 ».
export function quickGrocery(line, aisles = AISLES) {
  const it = parseLine(line);
  return { name: it.name, qty: amountText(it), aisle: guessAisle(it.name, aisles), price: it.price };
}

// Quantité texte « 400 g » → {qty, unit} (pour additionner deux lignes du même produit).
function readQty(value) {
  const m = String(value || '').trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  return m ? { qty: Number(m[1].replace(',', '.')), unit: m[2].trim() } : null;
}
export function addQty(a, b) {
  if (!a) return b || '';
  if (!b) return a;
  const x = readQty(a);
  const y = readQty(b);
  if (x && y && fold(x.unit) === fold(y.unit)) return [nice(x.qty + y.qty), x.unit].filter(Boolean).join(' ');
  return `${a} + ${b}`.slice(0, 30);
}

// Même produit (pluriel ignoré) : « oignons » et « Oignon » ; « tomates » et « tomates pelées » non.
const stem = (name) => fold(name).split(' ').map((w) => w.replace(/(s|x)$/, '')).join(' ');
export const sameProduct = (a, b) => stem(a) === stem(b);
// Le placard contient-il cet ingrédient ? (« lait » trouvé dans « lait demi-écrémé »).
export function inPantry(name, pantry) {
  const s = stem(name);
  return pantry.some((p) => {
    const q = stem(p.name);
    return q === s || ` ${q} `.includes(` ${s} `) || ` ${s} `.includes(` ${q} `);
  });
}
// Toujours supposés présents : ne bloquent pas une idée de recette.
const BASICS = ['sel', 'poivre', 'eau', 'huile', 'huile d\'olive'];
export const isBasic = (name) => BASICS.includes(stem(name)) || BASICS.includes(fold(name));

// Liste de courses tirée des repas planifiés (du jour `from` au jour `to`) : ingrédients additionnés,
// mis à l'échelle des portions, marqués « déjà là » si les placards les contiennent.
export function shoppingFromMeals(meals, recipes, from, to, pantry = []) {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const lines = new Map();
  meals.filter((m) => m.recipe && m.date >= from && m.date <= to && !m.cooked).forEach((m) => {
    const r = byId.get(m.recipe);
    if (!r) return;
    const factor = (m.servings || 1) / Math.max(1, r.servings || 1);
    r.ingredients.forEach((i) => {
      const key = `${stem(i.name)}|${fold(i.unit)}`;
      const line = lines.get(key) || { name: i.name, unit: i.unit, qty: 0, unknown: false, price: 0, aisle: i.aisle, for: [] };
      if (i.qty == null) line.unknown = true;
      else line.qty += i.qty * factor;
      line.price += Math.round((i.price || 0) * factor);
      if (!line.for.includes(r.title)) line.for.push(r.title);
      lines.set(key, line);
    });
  });
  return Array.from(lines.values()).map((l) => ({
    name: l.name,
    qty: l.qty ? [nice(l.qty), l.unit].filter(Boolean).join(' ') : '',
    aisle: l.aisle,
    price: l.price,
    note: `Pour : ${l.for.join(', ')}`.slice(0, 200),
    have: isBasic(l.name) || inPantry(l.name, pantry),
  })).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

// Ingrédients d'une recette pour n portions, avec « déjà là ».
export function recipeShopping(recipe, servings, pantry = []) {
  return shoppingFromMeals([{ recipe: recipe.id, date: '0000-00-00', servings }], [recipe], '0000-00-00', '9999-12-31', pantry);
}

export const daysLeft = (expires, today) => (expires ? Math.round((new Date(`${expires}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000) : null);
export function expiringSoon(pantry, today, soon) {
  return pantry.filter((p) => p.expires && daysLeft(p.expires, today) <= soon)
    .sort((a, b) => a.expires.localeCompare(b.expires));
}
export function expiryText(p, today) {
  const d = daysLeft(p.expires, today);
  if (d == null) return '';
  if (d < 0) return `périmé depuis ${-d} j`;
  if (d === 0) return 'à consommer aujourd\'hui';
  if (d === 1) return 'à consommer demain';
  return `à consommer d'ici ${d} j`;
}

// Anti-gaspillage : recettes faisables avec les placards, d'abord celles qui utilisent ce qui périme,
// puis les plus complètes, puis les moins chères. Ne propose que des recettes dont il manque 3 ingrédients au plus.
export function suggestions(recipes, pantry, today, soon, limit = 5) {
  if (!pantry.length) return [];
  const urgent = expiringSoon(pantry, today, soon);
  return recipes.map((r) => {
    const needed = r.ingredients.filter((i) => !isBasic(i.name));
    const have = needed.filter((i) => inPantry(i.name, pantry));
    const missing = needed.filter((i) => !inPantry(i.name, pantry));
    const saves = urgent.filter((p) => needed.some((i) => inPantry(i.name, [p]))).map((p) => p.name);
    return { recipe: r, have: have.length, total: needed.length, missing, saves };
  }).filter((x) => x.total && x.have && x.missing.length <= 3)
    .sort((a, b) => (b.saves.length - a.saves.length) || (a.missing.length - b.missing.length)
      || (costPerServing(a.recipe) - costPerServing(b.recipe)))
    .slice(0, limit);
}

// Semaine du lundi : sept jours « AAAA-MM-JJ ».
export function weekDays(monday) {
  const d = new Date(`${monday}T12:00:00`);
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  });
}
export function mondayOf(day) {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function shiftDay(day, n) {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Où ranger un produit acheté.
export const placeFor = (aisle) => (aisle === 'frozen' ? 'freezer' : ['dairy', 'meat', 'fruits'].includes(aisle) ? 'fridge' : 'cupboard');
