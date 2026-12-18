// Météo : Open-Meteo (sans clé). Seul le nom de la ville tapée, puis les coordonnées
// arrondies de la ville choisie, sont envoyés. Le dernier relevé reste sur l'appareil.
import { getSetting } from './settings.js';
import { getMeta, setMeta } from './db.js';
import { emit } from '../core/bus.js';

const GEOCODING = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
export const STALE_MS = 30 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 10000;

async function getJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error(`Le service météo a répondu « ${response.status} ».`);
    return await response.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Le service météo ne répond pas.');
    if (e instanceof SyntaxError) throw new Error('Réponse météo illisible.');
    if (e instanceof TypeError) throw new Error('Pas de connexion au service météo.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

const finite = (value) => typeof value === 'number' && Number.isFinite(value);

export async function searchPlaces(text) {
  const name = String(text || '').trim();
  if (name.length < 2 || name.length > 60) throw new Error('Tape au moins deux lettres.');
  const json = await getJson(`${GEOCODING}?name=${encodeURIComponent(name)}&count=6&language=fr&format=json`);
  return (Array.isArray(json.results) ? json.results : [])
    .filter((r) => r && typeof r.name === 'string' && finite(r.latitude) && finite(r.longitude))
    .map((r) => ({ name: r.name, region: r.admin1 || '', country: r.country || '', latitude: r.latitude, longitude: r.longitude }));
}

// Contrôle la réponse avant de s'en servir.
export function parseForecast(json) {
  const now = json && json.current;
  const daily = json && json.daily;
  if (!now || !daily || !Array.isArray(daily.time) || !finite(now.temperature_2m)) throw new Error('Réponse météo inattendue.');
  const at = (name, i) => (Array.isArray(daily[name]) && finite(daily[name][i]) ? daily[name][i] : null);
  return {
    current: {
      temp: Math.round(now.temperature_2m),
      feels: finite(now.apparent_temperature) ? Math.round(now.apparent_temperature) : null,
      code: finite(now.weather_code) ? now.weather_code : -1,
      isDay: now.is_day !== 0,
      wind: finite(now.wind_speed_10m) ? Math.round(now.wind_speed_10m) : null,
    },
    days: daily.time.map((date, i) => ({
      date, code: at('weather_code', i) === null ? -1 : at('weather_code', i),
      max: at('temperature_2m_max', i) === null ? null : Math.round(at('temperature_2m_max', i)),
      min: at('temperature_2m_min', i) === null ? null : Math.round(at('temperature_2m_min', i)),
      rain: at('precipitation_probability_max', i),
    })),
  };
}

export async function fetchForecast(place) {
  const query = `latitude=${place.latitude}&longitude=${place.longitude}`
    + '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
    + '&forecast_days=5&timezone=auto';
  return parseForecast(await getJson(`${FORECAST}?${query}`));
}

const placeKey = (place) => `${place.latitude},${place.longitude}`;
const empty = () => ({ key: '', data: null, at: 0, error: null, loading: false, tried: 0 });
let state = empty();

export const weatherPlace = () => getSetting('weather', null) || null;
export const weatherState = () => state;

// Charge le relevé si la ville a changé, ou s'il est trop ancien. Jamais en parallèle.
// Sans réseau : le dernier relevé reste affiché, avec l'heure de sa réception.
export async function ensureWeather(force = false) {
  const place = weatherPlace();
  if (!place) {
    state = empty();
    emit('weather');
    return state;
  }
  const key = placeKey(place);
  if (state.key !== key) {
    const fresh = { ...empty(), key };
    state = fresh;
    fresh.restored = getMeta('weather').catch(() => null).then((cached) => {
      if (cached && cached.key === key && cached.data) { fresh.data = cached.data; fresh.at = cached.at; }
      emit('weather');
    });
  }
  // La barre et le bloc appellent ensemble : le relevé gardé sur l'iPad est relu avant d'en demander un autre.
  await state.restored;
  if (state.key !== key || state.loading) return state;
  if (!force && state.data && Date.now() - state.at < STALE_MS) return state;
  if (!force && state.tried && Date.now() - state.tried < RETRY_MS) return state;
  state.loading = true;
  state.tried = Date.now();
  emit('weather');
  const mine = state;
  try {
    const data = await fetchForecast(place);
    if (state === mine) {
      state.data = data;
      state.at = Date.now();
      state.error = null;
      await setMeta('weather', { key, at: state.at, data }).catch(() => {});
    }
  } catch (e) {
    if (state === mine) state.error = e.message;
  } finally {
    if (state === mine) state.loading = false;
    emit('weather');
  }
  return state;
}

const LABELS = {
  0: 'Ciel dégagé', 1: 'Plutôt dégagé', 2: 'Partiellement nuageux', 3: 'Couvert', 45: 'Brouillard', 48: 'Brouillard givrant',
  51: 'Bruine faible', 53: 'Bruine', 55: 'Bruine dense', 56: 'Bruine verglaçante', 57: 'Bruine verglaçante dense',
  61: 'Pluie faible', 63: 'Pluie', 65: 'Forte pluie', 66: 'Pluie verglaçante', 67: 'Forte pluie verglaçante',
  71: 'Neige faible', 73: 'Neige', 75: 'Forte neige', 77: 'Grains de neige', 80: 'Averses faibles', 81: 'Averses',
  82: 'Fortes averses', 85: 'Averses de neige', 86: 'Fortes averses de neige', 95: 'Orage', 96: 'Orage avec grêle',
  97: 'Fort orage', 99: 'Orage avec forte grêle',
};
const ICONS = [[[0, 1], 'sun'], [[2], 'partly'], [[3], 'cloud'], [[45, 48], 'fog'], [[51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82], 'rain'],
  [[71, 73, 75, 77, 85, 86], 'snow'], [[95, 96, 97, 99], 'storm']];

// Libellé et icône d'un code météo (codes de l'OMM).
export function describeCode(code, isDay = true) {
  const found = ICONS.find(([codes]) => codes.includes(code));
  const symbol = found ? found[1] : 'cloud';
  return { label: LABELS[code] || 'Conditions inconnues', symbol: symbol === 'sun' && !isDay ? 'moon' : symbol };
}
