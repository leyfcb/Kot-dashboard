// Minuteur en cours (chrono, Pomodoro, minuteur) : un seul à la fois, gardé sur l'appareil (kot-snapshots, meta « timer »)
// pour survivre à la navigation et au rechargement. Ne sonne que KOT ouvert (pas d'alerte iPad verrouillé, D34).
import { emit } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { getMeta, setMeta } from '../../data/db.js';
import { toastError, toast } from '../../ui/toast.js';
import { config, phaseMinutes, nextPhase, PHASES } from './model.js';

let state = null;
let ticker = null;
let audio = null;
let loaded = null;

const now = () => Date.now();
export const current = () => state;
export const elapsed = (s = state, at = now()) => (s ? s.elapsed + (s.paused ? 0 : at - s.startedAt) : 0);
export const remaining = (s = state, at = now()) => (s && s.target ? s.target - elapsed(s, at) : null);
export const phaseLabel = (s = state) => (s && s.kind === 'pomodoro' ? PHASES[s.phase] : '');

function save() {
  setMeta('timer', state).catch(() => {});
  emit('timer', state);
}

// Son : Web Audio, débloqué par un toucher (démarrer) ; trois bips courts.
export function unlock() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audio) audio = new Ctx();
    if (audio.state === 'suspended') audio.resume();
  } catch (e) { audio = null; }
}
export function beep() {
  if (!config().sound || !audio) return;
  try {
    [0, 0.35, 0.7].forEach((delay) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, audio.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.3, audio.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + delay + 0.25);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(audio.currentTime + delay);
      osc.stop(audio.currentTime + delay + 0.3);
    });
  } catch (e) { /* son indisponible : rien de grave */ }
}

// Enregistre le temps de travail (1 minute au moins) ; pas les pauses du Pomodoro.
async function log(s, ms, endAt) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return null;
  return dispatch('timelogs.add', { subject: s.subject || '', kind: s.kind, start: endAt - ms, end: endAt, minutes, block: s.block || '' });
}

function run() {
  clearInterval(ticker);
  ticker = null;
  if (state && !state.paused) ticker = setInterval(tick, 1000);
}

async function tick() {
  if (!state || state.paused) return;
  let changed = false;
  // Un minuteur ou une phase Pomodoro terminée (éventuellement pendant que KOT était fermé).
  while (state && state.target && remaining() <= 0) {
    const endAt = state.startedAt + (state.target - state.elapsed);
    if (state.kind === 'timer') {
      const done = state;
      state = null;
      await log(done, done.target, endAt).catch(toastError);
      toast('Minuteur terminé.');
    } else {
      const c = config();
      if (state.phase === 'work') await log(state, state.target, endAt).catch(toastError);
      const next = nextPhase(state.phase, state.cycle, c);
      state = { ...state, phase: next.phase, cycle: next.cycle, elapsed: 0, startedAt: endAt, target: phaseMinutes(next.phase, c) * 60000 };
      toast(next.phase === 'work' ? 'Au travail !' : `${PHASES[next.phase]} : ${phaseMinutes(next.phase, c)} min.`);
    }
    changed = true;
    beep();
  }
  if (changed) { save(); run(); } else emit('timer', state);
}

export function restore() {
  if (!loaded) {
    loaded = getMeta('timer').then((saved) => {
      state = saved && typeof saved === 'object' && saved.kind ? saved : null;
      run();
      emit('timer', state);
      if (state) tick();
      return state;
    }).catch(() => null);
  }
  return loaded;
}

// kind : chrono | pomodoro | timer ; minutes : durée du minuteur.
export async function start({ kind, subject = '', block = '', minutes = 25 }) {
  await restore();
  if (state) throw new Error('Un minuteur tourne déjà : arrête-le d\'abord.');
  unlock();
  const c = config();
  const target = kind === 'timer' ? Math.max(1, Math.min(600, Math.round(minutes))) * 60000 : kind === 'pomodoro' ? c.work * 60000 : 0;
  state = { kind, subject, block, startedAt: now(), elapsed: 0, paused: false, target, phase: kind === 'pomodoro' ? 'work' : '', cycle: 0 };
  save();
  run();
}

export function pause() {
  if (!state || state.paused) return;
  state = { ...state, elapsed: elapsed(), paused: true };
  save();
  run();
}

export function resume() {
  if (!state || !state.paused) return;
  unlock();
  state = { ...state, startedAt: now(), paused: false };
  save();
  run();
}

// Pomodoro : passer à la phase suivante (le travail déjà fait est enregistré).
export async function skip() {
  if (!state || state.kind !== 'pomodoro') return;
  const c = config();
  if (state.phase === 'work') await log(state, elapsed(), now());
  const next = nextPhase(state.phase, state.cycle, c);
  state = { ...state, phase: next.phase, cycle: next.cycle, elapsed: 0, startedAt: now(), paused: false, target: phaseMinutes(next.phase, c) * 60000 };
  save();
  run();
}

// Arrêter : keep = enregistrer le temps de travail ; sinon tout est oublié.
export async function stop(keep = true) {
  if (!state) return null;
  const done = state;
  const ms = elapsed(done);
  state = null;
  save();
  run();
  if (!keep || (done.kind === 'pomodoro' && done.phase !== 'work')) return null;
  const made = await log(done, ms, now());
  if (!made) toast('Moins d\'une minute : rien n\'est enregistré.');
  return made;
}
