// Calendriers importés : un fichier .ics (Calendrier du Mac, horaire de cours…) lu une fois.
// Ses éléments s'affichent dans l'agenda en lecture seule. Pas de synchronisation :
// pour voir un changement fait dans Calendrier, on réimporte le fichier (il remplace l'ancien).
import { h, fill } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { dispatch } from '../../core/actions.js';
import { dayKey, whenText } from '../../core/dates.js';
import { all, isLive, isTrashed } from '../../data/repo.js';
import { openModal } from '../../ui/modal.js';
import { button, hint, notice, toggle } from '../../ui/page.js';
import { toast, toastError } from '../../ui/toast.js';
import { mediumDay, duration, minutes } from './model.js';
import { readCalendar } from './ics-read.js';
import { choices, field } from './editor.js';
import { COLORS, itemKey, seriesKey, applyChanges } from './calendars.js';

const MAX_FILE = 25 * 1024 * 1024;
// Un groupe de boutons ne doit pas être dans un <label> (un toucher activerait le premier).
const group = (label, control) => h('div', { class: 'field' }, h('span', null, label), control);

// Éléments importés, sous la même forme que ceux de l'agenda (pour l'affichage seulement).
// Les changements faits dans KOT (masquer, modifier) sont appliqués ici ; le fichier importé n'est pas touché.
export async function importedEvents() {
  const calendars = (await all('calendars')).filter((c) => isLive(c) && c.shown !== false);
  const list = [];
  calendars.forEach((c) => {
    const items = c.items || [];
    const count = new Map();
    items.forEach((it) => count.set(seriesKey(it), (count.get(seriesKey(it)) || 0) + 1));
    items.forEach((raw, i) => {
      const done = applyChanges(raw, c.changes);
      if (!done) return;
      const item = done.item;
      list.push({
        id: `cal:${c.id}:${i}`, title: item.title, category: 'imported', date: item.date, allDay: item.allDay,
        start: item.start, end: item.end, repeat: 'none', until: '', remind: false, note: done.note || '',
        imported: {
          calendar: c.name, color: c.color, place: item.place, calendarId: c.id, importedAt: c.importedAt,
          key: itemKey(raw), series: seriesKey(raw), repeated: count.get(seriesKey(raw)) > 1, changed: done.changed, original: raw,
        },
      });
    });
  });
  return list;
}

// Éléments venus d'ailleurs (calendrier importé, Études) : affichés, jamais déplacés ni envoyés.
export const isImported = (event) => Boolean(event && (event.imported || event.studies));

