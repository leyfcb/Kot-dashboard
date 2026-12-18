// Sélecteur d'icônes (0.17.0) : environ 2 200 icônes Lucide et 1 800 émojis, par catégories, récents, recherche.
// Les données (≈ 140 Ko + 36 Ko compressés) ne sont chargées qu'à la première ouverture, puis gardées en mémoire.
// Il s'ouvre par-dessus une fenêtre de saisie sans la fermer.
import { h, fill } from '../core/dom.js';
import { button } from './page.js';
import { colorPicker } from './colors.js';
import { glyph, cleanGlyph, sameGlyph, GLYPH_SIZES, STROKES, SHAPES } from './glyph.js';

const RECENT_KEY = 'kot.glyphs';
const LIMIT = 150;
let library = null;

// Recherche en français : quelques mots courants traduits vers les mots-clés (anglais) de Lucide.
const FRENCH = {
  maison: 'home house', cours: 'book school graduation', livre: 'book', ecole: 'school', etude: 'book graduation school',
  examen: 'test exam clipboard', universite: 'school graduation landmark', cafe: 'coffee', the: 'tea coffee', musique: 'music',
  sport: 'dumbbell bike trophy', velo: 'bike bicycle', voiture: 'car', train: 'train', bus: 'bus', avion: 'plane', bateau: 'ship sailboat',
  argent: 'money coins wallet banknote', euro: 'euro', budget: 'wallet piggy coins', courses: 'shopping cart basket', panier: 'basket cart',
  cuisine: 'chef cooking utensils', repas: 'utensils plate', manger: 'utensils', plante: 'plant leaf sprout flower', fleur: 'flower',
  arbre: 'tree', feuille: 'leaf', soleil: 'sun', lune: 'moon', nuit: 'moon night', pluie: 'rain', neige: 'snow', nuage: 'cloud',
  etoile: 'star', coeur: 'heart', amour: 'heart', heure: 'clock time', horloge: 'clock', reveil: 'alarm', minuteur: 'timer hourglass',
  calendrier: 'calendar', agenda: 'calendar', tache: 'check list todo', liste: 'list', note: 'note sticky notebook', crayon: 'pencil',
  stylo: 'pen', idee: 'lightbulb', ampoule: 'lightbulb', cerveau: 'brain', science: 'flask atom microscope', chimie: 'flask beaker atom',
  biologie: 'dna microscope leaf', maths: 'calculator sigma pi', calcul: 'calculator', ordinateur: 'laptop computer', telephone: 'phone smartphone',
  message: 'message chat', courrier: 'mail', lettre: 'mail letter', lit: 'bed', dormir: 'bed sleep moon', douche: 'shower', eau: 'droplet water',
  feu: 'flame fire', cle: 'key', cadenas: 'lock', photo: 'camera image', film: 'film clapperboard', jeu: 'gamepad dice', carte: 'map',
  lieu: 'map-pin location', drapeau: 'flag', trophee: 'trophy', medaille: 'medal award', objectif: 'target goal', cible: 'target',
  sante: 'heart-pulse stethoscope pill', medicament: 'pill', sac: 'bag backpack', cadeau: 'gift', fete: 'party', anniversaire: 'cake gift',
  chat: 'cat', chien: 'dog', oiseau: 'bird', poisson: 'fish', pomme: 'apple', pizza: 'pizza', biere: 'beer', vin: 'wine', pain: 'croissant sandwich',
  courir: 'footprints run', natation: 'waves swim', musculation: 'dumbbell', mer: 'waves ship', montagne: 'mountain', plage: 'palm sun',
  voyage: 'plane luggage', valise: 'luggage', travail: 'briefcase', outil: 'wrench hammer', reglage: 'settings sliders', cloche: 'bell',
  rappel: 'bell alarm', sauvegarde: 'save download', fichier: 'file', dossier: 'folder', ecouteurs: 'headphones', guitare: 'guitar',
  piano: 'piano', livraison: 'truck package', colis: 'package', linge: 'shirt washing', menage: 'brush spray', poubelle: 'trash',
};

