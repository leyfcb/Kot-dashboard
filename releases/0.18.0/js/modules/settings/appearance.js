// Apparence : thèmes (de départ et personnels), couleur principale, jour / nuit, ambiances programmées (0.18.0).
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import {
  THEMES, ACCENTS, activeThemeId, themeConfig, themeById, allThemes, customThemes, cleanCustom, buildCustom,
  applyTheme, resetTheme, scheduleConfig, SEASONS, RULE_KINDS, TILE_MODES, RADII, BORDERS, SHADOWS, DENSITIES,
  CUSTOM_KEY, SCHEDULE_KEY, scheduledTheme,
} from '../../core/theme.js';
import { openModal, confirmModal } from '../../ui/modal.js';
import { colorPicker } from '../../ui/colors.js';
import { FONTS } from '../../ui/fonts.js';
import { photoUrl } from '../../data/media.js';
import { button, pageHeader, card, hint, toggle, linkRow } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';

const set = (change) => dispatch('theme.set', change).catch(toastError);
const saveList = (list) => dispatch('themes.setCustom', { list });

// Aperçu miniature d'un thème, avec ses propres couleurs.
function preview(theme) {
  const box = h('span', { class: 'preview' }, h('i', { class: 'p-nav' }), h('i', { class: 'p-card' }), h('i', { class: 'p-dot' }));
  ['bg', 'surface', 'nav', 'accent', 'line'].forEach((name) => box.style.setProperty(`--p-${name}`, theme[name]));
  if (theme.tiles && theme.tiles.clock) box.style.setProperty('--p-surface', theme.tiles.clock);
  return box;
}

function tiles(selected, onPick) {
  return h('div', { class: 'tiles' }, allThemes().map(([id, theme]) => h('button', {
    type: 'button', class: 'tile', 'aria-pressed': String(id === selected), 'data-theme-id': id, onClick: () => onPick(id),
  }, preview(theme), h('span', null, theme.label))));
}

function swatches(config) {
  return h('div', { class: 'swatches' }, ACCENTS.map((accent) => {
    const dot = h('i');
    dot.style.setProperty('--dot', accent.color || (themeById(activeThemeId(config)) || THEMES.bento).accent);
    if (!accent.color) dot.className = 'auto';
    return h('button', {
      type: 'button', class: 'swatch', 'aria-pressed': String(config.accent === accent.id), 'data-accent': accent.id, onClick: () => set({ accent: accent.id }),
    }, dot, h('span', null, accent.label));
  }));
}

function select(label, value, onPick, { blank = '' } = {}) {
  const field = h('select', { 'aria-label': label, onChange: (e) => onPick(e.target.value) },
    blank ? h('option', { value: '' }, blank) : null,
    allThemes().map(([id, theme]) => h('option', { value: id }, theme.label)));
  field.value = value;
  return h('label', { class: 'field' }, h('span', null, label), field);
}

function timeField(label, value, key) {
  return h('label', { class: 'field' }, h('span', null, label), h('input', {
    type: 'time', value, onChange: (e) => { if (e.target.value) set({ [key]: e.target.value.slice(0, 5) }); },
  }));
}

function seg(options, value, onPick, label) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([id, text]) => h('button', {
    type: 'button', 'aria-pressed': String(id === value), 'data-value': id, onClick: (e) => {
      e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      onPick(id);
    },
  }, text)));
}
const row = (label, control) => h('div', { class: 'field' }, h('span', null, label), control);

// ---- Éditeur d'un thème personnel : tout l'écran prend le thème pendant l'édition (aperçu réel). ----
const TABS = [['colors', 'Couleurs'], ['blocks', 'Blocs'], ['backdrop', 'Fond'], ['text', 'Police'], ['shape', 'Formes']];
const BACKDROPS = [['', 'Aucun'], ['color', 'Couleur'], ['gradient', 'Dégradé'], ['photo', 'Photo']];

