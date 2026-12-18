// Ce que l'agenda affiche, gardé tant que l'application reste ouverte.
export const view = { mode: '', day: '', placing: null };

export function focusDay(day, mode = 'day') {
  view.day = day;
  view.mode = mode;
}
