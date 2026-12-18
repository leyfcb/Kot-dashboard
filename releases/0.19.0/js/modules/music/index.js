// Rubrique Musique (#/musique) et Ambiance (#/ambiance) — J12, cahier des charges §9-10.
// Musique : raccourcis vers Spotify (liens collés), sons d'ambiance, mode Musique.
// Ambiance : choix du paysage, diaporama, son, informations ; utilisé par la veille si on le choisit.
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { openMode } from '../../core/modes.js';
import { idleConfig } from '../../core/idle.js';
import { SOUNDS, toggle as toggleSound, stop as stopSound, playing, getVolume, setVolume } from '../../core/sound.js';
import { button, card, hint, pageHeader, toggle } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { choices, field } from '../agenda/editor.js';
import { form, input, group } from '../studies/editors.js';
import {
  musicConfig, cleanPlaylist, appLink, webLink, typeLabel, PLAYLIST_COLORS, ambientConfig, SCENES, ROTATIONS, sceneLabel,
} from './model.js';
import { scenePreview } from '../../modes/ambient-scenes.js';

const set = (action, change) => dispatch(action, change).catch(toastError);
const TABS = [['musique', 'Musique'], ['ambiance', 'Ambiance']];

function openPlaylistEditor(item = null) {
  const c = musicConfig();
  const title = input({ type: 'text', maxlength: '60', value: item ? item.title : '', placeholder: 'Travail calme, Sport…', 'aria-label': 'Nom' });
  const link = input({ type: 'url', value: item ? webLink(item) : '', placeholder: 'https://open.spotify.com/playlist/…', 'aria-label': 'Lien Spotify', autocomplete: 'off' });
  let color = item ? item.color : PLAYLIST_COLORS[c.playlists.length % PLAYLIST_COLORS.length];
  form(item ? 'Raccourci Spotify' : 'Nouveau raccourci Spotify', () => [
    field('Nom', title),
    field('Lien Spotify', link),
    hint('Dans Spotify : ouvre la playlist (ou l\'album, l\'artiste, le podcast), touche ⋯ > Partager > Copier le lien, puis colle-le ici.'),
    group('Couleur', choices(PLAYLIST_COLORS.map((x) => [x, '', x]), color, (x) => { color = x; }, 'Couleur')),
    item ? h('p', null, h('a', { href: webLink(item), target: '_blank', rel: 'noopener' }, 'Ouvrir dans Safari à la place')) : null,
  ], async () => {
    const next = cleanPlaylist({ id: item ? item.id : '', title: title.value, link: link.value, color }, c.playlists.length);
    const list = item ? c.playlists.map((p) => (p.id === item.id ? next : p)) : c.playlists.concat([next]);
    await dispatch('music.set', { playlists: list });
  }, item ? { remove: async () => {
    const before = c.playlists;
    await dispatch('music.set', { playlists: before.filter((p) => p.id !== item.id) });
    toast(`« ${item.title} » retiré.`, { actionLabel: 'Annuler', onAction: () => dispatch('music.set', { playlists: before }).catch(toastError) });
  } } : {});
}

export function playlistTile(p, { edit = true } = {}) {
  const tile = h('div', { class: 'mu-tile', 'data-playlist': p.id },
    h('a', { class: 'mu-open', href: appLink(p), 'aria-label': `Ouvrir ${p.title} dans Spotify` },
      h('strong', null, p.title), h('small', null, typeLabel(p.type))),
    edit ? h('button', { type: 'button', class: 'mu-edit', 'aria-label': `Modifier ${p.title}`, onClick: () => openPlaylistEditor(p) }, '⋯') : null);
  tile.style.setProperty('--mu', p.color);
  return tile;
}

export function soundButtons() {
  const box = h('div', { class: 'mu-sounds' });
  const paint = () => fill(box, SOUNDS.map(([id, label]) => h('button', {
    type: 'button', class: 'choice mu-sound', 'aria-pressed': String(playing() === id), 'data-sound': id,
    onClick: (e) => { e.stopPropagation(); try { toggleSound(id); } catch (err) { toastError(err); } },
  }, playing() === id ? `■ ${label}` : `▶ ${label}`)),
  h('div', { class: 'mu-volume' },
    h('button', { type: 'button', class: 'btn secondary', 'aria-label': 'Moins fort', onClick: (e) => { e.stopPropagation(); setVolume(getVolume() - 0.1); } }, '−'),
    h('span', { 'data-volume': String(Math.round(getVolume() * 100)) }, `Volume ${Math.round(getVolume() * 100)} %`),
    h('button', { type: 'button', class: 'btn secondary', 'aria-label': 'Plus fort', onClick: (e) => { e.stopPropagation(); setVolume(getVolume() + 0.1); } }, '+')));
  paint();
  const off = on('sound', paint);
  return { box, off };
}