export function openThemeEditor(existing) {
  const isNew = !existing;
  const current = themeById(activeThemeId(themeConfig())) || THEMES.bento;
  let draft = cleanCustom(existing || {
    name: 'Mon thème', base: current.custom ? 'bento' : (Object.keys(THEMES).find((id) => THEMES[id] === current) || 'bento'), tiles: 'base',
  });
  let tab = 'colors';
  let saved = false;
  const panel = h('div', { class: 'stack' });
  const tabs = h('div', { class: 'seg style-tabs', role: 'group', 'aria-label': 'Réglages du thème' });
  const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
  const name = h('input', { type: 'text', maxlength: '30', value: draft.name, 'aria-label': 'Nom du thème', autocomplete: 'off' });
  name.addEventListener('input', () => { draft.name = name.value; });
  const show = () => applyTheme(new Date(), buildCustom(draft));
  const change = (patch, repaint = false) => {
    draft = cleanCustom({ ...draft, ...patch, id: draft.id });
    show();
    if (repaint) paint().catch(console.error);
  };
  const base = () => THEMES[draft.base];

  async function backdropPanel() {
    const b = draft.backdrop || { kind: '' };
    const setB = (patch, repaint) => change({ backdrop: { ...(draft.backdrop || { kind: 'color', color: '#7c8cff' }), ...patch } }, repaint);
    const parts = [row('Fond de l\'application', seg(BACKDROPS, b.kind || '', (kind) => (kind ? setB({ kind, color: b.color || '#7c8cff', color2: b.color2 || '#f07ac2' }, true) : change({ backdrop: null }, true)), 'Fond de l\'application'))];
    if (b.kind === 'color' || b.kind === 'gradient') parts.push(row(b.kind === 'gradient' ? 'Première couleur' : 'Couleur', colorPicker(b.color, (color) => setB({ color }), { label: 'Couleur du fond' })));
    if (b.kind === 'gradient') {
      parts.push(row('Seconde couleur', colorPicker(b.color2, (color2) => setB({ color2 }), { label: 'Seconde couleur du fond' })),
        row('Direction', seg([['180', 'Vers le bas'], ['90', 'Vers la droite'], ['135', 'En diagonale'], ['45', 'Vers le haut']], b.angle || '180', (angle) => setB({ angle }), 'Direction du dégradé')));
    }
    if (b.kind === 'photo') {
      const thumb = b.photo ? await photoUrl(b.photo, { thumb: true }) : null;
      parts.push(h('div', { class: 'style-row' },
        thumb ? h('img', { class: 'style-thumb', src: thumb, alt: 'Photo choisie', width: '96', height: '72' }) : h('span', { class: 'hint' }, 'Aucune photo choisie'),
        button(b.photo ? 'Changer de photo' : 'Choisir une photo', async () => {
          const { openPhotoPicker } = await import('../../ui/photos.js');
          const picked = await openPhotoPicker({ current: b.photo, allowNone: false });
          if (picked) setB({ kind: 'photo', photo: picked }, true);
        }, { kind: 'secondary', 'data-action': 'theme-photo' })),
      row('Voile', seg([['0', 'Aucun'], ['25', 'Léger'], ['45', 'Moyen'], ['65', 'Fort']], b.veil || '25', (veil) => setB({ veil }), 'Voile du fond')),
      row('Teinte du voile', seg([['dark', 'Sombre'], ['light', 'Clair']], b.tone || 'dark', (tone) => setB({ tone }), 'Teinte du voile du fond')));
    }
    parts.push(hint('Le fond se voit autour des blocs et derrière les pages. Pas de flou (trop lourd pour l\'iPad mini 4).'));
    return parts;
  }

  async function paint() {
    fill(tabs, TABS.map(([key, label]) => h('button', { type: 'button', 'aria-pressed': String(key === tab), 'data-tab': key, onClick: () => { tab = key; paint().catch(console.error); } }, label)));
    let content;
    if (tab === 'colors') {
      content = [
        row('Thème de départ', seg(Object.entries(THEMES).map(([id, t]) => [id, t.label]), draft.base, (b) => change({ base: b }, true), 'Thème de départ')),
        row('Fond des pages', colorPicker(draft.bg, (bg) => change({ bg }), { auto: 'Du thème de départ', label: 'Fond des pages' })),
        row('Cartes et fenêtres', colorPicker(draft.surface, (surface) => change({ surface }), { auto: 'Du thème de départ', label: 'Cartes' })),
        row('Texte', colorPicker(draft.text, (text) => change({ text }), { auto: 'Automatique (lisible)', label: 'Texte' })),
        row('Couleur principale', colorPicker(draft.accent, (accent) => change({ accent }), { auto: 'Du thème de départ', label: 'Couleur principale' })),
        row('Couleur secondaire (bouton +)', colorPicker(draft.accent2, (accent2) => change({ accent2 }), { auto: 'Du thème de départ', label: 'Couleur secondaire' })),
        hint('Le texte est éclairci ou foncé automatiquement s\'il n\'est pas assez lisible sur les cartes.'),
      ];
    } else if (tab === 'blocks') {
      content = [row('Couleur des blocs de l\'accueil', seg(TILE_MODES, draft.tiles, (t) => change({ tiles: t }, true), 'Couleur des blocs'))];
      if (draft.tiles === 'color') content.push(row('Couleur', colorPicker(draft.tileColor, (tileColor) => change({ tileColor }), { label: 'Couleur des blocs' })));
      content.push(hint('Chaque bloc peut aussi avoir son propre style : Accueil > Personnaliser > bouton palette.'));
    } else if (tab === 'backdrop') {
      content = await backdropPanel();
    } else if (tab === 'text') {
      content = [row('Police de toute l\'application', h('div', { class: 'font-list', role: 'group', 'aria-label': 'Police' }, FONTS.map(([fid, label, family]) => {
        const el = h('button', { type: 'button', class: 'choice', 'aria-pressed': String(fid === draft.font), 'data-font': fid || 'theme', onClick: () => change({ font: fid }, true) }, fid ? label : `Celle du thème de départ`);
        if (family) el.style.fontFamily = family;
        return el;
      }))), hint('Polices déjà installées sur l\'iPad : rien à télécharger.')];
    } else {
      content = [
        row('Arrondis', seg(RADII, draft.radius, (radius) => change({ radius }), 'Arrondis')),
        row('Bordures des cartes', seg(BORDERS, draft.border, (border) => change({ border }), 'Bordures')),
        row('Ombres', seg(SHADOWS, draft.shadow, (shadow) => change({ shadow }), 'Ombres')),
        row('Espacement', seg(DENSITIES, draft.density, (density) => change({ density }), 'Espacement')),
      ];
    }
    fill(panel, content);
  }

  openModal(isNew ? 'Nouveau thème' : `Modifier « ${draft.name} »`, (close) => {
    paint().catch(console.error);
    show();
    return [row('Nom', name), hint(`Tout l'écran montre le thème pendant que tu le règles (départ : ${base().label}).`), tabs, panel, problem,
      h('div', { class: 'actions end' },
        button('Fermer', close, { kind: 'secondary' }),
        button(isNew ? 'Créer et utiliser' : 'Enregistrer', async () => {
          try {
            draft = cleanCustom({ ...draft, name: name.value });
            const list = customThemes();
            const next = isNew ? list.concat(draft) : list.map((t) => (t.id === draft.id ? draft : t));
            await saveList(next);
            if (isNew) await dispatch('theme.set', { theme: `custom:${draft.id}` });
            saved = true;
            close();
            toast(isNew ? 'Thème créé et appliqué.' : 'Thème enregistré.');
          } catch (e) {
            problem.hidden = false;
            problem.textContent = `Non enregistré : ${e.message}`;
          }
        }, { 'data-action': 'theme-save' }))];
  }, () => { if (!saved) resetTheme(); else resetTheme(); });
}

