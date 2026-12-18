// Version utilisée, retour à une autre version, test de l'iPad.
import { h } from '../../core/dom.js';
import { dayText } from '../../core/dates.js';
import { confirmModal } from '../../ui/modal.js';
import { toast, toastError } from '../../ui/toast.js';
import { button, card, hint, pageHeader } from '../../ui/page.js';
import { bootTimings, lagStats } from '../../core/lag.js';
import { dbStats } from '../../data/idb.js';
import { data, PRIVATE_STORES } from '../../data/db.js';
import { listSnapshots } from '../../data/snapshots.js';
import { countText } from '../../data/format.js';

const number = (id) => id.split('.').map(Number).reduce((total, part) => total * 1000 + part, 0);

async function change(app, id, message) {
  const sure = await confirmModal({ title: `Passer à la version ${id} ?`, message, confirmLabel: 'Continuer' });
  if (!sure) return;
  toast('Chargement de la version…');
  app.switchTo(id).catch((e) => toastError(new Error(`Impossible (la première fois, il faut une connexion) : ${e.message}`)));
}

const sec = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;

// Vitesse : pour comprendre une lenteur (iPad mini 4) et la comparer d'une version à l'autre.
function speedCard() {
  const t = bootTimings();
  const lag = lagStats();
  const parts = t && t.ready ? [
    ['Ouverture', t.launcher],
    [`Liste des versions${t.oldList ? ' (dernière connue)' : ''}`, t.list - t.launcher],
    ['Apparence', t.css - t.list],
    ['Code', t.code - t.css],
    ['Données et accueil', t.ready - t.code],
  ].filter(([, ms]) => Number.isFinite(ms)) : [];
  return card('Vitesse',
    t && t.ready ? h('p', { 'data-boot': String(t.ready) }, h('strong', null, `Dernier démarrage : ${sec(t.ready)}`)) : h('p', null, 'Pas encore de mesure du démarrage.'),
    parts.length ? h('ul', { class: 'entries' }, parts.map(([label, ms]) => h('li', null, h('span', null, label), h('small', null, sec(ms))))) : null,
    h('p', { 'data-lag': String(lag.count) }, lag.count
      ? `Depuis l'ouverture : ${lag.count} blocage${lag.count > 1 ? 's' : ''} de plus d'une demi-seconde (le plus long : ${sec(lag.worst)}).`
      : 'Depuis l\'ouverture : aucun blocage de plus d\'une demi-seconde.'),
    (() => {
      const d = dbStats();
      return h('p', { 'data-db': String(d.timeouts) }, d.count
        ? `Base de données : ${d.count} opération${d.count > 1 ? 's' : ''}, ${Math.round(d.total / d.count)} ms en moyenne, la plus longue ${sec(d.worst)} ; ${d.slow} de plus d'une seconde${d.timeouts ? `, ${d.timeouts} abandonnée${d.timeouts > 1 ? 's' : ''} (trop longues)` : ''}.`
        : 'Base de données : aucune opération mesurée.');
    })(),
    dbStats().runaway.length ? h('p', { class: 'notice ko', 'data-runaway': dbStats().runaway.join(',') },
      `Lectures en boucle détectées (${dbStats().runaway.join(', ')}) : elles sont freinées. Envoie une capture de ce cadre à Claude.`) : null,
    sizes,
    h('div', { class: 'actions' }, button('Mesurer les données', measure, { kind: 'secondary', 'data-action': 'measure-data' })),
    hint('Si l\'application te semble lente, envoie une capture de ce cadre à Claude (après « Mesurer les données »).'));
}

// Taille approximative de chaque rubrique (texte des enregistrements) : pour repérer ce qui pèse.
const sizes = h('div', { class: 'flow' });
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(n / 1024))} ko`);
async function measure() {
  try {
    const names = (await data.storeNames()).filter((n) => !PRIVATE_STORES.includes(n));
    const rows = [];
    for (const n of names) {
      const list = await data.getAll(n);
      if (list.length) rows.push([n, countText(n, list), JSON.stringify(list).length]);
    }
    rows.sort((a, b) => b[2] - a[2]);
    const snaps = await listSnapshots();
    sizes.replaceChildren(h('ul', { class: 'entries', 'data-sizes': String(rows.length) }, rows.map(([, label, size]) => h('li', null,
      h('span', null, label), h('small', null, kb(size))))),
    h('p', null, `Instantanés gardés sur l'iPad : ${snaps.length}.`));
  } catch (e) { toastError(e); }
}

export function render(page, app) {
  const current = app.version;
  const versions = app.manifest.versions;
  const others = versions.filter((v) => !v.test && v.id !== current.id).sort((a, b) => number(b.id) - number(a.id));
  const diagnostic = versions.find((v) => v.test === 'diagnostic');

  const rows = others.map((v) => {
    const newer = number(v.id) > number(current.id);
    return h('li', null,
      h('div', null, h('strong', null, `Version ${v.id}`), h('small', null, `${v.label} · ${dayText(v.date)}`)),
      button(newer ? 'Mettre à jour' : 'Revenir à cette version', () => change(app, v.id, newer
        ? 'Un instantané des données est créé au premier lancement.'
        : 'Tes données sont conservées. Les nouveautés de la version actuelle ne seront plus visibles.'), { kind: newer ? '' : 'secondary' }));
  });

  page.append(pageHeader('Version', { back: '#/reglages' }),
    h('div', { class: 'stack' },
      card(`Version ${current.id}`, h('p', null, `${current.label} · ${dayText(current.date)}`),
        h('div', { class: 'actions' }, button('Rechercher une mise à jour', () => window.location.reload(), { kind: 'secondary' })),
        hint('Une mise à jour est proposée en bas de l\'écran. Elle n\'est jamais imposée.')),
      speedCard(),
      card('Autres versions', rows.length ? h('ul', { class: 'entries' }, rows)
        : h('p', null, 'Aucune autre version pour l\'instant. Après la prochaine mise à jour, tu pourras revenir à celle-ci.')),
      diagnostic ? card('Test de l\'iPad',
        h('p', null, 'Vérifie ce que ton iPad sait faire. Le test utilise ses propres données.'),
        h('div', { class: 'actions' }, button('Lancer le test de l\'iPad', () => change(app, diagnostic.id,
          `Le test remplace l'application à l'écran ; tes données ne sont pas touchées. Pour revenir : « Mettre à jour » en bas de l'écran.`)))) : null,
      card('En cas de panne', h('p', null, 'La page de secours enregistre tes données même si l\'application ne démarre plus.'),
        h('div', { class: 'actions' }, h('a', { class: 'btn secondary', href: 'recovery.html' }, 'Ouvrir la page de secours')))));
}
