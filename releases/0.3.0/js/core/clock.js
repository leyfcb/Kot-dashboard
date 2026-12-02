// Un seul minuteur d'horloge pour toute l'application, arrêté quand elle est masquée.
const subscribers = new Set();
let timer = null;

function schedule() {
  clearTimeout(timer);
  if (document.hidden || !subscribers.size) return;
  timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 30);
}

function call(listener, now) {
  try { listener(now); } catch (e) { console.error(e); }
}

function tick() {
  const now = new Date();
  Array.from(subscribers).forEach((listener) => call(listener, now));
  schedule();
}

// Appelle la fonction tout de suite, puis à chaque changement de minute.
export function everyMinute(listener) {
  subscribers.add(listener);
  call(listener, new Date());
  schedule();
  return () => { subscribers.delete(listener); };
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearTimeout(timer);
  else tick();
});