function customCard(config) {
  const list = customThemes();
  const active = activeThemeId(config);
  return card('Mes thèmes',
    list.length ? h('ul', { class: 'entries theme-list' }, list.map((t) => h('li', { 'data-custom-theme': t.id },
      preview(buildCustom(t)), h('div', null, h('strong', null, t.name), h('small', null, `Départ : ${THEMES[t.base].label}${active === `custom:${t.id}` ? ' · utilisé' : ''}`)),
      h('div', { class: 'actions' },
        button('Utiliser', () => set({ theme: `custom:${t.id}` }), { kind: 'secondary', 'data-action': 'theme-use' }),
        button('Modifier', () => openThemeEditor(t), { kind: 'secondary', 'data-action': 'theme-edit' }),
        button('Copier', () => saveList(list.concat(cleanCustom({ ...t, id: '', name: `${t.name} (copie)` }, list.length))).catch(toastError), { kind: 'secondary', 'data-action': 'theme-copy' }),
        button('Supprimer', async () => {
          if (await confirmModal({ title: 'Supprimer ce thème ?', message: `« ${t.name} » sera retiré (annulable dans Réglages > Historique). Un écran qui l'utilisait reprend le thème Bento.`, confirmLabel: 'Supprimer', danger: true })) {
            saveList(list.filter((x) => x.id !== t.id)).catch(toastError);
          }
        }, { kind: 'secondary', 'data-action': 'theme-delete' }))))) : h('p', null, 'Aucun thème personnel pour l\'instant.'),
    h('div', { class: 'actions' }, button('Créer un thème', () => openThemeEditor(null), { symbol: 'plus', 'data-action': 'theme-new' })),
    hint('Couleurs, fond (couleur, dégradé ou photo), couleur des blocs, police, arrondis, bordures, ombres, espacement.'));
}

// ---- Ambiances programmées ----
function ruleText(r) {
  const theme = themeById(r.theme);
  const what = theme ? theme.label : 'thème supprimé';
  if (r.kind === 'season') return `${SEASONS[r.season][0]} → ${what}`;
  if (r.kind === 'dates') return `Du ${r.from.split('-').reverse().join('/')} au ${r.to.split('-').reverse().join('/')} → ${what}`;
  if (r.kind === 'time') return `De ${r.from} à ${r.to} → ${what}`;
  return `Pendant un blocus → ${what}`;
}

