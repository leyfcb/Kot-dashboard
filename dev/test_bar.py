#!/usr/bin/env python3
"""Tests ciblés de la barre haute (0.6.0). Chromium, pas Safari 15. Météo SIMULÉE.
Usage : python3 dev/test_bar.py [dossier_captures]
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
ROUTES = ("accueil", "rubriques", "notes", "reglages", "reglages/apparence", "reglages/meteo", "blocus", "etudes")
DATE = re.compile(r"^(Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche) \d{1,2}(er)? \S+ · \d\d:\d\d$")
GEOCODING = {"results": [{"id": 1, "name": "Bruxelles", "latitude": 50.85045, "longitude": 4.34878, "country": "Belgique", "admin1": "Bruxelles-Capitale"}]}
FORECAST = {"current": {"temperature_2m": -12.4, "apparent_temperature": -15, "weather_code": 71, "is_day": 1, "wind_speed_10m": 14},
            "daily": {"time": ["2026-12-01", "2026-12-02"], "weather_code": [71, 3], "temperature_2m_max": [1, 2],
                      "temperature_2m_min": [-3, -2], "precipitation_probability_max": [60, 20]}}
weather = {"mode": "ok", "forecasts": 0}
results, errors = [], []


def check(name, ok, detail=""):
    results.append(bool(ok))
    if not ok:
        print(f"ÉCHEC {name} — {detail}")


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def mock(route):
    headers = {"access-control-allow-origin": "*"}
    if weather["mode"] == "down":
        route.fulfill(status=503, body="indisponible", headers=headers)
    elif "geocoding" in route.request.url:
        route.fulfill(json=GEOCODING, headers=headers)
    else:
        weather["forecasts"] += 1
        route.fulfill(json=FORECAST, headers=headers)


READ = """() => {
  const rgb = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const back = (e) => { for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] === 1) return getComputedStyle(n).backgroundColor; } return getComputedStyle(document.body).backgroundColor; };
  const bar = document.querySelector('.bar');
  const items = [...bar.querySelectorAll('.bar-inner > *')].filter((e) => e.getBoundingClientRect().width > 0);
  const boxes = items.map((e) => e.getBoundingClientRect());
  const shown = (e) => e.getBoundingClientRect().width > 0;
  const greeting = bar.querySelector('.bar-titles strong');
  const date = bar.querySelector('.bar-date');
  const icons = [...bar.querySelectorAll('.bar-round, .bar-pill')].filter(shown);
  return {
    order: items.map((e) => e.className.match(/bar-(home|titles|weather|modes|sections|add)/)[1]),
    top: bar.getBoundingClientRect().top, height: bar.getBoundingClientRect().height,
    greeting: greeting.textContent, cut: greeting.scrollWidth > greeting.clientWidth + 1,
    date: date.textContent, dateShown: shown(date), dateCut: shown(date) && date.scrollWidth > date.clientWidth + 1,
    inside: boxes.every((b) => b.left >= 0 && b.right <= innerWidth + 0.5),
    apart: boxes.every((b, i) => i === 0 || b.left >= boxes[i - 1].right - 0.5),
    small: icons.filter((e) => e.getBoundingClientRect().width < 44 || e.getBoundingClientRect().height < 44).map((e) => e.className),
    labels: ['.bar-modes span', '.bar-sections span'].map((s) => shown(bar.querySelector(s))),
    wide: document.documentElement.scrollWidth <= innerWidth,
    sidebar: document.querySelectorAll('.nav, .nav-item').length,
    current: Object.fromEntries(['home', 'sections'].map((k) => [k, bar.querySelector(`.bar-${k}`).getAttribute('aria-current')])),
    text: Math.min(...[...bar.querySelectorAll('strong, small, .bar-pill span')].filter(shown).map((e) => ratio(getComputedStyle(e).color, back(e)))),
    glyph: Math.min(...icons.map((e) => ratio(getComputedStyle(e).color, back(e)))),
  };
}"""
ROWS = """([name, store]) => new Promise((res) => { const o = indexedDB.open(name); o.onsuccess = () => { const db = o.result;
  const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => { db.close(); res(r.result); }; }; })"""
AGE = """(hours) => new Promise((res) => { const o = indexedDB.open('kot-snapshots'); o.onsuccess = () => { const db = o.result;
  const t = db.transaction('meta', 'readwrite'); const s = t.objectStore('meta'); const r = s.get('weather');
  r.onsuccess = () => { const row = r.result; row.value.at = Date.now() - hours * 3600000; s.put(row); };
  t.oncomplete = () => { db.close(); res(); }; }; })"""


def go(page, route, selector="main h1"):
    page.evaluate(f"location.hash = '#/{route}'")
    page.wait_for_selector(selector, state="attached")
    page.wait_for_timeout(300)


def theme(page, name):
    go(page, "reglages/apparence", f'[data-theme-id="{name}"]')
    page.click(f'[data-theme-id="{name}"]')
    page.wait_for_timeout(300)


def home(page):
    go(page, "accueil", ".board .widget")


server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(SITE)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://localhost:{server.server_port}/"

with sync_playwright() as pw:
    browser = pw.chromium.launch()

    def open_page(width, height):
        context = browser.new_context(viewport={"width": width, "height": height}, locale="fr-BE", has_touch=True,
                                      service_workers="block")
        context.route("https://*.open-meteo.com/**", mock)
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "503" not in m.text else None)
        page.goto(base)
        page.wait_for_selector(".board .widget", timeout=20000)
        page.wait_for_timeout(500)
        return context, page

    for width, height, way in ((1024, 748, "paysage"), (768, 1004, "portrait")):
        weather.update(mode="ok", forecasts=0)
        context, page = open_page(width, height)
        r = page.evaluate(READ)
        check(f"{way} sans ville : ordre, pas de pastille météo", r["order"] == ["home", "titles", "modes", "sections", "add"], r["order"])
        check(f"{way} salutation sans prénom", r["greeting"] == "Bonjour", r["greeting"])
        check(f"{way} date et heure", DATE.match(r["date"]) and not r["dateCut"], r["date"])
        check(f"{way} plus de barre latérale", r["sidebar"] == 0)
        check(f"{way} sans ville : aucune requête météo", weather["forecasts"] == 0, weather["forecasts"])

        # Accueil : plus de bouton Réglages ; Personnaliser sous les blocs
        check(f"{way} accueil sans bouton Réglages", page.locator('main .home-tools a, main .page-head').count() == 0)
        under = page.evaluate("() => document.querySelector('.home-tools button').getBoundingClientRect().top >= document.querySelector('.board').getBoundingClientRect().bottom")
        check(f"{way} « Personnaliser » sous les blocs", under)
        fit = page.evaluate("() => Math.round(document.querySelector('.home-tools button').getBoundingClientRect().bottom)")
        print(f"{way} : bas du bouton « Personnaliser » à {fit} px sur {height}")
        page.screenshot(path=str(OUT / f"accueil-{way}.png"))
        page.locator("main button", has_text="Personnaliser").click()
        page.wait_for_selector(".board.editing")
        above = page.evaluate("() => document.querySelector('.home-tools button').getBoundingClientRect().bottom <= document.querySelector('.board').getBoundingClientRect().top")
        check(f"{way} « Terminé » au-dessus pendant la personnalisation", above and page.locator("main button", has_text="Terminé").count() == 1
              and "Blocs masqués" in page.locator("main").text_content())
        page.evaluate("window.scrollTo(0, 600)")
        page.wait_for_timeout(200)
        check(f"{way} la barre reste en haut en défilant", page.evaluate("() => scrollY > 100 && Math.abs(document.querySelector('.bar').getBoundingClientRect().top) < 1"))
        page.screenshot(path=str(OUT / f"accueil-edition-{way}.png"))
        page.evaluate("window.scrollTo(0, 0)")
        page.locator('.widget[data-widget="clock"] [data-size="L"]').click()
        page.wait_for_selector('.widget[data-widget="clock"].size-l')
        check(f"{way} personnalisation toujours active", page.locator(".board.editing").count() == 1)
        page.locator("main button", has_text="Terminé").click()
        page.wait_for_selector(".board:not(.editing)")
        check(f"{way} « Personnaliser » de retour sous les blocs", page.locator("main button", has_text="Personnaliser").count() == 1
              and page.locator(".home-tools button").count() == 1)

        # Chaque page : barre, repère de page, retour
        for route in ROUTES:
            go(page, route)
            r = page.evaluate(READ)
            wanted = {"home": "page", "sections": None} if route == "accueil" else {"home": None, "sections": "page" if route == "rubriques" else "true"}
            check(f"{way} {route} : barre en haut, sans débordement", r["top"] == 0 and r["inside"] and r["apart"] and r["wide"] and not r["small"], (r["top"], r["small"], r["wide"]))
            check(f"{way} {route} : repère de page", r["current"] == wanted, r["current"])
        for route in ("etudes", "agenda", "habitudes", "blocus"):
            go(page, route, "main a.back")
            check(f"{way} {route} : retour vers Rubriques", page.get_attribute("main a.back", "href") == "#/rubriques")
        page.click(".bar-home")
        page.wait_for_selector(".board .widget")
        check(f"{way} bouton Accueil", page.evaluate("location.hash") == "#/accueil")
        page.click(".bar-sections")
        page.wait_for_selector(".section")
        page.click('.section[data-section="settings"]')
        page.wait_for_selector("main h1:text('Réglages')")
        check(f"{way} Réglages par les Rubriques", True)

        # Modes et note, depuis n'importe quelle page
        page.click(".bar-modes")
        page.wait_for_selector(".modal")
        page.locator(".modal button.row", has_text="Horloge").click()
        page.wait_for_selector(".mode")
        page.wait_for_timeout(300)
        page.mouse.click(width / 2, height / 2)
        page.wait_for_selector(".mode", state="detached")
        check(f"{way} bouton Modes : horloge ouverte puis fermée", True)
        page.click(".bar-add")
        page.wait_for_selector(".modal textarea")
        page.fill(".modal textarea", "Note d'essai")
        page.locator(".modal button", has_text="Enregistrer").click()
        page.wait_for_selector(".modal", state="detached")
        page.wait_for_selector(".toast")
        low = page.evaluate("() => { const t = document.querySelector('.toast').getBoundingClientRect(); return t.top > 100 && t.bottom <= innerHeight; }")
        check(f"{way} « + » : note enregistrée, message en bas", low and len(page.evaluate(ROWS, ["kot-data", "notes"])) == 1)
        go(page, "reglages/rubriques", '[data-module="notes"] .switch')
        page.click('[data-module="notes"] .switch')
        page.wait_for_selector(".bar-add", state="hidden")
        check(f"{way} notes masquées : « + » retiré", True)
        page.click('[data-module="notes"] .switch')
        page.wait_for_selector(".bar-add", state="visible")

        # Météo dans la barre
        go(page, "reglages/meteo")
        page.get_by_label("Nom de la ville").fill("Bruxelles")
        page.locator("main button", has_text="Chercher").click()
        page.get_by_role("button", name="Choisir Bruxelles, Bruxelles-Capitale, Belgique").click()
        page.wait_for_selector(".bar-weather:not([hidden])")
        pill = page.locator(".bar-weather")
        check(f"{way} météo : température dans la barre", pill.text_content() == "-12°", pill.text_content())
        check(f"{way} météo : description lisible", "Neige faible, -12 degrés" in pill.get_attribute("aria-label"), pill.get_attribute("aria-label"))
        home(page)
        r = page.evaluate(READ)
        check(f"{way} avec ville : ordre", r["order"] == ["home", "titles", "weather", "modes", "sections", "add"], r["order"])
        check(f"{way} avec ville : tout tient", r["inside"] and r["apart"] and r["wide"] and not r["cut"] and not r["dateCut"], r)
        page.screenshot(path=str(OUT / f"accueil-meteo-{way}.png"))
        page.click(".bar-weather")
        page.wait_for_selector("main h1:text('Météo')")
        check(f"{way} météo : la pastille mène aux réglages météo", True)
        before = weather["forecasts"]
        home(page)
        page.reload()
        page.wait_for_selector(".bar-weather:not([hidden])")
        page.wait_for_timeout(800)
        check(f"{way} relevé récent : aucune nouvelle requête au lancement", weather["forecasts"] == before, (before, weather["forecasts"]))
        weather["mode"] = "down"
        page.evaluate(AGE, 2)
        page.reload()
        page.wait_for_selector(".bar-weather:not([hidden])")
        page.wait_for_timeout(800)
        check(f"{way} relevé de 2 h sans réseau : heure écrite", re.match(r"^-12°\d\d:\d\d$", pill.text_content()), pill.text_content())
        page.evaluate(AGE, 7)
        page.reload()
        page.wait_for_selector(".board .widget")
        page.wait_for_timeout(800)
        check(f"{way} relevé de 7 h : pastille retirée", pill.is_hidden() and "Hors connexion" in page.locator('.widget[data-widget="weather"]').text_content())
        weather["mode"] = "ok"
        page.evaluate(AGE, 1)
        page.reload()
        page.wait_for_selector(".bar-weather:not([hidden])")
        page.wait_for_timeout(800)
        check(f"{way} réseau revenu : relevé à jour", pill.text_content() == "-12°", pill.text_content())

        for name in THEMES:
            theme(page, name)
            for route in ("accueil", "rubriques"):
                go(page, route, ".board .widget" if route == "accueil" else ".section")
                r = page.evaluate(READ)
                check(f"{name} {way} {route} : texte de la barre lisible", r["text"] >= 4.5, f'{r["text"]:.2f}')
                check(f"{name} {way} {route} : icônes de la barre visibles", r["glyph"] >= 3, f'{r["glyph"]:.2f}')
                if route == "accueil":
                    page.screenshot(path=str(OUT / f"{name}-{way}.png"))
        context.close()

    # Écran partagé (Split View) et très petites largeurs, avec la météo
    for width, height in ((694, 748), (507, 748), (438, 1004), (320, 748)):
        weather.update(mode="ok")
        context, page = open_page(width, height)
        go(page, "reglages/meteo")
        page.get_by_label("Nom de la ville").fill("Bruxelles")
        page.locator("main button", has_text="Chercher").click()
        page.get_by_role("button", name="Choisir Bruxelles, Bruxelles-Capitale, Belgique").click()
        page.wait_for_timeout(500)
        for route in ("accueil", "rubriques"):
            go(page, route, ".board .widget" if route == "accueil" else ".section")
            r = page.evaluate(READ)
            check(f"{width} px {route} : barre entière, sans débordement", r["inside"] and r["apart"] and r["wide"] and not r["small"] and not r["cut"], r)
            check(f"{width} px {route} : noms des boutons", r["labels"] == [False, False], r["labels"])
            check(f"{width} px {route} : date et météo selon la place", (r["dateShown"] and "weather" in r["order"]) if width > 460 else (not r["dateShown"] and "weather" not in r["order"]), (r["dateShown"], r["order"]))
            page.screenshot(path=str(OUT / f"etroit-{width}-{route}.png"))
        check(f"{width} px : boutons toujours nommés", page.get_attribute(".bar-modes", "aria-label") == "Modes" and page.get_attribute(".bar-sections", "aria-label") == "Rubriques")
        context.close()
    browser.close()
server.shutdown()

check("aucune erreur console (CSP comprise)", not errors, errors[:5])
print(f"{sum(results)}/{len(results)} vérifications réussies ; captures : {OUT}")
sys.exit(0 if all(results) else 1)
