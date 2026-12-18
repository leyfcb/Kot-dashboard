// Sons d'ambiance (J12, cahier des charges §9) : fabriqués par Web Audio à partir de bruit filtré,
// sans fichier à télécharger et presque sans calcul (une boucle de quatre secondes jouée en continu).
// iPadOS n'autorise le son qu'après un toucher : `play` doit être appelé depuis un bouton.
// Le son continue tant que KOT est ouvert, d'une page à l'autre ; il s'arrête si l'iPad se verrouille.
import { emit } from './bus.js';

export const SOUNDS = [
  ['rain', 'Pluie'],
  ['waves', 'Vagues'],
  ['brown', 'Bruit doux'],
  ['wind', 'Vent'],
];
export const soundLabel = (id) => (SOUNDS.find(([s]) => s === id) || [id, id])[1];

let ctx = null;
let master = null;
let nodes = [];
let current = '';
let volume = 0.6;

function context() {
  if (ctx) return ctx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) throw new Error('Cet appareil ne peut pas jouer de sons d\'ambiance.');
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);
  return ctx;
}

// Bruit « brun » (grave, doux) ou « rose » (plus clair), sur quatre secondes, rejoué en boucle.
function noise(kind) {
  const c = context();
  const length = c.sampleRate * 4;
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  let b0 = 0; let b1 = 0; let b2 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    if (kind === 'brown') {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
    }
  }
  // Fondu aux deux bouts : la boucle ne claque pas.
  const fade = Math.floor(c.sampleRate * 0.05);
  for (let i = 0; i < fade; i += 1) {
    data[i] *= i / fade;
    data[length - 1 - i] *= i / fade;
  }
  const source = c.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

function filter(type, frequency) {
  const f = context().createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  return f;
}

// Lente respiration du volume (vagues, vent).
function swell(target, rate, low, high) {
  const c = context();
  const lfo = c.createOscillator();
  const depth = c.createGain();
  lfo.frequency.value = rate;
  depth.gain.value = (high - low) / 2;
  target.gain.value = (high + low) / 2;
  lfo.connect(depth);
  depth.connect(target.gain);
  lfo.start();
  return lfo;
}

function build(id) {
  const c = context();
  const out = c.createGain();
  out.connect(master);
  const made = [out];
  if (id === 'rain') {
    const src = noise('pink');
    const hp = filter('highpass', 500);
    const lp = filter('lowpass', 7000);
    out.gain.value = 0.9;
    src.connect(hp); hp.connect(lp); lp.connect(out);
    src.start();
    made.push(src, hp, lp);
  } else if (id === 'waves') {
    const src = noise('brown');
    const lp = filter('lowpass', 600);
    src.connect(lp); lp.connect(out);
    made.push(src, lp, swell(out, 0.09, 0.15, 1));
    src.start();
  } else if (id === 'wind') {
    const src = noise('pink');
    const bp = filter('bandpass', 400);
    bp.Q.value = 0.7;
    src.connect(bp); bp.connect(out);
    made.push(src, bp, swell(out, 0.05, 0.25, 0.9));
    src.start();
  } else {
    const src = noise('brown');
    const lp = filter('lowpass', 900);
    out.gain.value = 0.8;
    src.connect(lp); lp.connect(out);
    src.start();
    made.push(src, lp);
  }
  return made;
}

export function stop() {
  nodes.forEach((n) => {
    try { if (n.stop) n.stop(); } catch (e) { /* déjà arrêté */ }
    try { n.disconnect(); } catch (e) { /* déjà déconnecté */ }
  });
  nodes = [];
  current = '';
  emit('sound', '');
}

export function play(id) {
  if (!SOUNDS.some(([s]) => s === id)) throw new Error('Son inconnu.');
  const c = context();
  if (c.state === 'suspended' && c.resume) c.resume();
  stop();
  nodes = build(id);
  current = id;
  emit('sound', id);
}

export const toggle = (id) => (current === id ? stop() : play(id));
export const playing = () => current;
export const getVolume = () => volume;
export function setVolume(v) {
  volume = Math.max(0, Math.min(1, v));
  if (master) master.gain.value = volume;
  emit('sound', current);
}
