// Réglages de la météo : choisir la ville (saisie à la main, pas de GPS).
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { timeText } from '../../core/dates.js';
import { searchPlaces, ensureWeather, weatherPlace, weatherState } from '../../data/weather.js';
import { toast, toastError } from '../../ui/toast.js';
import { button, card, hint, notice, pageHeader } from '../../ui/page.js';

const where = (place) => [place.name, place.region, place.country].filter(Boolean).join(', ');

export function render(page) {
  const current = h('div', { class: 'flow' });
  const results = h('div', { 'aria-live': 'polite' });
  const field = h('input', { type: 'search', 'aria-label': 'Nom de la ville', placeholder: 'Nom de la ville', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'search', maxlength: '60' });

  async function choose(place) {
    try {
      await dispatch('weather.setPlace', { place });
      fill(results);
      field.value = '';
      ensureWeather(true).catch(console.error);
      toast(`Ville choisie : ${place.name}`);
    } catch (e) { toastError(e); }
  }

  async function search(event) {
    event.preventDefault();
    fill(results, h('p', null, 'Recherche…'));
    try {
      const places = await searchPlaces(field.value);
      fill(results, places.length
        ? h('ul', { class: 'entries' }, places.map((place) => h('li', null,
          h('div', null, h('strong', null, place.name), h('small', null, [place.region, place.country].filter(Boolean).join(', '))),
          button('Choisir', () => choose(place), { kind: 'secondary', 'aria-label': `Choisir ${where(place)}` }))))
        : notice('Aucune ville trouvée. Essaie une autre orthographe.', 'warn'));
    } catch (e) {
      fill(results, notice(e.message, 'ko'));
    }
  }

  function paint() {
    const place = weatherPlace();
    const { at, error, loading } = weatherState();
    fill(current,
      place ? h('p', null, h('strong', null, where(place))) : h('p', null, 'Aucune ville choisie : le bloc Météo reste vide.'),
      place && at ? h('small', null, `Dernier relevé reçu à ${timeText(new Date(at))}.`) : null,
      place && error ? notice(`Dernière tentative : ${error}`, 'warn') : null,
      place ? h('div', { class: 'actions' },
        button(loading ? 'Actualisation…' : 'Actualiser maintenant', () => ensureWeather(true), { kind: 'secondary', disabled: loading }),
        button('Retirer la ville', () => dispatch('weather.setPlace', { place: null }).catch(toastError), { kind: 'secondary' })) : null);
  }

  paint();
  const form = h('form', { class: 'search', onSubmit: search }, field, button('Chercher', search));
  page.append(pageHeader('Météo', { back: '#/reglages' }),
    h('div', { class: 'stack' },
      card('Ville', current),
      card('Chercher une ville', form, results,
        hint('Le nom que tu tapes est envoyé à Open-Meteo pour trouver la ville. Ensuite, seules les coordonnées de la ville choisie (arrondies) sont envoyées pour obtenir les prévisions. Pas de GPS. Open-Meteo voit l\'adresse IP de l\'iPad.')),
      card(null, h('p', null, 'La météo se met à jour toutes les 30 minutes environ, tant que l\'application est ouverte et en ligne. Sans connexion, le dernier relevé reste affiché avec son heure.'),
        hint('Données météo : Open-Meteo.com (licence CC BY 4.0).'))));
  const stops = [on('weather', paint), on('settings', (id) => { if (id === 'weather') paint(); })];
  return () => stops.forEach((stop) => stop());
}