// Fiche d'un élément importé : le fichier reste intact ; on peut masquer ou modifier l'élément dans KOT.
export function openImportedSheet(o) {
  const event = o.event;
  const info = event.imported;
  const timed = !event.allDay;
  const tag = h('span', { class: 'choice static' }, h('i', { class: 'dot' }), info.calendar);
  tag.style.setProperty('--dot', info.color);
  const set = (key, change) => dispatch('calendars.setChange', { id: info.calendarId, key, change });
  openModal('Calendrier importé', (close) => [
    h('h3', null, event.title),
    h('p', null, `${mediumDay(o.date)} · ${timed ? `${event.start} – ${event.end} (${duration(minutes(event.end) - minutes(event.start))})` : 'toute la journée'}`),
    info.place ? h('p', null, `Lieu : ${info.place}`) : null,
    event.note ? h('p', null, `Note : ${event.note}`) : null,
    info.changed ? notice(`Modifié dans KOT (original : ${info.original.title}${timed ? `, ${info.original.start} – ${info.original.end}` : ''}).`) : null,
    h('div', { class: 'actions' }, tag),
    h('div', { class: 'actions' },
      button('Modifier', () => { close(); openImportedEditor(o); }, { kind: 'secondary', symbol: 'edit', 'data-action': 'imported-edit' }),
      button(info.repeated ? 'Masquer ce jour-là' : 'Masquer', () => {
        set(info.key, { hidden: true }).then(() => {
          close();
          toast('Élément masqué.', { actionLabel: 'Annuler', onAction: () => set(info.key, null).catch(toastError) });
        }).catch(toastError);
      }, { kind: 'secondary', 'data-action': 'imported-hide' }),
      info.repeated ? button('Masquer toute la série', () => {
        set(info.series, { hidden: true }).then(() => {
          close();
          toast('Série masquée.', { actionLabel: 'Annuler', onAction: () => set(info.series, null).catch(toastError) });
        }).catch(toastError);
      }, { kind: 'secondary', 'data-action': 'imported-hide-series' }) : null,
      info.changed ? button('Rétablir l\'original', () => {
        Promise.all([set(info.key, null), info.repeated ? set(info.series, null) : null]).then(close).catch(toastError);
      }, { kind: 'secondary', 'data-action': 'imported-reset' }) : null),
    hint(`Importé ${whenText(info.importedAt)}. Masquer ou modifier ici ne change que KOT (le fichier et Calendrier restent tels quels) ; ces changements sont gardés quand tu réimportes le fichier.`),
    h('div', { class: 'actions end' },
      button('Calendriers importés', () => { close(); openCalendars(); }, { kind: 'secondary' }),
      button('Fermer', close, { kind: 'secondary' })),
  ]);
}

// Modifier un élément importé : titre, heures, note ; pour ce jour-là ou toute la série.
function openImportedEditor(o) {
  const event = o.event;
  const info = event.imported;
  let scope = 'one';
  const title = h('input', { type: 'text', maxlength: '160', value: event.title, 'aria-label': 'Titre' });
  const start = h('input', { type: 'time', step: '300', value: event.start, 'aria-label': 'Début' });
  const end = h('input', { type: 'time', step: '300', value: event.end, 'aria-label': 'Fin' });
  const note = h('input', { type: 'text', maxlength: '500', value: event.note || '', placeholder: 'Note (facultatif)', 'aria-label': 'Note' });
  openModal('Modifier dans KOT', (close) => {
    const problem = h('p', { class: 'notice ko', hidden: true });
    return [
      field('Titre', title),
      event.allDay ? null : h('div', { class: 'fields' }, field('Début', start), field('Fin', end)),
      note,
      info.repeated ? group('Appliquer à', choices([['one', 'Ce jour-là'], ['all', 'Toute la série']], scope, (v) => { scope = v; }, 'Appliquer à')) : null,
      problem,
      h('div', { class: 'actions end' },
        button('Fermer', close, { kind: 'secondary' }),
        button('Enregistrer', async () => {
          const change = { title: title.value !== info.original.title ? title.value : '', note: note.value };
          if (!event.allDay && (start.value !== info.original.start || end.value !== info.original.end)) { change.start = start.value; change.end = end.value; }
          try {
            await dispatch('calendars.setChange', { id: info.calendarId, key: scope === 'all' ? info.series : info.key, change });
            close();
          } catch (e) {
            problem.hidden = false;
            problem.textContent = `Non enregistré : ${e.message}`;
          }
        }, { 'data-action': 'imported-save' })),
    ];
  });
  title.focus();
}

async function readFile(file) {
  if (file.size > MAX_FILE) throw new Error(`Fichier trop gros (${Math.round(file.size / 1048576)} Mo ; 25 Mo au plus).`);
  if (!file.size) throw new Error('Ce fichier est vide : réexporte le calendrier depuis le Mac.');
  const content = typeof file.text === 'function' ? await file.text() : await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.readAsText(file);
  });
  return readCalendar(content, { today: dayKey() });
}

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

