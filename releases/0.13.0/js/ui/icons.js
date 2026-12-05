// Icônes dessinées pour KOT (traits simples, grille 24 × 24).
const PATHS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  studies: 'M2 9l10-5 10 5-10 5zM6 11.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5M22 9v6',
  agenda: 'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
  habits: 'M20.5 9.5A9 9 0 1 1 15 3.5M8 11l4 4 9-9',
  kitchen: 'M5 11h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM2 12h3M19 12h3M9 3v4M15 3v4',
  budget: 'M17 7V5H5a2 2 0 0 0 0 4h15v11H5a2 2 0 0 1-2-2V7M16 14.5h1',
  time: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l3 2M9 2h6',
  more: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  notes: 'M5 3h10l4 4v14H5zM15 3v4h4M9 12h6M9 16h4',
  settings: 'M4 6h9M17 6h3M15 4v4M4 12h3M11 12h9M9 10v4M4 18h11M19 18h1M17 16v4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
  music: 'M9 18V5l11-2v13M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  palette: 'M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2s-1-1.4-1-2.4.8-1.6 1.8-1.6H17a4 4 0 0 0 4-4c0-4.7-4-8-9-8zM7.5 11.5h.01M10 7.5h.01M15 7.5h.01',
  save: 'M12 3v11M7 10l5 5 5-5M4 16v4h16v-4',
  copy: 'M4 12a8 8 0 1 0 2.5-5.8M4 3v4h4M12 8v4l3 2',
  history: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  versions: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  shield: 'M12 3l8 3v6c0 4.8-3.5 7.8-8 9-4.5-1.2-8-4.2-8-9V6z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  cloud: 'M7 19h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 10.4 4.3 4.3 0 0 0 7 19z',
  partly: 'M7 4v1.5M2.5 9H4M3.8 5.8l1 1M10.2 5.8l-.7.7M9 20h8.5a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.4 13 3.5 3.5 0 0 0 9 20z',
  rain: 'M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 6.4 4.3 4.3 0 0 0 7 15zM8 18l-1 3M12 18l-1 3M16 18l-1 3',
  snow: 'M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 6.4 4.3 4.3 0 0 0 7 15zM8 19v.01M12 21v.01M16 19v.01M12 18v.01',
  storm: 'M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 6.4 4.3 4.3 0 0 0 7 15zM12.5 14l-2.5 4h3.5l-2 4',
  fog: 'M4 8h16M4 12h16M7 16h10M9 20h6',
  edit: 'M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17zM14 8l3 3',
  close: 'M6 6l12 12M18 6L6 18',
  grip: 'M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01',
  modes: 'M3 5h18v11H3zM8 20h8M12 16v4',
  exams: 'M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9',
  tasks: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8 12l3 3 5-6',
  extras: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7',
  check: 'M5 12l5 5 9-10',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  share: 'M12 15V4M8 8l4-4 4 4M6 11H5v9h14v-9h-1',
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const attributes = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', class: 'icon' };
  Object.entries(attributes).forEach(([key, value]) => svg.setAttribute(key, value));
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name] || PATHS.more);
  svg.append(path);
  return svg;
}

// Pastille colorée contenant une icône.
export function chip(name, color) {
  const el = document.createElement('span');
  el.className = 'chip';
  if (color) el.style.setProperty('--chip', color);
  el.append(icon(name));
  return el;
}
