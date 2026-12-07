#!/usr/bin/env python3
"""Tests ciblés des graphiques de progression (releases/0.6.0/js/ui/charts.js).

Les graphiques sont ajoutés par le test dans l'application réelle (données d'exemple), CSP active.
Limite : Chromium, pas Safari 15.
Usage : python3 dev/test_charts.py [dossier_captures]
"""
import functools
import sys
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site" if (ROOT / "site").is_dir() else ROOT
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
OUT.mkdir(parents=True, exist_ok=True)
APP = "0.18.1"
THEMES = ("bento", "bento-nuit", "soleil", "nuit", "ocean", "foret", "jour", "pastel", "neon", "papier", "sorbet", "ardoise")
results, errors = [], []


def check(name, ok, detail=""):
    results.append(bool(ok))
    if not ok or detail:
        print(("OK    " if ok else "ÉCHEC ") + name + (f" — {detail}" if detail else ""))


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


PURE = """async (url) => {
  const c = await import(url);
  const t = (a, b) => c.tally(a, b);
  return {
    negative: t(-3, 10), nan: t(NaN, NaN), missing: t(undefined, undefined), over: t(50, 40),
    percents: [c.percent(0, 0), c.percent(0, 40), c.percent(1, 1000), c.percent(999, 1000), c.percent(40, 40), c.percent(29, 100), c.percent(50, 40)],
    drawn: [c.drawn(0), c.drawn(0.5), c.drawn(0.999), c.drawn(1)],
  };
}"""

# Aperçu : uniquement des données d'exemple, avec des noms neutres.
DEMO = """async (url) => {
  const { ring, rings, bar, segmented } = await import(url);
  const { h } = await import(url.replace('ui/charts.js', 'core/dom.js'));
  const tile = (id, size, title, ...body) => h('section', { class: `card widget size-${size}`, 'data-widget': id, 'data-demo': id },
    h('div', { class: 'widget-body' }, h('h2', null, title), body));
  const board = h('div', { class: 'board' },
    tile('shortcuts', 'l', 'Anneaux', rings([
      { done: 25, total: 40, label: 'Matière A', note: 'à jour' },
      { done: 14, total: 36, label: 'Matière B', note: 'en retard', tone: 'ko' },
      { done: 17, total: 35, label: 'Matière C', note: 'à surveiller', tone: 'warn' },
      { done: 25, total: 25, label: 'Matière D', note: 'terminé', tone: 'ok' },
      { done: 0, total: 12, label: 'Matière E', note: 'pas commencé' },
      { done: 0, total: 0, label: 'Matière F' }])),
    tile('weather', 'm', 'Barres',
      bar({ label: 'Chapitres synthétisés', done: 7, total: 12, showPercent: true }),
      bar({ label: 'Exercices corrigés', done: 999, total: 1000, tone: 'ok', note: 'presque fini' }),
      bar({ label: 'Heures de la semaine', done: 18.5, total: 15, unit: 'h', note: 'objectif dépassé' }),
      bar({ label: 'Nouveau module', done: 0, total: 0 })),
    tile('notes', 'm', 'Barres segmentées',
      segmented({ label: 'Séances', parts: [{ label: 'Traitées', count: 9, tone: 'ok' }, { label: 'À traiter', count: 3, tone: 'warn' },
        { label: 'Manquées', count: 1, tone: 'ko' }, { label: 'À venir', count: 11, tone: 'idle' }] }),
      segmented({ label: 'Budget du mois', total: 450, unit: '€', parts: [{ label: 'Dépensé', count: 180 }, { label: 'Prévu', count: 56, tone: 'planned' }], note: 'reste 214 €' }),
      segmented({ label: 'Petites quantités', total: 0.5, unit: 'h', parts: [{ label: 'Fait', count: 0.25 }, { label: 'Zéro', count: 0, tone: 'ko' }, { label: 'Reste', count: 0.25, tone: 'idle' }] }),
      segmented({ label: 'Vide', parts: [{ label: 'Rien', count: 0 }] })));
  const page = document.querySelector('.page');
  page.replaceChildren(h('header', { class: 'page-head' }, h('div', { class: 'titles' }, h('h1', null, 'Aperçu des graphiques'),
    h('p', { class: 'sub' }, 'Données d\\u2019exemple, affichées par le test seulement'))), board);
}"""

