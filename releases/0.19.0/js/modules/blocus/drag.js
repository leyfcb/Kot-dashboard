// Glisser une session ou une pause d'une case à l'autre (0.19.0).
// Au doigt : poser le doigt ~0,4 s sur l'élément, puis glisser (événements tactiles : un glissement rapide
// fait défiler normalement). À la souris : appuyer et glisser. Pendant le glissement, la grille défile
// seule près des bords. Une copie légère suit le doigt (transform seulement : fluide sur l'A8).
const HOLD = 380;
const SLOP = 10;
const EDGE = 48;

let active = null;
export const dragging = () => Boolean(active);

// root : la zone qui défile horizontalement ; onDrop(id, cellElement) ; isItem(el) → élément déplaçable ou null.
export function enableDrag(root, { onDrop, onStart }) {
  let pending = null;
  let suppressClick = 0;

  const itemOf = (target) => {
    const el = target && target.closest ? target.closest('[data-drag]') : null;
    return el && root.contains(el) ? el : null;
  };
  const cellAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    const cell = el && el.closest ? el.closest('[data-cell]') : null;
    return cell && root.contains(cell) ? cell : null;
  };

  function begin(item, x, y) {
    const rect = item.getBoundingClientRect();
    const ghost = item.cloneNode(true);
    ghost.classList.add('bc-ghost');
    ghost.removeAttribute('data-drag');
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.left = `${rect.left}px`;
    ghost.style.top = `${rect.top}px`;
    document.body.append(ghost);
    item.classList.add('bc-lifted');
    document.body.classList.add('bc-dragging');
    active = { item, ghost, dx: x - rect.left, dy: y - rect.top, x0: rect.left, y0: rect.top, x, y, over: null, frame: 0 };
    if (onStart) onStart(item);
    move(x, y);
    tick();
  }
  function move(x, y) {
    if (!active) return;
    active.x = x;
    active.y = y;
    active.ghost.style.transform = `translate3d(${Math.round(x - active.dx - active.x0)}px, ${Math.round(y - active.dy - active.y0)}px, 0)`;
    hover();
  }
  function hover() {
    const cell = cellAt(active.x, active.y);
    if (cell === active.over) return;
    if (active.over) active.over.classList.remove('bc-over');
    active.over = cell;
    if (cell) cell.classList.add('bc-over');
  }
  // Défilement près des bords (grille horizontalement, page verticalement).
  function tick() {
    if (!active) return;
    const r = root.getBoundingClientRect();
    let dx = 0;
    if (active.x < r.left + EDGE) dx = -Math.ceil((r.left + EDGE - active.x) / 4);
    else if (active.x > r.right - EDGE) dx = Math.ceil((active.x - (r.right - EDGE)) / 4);
    let dy = 0;
    if (active.y < EDGE) dy = -Math.ceil((EDGE - active.y) / 4);
    else if (active.y > window.innerHeight - EDGE) dy = Math.ceil((active.y - (window.innerHeight - EDGE)) / 4);
    if (dx) root.scrollLeft += dx;
    if (dy) window.scrollBy(0, dy);
    if (dx || dy) hover();
    active.frame = requestAnimationFrame(tick);
  }
  function finish(drop) {
    if (!active) return;
    const { item, ghost, over, frame } = active;
    cancelAnimationFrame(frame);
    if (over) over.classList.remove('bc-over');
    ghost.remove();
    item.classList.remove('bc-lifted');
    document.body.classList.remove('bc-dragging');
    active = null;
    suppressClick = Date.now();
    if (drop && over) onDrop(item.getAttribute('data-drag'), over);
  }
  const clear = () => { if (pending) { clearTimeout(pending.timer); pending = null; } };

  // ----- Toucher -----
  const onTouchStart = (event) => {
    if (active || event.touches.length !== 1) { clear(); return; }
    const item = itemOf(event.target);
    if (!item) return;
    const t = event.touches[0];
    clear();
    pending = { item, x: t.clientX, y: t.clientY, id: t.identifier };
    pending.timer = setTimeout(() => {
      if (!pending) return;
      const p = pending;
      pending = null;
      begin(p.item, p.x, p.y);
    }, HOLD);
  };
  const touchOf = (event, id) => [...event.changedTouches].find((t) => t.identifier === id) || null;
  const onTouchMove = (event) => {
    if (active) {
      event.preventDefault();
      const t = event.touches[0];
      if (t) move(t.clientX, t.clientY);
      return;
    }
    if (!pending) return;
    const t = touchOf(event, pending.id);
    if (t && Math.hypot(t.clientX - pending.x, t.clientY - pending.y) > SLOP) clear();
  };
  const onTouchEnd = (event) => {
    if (active) {
      event.preventDefault();
      const t = event.changedTouches[0];
      if (t) move(t.clientX, t.clientY);
      finish(true);
      return;
    }
    clear();
  };
  const onTouchCancel = () => { clear(); finish(false); };

  // ----- Souris (et crayon) -----
  let mouse = null;
  const onPointerDown = (event) => {
    if (event.pointerType === 'touch' || event.button !== 0 || active) return;
    const item = itemOf(event.target);
    if (!item) return;
    mouse = { item, x: event.clientX, y: event.clientY };
  };
  const onPointerMove = (event) => {
    if (event.pointerType === 'touch') return;
    if (active) { move(event.clientX, event.clientY); return; }
    if (mouse && Math.hypot(event.clientX - mouse.x, event.clientY - mouse.y) > 6) {
      const m = mouse;
      mouse = null;
      begin(m.item, m.x, m.y);
      move(event.clientX, event.clientY);
    }
  };
  const onPointerUp = (event) => {
    if (event.pointerType === 'touch') return;
    mouse = null;
    if (active) finish(true);
  };
  // Un toucher qui a servi à glisser n'ouvre pas la fenêtre de l'élément.
  const onClick = (event) => {
    if (Date.now() - suppressClick < 500) { event.stopPropagation(); event.preventDefault(); }
  };
  const onContext = (event) => { if (itemOf(event.target)) event.preventDefault(); };

  root.addEventListener('touchstart', onTouchStart, { passive: true });
  root.addEventListener('touchmove', onTouchMove, { passive: false });
  root.addEventListener('touchend', onTouchEnd, { passive: false });
  root.addEventListener('touchcancel', onTouchCancel);
  root.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  root.addEventListener('click', onClick, true);
  root.addEventListener('contextmenu', onContext);
  return () => {
    clear();
    finish(false);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
  };
}
