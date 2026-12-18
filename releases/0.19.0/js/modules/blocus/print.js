// PDF du planning du blocus (0.19.0) : une page A4 paysage par semaine, dessinée dans un canevas
// puis assemblée en PDF (images JPEG). Rien n'est envoyé sur Internet ; le fichier part par la feuille
// de partage (Fichiers, impression AirPrint, AirDrop…), comme une sauvegarde.
import { h, fill } from '../../core/dom.js';
import { openModal } from '../../ui/modal.js';
import { button, hint } from '../../ui/page.js';
import { toastError } from '../../ui/toast.js';
import { shareFile } from '../../ui/share.js';
import { shortDate } from '../studies/ui.js';
import { daysOf, dayGrid, gridOf, specialOf, specialLabel, layoutDay, timeScale, topicLabel, nextDay, minutesOf } from './grid.js';
import { goalText } from './calendar.js';

const W = 1684;
const H = 1190;
const FONT = '-apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif';

function weeks(blocus) {
  const days = daysOf(blocus);
  const first = new Date(`${days[0]}T12:00:00`);
  let monday = nextDay(days[0], -((first.getDay() + 6) % 7));
  const out = [];
  while (monday <= blocus.to) {
    const week = [];
    for (let i = 0; i < 7; i += 1) week.push(nextDay(monday, i));
    out.push(week);
    monday = nextDay(monday, 7);
  }
  return out;
}

