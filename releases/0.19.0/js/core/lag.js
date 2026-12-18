// Mesure des blocages : une horloge toutes les secondes ; si elle sonne en retard,
// c'est que l'iPad était occupé (rien ne pouvait être touché pendant ce temps).
// Coût négligeable ; résultat montré dans Réglages > Version.
const STEP = 1000;
const SLOW = 500;
const stats = { since: Date.now(), count: 0, worst: 0 };
let last = 0;

export function startLag() {
  last = Date.now();
  setInterval(() => {
    const now = Date.now();
    const late = now - last - STEP;
    last = now;
    // Écran éteint ou application en arrière-plan : ce n'est pas un blocage.
    if (document.hidden || late > 60000) return;
    if (late > SLOW) {
      stats.count += 1;
      stats.worst = Math.max(stats.worst, late);
    }
  }, STEP);
  document.addEventListener('visibilitychange', () => { last = Date.now(); });
}

export const lagStats = () => ({ ...stats });

export function bootTimings() {
  try { return JSON.parse(localStorage.getItem('kot.timings')) || null; } catch (e) { return null; }
}
