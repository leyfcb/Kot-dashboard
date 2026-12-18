// Photos de KOT (0.17.0) : fonds des blocs, puis des thèmes et de la veille.
// Base séparée « kot-media », sans mémoire des lectures : les photos ne passent jamais par les instantanés
// automatiques ni par la mémoire de kot-data (rien de plus à lire au démarrage, aucune perte de fluidité).
// Chaque photo est réduite à l'import : 2048 px (fonds d'écran), 1024 px (fonds des blocs, quatre fois moins
// de mémoire une fois affichée sur le mini 4) et une vignette de 240 px pour les listes.
// Les octets sont gardés en ArrayBuffer (plus sûr que Blob dans IndexedDB sur les anciens Safari).
import { createDatabase } from './idb.js';
import { newId } from '../core/ids.js';
import { emit } from '../core/bus.js';

export const MAX_PHOTOS = 40;
const FULL = 2048;
const MID = 1024;
const THUMB = 240;
const QUALITY = 0.82;

const db = createDatabase('kot-media', { photos: { keyPath: 'id' }, mids: { keyPath: 'id' }, thumbs: { keyPath: 'id' } });
const STORES = ['photos', 'mids', 'thumbs'];
const SIZES = { full: 'photos', mid: 'mids', thumb: 'thumbs' };
const urls = new Map();

function loadImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible : choisis une photo JPEG ou PNG.')); };
    image.src = url;
  });
}

function shrink(image, max) {
  const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  return new Promise((resolve, reject) => canvas.toBlob(async (blob) => {
    // Libère tout de suite la mémoire de l'image (importante sur le mini 4).
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) { reject(new Error('Réduction de la photo impossible.')); return; }
    resolve({ width, height, type: 'image/jpeg', bytes: await blob.arrayBuffer() });
  }, 'image/jpeg', QUALITY));
}

export async function listPhotos() {
  return (await db.getAll('thumbs')).filter((r) => !r.deletedAt).sort((a, b) => b.createdAt - a.createdAt);
}

export async function addPhoto(file, name = '') {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Ce fichier n\'est pas une image.');
  if ((await listPhotos()).length >= MAX_PHOTOS) throw new Error(`${MAX_PHOTOS} photos au plus : retire d'abord une photo inutile.`);
  const image = await loadImage(file);
  const full = await shrink(image, FULL);
  const mid = await shrink(image, MID);
  const thumb = await shrink(image, THUMB);
  image.src = '';
  const now = Date.now();
  const id = newId();
  const label = String(name || file.name || 'Photo').replace(/\.[a-z0-9]+$/i, '').slice(0, 60);
  await db.transaction(STORES, 'readwrite', (tx) => {
    tx.objectStore('photos').put({ id, type: full.type, width: full.width, height: full.height, bytes: full.bytes, createdAt: now, updatedAt: now, deletedAt: null });
    tx.objectStore('mids').put({ id, type: mid.type, width: mid.width, height: mid.height, bytes: mid.bytes, createdAt: now, updatedAt: now, deletedAt: null });
    tx.objectStore('thumbs').put({ id, name: label, type: thumb.type, width: full.width, height: full.height, size: full.bytes.byteLength, bytes: thumb.bytes, createdAt: now, updatedAt: now, deletedAt: null });
  });
  emit('media', id);
  return id;
}

export async function removePhoto(id) {
  await db.transaction(STORES, 'readwrite', (tx) => STORES.forEach((store) => tx.objectStore(store).delete(id)));
  Object.keys(SIZES).forEach((kind) => {
    const key = `${kind}:${id}`;
    if (urls.has(key)) { URL.revokeObjectURL(urls.get(key)); urls.delete(key); }
  });
  emit('media', id);
}

// Adresse affichable (blob:), créée une seule fois par photo et par taille, gardée pendant toute la session.
// size : 'full' (2048 px), 'mid' (1024 px, à défaut la grande), 'thumb' (240 px). thumb: true = 'thumb'.
export async function photoUrl(id, { thumb = false, size = thumb ? 'thumb' : 'full' } = {}) {
  if (typeof id !== 'string' || !id || !SIZES[size]) return null;
  const key = `${size}:${id}`;
  if (urls.has(key)) return urls.get(key);
  let row = await db.get(SIZES[size], id);
  if (!row && size === 'mid') row = await db.get('photos', id);
  if (!row || row.deletedAt || !(row.bytes instanceof ArrayBuffer)) return null;
  const url = URL.createObjectURL(new Blob([row.bytes], { type: row.type || 'image/jpeg' }));
  urls.set(key, url);
  return url;
}

export async function mediaSummary() {
  const list = await listPhotos();
  return { count: list.length, bytes: list.reduce((sum, p) => sum + (p.size || 0), 0) };
}

// Fichier de sauvegarde : section « media » (ignorée par les versions plus anciennes).
export async function exportMedia() {
  const [photos, mids, thumbs] = await Promise.all(STORES.map((store) => db.getAll(store)));
  const live = (rows) => rows.filter((r) => !r.deletedAt);
  return { photos: live(photos), mids: live(mids), thumbs: live(thumbs) };
}

const validPhoto = (r) => r && typeof r.id === 'string' && r.id && r.bytes instanceof ArrayBuffer && /^image\/(jpeg|png|webp)$/.test(r.type || '');

export function readMedia(media) {
  if (!media || typeof media !== 'object' || !Array.isArray(media.photos) || !Array.isArray(media.thumbs)) return null;
  const photos = media.photos.filter(validPhoto).slice(0, MAX_PHOTOS);
  const ids = new Set(photos.map((p) => p.id));
  const thumbs = media.thumbs.filter((t) => validPhoto(t) && ids.has(t.id));
  const mids = (Array.isArray(media.mids) ? media.mids : []).filter((t) => validPhoto(t) && ids.has(t.id));
  return photos.length ? { photos, mids, thumbs } : null;
}

// « replace » : les photos du fichier remplacent celles de l'iPad ; « merge » : ajoutées si absentes.
export async function importMedia(media, mode) {
  const clean = readMedia(media);
  if (!clean) return 0;
  const clip = (r) => ({ ...r, name: typeof r.name === 'string' ? r.name.slice(0, 60) : undefined });
  await db.transaction(STORES, 'readwrite', (tx) => {
    if (mode === 'replace') STORES.forEach((store) => tx.objectStore(store).clear());
    clean.photos.forEach((r) => tx.objectStore('photos').put(clip(r)));
    clean.mids.forEach((r) => tx.objectStore('mids').put(clip(r)));
    clean.thumbs.forEach((r) => tx.objectStore('thumbs').put(clip(r)));
  });
  urls.forEach((url) => URL.revokeObjectURL(url));
  urls.clear();
  emit('media', '');
  return clean.photos.length;
}