READ = """() => {
  const q = (s) => [...document.querySelectorAll(s)];
  const style = (e, k) => getComputedStyle(e)[k];
  const demo = (id) => document.querySelector(`[data-demo="${id}"]`);
  const ringsList = q('.ring').map((r) => { const a = r.querySelector('.ring-arc'); return {
    label: r.getAttribute('aria-label'), count: r.querySelector('.ring-count').textContent, note: r.querySelector('small')?.textContent,
    arc: !!a, dash: a?.getAttribute('stroke-dasharray'), stroke: a ? style(a, 'stroke') : null,
    countBox: r.querySelector('.ring-count').getBBox().width, size: r.querySelector('.ring-art').getBoundingClientRect().width }; });
  const meters = q('.meter').map((m) => { const f = m.querySelector('.meter-fill'), t = m.querySelector('.meter-track'); return {
    value: m.querySelector('.meter-value').textContent, note: m.querySelector('small')?.textContent || '',
    ratio: f ? f.getBoundingClientRect().width / t.getBoundingClientRect().width : 0, fill: !!f }; });
  const splits = q('.split').map((s) => { const bar = s.querySelector('.split-bar'); const w = bar.getBoundingClientRect().width; return {
    parts: [...bar.children].map((c) => c.getBoundingClientRect().width / w), sum: [...bar.children].reduce((n, c) => n + c.getBoundingClientRect().width, 0) / w,
    legend: [...s.querySelectorAll('.split-legend li')].map((li) => li.textContent), note: s.querySelector('small')?.textContent || '',
    hatched: [...bar.children].some((c) => style(c, 'backgroundImage').includes('repeating-linear-gradient')) }; });
  const rgb = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const back = (e) => { for (let n = e; n; n = n.parentElement) { const c = rgb(style(n, 'backgroundColor')); if (c.length === 3 || c[3] === 1) return style(n, 'backgroundColor'); } return 'rgb(255,255,255)'; };
  const texts = [...q('.meter-label, .meter-value, .meter small, .split small, .split-legend li span, .ring-label, .ring small').map((e) => ratio(style(e, 'color'), back(e))),
    ...q('.ring-count').map((e) => ratio(style(e, 'fill'), back(e)))];
  const marks = [];
  q('.meter-fill, .split-part').forEach((e) => { const tone = e.dataset.tone || e.closest('[data-tone]')?.dataset.tone || 'main';
    if (tone !== 'idle' && tone !== 'planned') marks.push({ tone, r: ratio(style(e, 'backgroundColor'), style(e.parentElement, 'backgroundColor')) }); });
  q('.ring-arc').forEach((e) => marks.push({ tone: e.closest('.ring').dataset.tone || 'main', r: ratio(style(e, 'stroke'), style(e.parentElement.querySelector('.ring-track'), 'stroke')) }));
  return { rings: ringsList, meters, splits, textMin: Math.min(...texts), marks,
    track: style(demo('shortcuts').querySelector('.ring-track'), 'stroke'),
    chart: getComputedStyle(document.documentElement).getPropertyValue('--chart').trim(),
    scroll: document.documentElement.scrollWidth <= innerWidth,
    inside: q('.widget').every((w) => w.scrollWidth <= w.clientWidth + 1) };
}"""


def go(page, route, selector):
    page.evaluate(f"location.hash = '#/{route}'")
    page.wait_for_selector(selector)
    page.wait_for_timeout(300)


def pick(page, theme, accent=None):
    go(page, "reglages/apparence", f'[data-theme-id="{theme}"]')
    page.click(f'[data-theme-id="{theme}"]')
    page.wait_for_timeout(400)
    if accent:
        page.click(f'[data-accent="{accent}"]')
        page.wait_for_timeout(400)


def demo(page, url):
    go(page, "accueil", ".board .widget")
    page.wait_for_timeout(300)
    page.evaluate(DEMO, url)
    page.wait_for_timeout(200)
    return page.evaluate(READ)


