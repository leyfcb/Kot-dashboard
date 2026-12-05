// Calendriers importés : contrôle des données (calcul pur, aucune écriture).
export const COLORS = [
  ['#c9d3e6', 'Gris bleu'], ['#a9d1f5', 'Bleu'], ['#f6c7a1', 'Orange'],
  ['#bfe6b0', 'Vert'], ['#e6c3ec', 'Mauve'], ['#f3e19a', 'Jaune'],
];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;
const text = (value, max) => String(value || '').trim().slice(0, max);

function cleanItem(item) {
  if (!item || !DAY.test(item.date)) return null;
  const allDay = item.allDay === true;
  if (!allDay && (!HOUR.test(item.start) || !HOUR.test(item.end) || item.end <= item.start)) return null;
  return {
    date: item.date, allDay, start: allDay ? '' : item.start, end: allDay ? '' : item.end,
    title: text(item.title, 160) || 'Sans titre', place: text(item.place, 200), uid: text(item.uid, 300),
  };
}

export function cleanCalendar(fields) {
  const name = text(fields.name, 80);
  if (!name) throw new Error('Donne un nom à ce calendrier.');
  if (!Array.isArray(fields.items)) throw new Error('Aucun élément à importer.');
  return {
    name,
    color: COLORS.some(([c]) => c === fields.color) ? fields.color : COLORS[0][0],
    file: text(fields.file, 120),
    items: fields.items.map(cleanItem).filter(Boolean).slice(0, 6000),
    from: DAY.test(fields.from) ? fields.from : '',
    to: DAY.test(fields.to) ? fields.to : '',
    importedAt: Date.now(),
  };
}