function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function drawWeek(canvas, plan, week) {
  const ctx = canvas.getContext('2d');
  const { blocus } = plan;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  const left = 40;
  const top = 40;
  ctx.fillStyle = '#1d1d2b';
  ctx.font = `bold 34px ${FONT}`;
  ctx.fillText(fit(ctx, blocus.name, 1000), left, top + 30);
  ctx.font = `24px ${FONT}`;
  ctx.fillStyle = '#555';
  const inside = week.filter((d) => d >= blocus.from && d <= blocus.to);
  ctx.fillText(`Semaine du ${shortDate(inside[0])} au ${shortDate(inside[inside.length - 1])}`, left, top + 64);
  const timesW = 86;
  const headH = 70;
  const gridTop = top + 90;
  const colW = (W - left * 2 - timesW) / 7;
  const scale = timeScale(gridOf(blocus));
  const specials = (blocus.special || []).flatMap((s) => s.grid);
  const y0 = Math.min(scale.top, ...specials.map((c) => scale.at(c.start)));
  const y1 = Math.max(scale.bottom, ...specials.map((c) => scale.at(c.end)));
  const k = (H - gridTop - headH - 50) / Math.max(1, y1 - y0);
  const y = (t) => gridTop + headH + (scale.at(t) - y0) * k;
  // Heures
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = '#777';
  gridOf(blocus).forEach((c) => ctx.fillText(c.start.replace(/^0/, ''), left, y(c.start) + 18));
  week.forEach((day, i) => {
    const x = left + timesW + i * colW;
    const inBlocus = day >= blocus.from && day <= blocus.to;
    const special = specialOf(blocus, day);
    ctx.fillStyle = inBlocus ? '#f3f1fb' : '#f6f6f6';
    ctx.fillRect(x + 3, gridTop, colW - 6, headH - 6);
    ctx.fillStyle = inBlocus ? '#1d1d2b' : '#aaa';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText(fit(ctx, new Date(`${day}T12:00:00`).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' }), colW - 20), x + 12, gridTop + 28);
    const exams = plan.exams.filter((e) => e.record.date === day);
    ctx.font = `18px ${FONT}`;
    const sub = [special ? specialLabel(special) : '', ...exams.map((e) => `Examen ${e.subject.code || e.subject.name}${e.record.start ? ` ${e.record.start}` : ''}`)].filter(Boolean).join(' · ');
    if (sub) { ctx.fillStyle = exams.length ? '#c0264b' : '#555'; ctx.fillText(fit(ctx, sub, colW - 20), x + 12, gridTop + 54); }
    if (!inBlocus) return;
    const grid = dayGrid(blocus, day);
    const { cells } = layoutDay(grid, plan.blocks.filter((b) => b.date === day));
    cells.forEach((cell) => {
      const cy = y(cell.case.start);
      const ch = Math.max(14, y(cell.case.end) - cy);
      ctx.strokeStyle = '#dddde6';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 4, cy + 2, colW - 8, ch - 4);
      cell.items.forEach((b, n) => {
        const share = ch / cell.items.length;
        const by = cy + 2 + n * share;
        const bh = share - 4;
        if (b.kind === 'pause') {
          ctx.fillStyle = '#efeff3';
          ctx.fillRect(x + 4, by, colW - 8, bh);
          if (bh > 18) {
            ctx.fillStyle = '#888';
            ctx.font = `17px ${FONT}`;
            ctx.fillText(fit(ctx, b.label || 'Pause', colW - 24), x + 12, by + Math.min(bh - 4, 20));
          }
          return;
        }
        const s = plan.bySubject.get(b.subject);
        const color = s ? s.color : '#999999';
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = color;
        ctx.fillRect(x + 4, by, colW - 8, bh);
        ctx.globalAlpha = 1;
        ctx.fillRect(x + 4, by, 7, bh);
        ctx.fillStyle = '#1d1d2b';
        ctx.font = `bold 21px ${FONT}`;
        let ty = by + 24;
        ctx.fillText(fit(ctx, `${s ? (s.code || s.name) : '?'}${b.done ? ' ✓' : ''}`, colW - 26), x + 16, ty);
        ctx.font = `17px ${FONT}`;
        const lines = [];
        if (b.topic) lines.push(topicLabel(b.topic));
        b.chapters.map((id) => plan.chapters.get(id)).filter(Boolean).forEach((c) => {
          const goal = goalText(b, c.id);
          lines.push(`${c.title}${goal ? ` (${goal})` : ''}`);
        });
        if (!(b.start === cell.case.start && b.end === cell.case.end)) lines.unshift(`${b.start}–${b.end}`);
        lines.forEach((line) => {
          if (ty + 22 > by + bh) return;
          ty += 21;
          ctx.fillText(fit(ctx, line, colW - 26), x + 16, ty);
        });
      });
    });
    if (special && !grid.length) {
      ctx.fillStyle = '#999';
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillText(fit(ctx, specialLabel(special), colW - 24), x + 12, gridTop + headH + 40);
    }
  });
  ctx.fillStyle = '#999';
  ctx.font = `16px ${FONT}`;
  ctx.fillText('KOT · planning du blocus', left, H - 20);
}

// Assemblage PDF : une image JPEG pleine page par semaine (format très simple, lisible partout).
function pdfFrom(jpegs) {
  const enc = (text) => { const out = new Uint8Array(text.length); for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 255; return out; };
  const chunks = [];
  let size = 0;
  const offsets = [];
  const push = (part) => { const bytes = typeof part === 'string' ? enc(part) : part; chunks.push(bytes); size += bytes.length; };
  const obj = (n, body, stream) => {
    offsets[n] = size;
    push(`${n} 0 obj\n${body}\n`);
    if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
    push('endobj\n');
  };
  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  const pages = jpegs.map((_, i) => 3 + i * 3);
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${pages.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  jpegs.forEach((img, i) => {
    const n = 3 + i * 3;
    const content = 'q 842 0 0 595 0 0 cm /Im0 Do Q';
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    obj(n + 1, `<< /Length ${content.length} >>`, enc(content));
    obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>`, img);
  });
  const xref = size;
  const count = 3 + jpegs.length * 3;
  let table = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let n = 1; n < count; n += 1) table += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  push(table);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let at = 0;
  chunks.forEach((c) => { out.set(c, at); at += c.length; });
  return out;
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 30));
export async function buildPdf(plan, progress = () => {}) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const list = weeks(plan.blocus);
  const jpegs = [];
  for (let i = 0; i < list.length; i += 1) {
    progress(i, list.length);
    drawWeek(canvas, plan, list[i]);
    const b64 = canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
    const raw = atob(b64);
    const bytes = new Uint8Array(raw.length);
    for (let j = 0; j < raw.length; j += 1) bytes[j] = raw.charCodeAt(j);
    jpegs.push(bytes);
    await pause();
  }
  canvas.width = 1;
  canvas.height = 1;
  const name = `Planning ${plan.blocus.name}`.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60) || 'Planning du blocus';
  return new File([pdfFrom(jpegs)], `${name}.pdf`, { type: 'application/pdf' });
}

// Fenêtre : préparer le PDF (quelques secondes), puis le partager d'un toucher.
export function openPrint(ctx) {
  const plan = { blocus: ctx.blocus, blocks: ctx.blocks, exams: ctx.exams, bySubject: ctx.bySubject, chapters: ctx.chapters };
  const count = weeks(ctx.blocus).length;
  openModal('PDF du planning', (close) => {
    const status = h('p', { class: 'hint', 'aria-live': 'polite' }, `${count} page${count > 1 ? 's' : ''} (une par semaine), format A4 paysage.`);
    const actions = h('div', { class: 'actions end' });
    let file = null;
    const shareBtn = button('Partager ou enregistrer', () => {
      if (!file) return;
      // Le partage part directement du toucher (fichier déjà prêt).
      shareFile(file, { asText: false }).then((outcome) => {
        if (outcome === 'downloaded') status.textContent = 'PDF téléchargé.';
      }).catch(toastError);
    }, { 'data-action': 'pdf-share' });
    const make = button('Préparer le PDF', async () => {
      make.disabled = true;
      try {
        file = await buildPdf(plan, (i, n) => { status.textContent = `Page ${i + 1} sur ${n}…`; });
        status.textContent = `PDF prêt (${Math.max(1, Math.round(file.size / 1024))} Ko). Touche « Partager ou enregistrer » : Enregistrer dans Fichiers, Imprimer ou AirDrop.`;
        fill(actions, button('Fermer', close, { kind: 'secondary' }), shareBtn);
      } catch (e) {
        make.disabled = false;
        status.textContent = `PDF impossible : ${e.message}`;
      }
    }, { 'data-action': 'pdf-make' });
    fill(actions, button('Fermer', close, { kind: 'secondary' }), make);
    return [hint('Le planning tel qu\'il est maintenant : sessions, chapitres, pauses, jours spéciaux et examens.'), status, actions];
  });
}

export const _test = { weeks, pdfFrom, minutesOf };
