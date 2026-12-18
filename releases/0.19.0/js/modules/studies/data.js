// Études : lecture de toutes les rubriques et choix de la période affichée.
import { all, isLive, isTrashed } from '../../data/repo.js';
import { config } from './model.js';

export const STORES = ['periods', 'subjects', 'sessions', 'chapters', 'works', 'evals'];

export async function loadStudies() {
  const rows = await Promise.all(STORES.map((s) => all(s)));
  const out = {};
  STORES.forEach((s, i) => { out[s] = rows[i].filter(isLive); });
  out.trashed = [].concat(...STORES.map((s, i) => rows[i].filter(isTrashed).map((r) => ({ store: s, record: r }))))
    .sort((a, b) => b.record.deletedAt - a.record.deletedAt);
  const settings = config();
  const periods = out.periods.slice().sort((a, b) => (b.from || '').localeCompare(a.from || '') || b.createdAt - a.createdAt);
  out.periods = periods;
  out.period = periods.find((p) => p.id === settings.period) || periods[0] || null;
  const inPeriod = (s) => !out.period || !s.period || s.period === out.period.id;
  out.allSubjects = out.subjects;
  out.subjects = out.subjects.filter((s) => !s.archived && inPeriod(s)).sort((a, b) => a.name.localeCompare(b.name));
  out.archived = out.allSubjects.filter((s) => s.archived || !inPeriod(s)).sort((a, b) => a.name.localeCompare(b.name));
  out.settings = settings;
  return out;
}

// Les données d'une seule matière (pour les calculs).
export const only = (data, subjectId) => ({
  sessions: data.sessions.filter((s) => s.subject === subjectId),
  chapters: data.chapters.filter((c) => c.subject === subjectId),
  works: data.works.filter((w) => w.subject === subjectId),
  evals: data.evals.filter((e) => e.subject === subjectId),
});

export const isStudyStore = (store) => STORES.includes(store);
