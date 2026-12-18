// Aperçu des graphiques avec des données d'exemple. Rien n'est lu ni enregistré.
import { h } from '../../core/dom.js';
import { pageHeader, card, notice } from '../../ui/page.js';
import { rings, bar, segmented } from '../../ui/charts.js';

const circles = () => rings([
  { label: 'Matière A', done: 25, total: 40, note: 'en cours' },
  { label: 'Matière B', done: 14, total: 36, note: 'en retard', tone: 'ko' },
  { label: 'Matière C', done: 17, total: 35, note: 'à surveiller', tone: 'warn' },
  { label: 'Matière D', done: 25, total: 25, note: 'à jour', tone: 'ok' },
  { label: 'Matière E', done: 0, total: 0 },
]);

const bars = () => [
  bar({ label: 'Chapitres synthétisés', done: 7, total: 12, showPercent: true }),
  bar({ label: 'Travail de la semaine', done: 11.5, total: 15, unit: 'h' }),
  bar({ label: 'Exercices corrigés', done: 20, total: 20, tone: 'ok', note: 'terminé' }),
  bar({ label: 'Cours sans élément', done: 0, total: 0 }),
];

const splits = () => [
  segmented({
    label: 'Séances',
    parts: [
      { label: 'Traitées', count: 9, tone: 'ok' },
      { label: 'À traiter', count: 3, tone: 'warn' },
      { label: 'Manquées', count: 1, tone: 'ko' },
      { label: 'À venir', count: 11, tone: 'idle' },
    ],
  }),
  segmented({
    label: 'Budget du mois', total: 450, unit: '€', note: 'Reste 214 €',
    parts: [{ label: 'Dépensé', count: 180 }, { label: 'Prévu', count: 56, tone: 'planned' }],
  }),
];

export function render(page) {
  page.append(pageHeader('Aperçu des graphiques', { back: '#/reglages/apparence', subtitle: 'Données d\'exemple' }),
    h('div', { class: 'stack' },
      notice('Exemple : ces chiffres sont inventés pour montrer les graphiques. Ils ne viennent pas de tes données et rien n\'est enregistré.', 'warn'),
      card('Anneaux · exemple', circles()),
      h('div', { class: 'grid' }, card('Barres · exemple', bars()), card('Barres en parts · exemple', splits()))));
}
