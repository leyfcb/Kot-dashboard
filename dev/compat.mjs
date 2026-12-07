// Contrôle de compatibilité avec Safari 15 (iPad mini 4 : Safari 15.6 ; cible du projet : 15.0+).
// Usage : node dev/compat.mjs releases/<version> [autres fichiers ou dossiers…]
// Nécessite acorn : npm install acorn dans un dossier de travail (hors du dépôt), puis
//   ACORN=<dossier>/node_modules/acorn/dist/acorn.mjs node dev/compat.mjs releases/<version> index.html launcher.js sw.js recovery.html recovery.js
// Ne remplace pas un essai sur l'iPad : il repère seulement les fonctions connues comme absentes de Safari 15.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
const acorn = await import(process.env.ACORN || 'acorn');

const files = [];
const walk = (p) => {
  if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(join(p, f));
  else if (['.js', '.mjs', '.css', '.html'].includes(extname(p))) files.push(p);
};
process.argv.slice(2).forEach(walk);

// [motif, explication, gravité] — « casse » : erreur ou fonction absente ; « ignoré » : sans effet sur Safari 15, à vérifier.
const JS = [
  [/\bstructuredClone\s*\(/, 'structuredClone (Safari 15.4)', 'casse'],
  [/randomUUID\s*\(/, 'crypto.randomUUID (Safari 15.4)', 'casse'],
  [/Object\.hasOwn\s*\(/, 'Object.hasOwn (Safari 15.4)', 'casse'],
  [/\.findLast(Index)?\s*\(/, 'Array.findLast (Safari 15.4)', 'casse'],
  [/\.at\(\s*-/, 'Array/String.at (Safari 15.4)', 'casse'],
  [/AbortSignal\.timeout/, 'AbortSignal.timeout (Safari 16)', 'casse'],
  [/\.to(Sorted|Reversed|Spliced)\s*\(|\.with\(\s*\d/, 'copies de tableaux ES2023 (Safari 16)', 'casse'],
  [/(Object|Map)\.groupBy|Array\.fromAsync|Promise\.withResolvers/, 'ES2024 (Safari 17)', 'casse'],
  [/requestIdleCallback/, 'requestIdleCallback (absent de Safari)', 'casse'],
  [/showModal\s*\(|HTMLDialogElement/, '<dialog> (Safari 15.4)', 'casse'],
  [/\.inert\b/, 'inert (Safari 15.5)', 'casse'],
  [/(De)?CompressionStream/, 'CompressionStream (Safari 16.4)', 'casse'],
  [/OffscreenCanvas/, 'OffscreenCanvas (Safari 16.4)', 'casse'],
  [/createImageBitmap/, 'createImageBitmap (partiel avant Safari 15)', 'à vérifier'],
  [/showPicker\s*\(/, 'input.showPicker (Safari 16)', 'casse'],
  [/wakeLock/, 'Wake Lock (Safari 16.4)', 'casse'],
  [/BroadcastChannel/, 'BroadcastChannel (Safari 15.4)', 'casse'],
  [/adoptedStyleSheets|new CSSStyleSheet/, 'feuilles de style construites (Safari 16.4)', 'casse'],
  [/checkVisibility|scrollend/, 'API récentes (Safari 17+)', 'casse'],
  [/\.union\(|\.intersection\(|isWellFormed/, 'ES2024-2025 (Safari 17+)', 'casse'],
  [/import\.meta\.resolve/, 'import.meta.resolve (Safari 16.4)', 'casse'],
];
const CSS = [
  [/:has\(/, ':has() (Safari 15.4)', 'règle ignorée'],
  [/@container|\bcq[whib]\b|\d+cq[whib]/, 'container queries (Safari 16)', 'règle ignorée'],
  [/@layer/, '@layer (Safari 15.4)', 'règle ignorée'],
  [/color-mix\(/, 'color-mix (Safari 16.2)', 'règle ignorée'],
  [/\d+(dvh|svh|lvh|dvw|svw|lvw)\b/, 'unités dvh/svh (Safari 15.4)', 'règle ignorée'],
  [/@property/, '@property (Safari 16.4)', 'règle ignorée'],
  [/text-wrap\s*:/, 'text-wrap (Safari 17.4)', 'sans effet'],
  [/overscroll-behavior/, 'overscroll-behavior (Safari 16)', 'sans effet'],
  [/accent-color/, 'accent-color (Safari 15.4)', 'sans effet'],
  [/:focus-visible/, ':focus-visible (Safari 15.4)', 'règle ignorée'],
  [/subgrid/, 'subgrid (Safari 16)', 'règle ignorée'],
  [/content-visibility|scrollbar-gutter|margin-trim|font-size-adjust/, 'propriété récente', 'sans effet'],
  [/(^|[^-])backdrop-filter/, 'backdrop-filter sans préfixe -webkit- (et trop lourd pour l\'A8)', 'sans effet'],
  [/filter\s*:\s*blur/, 'flou (trop lourd pour l\'A8, D82)', 'lenteur'],
  [/\d+r?lh\b/, 'unité lh (Safari 16.4)', 'règle ignorée'],
];
const HTML = [
  [/<dialog/, '<dialog> (Safari 15.4)', 'casse'],
  [/\spopover[\s=>]/, 'popover (Safari 17)', 'casse'],
  [/\sinert[\s=>]/, 'inert (Safari 15.5)', 'casse'],
];

const findings = [];
const add = (file, line, what, level) => findings.push({ file, line, what, level });
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const ext = extname(file);
  if (ext === '.js' || ext === '.mjs') {
    // Syntaxe : ES2021 (Safari 15 la comprend presque entièrement) ; sinon on dit quoi.
    const regexes = [];
    let parsed = false;
    for (const sourceType of ['module', 'script']) {
      try {
        acorn.parse(text, { ecmaVersion: 2021, sourceType, allowAwaitOutsideFunction: true, onToken: (t) => { if (t.type.label === 'regexp') regexes.push(t); } });
        parsed = true;
        break;
      } catch (error) {
        if (sourceType === 'script') {
          let why = error.message;
          try {
            acorn.parse(text, { ecmaVersion: 2022, sourceType: 'module', allowAwaitOutsideFunction: true });
            why += ' — accepté en ES2022 : champs de classe (Safari 14.1+), méthodes privées (15), bloc static (16.4 : casse) ?';
          } catch { /* vraie erreur */ }
          add(file, error.loc ? error.loc.line : 0, `syntaxe : ${why}`, 'à vérifier');
        }
      }
    }
    if (parsed) {
      for (const r of regexes) if (/\(\?<[=!]/.test(r.value.pattern)) add(file, lineOf(text, r.start), `regex « lookbehind » /${r.value.pattern}/ (Safari 16.4 : erreur au chargement)`, 'casse');
      for (const r of regexes) if (r.value.flags.includes('d') || r.value.flags.includes('v')) add(file, lineOf(text, r.start), `drapeau de regex ${r.value.flags} (Safari 15+/17)`, 'casse');
    }
    if (/new RegExp\([^)]*\(\?<[=!]/.test(text)) add(file, 0, 'RegExp construite avec lookbehind', 'casse');
    const code = text.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [re, what, level] of JS) {
      const m = re.exec(code);
      if (m) add(file, lineOf(code, m.index), what, level);
    }
  } else if (ext === '.css') {
    const css = text.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [re, what, level] of CSS) {
      const m = re.exec(css);
      if (m) add(file, lineOf(css, m.index), what, level);
    }
    // Imbrication CSS (Safari 16.5) : une accolade ouverte dans un bloc qui n'est pas une @-règle.
    let depth = 0; let atDepth = []; let buffer = '';
    for (let i = 0; i < css.length; i += 1) {
      const c = css[i];
      if (c === '{') {
        const head = buffer.trim();
        if (depth > 0 && !atDepth.includes(depth - 1) && !/^(from|to|\d+%)/.test(head)) add(file, lineOf(css, i), `imbrication CSS « ${head.slice(0, 40)} » (Safari 16.5)`, 'règle ignorée');
        if (head.startsWith('@')) atDepth.push(depth);
        depth += 1; buffer = '';
      } else if (c === '}') {
        depth -= 1; atDepth = atDepth.filter((d) => d < depth); buffer = '';
      } else if (c === ';') buffer = '';
      else buffer += c;
    }
    // Propriétés qui demandent encore le préfixe -webkit- sur Safari 15.
    for (const [prop, prefixed] of [['user-select', '-webkit-user-select'], ['background-clip: text', '-webkit-background-clip'], ['hyphens', '-webkit-hyphens'], ['mask-image', '-webkit-mask-image']]) {
      const re = new RegExp(`(^|[^-])${prop.replace(' ', '\\s*')}`);
      const m = re.exec(css);
      if (m && !css.includes(prefixed)) add(file, lineOf(css, m.index), `${prop} sans ${prefixed}`, 'sans effet');
    }
  } else if (ext === '.html') {
    for (const [re, what, level] of HTML) {
      const m = re.exec(text);
      if (m) add(file, lineOf(text, m.index), what, level);
    }
  }
}

for (const f of findings) console.log(`${f.level.padEnd(14)} ${f.file}:${f.line}  ${f.what}`);
console.log(`\n${files.length} fichiers contrôlés ; ${findings.filter((f) => f.level === 'casse').length} problème(s) bloquant(s), ${findings.length} remarque(s) en tout.`);
process.exit(findings.some((f) => f.level === 'casse') ? 1 : 0);
