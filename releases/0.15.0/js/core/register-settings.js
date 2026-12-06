// Actions de réglage : ville de la météo, veille automatique, mode Horloge.
import { defineAction } from './actions.js';
import { getSetting, setSetting } from '../data/settings.js';
import { idleConfig } from './idle.js';
import { clockConfig, BACKGROUNDS, DIMS } from './clock-config.js';

const text = (value, max) => String(value === undefined || value === null ? '' : value).trim().slice(0, max);

function cleanPlace(place) {
  if (place === null) return null;
  const latitude = Number(place && place.latitude);
  const longitude = Number(place && place.longitude);
  const name = text(place && place.name, 80);
  if (!name || !Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    throw new Error('Ville invalide.');
  }
  // Précision d'environ un kilomètre : suffisant pour une ville.
  return { name, region: text(place.region, 80), country: text(place.country, 80),
    latitude: Math.round(latitude * 100) / 100, longitude: Math.round(longitude * 100) / 100 };
}

// Réglage composé de plusieurs champs : seuls les champs fournis changent, tous sont vérifiés.
function fields(action, id, read, describe) {
  defineAction(action, {
    check(change) {
      const next = read({ ...read(), ...change });
      const refused = Object.keys(change).filter((key) => !(key in read()) || next[key] !== change[key]);
      if (refused.length || !Object.keys(change).length) throw new Error('Réglage non reconnu.');
      return change;
    },
    key: () => id,
    current: () => read(),
    describe,
    async run(change) {
      const now = read();
      if (Object.keys(change).every((key) => now[key] === change[key])) return false;
      await setSetting(id, { ...getSetting(id, {}), ...now, ...change });
      return true;
    },
    revert: (previous) => setSetting(id, previous),
  });
}

const minutes = (m) => (m === 60 ? '1 heure' : `${m} min`);
const flag = (value) => (value ? 'affiché' : 'masqué');

export function registerSettingActions() {
  defineAction('weather.setPlace', {
    check: ({ place }) => ({ place: cleanPlace(place) }),
    key: () => 'weather',
    current: () => getSetting('weather', null),
    describe: ({ place }) => (place ? `Ville de la météo : ${place.name}` : 'Ville de la météo retirée'),
    async run({ place }) {
      if (JSON.stringify(place) === JSON.stringify(getSetting('weather', null))) return false;
      await setSetting('weather', place);
      return true;
    },
    revert: (previous, key) => setSetting(key, previous),
  });

  fields('idle.set', 'idle', idleConfig, (c) => {
    if ('enabled' in c) return `Veille automatique ${c.enabled ? 'activée' : 'désactivée'}`;
    if ('minutes' in c) return `Veille après ${minutes(c.minutes)}`;
    return 'Mode de la veille modifié';
  });

  fields('clockMode.set', 'clockMode', clockConfig, (c) => {
    if ('showDate' in c) return `Mode Horloge : date ${flag(c.showDate)}`;
    if ('showWeather' in c) return `Mode Horloge : météo ${flag(c.showWeather)}`;
    if ('background' in c) return `Mode Horloge : fond ${BACKGROUNDS[c.background].toLowerCase()}`;
    return `Mode Horloge : atténuation ${DIMS[c.dim].toLowerCase()}`;
  });
}

