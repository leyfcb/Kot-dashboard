// Actions de réglage : ville de la météo, veille automatique, mode Horloge.
import { defineAction } from './actions.js';
import { getSetting, setSetting } from '../data/settings.js';
import { idleConfig } from './idle.js';
import { clockConfig, BACKGROUNDS, DIMS } from './clock-config.js';
import { ambientConfig, cleanAmbient, cleanMusic, sceneLabel } from '../modules/music/model.js';
import { soundLabel } from './sound.js';
import { BOARD_KEY, boardConfig } from '../modules/board/model.js';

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
  // Tableau de veille (0.18.0) : tous les écrans et les règles de contexte, journalisés et annulables.
  defineAction('veille.set', {
    check: (given) => boardConfig(given),
    key: () => BOARD_KEY,
    current: () => getSetting(BOARD_KEY, null),
    describe: ({ screens }) => `Tableau de veille : ${screens.map((s) => s.name).join(', ')}`,
    async run(config) {
      if (JSON.stringify(boardConfig()) === JSON.stringify(config)) return false;
      await setSetting(BOARD_KEY, config);
      return true;
    },
    revert: (previous, key) => setSetting(key, previous),
  });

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

  // Ambiance (J12) : paysage, diaporama, son, date, météo.
  fields('ambient.set', 'ambient', (given) => (given ? cleanAmbient(given) : ambientConfig()), (c) => {
    if ('scene' in c) return `Ambiance : ${sceneLabel(c.scene)}`;
    if ('rotate' in c) return c.rotate ? `Ambiance : paysage changé toutes les ${c.rotate} min` : 'Ambiance : diaporama arrêté';
    if ('sound' in c) return c.sound ? `Ambiance : son « ${soundLabel(c.sound)} »` : 'Ambiance : sans son';
    if ('showDate' in c) return `Ambiance : date ${flag(c.showDate)}`;
    return `Ambiance : météo ${flag(c.showWeather)}`;
  });

  // Musique (J12) : raccourcis Spotify.
  defineAction('music.set', {
    check: ({ playlists }) => {
      const clean = cleanMusic({ playlists });
      if (clean.playlists.length !== (playlists || []).length) throw new Error('Un raccourci a un lien Spotify non reconnu.');
      return clean;
    },
    key: () => 'music',
    current: () => getSetting('music', {}),
    describe: () => 'Raccourcis Spotify modifiés',
    async run(values) {
      await setSetting('music', cleanMusic(values));
      return true;
    },
    revert: (previous) => setSetting('music', previous),
  });

  fields('clockMode.set', 'clockMode', clockConfig, (c) => {
    if ('showDate' in c) return `Mode Horloge : date ${flag(c.showDate)}`;
    if ('showWeather' in c) return `Mode Horloge : météo ${flag(c.showWeather)}`;
    if ('background' in c) return `Mode Horloge : fond ${BACKGROUNDS[c.background].toLowerCase()}`;
    return `Mode Horloge : atténuation ${DIMS[c.dim].toLowerCase()}`;
  });
}

