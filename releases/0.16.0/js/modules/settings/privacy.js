// Où sont les données, et ce qui sort (ou non) de l'iPad.
import { h } from '../../core/dom.js';
import { buildDump } from '../../data/backup.js';
import { summary } from '../../data/format.js';
import { card, pageHeader } from '../../ui/page.js';

const FACTS = [
  ['Sur cet iPad', 'Tes notes et réglages sont enregistrés dans la mémoire de l\'application (base IndexedDB). Aucun compte, aucun serveur.'],
  ['Envoyé sur Internet', 'Sans ville choisie, KOT n\'envoie aucune de tes données : il télécharge seulement son code depuis GitHub Pages, qui voit l\'adresse IP de l\'appareil. Si tu choisis une ville pour la météo, le nom tapé est envoyé à Open-Meteo pour la trouver, puis les coordonnées arrondies de cette ville pour obtenir les prévisions (pas de GPS) ; Open-Meteo voit aussi l\'adresse IP. Le test de l\'iPad fait de même avec la ville qu\'on y tape.'],
  ['La ville de la météo', 'Elle est enregistrée avec tes réglages, donc dans tes fichiers de sauvegarde. Le dernier relevé météo reste sur l\'iPad, en dehors des sauvegardes.'],
  ['Tes fichiers de sauvegarde', 'Ils vont là où tu les enregistres (iCloud Drive par exemple). Ils ne sont pas chiffrés.'],
  ['Risques de perte', 'Supprimer l\'icône KOT efface les données et les instantanés. Safari et l\'icône ne partagent pas les mêmes données : utilise toujours l\'icône.'],
  ['Mots de passe', 'KOT ne demande jamais de mot de passe bancaire, d\'identifiant Apple ou d\'information confidentielle.'],
];

async function persistence() {
  if (!navigator.storage || !navigator.storage.persisted) return 'Protection contre l\'effacement automatique : information non disponible sur cet appareil.';
  return (await navigator.storage.persisted())
    ? 'Stockage persistant accordé : Safari ne doit pas effacer les données de lui-même.'
    : 'Stockage persistant non accordé : sauvegarde régulièrement dans un fichier.';
}

export async function render(page, app) {
  const dump = await buildDump(app.version.id);
  page.append(pageHeader('Confidentialité', { back: '#/reglages' }),
    h('div', { class: 'stack' },
      card(null, FACTS.map(([heading, text]) => h('div', { class: 'fact' }, h('h3', null, heading), h('p', null, text)))),
      card('En ce moment', h('p', null, `Données enregistrées : ${summary(dump.stores)}.`), h('p', null, await persistence()))));
}
