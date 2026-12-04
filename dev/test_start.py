#!/usr/bin/env python3
"""Tests de l'écran de démarrage clair (socle). Chromium, pas Safari 15.

Compare au socle publié avant ce changement (copie du commit a916fab) : les couleurs de
l'application et de l'ancien test de l'iPad ne doivent pas changer.
Usage : python3 dev/test_start.py <dossier_captures> <copie_de_l_ancien_site>
"""
import json
import shutil
import sys

import test_j1 as base
from test_j1 import LANDSCAPE, OUT, button, check, expect, go, notes, rows, serve, sync_playwright, title

OLD = base.OLD
LIGHT, INK = "rgb(242, 238, 232)", "rgb(42, 35, 64)"
DARK = "rgb(15, 18, 38)"

CONTRAST = """sel => { const el = document.querySelector(sel); if (!el) return 0;
  const rgb = s => (s.match(/[\\d.]+/g) || []).map(Number);
  const lum = c => { const [r,g,b] = c.slice(0,3).map(v => { v /= 255; return v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4); }); return .2126*r+.7152*g+.0722*b; };
  let n = el, back = null;
  while (n) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] === 1) { back = c; break; } n = n.parentElement; }
  back = back || [255,255,255];
  const a = lum(rgb(getComputedStyle(el).color)), b = lum(back);
  return Math.round((Math.max(a,b)+.05)/(Math.min(a,b)+.05)*100)/100; }"""

COLOURS = """() => [document.documentElement, ...document.querySelectorAll('body, body *')]
  .filter((e) => !(e instanceof SVGElement))
  .map((e) => { const s = getComputedStyle(e); return [e.tagName, e.tagName === 'HTML' ? '' : String(e.className), s.color, s.backgroundColor, s.borderTopColor].join('|'); })"""


def background(page):
    return page.evaluate("getComputedStyle(document.documentElement).backgroundColor")


def contrasts(page, name, selectors, minimum=4.5):
    found = {s: page.evaluate(CONTRAST, s) for s in selectors}
    check(f"{name} : textes lisibles (contraste ≥ {minimum})", all(v >= minimum for v in found.values()), str(found))


def confirmed(page):
    """Attend que le lanceur ait validé le démarrage : sinon il réécrit son état après le test."""
    for _ in range(150):
        if page.evaluate("(() => { const s = JSON.parse(localStorage.getItem('kot.launcher') || '{}'); return Boolean(s.lastGood) && !s.attempt; })()"):
            return
        page.wait_for_timeout(100)
    raise AssertionError("Démarrage jamais confirmé par le lanceur")


def select(page, version):
    confirmed(page)
    page.evaluate("v => localStorage.setItem('kot.launcher', JSON.stringify({ selected: v, lastGood: v }))", version)
    page.reload()


def new_page(browser, **options):
    return base.new_page(browser, service_workers="block", **options)


def loading(browser, url):
    context, page = new_page(browser)
    page.route("**/versions.json", lambda route: None)  # le démarrage reste en attente
    page.goto(url, wait_until="domcontentloaded")
    expect(page.locator(".kot-loading")).to_be_visible()
    page.wait_for_timeout(400)
    check("Démarrage : fond clair", background(page) == LIGHT, background(page))
    contrasts(page, "Démarrage", [".kot-loading"])
    check("Couleur de la page annoncée au navigateur : claire",
          page.locator('meta[name="theme-color"]').get_attribute("content") == "#f2eee8")
    page.screenshot(path=str(OUT / "demarrage.png"))
    context.close()


def rescue(browser, url):
    context, page = new_page(browser)
    page.goto(url)
    title(page, "Accueil")
    confirmed(page)
    page.evaluate("localStorage.setItem('kot.launcher', JSON.stringify({ selected: '0.6.0', lastGood: '0.5.0', attempt: { id: '0.6.0', count: 2 } }))")
    page.reload()
    expect(page.locator("#kot-rescue")).to_be_visible()
    check("Mode secours : fond clair", background(page) == LIGHT, background(page))
    contrasts(page, "Mode secours", ["#kot-rescue h1", "#kot-rescue p", "#kot-rescue .kot-note", "#kot-rescue button.kot-btn",
                                     "#kot-rescue button.kot-btn.secondary", "#kot-rescue a.kot-btn"])
    page.screenshot(path=str(OUT / "secours.png"), full_page=True)
    button(page.locator("#kot-rescue"), "Revenir à la version 0.5.0").click()
    title(page, "Accueil")
    check("Mode secours : retour à la version précédente", page.locator("#kot-rescue").count() == 0)
    select(page, "0.1.9")
    expect(page.locator("#kot-rescue")).to_be_visible(timeout=20000)
    check("Panne simulée (version de test) : secours clair", background(page) == LIGHT, background(page))
    contrasts(page, "Panne simulée", ["#kot-rescue h1", "#kot-rescue .kot-note", "#kot-rescue pre, #kot-rescue p"])
    context.close()


