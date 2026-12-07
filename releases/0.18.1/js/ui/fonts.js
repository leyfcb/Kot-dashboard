// Polices proposées (0.17.0) : seulement celles déjà installées sur l'iPad (rien à télécharger).
// Chaque police a des polices de repli : sur un autre appareil, une police proche s'affiche.
export const FONTS = [
  ['', 'Celle du thème', ''],
  ['rounded', 'Arrondie', 'ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif'],
  ['serif', 'New York', 'ui-serif, "New York", Georgia, serif'],
  ['avenir', 'Avenir Next', '"Avenir Next", Avenir, "Helvetica Neue", sans-serif'],
  ['futura', 'Futura', 'Futura, "Century Gothic", sans-serif'],
  ['gill', 'Gill Sans', '"Gill Sans", "Gill Sans MT", sans-serif'],
  ['optima', 'Optima', 'Optima, Candara, sans-serif'],
  ['didot', 'Didot', 'Didot, "Bodoni 72", serif'],
  ['baskerville', 'Baskerville', 'Baskerville, "Baskerville Old Face", serif'],
  ['palatino', 'Palatino', 'Palatino, "Palatino Linotype", serif'],
  ['georgia', 'Georgia', 'Georgia, serif'],
  ['typewriter', 'American Typewriter', '"American Typewriter", "Courier New", serif'],
  ['mono', 'Menlo', 'ui-monospace, Menlo, monospace'],
  ['copperplate', 'Copperplate', 'Copperplate, "Copperplate Gothic Light", serif'],
  ['chalk', 'Chalkboard', '"Chalkboard SE", "Comic Sans MS", sans-serif'],
  ['marker', 'Marker Felt', '"Marker Felt", fantasy'],
  ['noteworthy', 'Noteworthy', 'Noteworthy, cursive'],
  ['bradley', 'Bradley Hand', '"Bradley Hand", cursive'],
];

export const fontFamily = (id) => (FONTS.find(([f]) => f === id) || FONTS[0])[2];
export const knownFont = (id) => FONTS.some(([f]) => f === id);