function summaryLines(result) {
  const s = result.stats;
  const lines = [
    `${plural(result.items.length, 'élément', 'éléments')} entre le ${mediumDay(result.from)} et le ${mediumDay(result.to)}.`,
  ];
  if (s.repeating) lines.push(`${plural(s.repeating, 'série répétée', 'séries répétées')}, développée${s.repeating > 1 ? 's' : ''} jour par jour.`);
  const ignored = [];
  if (s.kot) ignored.push(`${s.kot} envoyé${s.kot > 1 ? 's' : ''} depuis KOT (déjà dans ton agenda)`);
  if (s.cancelled) ignored.push(`${s.cancelled} annulé${s.cancelled > 1 ? 's' : ''}`);
  if (s.outside) ignored.push(`${s.outside} hors de cette période`);
  if (s.unsupported) ignored.push(`${s.unsupported} répétition${s.unsupported > 1 ? 's' : ''} non reconnue${s.unsupported > 1 ? 's' : ''} (seule la première date est gardée)`);
  if (s.invalid) ignored.push(`${s.invalid} illisible${s.invalid > 1 ? 's' : ''}`);
  if (ignored.length) lines.push(`Ignorés : ${ignored.join(', ')}.`);
  if (s.cut) lines.push(`${s.cut} éléments en trop n'ont pas été gardés.`);
  return lines;
}

// Aperçu puis confirmation. target : calendrier à remplacer (réimport), sinon proposé d'après le nom.
async function preview(file, target) {
  const result = await readFile(file);
  const calendars = (await all('calendars')).filter(isLive);
  const proposed = target || calendars.find((c) => result.name && c.name === result.name) || null;
  const value = {
    name: (target && target.name) || result.name || file.name.replace(/\.ics$/i, '') || 'Calendrier',
    color: (proposed && proposed.color) || COLORS[calendars.length % COLORS.length][0],
    replace: proposed ? proposed.id : '',
  };
  const name = h('input', { type: 'text', maxlength: '80', value: value.name, 'aria-label': 'Nom du calendrier', autocomplete: 'off' });
  openModal('Importer un calendrier', (close) => {
    const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
    const go = button('Importer', async () => {
      go.disabled = true;
      const fields = { name: name.value, color: value.color, file: file.name, items: result.items, from: result.from, to: result.to };
      try {
        if (value.replace) await dispatch('calendars.replace', { id: value.replace, fields });
        else await dispatch('calendars.add', fields);
        close();
        toast(`${plural(result.items.length, 'élément importé', 'éléments importés')} dans l'agenda.`);
      } catch (e) {
        go.disabled = false;
        problem.hidden = false;
        problem.textContent = `Non importé : ${e.message}`;
      }
    });
    go.disabled = !result.items.length;
    return [
      h('p', null, h('strong', null, file.name)),
      ...summaryLines(result).map((line) => h('p', null, line)),
      result.items.length ? null : notice('Rien à afficher dans cette période.', 'ko'),
      field('Nom dans l\'agenda', name),
      group('Couleur', choices(COLORS.map(([c, label]) => [c, label, c]), value.color, (c) => { value.color = c; }, 'Couleur')),
      proposed ? group('Ce calendrier existe déjà', choices([[proposed.id, `Remplacer « ${proposed.name} »`], ['', 'Garder les deux']], value.replace, (v) => { value.replace = v; }, 'Remplacer')) : null,
      hint('Les éléments importés sont en lecture seule. Tes propres éléments de l\'agenda ne changent pas.'),
      problem,
      h('div', { class: 'actions end' }, button('Annuler', close, { kind: 'secondary' }), go),
    ];
  });
}

// Le message d'échec reste affiché (un message bref disparaît trop vite pour être lu).
let report = (e) => toastError(e);
function filePicker(label, target) {
  const input = h('input', { type: 'file', 'aria-label': label });
  input.addEventListener('change', () => {
    const file = input.files[0];
    input.value = '';
    if (file) preview(file, target).catch((e) => report(e, file));
  });
  return input;
}