const fold = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function readRecent() {
  try { return (JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') || []).map(cleanGlyph).filter(Boolean); } catch (e) { return []; }
}
function remember(g) {
  try {
    const list = [g, ...readRecent().filter((x) => !sameGlyph(x, g))].slice(0, 24);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch (e) { /* stockage indisponible : sans importance */ }
}

async function loadLibrary() {
  if (library) return library;
  const read = async (name) => {
    const response = await fetch(new URL(`../../data/${name}.json`, import.meta.url).href);
    if (!response.ok) throw new Error('Bibliothèque d\'icônes introuvable (connexion ?).');
    return response.json();
  };
  const [lucide, emoji] = await Promise.all([read('lucide'), read('emoji')]);
  const categories = lucide.categories.concat('Autres');
  const other = categories.length - 1;
  const icons = lucide.icons.map(([n, cats, tags, s]) => ({
    k: 'l', n, s, cats: cats.length ? cats : [other], words: fold(`${n.replace(/-/g, ' ')} ${tags} ${cats.map((c) => categories[c]).join(' ')}`),
  }));
  const emojis = emoji.emoji.map(([c, group, words]) => ({ k: 'e', c, cats: [group], words: fold(`${words} ${emoji.groups[group]}`) }));
  library = { l: { label: 'Icônes', categories, items: icons }, e: { label: 'Émojis', categories: emoji.groups, items: emojis } };
  return library;
}

function search(items, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const expanded = words.map((w) => [w].concat((FRENCH[w] || '').split(' ').filter(Boolean)));
  return items.filter((item) => expanded.every((options) => options.some((w) => item.words.includes(w)))).slice(0, LIMIT);
}

// Renvoie l'icône choisie, null pour « Aucune icône », undefined si fermé sans choisir.
export function openGlyphPicker({ title = 'Choisir une icône', current = null, allowNone = true } = {}) {
  return new Promise((resolve) => {
    let chosen = cleanGlyph(current);
    let look = chosen ? { color: chosen.color, size: chosen.size, stroke: chosen.stroke, shape: chosen.shape, bg: chosen.bg }
      : { color: '', size: 'm', stroke: '2', shape: '', bg: '' };
    let kind = chosen && chosen.k === 'e' ? 'e' : 'l';
    let category = 'recent';
    const grid = h('div', { class: 'gp-grid', role: 'listbox', 'aria-label': 'Icônes' });
    const tabs = h('div', { class: 'seg gp-tabs', role: 'group', 'aria-label': 'Type' });
    const cats = h('div', { class: 'chips gp-cats', role: 'group', 'aria-label': 'Catégories' });
    const query = h('input', { type: 'search', class: 'gp-search', placeholder: 'Chercher (ex. café, livre, sport)', 'aria-label': 'Chercher une icône', autocomplete: 'off' });
    const preview = h('div', { class: 'gp-preview' });
    const status = h('p', { class: 'hint gp-status' });
    const lookBox = h('div', { class: 'gp-look' });
    const overlay = h('div', { class: 'gp', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });

    const current_ = () => (chosen ? cleanGlyph({ ...chosen, ...look }) : null);
    const finish = (value) => {
      overlay.remove();
      window.removeEventListener('keydown', onKey, true);
      if (value) remember(value);
      resolve(value);
    };
    const onKey = (event) => { if (event.key === 'Escape') { event.stopPropagation(); finish(undefined); } };

    function showPreview() {
      const g = current_();
      fill(preview, g ? glyph(g, { label: 'Aperçu' }) : h('span', { class: 'hint' }, 'Aucune icône choisie'));
    }
    function seg(options, value, onPick, label) {
      return h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([id, text]) => h('button', {
        type: 'button', 'aria-pressed': String(id === value), 'data-value': id, onClick: (e) => {
          onPick(id);
          e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
          showPreview();
        },
      }, text)));
    }
    function paintLook() {
      fill(lookBox,
        h('div', { class: 'field' }, h('span', null, 'Couleur'), colorPicker(look.color, (c) => { look.color = c; showPreview(); }, { auto: 'Couleur du texte', label: 'Couleur de l\'icône' })),
        h('div', { class: 'fields' },
          h('div', { class: 'field' }, h('span', null, 'Taille'), seg(GLYPH_SIZES.map(([id, label]) => [id, label]), look.size, (v) => { look.size = v; }, 'Taille')),
          kind === 'l' ? h('div', { class: 'field' }, h('span', null, 'Trait'), seg(STROKES, look.stroke, (v) => { look.stroke = v; }, 'Épaisseur du trait')) : null),
        h('div', { class: 'field' }, h('span', null, 'Forme'), seg(SHAPES, look.shape, (v) => { look.shape = v; }, 'Forme')),
        h('div', { class: 'field' }, h('span', null, 'Fond de la pastille'), colorPicker(look.bg, (c) => { look.bg = c; showPreview(); }, { auto: 'Automatique', label: 'Fond de la pastille' })));
    }

    function itemButton(item) {
      const el = h('button', {
        type: 'button', class: 'gp-item', role: 'option', 'aria-selected': String(sameGlyph(item, chosen)),
        'aria-label': item.k === 'e' ? item.words.split(' ').slice(0, 4).join(' ') : item.n, 'data-glyph': item.k === 'e' ? item.c : item.n,
        onClick: () => {
          chosen = { ...item };
          grid.querySelectorAll('[aria-selected="true"]').forEach((b) => b.setAttribute('aria-selected', 'false'));
          el.setAttribute('aria-selected', 'true');
          showPreview();
        },
      }, glyph({ ...item, size: 'm', stroke: '2' }, { size: 28 }));
      return el;
    }

    function paintGrid() {
      const lib = library && library[kind];
      if (!lib) return;
      const text = query.value.trim();
      let items;
      if (text) items = search(lib.items, text);
      else if (category === 'recent') items = readRecent().filter((g) => g.k === kind);
      else items = lib.items.filter((item) => item.cats.includes(category));
      const fragment = document.createDocumentFragment();
      items.slice(0, text ? LIMIT : 500).forEach((item) => fragment.append(itemButton(item)));
      grid.replaceChildren(fragment);
      grid.scrollTop = 0;
      status.textContent = text ? `${items.length >= LIMIT ? `${LIMIT} premiers résultats` : `${items.length} résultat${items.length > 1 ? 's' : ''}`}` + (kind === 'l' ? ' · mots-clés des icônes en anglais, quelques mots français reconnus' : '')
        : (category === 'recent' && !items.length ? 'Aucune icône récente : choisis une catégorie.' : '');
    }

    function paintCats() {
      const lib = library[kind];
      fill(cats, [['recent', 'Récents']].concat(lib.categories.map((label, i) => [i, label])).map(([id, label]) => h('button', {
        type: 'button', class: 'choice', 'aria-pressed': String(id === category), onClick: () => { category = id; query.value = ''; paintCats(); paintGrid(); },
      }, label)));
    }

    function paintTabs() {
      fill(tabs, [['l', 'Icônes'], ['e', 'Émojis']].map(([id, label]) => h('button', {
        type: 'button', 'aria-pressed': String(id === kind), onClick: () => {
          kind = id;
          category = readRecent().some((g) => g.k === kind) ? 'recent' : 0;
          paintTabs(); paintCats(); paintGrid(); paintLook();
        },
      }, label)));
    }

    query.addEventListener('input', () => paintGrid());
    const chooseButton = button('Choisir', () => finish(current_() || undefined), { 'data-action': 'glyph-choose' });
    overlay.append(h('div', { class: 'gp-box gp-tall' },
      // Boutons en haut : toujours visibles, même quand les réglages de l'icône défilent.
      h('div', { class: 'gp-head' }, h('h2', null, title), h('div', { class: 'actions' },
        allowNone ? button('Aucune icône', () => finish(null), { kind: 'secondary', 'data-action': 'glyph-none' }) : null,
        button('Fermer', () => finish(undefined), { kind: 'secondary' }), chooseButton)),
      h('div', { class: 'gp-main' },
        h('div', { class: 'gp-browse' }, tabs, query, cats, grid, status),
        h('div', { class: 'gp-side' }, preview, lookBox))));
    window.addEventListener('keydown', onKey, true);
    document.body.append(overlay);
    fill(grid, h('p', { class: 'hint' }, 'Chargement de la bibliothèque…'));
    showPreview();
    paintLook();
    loadLibrary().then(() => {
      if (!readRecent().some((g) => g.k === kind)) category = 0;
      paintTabs(); paintCats(); paintGrid();
    }).catch((e) => fill(grid, h('p', { class: 'notice ko' }, e.message)));
  });
}
