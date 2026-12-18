// Musique et ambiance (J12, cahier des charges §9-10) : règles pures.
// Réglage « music » : playlists Spotify (liens collés à la main). Réglage « ambient » : paysage, diaporama, son, infos affichées.
// Aucune connexion à un compte : KOT ouvre l'application Spotify ; il ne peut pas la piloter (lecture, pause).
import { getSetting } from '../../data/settings.js';

const text = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const COLORS = ['#1db954', '#ff8c95', '#7fd6e0', '#b58cff', '#ffc861', '#ff9f5a', '#4ade9a', '#7cc4ff'];
export const PLAYLIST_COLORS = COLORS;

const TYPES = ['playlist', 'album', 'artist', 'show', 'episode', 'track'];
export const typeLabel = (t) => ({ playlist: 'Playlist', album: 'Album', artist: 'Artiste', show: 'Podcast', episode: 'Épisode', track: 'Titre' }[t] || 'Lien');

// « https://open.spotify.com/intl-fr/playlist/37i9…?si=… » ou « spotify:playlist:37i9… » → {type, id}.
export function parseSpotify(link) {
  const value = String(link || '').trim();
  let m = value.match(/^spotify:(playlist|album|artist|show|episode|track):([A-Za-z0-9]{10,40})$/);
  if (!m) m = value.match(/^https?:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[A-Za-z]{2})?\/)?(?:embed\/)?(playlist|album|artist|show|episode|track)\/([A-Za-z0-9]{10,40})/);
  if (!m || !TYPES.includes(m[1])) return null;
  return { type: m[1], id: m[2] };
}
export const appLink = (p) => `spotify:${p.type}:${p.spotify}`;
export const webLink = (p) => `https://open.spotify.com/${p.type}/${p.spotify}`;

export function cleanPlaylist(f, i = 0) {
  const parsed = parseSpotify(f.link || (f.type && f.spotify ? `spotify:${f.type}:${f.spotify}` : ''));
  if (!parsed) throw new Error('Lien Spotify non reconnu. Dans Spotify : ⋯ > Partager > Copier le lien.');
  const title = text(f.title, 60);
  if (!title) throw new Error('Donne un nom à ce raccourci.');
  return {
    id: text(f.id, 40) || `p${Date.now().toString(36)}${i}`,
    title,
    type: parsed.type,
    spotify: parsed.id,
    color: COLORS.includes(f.color) ? f.color : COLORS[i % COLORS.length],
  };
}

export function musicConfig() {
  const saved = getSetting('music', {}) || {};
  return cleanMusic(saved);
}
export function cleanMusic(c = {}) {
  const playlists = [];
  (Array.isArray(c.playlists) ? c.playlists : []).slice(0, 30).forEach((p, i) => {
    try { playlists.push(cleanPlaylist(p, i)); } catch (e) { /* lien illisible ignoré */ }
  });
  return { playlists };
}

// Paysages dessinés par KOT (voir modes/ambient-scenes.js).
export const SCENES = [
  ['dawn', 'Aube sur les montagnes'],
  ['day', 'Collines au soleil'],
  ['sea', 'Mer au couchant'],
  ['forest', 'Forêt dans la brume'],
  ['night', 'Nuit étoilée'],
];
export const sceneLabel = (id) => (SCENES.find(([s]) => s === id) || ['', 'Selon l\'heure'])[1];
// Selon l'heure : aube le matin, collines la journée, mer en fin de journée, nuit le soir.
export function sceneFor(hour) {
  if (hour >= 6 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'sea';
  return 'night';
}
export const ROTATIONS = [[0, 'Jamais'], [5, 'Toutes les 5 min'], [15, 'Toutes les 15 min'], [30, 'Toutes les 30 min']];

const AMBIENT_DEFAULTS = { scene: 'auto', rotate: 0, sound: '', showWeather: true, showDate: true };
export function ambientConfig() {
  return cleanAmbient({ ...AMBIENT_DEFAULTS, ...(getSetting('ambient', {}) || {}) });
}
export function cleanAmbient(given) {
  const c = { ...AMBIENT_DEFAULTS, ...given };
  return {
    scene: c.scene === 'auto' || SCENES.some(([s]) => s === c.scene) ? c.scene : 'auto',
    rotate: ROTATIONS.some(([r]) => r === Number(c.rotate)) ? Number(c.rotate) : 0,
    sound: ['', 'rain', 'waves', 'brown', 'wind'].includes(c.sound) ? c.sound : '',
    showWeather: c.showWeather !== false,
    showDate: c.showDate !== false,
  };
}
// Paysage à montrer à l'instant `now` (diaporama : on passe au suivant toutes les `rotate` minutes).
export function sceneAt(config, now) {
  if (config.rotate) {
    const step = Math.floor((now.getHours() * 60 + now.getMinutes()) / config.rotate);
    return SCENES[step % SCENES.length][0];
  }
  return config.scene === 'auto' ? sceneFor(now.getHours()) : config.scene;
}
