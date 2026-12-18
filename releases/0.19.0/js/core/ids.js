// Identifiants uniques (crypto.randomUUID n'existe pas sur Safari 15.0).
export function newId() {
  const bytes = window.crypto.getRandomValues(new Uint8Array(10));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${Date.now().toString(36)}-${hex}`;
}