function scheduleCard() {
  const { rules } = scheduleConfig();
  const save = (next) => dispatch('themes.setSchedule', { rules: next }).catch(toastError);
  const now = scheduledTheme();
  let kind = 'season';
  const form = h('div', { class: 'rule-form' });
  const theme = select('Thème', themeConfig().theme, () => {});
  const season = h('select', { 'aria-label': 'Saison' }, Object.entries(SEASONS).map(([id, [label]]) => h('option', { value: id }, label)));
  const from = h('input', { type: 'date', 'aria-label': 'Du' });
  const to = h('input', { type: 'date', 'aria-label': 'Au' });
  const fromTime = h('input', { type: 'time', value: '06:00', 'aria-label': 'De' });
  const toTime = h('input', { type: 'time', value: '09:00', 'aria-label': 'À' });
  const paintForm = () => fill(form,
    kind === 'season' ? row('Saison', season) : null,
    kind === 'dates' ? [row('Du (le jour et le mois comptent)', from), row('Au', to)] : null,
    kind === 'time' ? [row('De', fromTime), row('À', toTime)] : null,
    theme);
  paintForm();
  const add = () => {
    const pickTheme = theme.querySelector('select').value;
    const rule = { kind, theme: pickTheme };
    if (kind === 'season') rule.season = season.value;
    if (kind === 'dates') {
      if (!from.value || !to.value) { toastError(new Error('Choisis les deux dates.')); return; }
      Object.assign(rule, { from: from.value.slice(5), to: to.value.slice(5) });
    }
    if (kind === 'time') Object.assign(rule, { from: fromTime.value.slice(0, 5), to: toTime.value.slice(0, 5) });
    save(rules.concat(rule));
  };
  return card('Ambiances programmées',
    hint('Le thème change tout seul selon la saison, une période de l\'année, le blocus ou l\'heure. La première règle qui s\'applique l\'emporte ; sinon, le thème habituel.'),
    rules.length ? h('ol', { class: 'entries' }, rules.map((r, i) => h('li', { 'data-rule': r.id },
      h('div', null, h('strong', null, ruleText(r)), now === r.theme && i === rules.findIndex((x) => x.theme === now) ? h('small', null, 'S\'applique maintenant') : null),
      h('div', { class: 'actions' },
        i > 0 ? button('Monter', () => { const next = rules.slice(); [next[i - 1], next[i]] = [next[i], next[i - 1]]; save(next); }, { kind: 'secondary' }) : null,
        button('Retirer', () => save(rules.filter((x) => x.id !== r.id)), { kind: 'secondary', 'data-action': 'rule-remove' }))))) : h('p', null, 'Aucune ambiance programmée.'),
    row('Nouvelle règle', seg(RULE_KINDS, kind, (k) => { kind = k; paintForm(); }, 'Type de règle')),
    form,
    h('div', { class: 'actions' }, button('Ajouter la règle', add, { kind: 'secondary', symbol: 'plus', 'data-action': 'rule-add' })));
}

export function render(page) {
  const body = h('div', { class: 'stack' });
  page.append(pageHeader('Apparence', { back: '#/reglages' }), body);

  function paint() {
    const config = themeConfig();
    const automatic = h('div', { class: 'setting' },
      h('div', null, h('strong', null, 'Jour et nuit automatiques'), h('small', null, 'Change de thème selon l\'heure.')),
      toggle('Jour et nuit automatiques', config.auto, (auto) => set({ auto })));
    const choice = config.auto
      ? card('Thèmes selon l\'heure', h('div', { class: 'fields' },
        select('Thème de jour', config.dayTheme, (dayTheme) => set({ dayTheme })),
        timeField('Le jour commence à', config.dayStart, 'dayStart'),
        select('Thème de nuit', config.nightTheme, (nightTheme) => set({ nightTheme })),
        timeField('La nuit commence à', config.nightStart, 'nightStart')))
      : card('Thème', tiles(config.theme, (theme) => set({ theme })));
    fill(body, card(null, automatic), choice, customCard(config), scheduleCard(),
      card('Couleur principale', swatches(config), hint('La couleur des textes est ajustée pour rester lisible.')),
      linkRow({ href: '#/reglages/graphiques', symbol: 'time', color: '#b58cff', title: 'Aperçu des graphiques', detail: 'Anneaux et barres, avec des données d\'exemple' }));
  }

  paint();
  return on('settings', (id) => { if (id === 'theme' || id === CUSTOM_KEY || id === SCHEDULE_KEY) paint(); });
}
