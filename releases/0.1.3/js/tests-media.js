// Son, minuteurs, écran allumé, musique, météo.
import { h, card, button, yesNo } from './ui.js';

let audio = null;
// À appeler depuis un toucher : iPadOS bloque le son sinon.
function unlockAudio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!audio) audio = new Context();
  if (audio.state !== 'running') audio.resume();
  return audio;
}
function beep(times = 3) {
  if (!audio) return;
  for (let i = 0; i < times; i += 1) {
    const at = audio.currentTime + 0.05 + i * 0.35;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.25, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(at);
    osc.stop(at + 0.27);
  }
}

function son(grid) {
  const c = card(grid, 'sound', 'Son', 'Monte le volume (et vérifie le mode silencieux du Centre de contrôle).');
  c.actions.append(button('Jouer un son', () => {
    try {
      unlockAudio();
      beep();
      yesNo(c, 'As-tu entendu trois bips ?', 'Son entendu.', 'Aucun son.');
    } catch (e) {
      c.set('ko', e.message);
    }
  }));
}

// Compte à rebours basé sur l'heure réelle ; mesure le retard de déclenchement.
function countdown(c, seconds, done) {
  unlockAudio();
  const due = Date.now() + seconds * 1000;
  let hidden = document.hidden;
  const watch = () => { if (document.hidden) hidden = true; };
  document.addEventListener('visibilitychange', watch);
  const tick = () => {
    const left = due - Date.now();
    if (left > 0) {
      c.info(`${Math.ceil(left / 1000)} s…`);
      setTimeout(tick, Math.min(left, 250));
      return;
    }
    document.removeEventListener('visibilitychange', watch);
    unlockAudio();
    beep();
    done(Math.round(-left / 100) / 10, hidden);
  };
  tick();
}

function minuteurs(grid) {
  const front = card(grid, 'timer', 'Minuteur, app ouverte', 'Laisse l\'écran allumé sur KOT.');
  front.actions.append(button('Lancer 15 s', () => countdown(front, 15, (late) => {
    yesNo(front, `Terminé (retard ${late} s). As-tu entendu la sonnerie ?`,
      `Sonnerie entendue, retard ${late} s.`, `Pas de sonnerie, retard ${late} s.`);
  })));

  const back = card(grid, 'timer-locked', 'Minuteur, iPad verrouillé',
    'Lance, verrouille aussitôt l\'iPad (bouton du haut), attends une minute, puis déverrouille. Une limite est attendue ici.');
  back.actions.append(button('Lancer 30 s', () => countdown(back, 30, (late, hidden) => {
    if (!hidden) { back.info('L\'iPad n\'a pas été verrouillé. Recommence.'); return; }
    back.ask('As-tu entendu la sonnerie PENDANT que l\'iPad était verrouillé ?', [
      ['Oui', 'ok', `Sonne écran verrouillé (retard mesuré ${late} s).`],
      ['Non', 'warn', `Pas de sonnerie écran verrouillé (retard mesuré ${late} s).`],
    ]);
  })));
}

function eveil(grid) {
  const c = card(grid, 'awake', 'Écran allumé 10 minutes',
    'Réglages > Luminosité et affichage > Verrouillage auto > Jamais. Mode économie d\'énergie désactivé. Puis ne touche plus à l\'iPad.');
  let timer = null;
  c.actions.append(button('Démarrer l\'observation', () => {
    clearInterval(timer);
    const start = Date.now();
    let last = start;
    let gaps = 0;
    timer = setInterval(() => {
      const now = Date.now();
      if (now - last > 15000) gaps += 1;
      last = now;
      const minutes = (now - start) / 60000;
      c.info(`${minutes.toFixed(1)} / 10 min · interruptions : ${gaps}`);
      if (minutes >= 10) {
        clearInterval(timer);
        c.set(gaps ? 'warn' : 'ok', gaps ? `${gaps} interruption(s) en 10 minutes.` : 'Aucune interruption en 10 minutes.');
      }
    }, 5000);
    c.info('Observation en cours…');
  }));
}

function musique(grid) {
  const links = [
    ['Spotify (web)', 'https://open.spotify.com'], ['Spotify (app)', 'spotify:'],
    ['Apple Musique (web)', 'https://music.apple.com'], ['Apple Musique (app)', 'music://'],
  ];
  const c = card(grid, 'music', 'Ouvrir la musique', 'Essaie les liens du service que tu utilises, puis reviens ici.');
  c.actions.append(...links.map(([label, href]) => h('a', { class: 'btn secondary', href, target: href.startsWith('http') ? '_blank' : undefined, rel: 'noopener' }, label)));
  c.ask('Quelle application s\'ouvre correctement ?', [
    ['Spotify', 'ok', 'Spotify s\'ouvre et fonctionne.'], ['Apple Musique', 'ok', 'Apple Musique s\'ouvre et fonctionne.'],
    ['Les deux', 'ok', 'Spotify et Apple Musique fonctionnent.'], ['Aucune', 'ko', 'Aucune application musicale ne s\'ouvre.'],
  ]);
}

async function json(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Erreur ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function meteo(grid) {
  const c = card(grid, 'weather', 'Météo (Open-Meteo)', 'La ville saisie est envoyée à Open-Meteo. Elle n\'apparaît pas dans le rapport.');
  const input = h('input', { type: 'text', value: 'Bruxelles', 'aria-label': 'Ville' });
  const run = async () => {
    c.info('Recherche…');
    const geo = await json(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=fr&name=${encodeURIComponent(input.value.trim())}`);
    const place = geo.results && geo.results[0];
    if (!place) { c.info('Ville introuvable.'); return; }
    const data = await json(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m&daily=temperature_2m_max,temperature_2m_min&forecast_days=3&timezone=auto`);
    c.set('ok', 'Météo reçue.');
    c.info(`${place.name} : ${data.current.temperature_2m} °C, aujourd'hui ${data.daily.temperature_2m_min[0]} à ${data.daily.temperature_2m_max[0]} °C. Source : Open-Meteo.com (CC BY 4.0).`);
  };
  c.actions.append(input, button('Tester', () => run().catch((e) => c.set('ko', `Météo inaccessible : ${e.message}`))));
}

export function register(grid) {
  son(grid);
  minuteurs(grid);
  eveil(grid);
  musique(grid);
  meteo(grid);
}