def recovery(browser, url):
    context, page = new_page(browser)
    page.goto(url)
    title(page, "Accueil")
    base.add_note(page, "À récupérer")
    page.goto(url + "recovery.html")
    check("Page de secours : fond clair", background(page) == LIGHT, background(page))
    contrasts(page, "Page de secours", ["h1", "main p", "#prepare", "a.kot-btn"])
    page.locator("#prepare").click()
    expect(page.locator("#save")).to_be_enabled()
    check("Page de secours : fichier préparé", True)
    page.screenshot(path=str(OUT / "page-secours.png"), full_page=True)
    context.close()


def unchanged(browser, url, old_url):
    """Mêmes couleurs avec l'ancien et le nouveau socle, pour chaque écran des versions."""
    for version, route, label in (("0.6.0", "accueil", "Application 0.6.0"), ("0.5.0", "accueil", "0.5.0 avec bandeau de mise à jour"),
                                  ("0.2.0", "accueil", "0.2.0 avec bandeau de mise à jour"), ("0.1.2", None, "Test de l'iPad 0.1.2"),
                                  ("0.1.3", None, "Version de test 0.1.3")):
        seen = []
        for address, name in ((old_url, "avant"), (url, "apres")):
            context, page = new_page(browser)
            page.goto(address)
            page.wait_for_selector("#app > *:not(.kot-loading)")
            select(page, version)
            if version == "0.6.0":
                title(page, "Accueil")
            else:
                expect(page.locator("#kot-update")).to_be_visible(timeout=20000)
            if route and version != "0.6.0":
                go(page, route)
            page.wait_for_timeout(1500)
            seen.append(page.evaluate(COLOURS))
            page.screenshot(path=str(OUT / f"{version}-{name}.png"))
            if name == "apres" and version.startswith("0.1."):
                check(f"{label} : fond sombre conservé", background(page) == DARK, background(page))
                contrasts(page, label, ["#kot-update span", "#kot-update button"])
            context.close()
        different = [(a, b) for a, b in zip(seen[0], seen[1]) if a != b]
        check(f"{label} : couleurs identiques avant et après", len(seen[0]) == len(seen[1]) and not different,
              f"{len(seen[0])}/{len(seen[1])} {different[:3]}")


def cache_names(page):
    return page.evaluate("caches.keys()")


def upgrade(browser):
    """iPad déjà installé : ancien socle avec des données, puis envoi du nouveau."""
    server, url, folder = serve(OLD, shutil.ignore_patterns(".git"))
    context, page = base.new_page(browser)
    page.goto(url)
    title(page, "Accueil")
    base.add_note(page, "Avant le nouvel écran")
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.wait_for_timeout(800)
    check("Avant : ancien cache du socle", "kot-core-3" in cache_names(page), str(cache_names(page)))
    shutil.copytree(base.SITE, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git", "__pycache__"))
    page.reload()
    title(page, "Accueil")
    for _ in range(60):
        names = cache_names(page)
        if "kot-core-4" in names and "kot-core-3" not in names:
            break
        page.wait_for_timeout(250)
    check("Après : nouveau cache du socle, ancien supprimé", "kot-core-4" in names and "kot-core-3" not in names, str(names))
    check("Aucun bouton « Mettre à jour » (même version de l'application)", page.locator("#kot-update").count() == 0)
    check("Note conservée", notes(page) == ["Avant le nouvel écran"])
    context.set_offline(True)
    page.reload()
    title(page, "Accueil")
    css = page.evaluate("fetch('launcher.css').then((r) => r.text())")
    check("Hors connexion : l'app démarre avec le nouveau socle", "kot-test" in css and notes(page) == ["Avant le nouvel écran"])
    page.goto(url + "recovery.html")
    check("Hors connexion : page de secours claire", background(page) == LIGHT, background(page))
    context.set_offline(False)
    context.close()
    server.shutdown()


def files():
    manifest = json.loads((base.SITE / "manifest.webmanifest").read_text(encoding="utf-8"))
    check("Manifeste : couleurs claires", manifest["background_color"] == manifest["theme_color"] == "#f2eee8")
    worker = (base.SITE / "sw.js").read_text(encoding="utf-8")
    listed = worker.split("const CORE = [")[1].split("];")[0]
    names = [n.strip().strip("'") for n in listed.replace("\n", " ").split(",") if n.strip()]
    missing = [n for n in names if n != "./" and not (base.SITE / n).is_file()]
    check("Cache du socle : tous les fichiers listés existent", not missing and len(names) >= 12, str(missing))


def main():
    if not OLD:
        sys.exit("Il faut la copie de l'ancien site (voir l'en-tête).")
    files()
    server, url, _ = serve(base.SITE, shutil.ignore_patterns(".git"))
    old_server, old_url, _ = serve(OLD, shutil.ignore_patterns(".git"))
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        loading(browser, url)
        rescue(browser, url)
        recovery(browser, url)
        unchanged(browser, url, old_url)
        upgrade(browser)
        browser.close()
    server.shutdown()
    old_server.shutdown()
    expected = ("ERR_INTERNET_DISCONNECTED", "Failed to load resource", "panne", "Panne", "0.1.9", "open-meteo")
    unexpected = [e for e in base.console if not any(word in e for word in expected)]
    check("Aucune erreur inattendue en console", not unexpected, " | ".join(unexpected[:5]))
    print(f"\n{sum(base.results)}/{len(base.results)} vérifications réussies. Captures : {OUT}")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
