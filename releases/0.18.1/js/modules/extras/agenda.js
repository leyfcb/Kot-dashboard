// Rendez-vous administratifs dans l'agenda (lecture seule, comme les Études, D40) : toucher = ouvrir les Extras.
import { all, isLive } from '../../data/repo.js';

export async function appointmentEvents() {
  const list = (await all('appointments')).filter((a) => isLive(a) && !a.done);
  return list.map((a) => {
    const timed = Boolean(a.start);
    let end = '';
    if (timed) {
      const [hh, mm] = a.start.split(':').map(Number);
      const m = Math.min(hh * 60 + mm + 60, 23 * 60 + 59);
      end = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    }
    return {
      id: `extra:a:${a.id}`, repeat: 'none', until: '', remind: false, note: a.note,
      title: `Rendez-vous · ${a.title}`, category: 'personal', date: a.date, allDay: !timed, start: timed ? a.start : '', end,
      studies: { kind: 'appointment', id: a.id, color: '#c4d97a', label: 'Rendez-vous' },
    };
  });
}
