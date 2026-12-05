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
import { COLORS } from './calendars.js';

const MAX_FILE = 25 * 1024 * 1024;
// Un groupe de boutons ne doit pas être dans un <label> (un toucher activerait le premier).
const group = (label, control) => h('div', { class: 'field' }, h('span', null, label), control);

// Éléments importés, sous la même forme que ceux de l'agenda (pour l'affichage seulement).
export async function importedEvents() {
  const calendars = (await all('calendars')).filter((c) => isLive(c) && c.shown !== false);
  const list = [];
  calendars.forEach((c) => (c.items || []).forEach((item, i) => list.push({
    id: `cal:${c.id}:${i}`, title: item.title, category: 'imported', date: item.date, allDay: item.allDay,
    start: item.start, end: item.end, repeat: 'none', until: '', remind: false, note: '',
    imported: { calendar: c.name, color: c.color, place: item.place, calendarId: c.id, importedAt: c.importedAt },
  })));
  return list;
}

// Éléments venus d'ailleurs (calendrier importé, Études) : affichés, jamais déplacés ni envoyés.
export const isImported = (event) => Boolean(event && (event.imported || event.studies));

// Fiche d'un élément importé : lecture seule.
export function openImportedSheet(o) {
  const event = o.event;
  const timed = !event.allDay;
  const tag = h('span', { class: 'choice static' }, h('i', { class: 'dot' }), event.imported.calendar);
  tag.style.setProperty('--dot', event.imported.color);
  openModal('Calendrier importé', (close) => [
    h('h3', null, event.title),
    h('p', null, `${mediumDay(o.date)} · ${timed ? `${event.start} – ${event.end} (${duration(minutes(event.end) - minutes(event.start))})` : 'toute la journée'}`),
    event.imported.place ? h('p', null, `Lieu : ${event.imported.place}`) : null,
    h('div', { class: 'actions' }, tag),
    hint(`Importé ${whenText(event.imported.importedAt)}. Pour le modifier, change-le dans Calendrier, puis réimporte le fichier.`),
    h('div', { class: 'actions end' },
      button('Calendriers importés', () => { close(); openCalendars(); }, { kind: 'secondary' }),
      button('Fermer', close, { kind: 'secondary' })),
  ]);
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
              h('small', null, `${plural((c.items || []).length, 'élément', 'éléments')} · importé ${whenText(c.importedAt)}${c.file ? ` · ${c.file}` : ''}`)),
            h('div', { class: 'actions' },
              toggle(`Afficher ${c.name}`, c.shown !== false, (v) => dispatch('calendars.setShown', { id: c.id, shown: v }).catch(toastError)),
              h('label', { class: 'btn secondary file-btn' }, 'Réimporter', filePicker(`Réimporter ${c.name}`, c)),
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
