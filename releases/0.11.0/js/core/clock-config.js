// Réglages du mode Horloge (valeurs vérifiées, une valeur inconnue revient au réglage de base).
import { getSetting } from '../data/settings.js';

export const BACKGROUNDS = { black: 'Noir', theme: 'Couleur du thème' };
export const DIMS = { auto: 'Automatique la nuit', off: 'Jamais' };
export const CLOCK_DEFAULTS = { showDate: true, showWeather: true, background: 'black', dim: 'auto' };

export function clockConfig(saved = getSetting('clockMode', {})) {
  const config = { ...CLOCK_DEFAULTS, ...saved };
  config.showDate = config.showDate !== false;
  config.showWeather = config.showWeather !== false;
  if (!BACKGROUNDS[config.background]) config.background = CLOCK_DEFAULTS.background;
  if (!DIMS[config.dim]) config.dim = CLOCK_DEFAULTS.dim;
  return config;
}
