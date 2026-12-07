// Actions des Études. Suppressions = corbeille (annulables) ; réglages journalisés.
import { defineAction } from './actions.js';
import { add, update, trash, untrash } from '../data/repo.js';
import { data } from '../data/db.js';
import { getSetting, setSetting } from '../data/settings.js';
import {
  cleanPeriod, cleanSubject, cleanSession, cleanChapter, cleanWork, cleanEval, config,
} from '../modules/studies/model.js';
import { cleanSlots } from '../modules/studies/slots.js';

// Contrôle avant écriture (une erreur levée pendant l'écriture ne remonterait pas proprement).
async function merged(store, id, change, clean) {
  const current = await data.get(store, id);
  if (!current) throw new Error('Élément introuvable.');
  const next = clean({ ...current, ...change(current) });
  return update(store, id, () => next);
}

function crud(store, clean) {
  defineAction(`${store}.add`, { run: (fields) => add(store, clean(fields)) });
  defineAction(`${store}.update`, {
    run: ({ id, fields }) => merged(store, id, () => fields, clean),
  });
  defineAction(`${store}.trash`, { run: ({ id }) => trash(store, id) });
  defineAction(`${store}.restore`, { run: ({ id }) => untrash(store, id) });
}

export function registerStudiesActions() {
  crud('periods', cleanPeriod);
  crud('subjects', cleanSubject);
  crud('sessions', cleanSession);
  crud('chapters', cleanChapter);
  crud('works', cleanWork);
  crud('evals', cleanEval);

  // Une case d'une séance (assisté, notes prises…). value : vrai ou faux.
  defineAction('sessions.check', {
    run: ({ id, step, value }) => update('sessions', id, (current) => {
      const checks = { ...(current.checks || {}) };
      if (value) checks[step] = true;
      else delete checks[step];
      return { checks, absent: value && current.absent ? false : current.absent };
    }),
  });
  defineAction('sessions.setAbsent', { run: ({ id, absent }) => update('sessions', id, () => ({ absent: absent === true })) });

  // Séances venues d'un calendrier importé : ajoutées, ou mises à jour (date, heures, titre) sans toucher aux cases.
  defineAction('sessions.sync', {
    async run({ create, change }) {
      const made = [];
      for (const fields of create) made.push((await add('sessions', cleanSession(fields))).id);
      for (const { id, fields } of change) {
        await update('sessions', id, (current) => ({ date: fields.date, start: fields.start, end: fields.end, title: fields.title || current.title }));
      }
      return { made };
    },
  });
  // Évaluations venues d'un calendrier importé (examens) : ajoutées, ou mises à jour (date, heure, titre).
  // Chapitres, résultat et note restent.
  defineAction('evals.sync', {
    async run({ create, change }) {
      const made = [];
      for (const fields of create) made.push((await add('evals', cleanEval(fields))).id);
      for (const { id, fields } of change) {
        await merged('evals', id, (current) => ({ date: fields.date, start: fields.start, title: fields.title || current.title }), cleanEval);
      }
      return { made };
    },
  });
  defineAction('evals.removeMany', {
    async run({ ids }) {
      for (const id of ids) await trash('evals', id);
      return true;
    },
  });
  defineAction('sessions.removeMany', {
    async run({ ids }) {
      for (const id of ids) await trash('sessions', id);
      return true;
    },
  });

  defineAction('chapters.setState', { run: ({ id, state }) => merged('chapters', id, () => ({ state }), cleanChapter) });
  defineAction('works.toggleStep', {
    run: ({ id, step }) => merged('works', id, (current) => ({ steps: current.steps.map((s) => (s.id === step ? { ...s, done: !s.done } : s)) }), cleanWork),
  });
  defineAction('works.setSubmitted', { run: ({ id, submitted }) => update('works', id, () => ({ submitted: submitted === true })) });

  // Créneaux proposés (séances de cours, blocus, pauses) : un réglage journalisé.
  defineAction('slots.set', {
    check: (values) => cleanSlots(values),
    key: () => 'slots',
    current: () => getSetting('slots', {}),
    describe: () => 'Créneaux modifiés',
    async run(values) {
      await setSetting('slots', values);
      return true;
    },
    revert: (previous) => setSetting('slots', previous),
  });

  // Table des matières rapide : plusieurs chapitres d'un coup (sous-parties après leur chapitre).
  defineAction('chapters.addMany', {
    async run({ subject, items, start = 0 }) {
      const made = [];
      let parent = '';
      let order = start;
      for (const item of items) {
        const record = await add('chapters', cleanChapter({ subject, title: item.title, parent: item.sub ? parent : '', state: 'todo', order }));
        order += 1;
        if (!item.sub) parent = record.id;
        made.push(record.id);
      }
      return { made };
    },
  });

  defineAction('studies.set', {
    check: (values) => config({ ...getSetting('studies', {}), ...values }),
    key: () => 'studies',
    current: () => getSetting('studies', {}),
    describe: () => 'Réglages des études modifiés',
    async run(values) {
      await setSetting('studies', values);
      return true;
    },
    revert: (previous) => setSetting('studies', previous),
  });
}
