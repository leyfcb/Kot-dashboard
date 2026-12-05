// Déplacement au doigt d'un élément dans une liste (Pointer Events : souris, doigt, stylet).
// L'élément suit le doigt (transform) ; au relâchement, onDrop(élément, élément visé).
// Renvoie une fonction de nettoyage.
export function sortable({ container, itemSelector, handleSelector, onDrop }) {
  let drag = null;
  const items = () => Array.from(container.querySelectorAll(itemSelector));
  const inside = (rect, x, y) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;

  function mark(target) {
    items().forEach((el) => el.classList.toggle('drop', el === target));
  }

  function end(event, drop) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const { item, target } = drag;
    drag = null;
    item.classList.remove('dragging');
    item.style.transform = '';
    mark(null);
    if (drop && target) onDrop(item, target, items().indexOf(item) < items().indexOf(target) ? 'after' : 'before');
  }

  function down(event) {
    const handle = event.target.closest(handleSelector);
    const item = handle && handle.closest(itemSelector);
    if (!item || !container.contains(item) || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    drag = { item, pointer: event.pointerId, x: event.clientX, y: event.clientY, target: null };
    item.classList.add('dragging');
  }

  function move(event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    drag.item.style.transform = `translate(${event.clientX - drag.x}px, ${event.clientY - drag.y}px)`;
    const target = items().find((el) => el !== drag.item && inside(el.getBoundingClientRect(), event.clientX, event.clientY)) || null;
    if (target !== drag.target) {
      drag.target = target;
      mark(target);
    }
  }

  const up = (event) => end(event, true);
  const cancel = (event) => end(event, false);
  container.addEventListener('pointerdown', down);
  container.addEventListener('pointermove', move);
  container.addEventListener('pointerup', up);
  container.addEventListener('pointercancel', cancel);
  return () => {
    container.removeEventListener('pointerdown', down);
    container.removeEventListener('pointermove', move);
    container.removeEventListener('pointerup', up);
    container.removeEventListener('pointercancel', cancel);
  };
}
