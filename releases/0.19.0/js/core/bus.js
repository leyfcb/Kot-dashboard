// Messages internes entre les parties de l'application.
const listeners = new Map();

export function on(event, listener) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(listener);
  return () => listeners.get(event).delete(listener);
}

export function emit(event, payload) {
  Array.from(listeners.get(event) || []).forEach((listener) => {
    try { listener(payload); } catch (e) { console.error(e); }
  });
}
