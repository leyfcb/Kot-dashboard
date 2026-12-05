// Construction de l'interface : aucun HTML inséré, uniquement des nœuds et du texte.
const PROPERTIES = new Set(['value', 'checked']);

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  const late = [];
  Object.entries(props || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === false) return;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (PROPERTIES.has(key)) late.push([key, value]);
    else el.setAttribute(key, value === true ? '' : value);
  });
  append(el, children);
  late.forEach(([key, value]) => { el[key] = value; });
  return el;
}

export function append(el, children) {
  children.flat(3).forEach((child) => {
    if (child === null || child === undefined || child === false) return;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  });
  return el;
}

// Remplace le contenu d'un élément.
export function fill(el, ...children) {
  el.replaceChildren();
  return append(el, children);
}