ROWS = """(store) => new Promise((res) => { const o = indexedDB.open('kot-data'); o.onsuccess = () => { const db = o.result;
  const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => { db.close(); res(JSON.stringify(r.result)); }; }; })"""


def preview(page, tag):
    """La page réelle de l'application : Réglages > Apparence > Aperçu des graphiques."""
    go(page, "reglages/apparence", 'a[href="#/reglages/graphiques"]')
    stored = [page.evaluate(ROWS, s) for s in ("settings", "notes", "journal")]
    page.click('a[href="#/reglages/graphiques"]')
    page.wait_for_selector(".split")
    page.wait_for_timeout(300)
    r = page.evaluate("""() => ({ title: document.querySelector('main h1').textContent,
      warning: document.querySelector('.notice.warn')?.textContent || '',
      cards: [...document.querySelectorAll('main .card h2')].map((e) => e.textContent),
      count: [document.querySelectorAll('.ring').length, document.querySelectorAll('.meter').length, document.querySelectorAll('.split').length],
      fits: document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('main .card')].every((c) => c.scrollWidth <= c.clientWidth + 1) })""")
    check(f"{tag} aperçu : page et contenu", r["title"] == "Aperçu des graphiques" and r["count"] == [5, 4, 2], r["count"])
    check(f"{tag} aperçu : marqué « exemple »", r["warning"].startswith("Exemple") and len(r["cards"]) == 3
          and all(c.endswith("exemple") for c in r["cards"]), "")
    check(f"{tag} aperçu : aucun débordement", r["fits"])
    page.screenshot(path=str(OUT / f"apercu-{tag.replace(' ', '-')}.png"), full_page=True)
    page.click("main a.back")
    page.wait_for_selector("[data-theme-id]")
    check(f"{tag} aperçu : retour à Apparence", page.evaluate("location.hash") == "#/reglages/apparence")
    check(f"{tag} aperçu : rien d'enregistré", [page.evaluate(ROWS, s) for s in ("settings", "notes", "journal")] == stored)
    go(page, "accueil", ".board .widget")
    # Depuis la 0.8.0, les blocs Tâches et Habitudes ont de vrais graphiques ; aucun ailleurs, aucun « Exemple ».
    check(f"{tag} aucun graphique d'exemple sur l'accueil",
          page.locator('.widget:not([data-widget="tasks"]):not([data-widget="habits"]):not([data-widget="studies"]) :is(.ring, .meter, .split)').count() == 0
          and "Exemple" not in page.locator(".board").inner_text())


def hex_rgb(value):
    return "rgb({}, {}, {})".format(*(int(value[i:i + 2], 16) for i in (1, 3, 5)))


