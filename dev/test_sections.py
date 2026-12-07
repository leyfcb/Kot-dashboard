#!/usr/bin/env python3
"""Tests ciblés de l'écran « Rubriques » (0.6.0). Chromium, pas Safari 15.
Usage : python3 dev/test_sections.py [dossier_captures]
"""
import functools
import re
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
THEMES = ("bento", "bento-nuit", "soleil", "nuit", "ocean", "foret", "jour", "pastel", "neon", "papier", "sorbet", "ardoise")
ORDER = ["studies", "exams", "agenda", "tasks", "habits", "kitchen", "budget", "time", "notes", "music", "modes", "extras", "settings"]
READY = {"studies": "Disponible", "exams": "Disponible", "agenda": "Disponible", "tasks": "Disponible", "habits": "Disponible", "notes": "Disponible", "modes": "6 modes", "time": "Disponible", "budget": "Disponible", "kitchen": "Disponible", "music": "Disponible", "extras": "Disponible", "settings": "Disponible"}
results, errors = [], []


def check(name, ok, detail=""):
    results.append(bool(ok))
    if not ok:
        print(f"ÉCHEC {name} — {detail}")


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


READ = """() => {
  const rgb = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const back = (e) => { for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] === 1) return getComputedStyle(n).backgroundColor; } return getComputedStyle(document.body).backgroundColor; };
  const cards = [...document.querySelectorAll('.section')];
  const floor = innerHeight;
  return {
    title: document.querySelector('main h1').textContent,
    ids: cards.map((c) => c.dataset.section),
    states: Object.fromEntries(cards.map((c) => [c.dataset.section, c.querySelector('.state').textContent])),
    dashed: cards.filter((c) => getComputedStyle(c).borderTopStyle === 'dashed').map((c) => c.dataset.section),
    columns: new Set(cards.map((c) => Math.round(c.getBoundingClientRect().left))).size,
    bottom: Math.max(...cards.map((c) => c.getBoundingClientRect().bottom)), floor,
    wide: document.documentElement.scrollWidth <= innerWidth,
    clipped: cards.filter((c) => c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1).map((c) => c.dataset.section),
    small: cards.filter((c) => c.getBoundingClientRect().height < 44).length,
    contrast: Math.min(...cards.flatMap((c) => [...c.querySelectorAll('strong, small, .state')].map((e) => ratio(getComputedStyle(e).color, back(e))))),
    text: document.querySelector('main').textContent,
  };
}"""
ROWS = """(store) => new Promise((res) => { const o = indexedDB.open('kot-data'); o.onsuccess = () => { const db = o.result;
  const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => { db.close(); res(JSON.stringify(r.result)); }; }; })"""
JALON = re.compile(r"\bJ\d+\b|[Jj]alon")


def go(page, route, selector):
    page.evaluate(f"location.hash = '#/{route}'")
    page.wait_for_selector(selector)
    page.wait_for_timeout(250)


def title(page):
    return page.locator("main h1").first.text_content()


