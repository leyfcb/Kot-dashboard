// Ce que les Études montrent dans l'agenda (lecture seule, D40) : séances saisies à la main avec heures,
// évaluations, travaux à rendre. Les séances venues d'un calendrier importé y sont déjà par ce calendrier.
import { all, isLive } from '../../data/repo.js';

const pseudo = (id, fields, studies) => ({ id, repeat: 'none', until: '', remind: false, note: '', ...fields, studies });

export async function studyEvents() {
  const [subjects, sessions, evals, works] = await Promise.all(['subjects', 'sessions', 'evals', 'works'].map((s) => all(s)));
  const live = new Map(subjects.filter((s) => isLive(s) && !s.archived).map((s) => [s.id, s]));
  const out = [];
  const tag = (kind, record, s) => ({ kind, id: record.id, subject: s.id, color: s.color, label: s.code || s.name });
  sessions.filter((x) => isLive(x) && !x.uid && x.start && x.end && live.has(x.subject)).forEach((x) => {
    const s = live.get(x.subject);
    const activity = s.activities.find((a) => a.id === x.activity);
    out.push(pseudo(`study:s:${x.id}`, { title: x.title || `${s.code || s.name} · ${activity ? activity.label : 'Séance'}`, category: 'course', date: x.date, allDay: false, start: x.start, end: x.end }, tag('session', x, s)));
  });
  evals.filter((x) => isLive(x) && live.has(x.subject)).forEach((x) => {
    const s = live.get(x.subject);
    const title = `${x.kind === 'exam' ? 'Examen' : 'Interro'} · ${s.code || s.name}${x.title ? ` · ${x.title}` : ''}`;
    if (x.start) {
      const [hh, mm] = x.start.split(':').map(Number);
      const endMin = Math.min(hh * 60 + mm + 60, 23 * 60 + 59);
      const end = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
      out.push(pseudo(`study:e:${x.id}`, { title, category: 'exam', date: x.date, allDay: false, start: x.start, end }, tag('eval', x, s)));
    } else out.push(pseudo(`study:e:${x.id}`, { title, category: 'exam', date: x.date, allDay: true, start: '', end: '' }, tag('eval', x, s)));
  });
  works.filter((x) => isLive(x) && !x.submitted && x.due && live.has(x.subject)).forEach((x) => {
    const s = live.get(x.subject);
    out.push(pseudo(`study:w:${x.id}`, { title: `À rendre · ${x.title}`, category: 'study', date: x.due, allDay: true, start: '', end: '' }, tag('work', x, s)));
  });
  return out;
}

export const openStudyItem = (event) => { window.location.hash = `#/etudes/${event.studies.subject}`; };