server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(SITE)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://localhost:{server.server_port}/"
url = f"{base}releases/{APP}/js/ui/charts.js"

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width, height, way in ((1024, 748, "paysage"), (768, 1004, "portrait")):
        context = browser.new_context(viewport={"width": width, "height": height}, locale="fr-BE", has_touch=True)
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(base)
        page.wait_for_selector(".board .widget", timeout=20000)
        page.wait_for_timeout(500)

        if way == "paysage":
            p = page.evaluate(PURE, url)
            check("compte négatif ou absent : rien", all(p[k]["empty"] and p[k]["ratio"] == 0 for k in ("nan", "missing"))
                  and p["negative"]["done"] == 0, p["negative"])
            check("au-delà du total : valeur gardée, dessin plafonné", p["over"]["done"] == 50 and p["over"]["ratio"] == 1)
            check("pourcentages", p["percents"] == [None, 0, 1, 99, 100, 29, 125], p["percents"])
            check("part dessinée", p["drawn"] == [0, 0.5, 0.98, 1], p["drawn"])

        for theme in THEMES:
            pick(page, theme, "theme")
            r = demo(page, url)
            tag = f"{theme} {way}"
            a, b, c, d, e, f = r["rings"]
            if theme == "bento":
                check(f"{tag} anneau 25/40", a["count"] == "25/40" and a["arc"] and a["note"] == "à jour", a)
                check(f"{tag} anneau complet sans pointillé", d["arc"] and d["dash"] is None, d)
                check(f"{tag} anneau à 0 : pas d'arc", not e["arc"] and e["count"] == "0/12", e)
                check(f"{tag} anneau vide", not f["arc"] and f["count"] == "–" and f["note"] == "Rien à compter", f)
                check(f"{tag} description parlée", a["label"] == "Matière A, 25 sur 40, à jour", a["label"])
                check(f"{tag} chiffres dans l'anneau", all(x["countBox"] <= 41 for x in r["rings"]), [x["countBox"] for x in r["rings"]])
                m = r["meters"]
                check(f"{tag} barre 7/12 avec pourcentage", m[0]["value"] == "7 / 12" and m[0]["note"] == "58 %" and abs(m[0]["ratio"] - 7 / 12) < .01, m[0])
                check(f"{tag} barre 999/1000 pas pleine", m[1]["ratio"] < .985, m[1])
                check(f"{tag} barre dépassée", m[2]["value"] == "18,5 / 15 h" and abs(m[2]["ratio"] - 1) < .01, m[2])
                check(f"{tag} barre vide", not m[3]["fill"] and m[3]["value"] == "" and m[3]["note"] == "Rien à compter", m[3])
                s = r["splits"]
                check(f"{tag} segments proportionnels", len(s[0]["parts"]) == 4 and abs(s[0]["parts"][0] - 9 / 24) < .02
                      and abs(s[0]["parts"][3] - 11 / 24) < .02, s[0]["parts"])
                check(f"{tag} reste vide et hachures", len(s[1]["parts"]) == 3 and abs(s[1]["parts"][0] - .4) < .02
                      and abs(s[1]["parts"][2] - 214 / 450) < .02 and s[1]["hatched"], s[1])
                check(f"{tag} total sous 1, part nulle non dessinée mais nommée", len(s[2]["parts"]) == 2 and s[2]["sum"] > .98
                      and s[2]["legend"] == ["Fait0,25 h", "Zéro0 h", "Reste0,25 h"], s[2])
                check(f"{tag} barre segmentée vide", not s[3]["parts"] and not s[3]["legend"] and s[3]["note"] == "Rien à compter", s[3])
                check(f"{tag} piste blanche sur la tuile", r["track"] == "rgb(255, 255, 255)", r["track"])
            expected = {"bento": "#5b3fd9", "soleil": "#5b3fd9"}.get(theme)
            # Bento nuit et Néon (0.18.0) : sur les tuiles vives, la couleur principale des graphiques est le blanc.
            main_colour = "#ffffff" if theme in ("bento-nuit", "neon") else r["chart"]
            check(f"{tag} couleur prise dans le thème", a["stroke"] == hex_rgb(main_colour) and (not expected or r["chart"] == expected),
                  "" if a["stroke"] == hex_rgb(r["chart"]) else f'{a["stroke"]} / {r["chart"]}')
            check(f"{tag} texte lisible (>= 4,5)", r["textMin"] >= 4.5, f'minimum {r["textMin"]:.2f}')
            worst = min(r["marks"], key=lambda m: m["r"])
            check(f"{tag} marques visibles sur la piste (>= 2,5)", worst["r"] >= 2.5, f'minimum {worst["r"]:.2f} ({worst["tone"]})')
            check(f"{tag} aucun débordement", r["scroll"] and r["inside"], "" if r["scroll"] and r["inside"] else str((r["scroll"], r["inside"])))
            page.screenshot(path=str(OUT / f"graphiques-{theme}-{way}.png"), full_page=True)
            if theme in ("bento", "soleil", "nuit"):
                preview(page, tag)
        pick(page, "bento", "vert")
        r = demo(page, url)
        check(f"{way} couleur choisie appliquée aux graphiques", r["chart"] != "#5b3fd9" and r["rings"][0]["stroke"] == hex_rgb(r["chart"]), r["chart"])
        context.close()
    browser.close()
server.shutdown()

check("aucune erreur console (CSP comprise)", not errors, "" if not errors else str(errors[:5]))
print(f"{sum(results)}/{len(results)} vérifications réussies ; captures : {OUT}")
sys.exit(0 if all(results) else 1)