// Gestion : liste, afficher ou masquer, réimporter, supprimer.
export function openCalendars() {
  let off = null;
  const body = h('div', { class: 'flow' });
  const problem = h('p', { class: 'notice ko', hidden: true, 'aria-live': 'assertive' });
  report = (e, file) => {
    problem.hidden = false;
    problem.textContent = `${file ? `« ${file.name} » : ` : ''}${e.message}`;
  };
  openModal('Calendriers importés', (close) => {
    async function paint() {
      const rows = await all('calendars');
      const live = rows.filter(isLive).sort((a, b) => a.name.localeCompare(b.name));
      const trashed = rows.filter(isTrashed).slice(0, 10);
      fill(body,
        live.length ? h('ul', { class: 'entries calendars' }, live.map((c) => {
          const dot = h('i', { class: 'dot' });
          dot.style.setProperty('--dot', c.color);
          return h('li', null,
            h('div', null, h('strong', null, dot, ' ', c.name),
              h('small', null, `${plural((c.items || []).length, 'élément', 'éléments')} · importé ${whenText(c.importedAt)}${c.file ? ` · ${c.file}` : ''}${Object.keys(c.changes || {}).length ? ` · ${plural(Object.keys(c.changes).length, 'changement', 'changements')} dans KOT` : ''}`)),
            h('div', { class: 'actions' },
              toggle(`Afficher ${c.name}`, c.shown !== false, (v) => dispatch('calendars.setShown', { id: c.id, shown: v }).catch(toastError)),
              h('label', { class: 'btn secondary file-btn' }, 'Réimporter', filePicker(`Réimporter ${c.name}`, c)),
              Object.keys(c.changes || {}).length ? button('Tout rétablir', () => dispatch('calendars.setChange', { id: c.id, all: true }).then(() => toast('Éléments masqués et modifiés rétablis.')).catch(toastError), { kind: 'secondary', 'data-action': 'calendar-reset' }) : null,
              button('Supprimer', async () => {
                try {
                  await dispatch('calendars.trash', { id: c.id });
                  toast(`« ${c.name} » retiré de l'agenda.`, { actionLabel: 'Annuler', onAction: () => dispatch('calendars.restore', { id: c.id }).catch(toastError) });
                } catch (e) { toastError(e); }
              }, { kind: 'danger' })));
        })) : h('p', null, 'Aucun calendrier importé pour l\'instant.'),
        h('h3', null, 'Importer un fichier .ics'),
        h('ol', { class: 'howto' },
          h('li', null, 'Sur le Mac, dans Calendrier : touche le nom d\'un calendrier dans la liste de gauche.'),
          h('li', null, 'Menu Fichier > Exporter > Exporter… : un fichier .ics est créé (un par calendrier).'),
          h('li', null, 'Envoie-le sur l\'iPad (AirDrop vers Fichiers, ou iCloud Drive).'),
          h('li', null, 'Ici, choisis ce fichier. Un horaire de cours au format .ics fonctionne de la même façon.')),
        problem,
        h('label', { class: 'btn file-btn' }, 'Choisir un fichier .ics', filePicker('Choisir un fichier de calendrier')),
        hint('Pas de synchronisation : après un changement dans Calendrier, réimporte le fichier. L\'ancien est alors remplacé.'),
        trashed.length ? h('h3', null, 'Retirés récemment') : null,
        trashed.length ? h('ul', { class: 'entries' }, trashed.map((c) => h('li', null, h('div', null, h('span', null, c.name)),
          button('Remettre', () => dispatch('calendars.restore', { id: c.id }).catch(toastError), { kind: 'secondary' })))) : null,
        h('div', { class: 'actions end' }, button('Fermer', close, { kind: 'secondary' })));
    }
    off = on('data', (store) => { if (store === 'calendars') paint().catch(toastError); });
    paint().catch(toastError);
    return body;
  }, () => { if (off) off(); report = (e) => toastError(e); });
}