server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(SITE)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://localhost:{server.server_port}/"

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width, height, way in ((1024, 748, "paysage"), (768, 1004, "portrait")):
        context = browser.new_context(viewport={"width": width, "height": height}, locale="fr-BE", has_touch=True)
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(base)
        page.wait_for_selector(".board .widget", timeout=20000)
        page.wait_for_timeout(400)

        for theme in THEMES:
            go(page, "reglages/apparence", f'[data-theme-id="{theme}"]')
            page.click(f'[data-theme-id="{theme}"]')
            page.wait_for_timeout(300)
            go(page, "rubriques", ".section")
            r = page.evaluate(READ)
            tag = f"{theme} {way}"
            check(f"{tag} treize cartes dans l'ordre", r["ids"] == ORDER, r["ids"])
            check(f"{tag} états", all(r["states"][i] == READY.get(i, "Bientôt") for i in ORDER), r["states"])
            check(f"{tag} pointillés réservés aux rubriques à venir", r["dashed"] == [i for i in ORDER if i not in READY], r["dashed"])
            check(f"{tag} colonnes", r["columns"] == (5 if way == "paysage" else 4), r["columns"])
            check(f"{tag} tout visible sans défiler", r["bottom"] <= r["floor"], (r["bottom"], r["floor"]))
            check(f"{tag} aucun débordement", r["wide"] and not r["clipped"] and not r["small"], (r["wide"], r["clipped"]))
            check(f"{tag} texte lisible (>= 4,5)", r["contrast"] >= 4.5, f'{r["contrast"]:.2f}')
            check(f"{tag} aucun numéro de jalon", not JALON.search(r["text"]), "")
            page.screenshot(path=str(OUT / f"rubriques-{theme}-{way}.png"))

        go(page, "reglages/apparence", '[data-theme-id="bento"]')
        page.click('[data-theme-id="bento"]')
        page.wait_for_timeout(300)
        stored = [page.evaluate(ROWS, s) for s in ("settings", "notes", "journal")]

        go(page, "accueil", ".board .widget")
        entry = page.locator('.bar a[href="#/rubriques"]')
        check(f"{way} bouton « Rubriques » dans la barre", entry.text_content() == "Rubriques")
        entry.click()
        page.wait_for_selector(".section")
        check(f"{way} entrée marquée comme page ouverte", entry.get_attribute("aria-current") == "page")
        go(page, "accueil", ".board .widget")
        go(page, "plus", ".section")
        check(f"{way} ancienne adresse « plus » acceptée", title(page) == "Toutes les rubriques")

        for ident, expected in (("notes", "Notes rapides"), ("settings", "Réglages"), ("exams", "Blocus"), ("extras", "Extras"), ("kitchen", "Cuisine")):
            go(page, "rubriques", ".section")
            page.click(f'.section[data-section="{ident}"]')
            page.wait_for_selector(".section", state="detached")
            page.wait_for_timeout(250)
            check(f"{way} carte {ident} ouvre sa page", title(page) == expected, title(page))
            if ident == "extras":
                text = page.locator("main").text_content()
                check(f"{way} {ident} : rubrique disponible (avant de partir)", "Avant de quitter le kot" in text and not JALON.search(text), text[:200])
            page.click("main a.back")
            page.wait_for_selector(".section")
            check(f"{way} {ident} : retour aux rubriques", page.evaluate("location.hash") == "#/rubriques")

        page.click('.section[data-section="modes"]')
        page.wait_for_selector(".modal")
        modal = page.locator(".modal").text_content()
        check(f"{way} carte Modes : menu, cinq modes, sans numéro de jalon", "Horloge" in modal and "Ambiance" in modal and "Bientôt" not in modal and not JALON.search(modal), modal)
        page.locator(".modal button.row", has_text="Horloge").click()
        page.wait_for_selector(".mode")
        page.wait_for_timeout(300)
        page.mouse.click(width / 2, height / 2)
        page.wait_for_selector(".mode", state="detached")
        check(f"{way} horloge ouverte puis fermée", True)
        check(f"{way} navigation seule : rien d'enregistré", [page.evaluate(ROWS, s) for s in ("settings", "notes", "journal")] == stored)

        for route in ("reglages/rubriques", "reglages/veille", "etudes"):
            go(page, route, "main h1")
            page.wait_for_timeout(300)
            text = page.locator("main").text_content()
            check(f"{way} {route} : aucun numéro de jalon", not JALON.search(text), text[:200])

        go(page, "reglages/rubriques", '[data-module="tasks"] .switch')
        page.click('[data-module="tasks"] .switch')
        page.wait_for_selector('[data-module="tasks"] .switch[aria-checked="false"]')
        go(page, "rubriques", ".section")
        check(f"{way} rubrique masquée retirée et signalée", page.locator('.section[data-section="tasks"]').count() == 0
              and page.locator(".section").count() == 12 and "Rubriques masquées : Tâches" in page.locator("main").text_content())
        go(page, "taches", "main h1")
        check(f"{way} rubrique masquée : page explicite", "Rubrique masquée" in page.locator("main").text_content())
        go(page, "reglages/rubriques", '[data-module="tasks"] .switch')
        page.click('[data-module="tasks"] .switch')
        page.wait_for_selector('[data-module="tasks"] .switch[aria-checked="true"]')
        go(page, "rubriques", '.section[data-section="tasks"]')
        check(f"{way} rubrique réaffichée", page.locator(".section").count() == 13)

        go(page, "accueil", ".shortcut")
        page.wait_for_timeout(300)
        fits = page.evaluate("() => [...document.querySelectorAll('.shortcut')].every((s) => s.scrollWidth <= s.clientWidth + 1) && document.documentElement.scrollWidth <= innerWidth")
        check(f"{way} raccourcis de l'accueil avec les nouvelles rubriques", fits and page.locator('.shortcut[href="#/blocus"]').count() == 1)
        page.screenshot(path=str(OUT / f"accueil-{way}.png"), full_page=True)
        context.close()
    browser.close()
server.shutdown()

check("aucune erreur console (CSP comprise)", not errors, errors[:5])
print(f"{sum(results)}/{len(results)} vérifications réussies ; captures : {OUT}")
sys.exit(0 if all(results) else 1)