function musicTab(body, cleanup) {
  const c = musicConfig();
  const sounds = soundButtons();
  cleanup.push(sounds.off);
  fill(body,
    card('Spotify',
      h('div', { class: 'actions' },
        h('a', { class: 'btn', href: 'spotify:', 'data-action': 'open-spotify' }, 'Ouvrir Spotify'),
        button('Mode Musique', () => openMode('music').catch(toastError), { kind: 'secondary', symbol: 'music', 'data-action': 'music-mode' })),
      hint('KOT ouvre l\'application Spotify ; il ne peut pas lancer, arrêter ni changer la musique lui-même (Spotify ne le permet pas à une page web sur iPad). Les commandes sont dans Spotify ou le centre de contrôle de l\'iPad.')),
    card('Mes raccourcis',
      c.playlists.length ? h('div', { class: 'mu-grid' }, c.playlists.map((p) => playlistTile(p))) : hint('Aucun raccourci : ajoute tes playlists préférées.'),
      h('div', { class: 'actions' }, button('Ajouter un raccourci', () => openPlaylistEditor(), { kind: 'secondary', symbol: 'plus', 'data-action': 'add-playlist' }))),
    card('Sons d\'ambiance', sounds.box,
      hint('Fabriqués par l\'iPad, sans connexion. Ils continuent d\'une page à l\'autre tant que KOT est ouvert ; ils s\'arrêtent si l\'iPad se verrouille.'),
      h('div', { class: 'actions' }, button('Arrêter le son', () => stopSound(), { kind: 'secondary', 'data-action': 'stop-sound' }))));
}

function ambientTab(body) {
  const a = ambientConfig();
  const idle = idleConfig();
  const options = [['auto', 'Selon l\'heure']].concat(SCENES);
  fill(body,
    card('Paysage',
      h('div', { class: 'am-choices' }, options.map(([id, label]) => h('button', {
        type: 'button', class: 'am-choice', 'aria-pressed': String(a.scene === id), 'data-scene': id,
        onClick: () => set('ambient.set', { scene: id }),
      }, scenePreview(id === 'auto' ? 'dawn' : id), h('span', null, label)))),
      hint('« Selon l\'heure » : aube le matin, collines la journée, mer en fin de journée, nuit le soir.')),
    card('Réglages de l\'ambiance',
      group('Changer de paysage', choices(ROTATIONS.map(([v, l]) => [String(v), l]), String(a.rotate), (v) => set('ambient.set', { rotate: Number(v) }), 'Diaporama')),
      group('Son', choices([['', 'Aucun']].concat(SOUNDS), a.sound, (v) => set('ambient.set', { sound: v }), 'Son de l\'ambiance')),
      h('div', { class: 'setting' }, h('div', null, h('strong', null, 'Afficher la date')), toggle('Afficher la date', a.showDate, (v) => set('ambient.set', { showDate: v }))),
      h('div', { class: 'setting' }, h('div', null, h('strong', null, 'Afficher la météo'), h('small', null, 'Demande une ville (Réglages > Météo).')), toggle('Afficher la météo', a.showWeather, (v) => set('ambient.set', { showWeather: v }))),
      hint('Le son démarre quand tu lances l\'ambiance toi-même ; quand c\'est la veille qui l\'ouvre, iPadOS l\'interdit (sauf si un son jouait déjà).')),
    card('Veille',
      h('p', null, idle.mode === 'ambient' && idle.enabled ? 'La veille ouvre cette ambiance.' : 'La veille ouvre actuellement le mode Horloge.'),
      h('div', { class: 'actions' },
        button('Lancer l\'ambiance', () => import('../../modes/ambient.js').then((m) => { m.openWithSound(); return openMode('ambient'); }).catch(toastError), { symbol: 'moon', 'data-action': 'start-ambient' }),
        idle.mode !== 'ambient' ? button('Utiliser pour la veille', () => set('idle.set', { mode: 'ambient' }), { kind: 'secondary', 'data-action': 'ambient-idle' }) : null)));
}

function renderTab(page, startTab) {
  let tab = startTab;
  const body = h('div', { class: 'stack' });
  const tabs = h('nav', { class: 'seg k-tabs', 'aria-label': 'Musique et ambiance' });
  page.append(pageHeader('Musique et ambiance', { back: '#/rubriques', subtitle: 'Spotify, sons, paysages de la veille' }), tabs, body);
  let cleanup = [];
  const paint = () => {
    cleanup.forEach((f) => f());
    cleanup = [];
    fill(tabs, TABS.map(([id, label]) => h('a', { class: 'k-tab', href: `#/${id}`, 'aria-current': id === tab ? 'page' : null }, label)));
    if (tab === 'ambiance') ambientTab(body); else musicTab(body, cleanup);
  };
  paint();
  const off = on('settings', (id) => { if (['music', 'ambient', 'idle'].includes(id)) paint(); });
  return () => { off(); cleanup.forEach((f) => f()); };
}

export const render = (page) => renderTab(page, 'musique');
export const renderAmbient = (page) => renderTab(page, 'ambiance');
export { sceneLabel };
