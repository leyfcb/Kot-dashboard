#!/usr/bin/env python3
"""Tests de bout en bout du J0 (Chromium, tailles de l'iPad mini 4).

Le site est servi sous /kot-dashboard/ comme sur GitHub Pages.
Limite : ce n'est PAS Safari 15 ; la validation finale se fait sur l'iPad.
Usage : python3 dev/test_j0.py [dossier_captures] [copie_du_site_publié]
"""
import functools
import json
import shutil
import sys
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
# Archive ZIP : dev/ et site/ côte à côte. Dépôt GitHub : la racine est le site.
SITE = ROOT / "site" if (ROOT / "site").is_dir() else ROOT
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
OUT.mkdir(parents=True, exist_ok=True)
# Copie du site actuellement publié (facultative) : active le test de mise à niveau.
OLD = Path(sys.argv[2]) if len(sys.argv) > 2 else None
results = []


def check(name, condition, detail=""):
    results.append(bool(condition))
    print(("OK    " if condition else "ÉCHEC ") + name + (f" — {detail}" if detail else ""))


class Quiet(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".webmanifest": "application/manifest+json",
                      ".ics": "text/calendar"}

    def log_message(self, *args):
        pass


def badge(page, test):
    return page.locator(f'[data-test="{test}"] .badge').inner_text()


def detail(page, test):
    return page.locator(f'[data-test="{test}"] .detail').inner_text()


def press(page, test, label):
    page.locator(f'[data-test="{test}"]').get_by_role("button", name=label, exact=True).click()


def wait_ok(page, test, timeout=20000):
    page.wait_for_selector(f'[data-test="{test}"] .badge.ok', timeout=timeout)


def version(page):
    return page.locator("header.top .version").inner_text()


def calendar(page):
    """Cinq méthodes, réponses multiples, événement créé sur l'appareil."""
    card = page.locator('[data-test="ics2"]')
    card.get_by_role("link", name="E · Créé ici").wait_for(timeout=20000)
    for link, title in (("D · Même écran", "Test KOT D"), ("E · Créé ici", "Test KOT E")):
        with page.expect_download() as info:
            card.get_by_role("link", name=link).click()
        target = OUT / f"{title[-1]}.ics"
        info.value.save_as(target)
        check(f"Calendrier : {link}", title in target.read_text(encoding="utf-8"))
    press(page, "ics2", "B")
    press(page, "ics2", "E")
    wait_ok(page, "ics2")
    check("Calendrier : plusieurs réponses", "B, E" in detail(page, "ics2"), detail(page, "ics2"))
    press(page, "ics2", "B")
    check("Calendrier : une lettre se retire", "B" not in detail(page, "ics2").split(":")[1])
    press(page, "ics2", "Aucune")
    check("Calendrier : aucune", "Échec" in badge(page, "ics2"))


def upgrade(browser, old):
    """Part du site actuellement publié, publie les nouveaux fichiers, met à jour."""
    root = Path(tempfile.mkdtemp())
    shutil.copytree(old, root / "kot-dashboard", ignore=shutil.ignore_patterns(".git"))
    server, url = serve(root)
    context = browser.new_context(viewport={"width": 1024, "height": 748}, accept_downloads=True)
    errors = []
    context.on("weberror", lambda e: errors.append(str(e.error)))
    page = context.new_page()
    page.goto(url)
    wait_ok(page, "offline-ready", 30000)
    check("Mise à niveau : départ sur le site publié", "0.1.0" in version(page))
    photo = OUT / "avant.jpg"
    Image.new("RGB", (800, 600), "#3a7bd5").save(photo)
    page.locator('[data-test="photo"] input').set_input_files(str(photo))
    wait_ok(page, "photo")
    shutil.copytree(SITE, root / "kot-dashboard", dirs_exist_ok=True)
    page.reload()
    page.locator("#kot-update", has_text="0.1.2").wait_for(timeout=20000)
    check("Mise à niveau : 0.1.2 proposée", "0.1.0" in version(page))
    page.get_by_role("button", name="Mettre à jour").click()
    page.locator("header.top .version", has_text="0.1.2").wait_for(timeout=20000)
    wait_ok(page, "photo")
    check("Mise à niveau : données conservées", True)
    calendar(page)
    names = page.evaluate("caches.keys()")
    check("Mise à niveau : nouveau cache du socle", "kot-core-2" in names and "kot-core-1" not in names, str(names))
    context.set_offline(True)
    page.reload()
    page.wait_for_selector("header.top")
    page.locator('[data-test="ics2"]').get_by_role("link", name="E · Créé ici").wait_for(timeout=20000)
    with page.expect_download() as info:
        page.locator('[data-test="ics2"]').get_by_role("link", name="E · Créé ici").click()
    info.value.save_as(OUT / "E-hors-ligne.ics")
    check("Calendrier E hors connexion", "Test KOT E" in (OUT / "E-hors-ligne.ics").read_text(encoding="utf-8"))
    page.screenshot(path=str(OUT / "calendrier.png"), full_page=False)
    check("Mise à niveau : aucune erreur", not errors, " | ".join(errors[:5]))
    context.close()
    server.shutdown()


def serve(root):
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://localhost:{server.server_port}/kot-dashboard/"


def main():
    root = Path(tempfile.mkdtemp())
    shutil.copytree(SITE, root / "kot-dashboard")
    server, url = serve(root)

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        if OLD:
            upgrade(browser, OLD)
        context = browser.new_context(viewport={"width": 1024, "height": 748},
                                      has_touch=True, accept_downloads=True)
        errors = []
        context.on("weberror", lambda e: errors.append(str(e.error)))
        context.route("https://geocoding-api.open-meteo.com/**", lambda r: r.fulfill(json={
            "results": [{"name": "Bruxelles", "latitude": 50.85, "longitude": 4.35}]},
            headers={"Access-Control-Allow-Origin": "*"}))
        context.route("https://api.open-meteo.com/**", lambda r: r.fulfill(json={
            "current": {"temperature_2m": 7.5},
            "daily": {"temperature_2m_min": [3], "temperature_2m_max": [9]}},
            headers={"Access-Control-Allow-Origin": "*"}))
        page = context.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(url)
        page.wait_for_selector("header.top")
        cards = page.locator("article.card").count()
        check("Démarrage", "0.1.2" in version(page), f"{cards} cartes")
        wait_ok(page, "offline-ready", 30000)
        check("Fichiers en cache", True, detail(page, "offline-ready"))
        check("Première ouverture non validée", "À faire" in badge(page, "persistence"))
        page.screenshot(path=str(OUT / "paysage.png"))

        page.reload()
        page.wait_for_selector("header.top")
        page.wait_for_timeout(600)
        check("Un rechargement ne compte pas comme réouverture", "À faire" in badge(page, "persistence"), detail(page, "persistence"))
        page.close()
        page = context.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(url)
        wait_ok(page, "persistence")
        check("Données retrouvées après réouverture", "n° 2" in detail(page, "persistence"), detail(page, "persistence"))

        page.locator('[data-test="device"] input').fill("15.8.8")
        press(page, "device", "Enregistrer")
        wait_ok(page, "device")
        press(page, "speed", "Mesurer")
        wait_ok(page, "speed")
        check("Base : 1000 écritures", True, detail(page, "speed"))

        # Export puis import du même fichier
        with page.expect_download() as info:
            press(page, "export", "Exporter")
        exported = OUT / "export.json"
        info.value.save_as(exported)
        press(page, "export", "Oui")
        page.locator('[data-test="import"] input').set_input_files(str(exported))
        wait_ok(page, "import")
        check("Aller-retour export/import", True)
        wrong = OUT / "mauvais.json"
        wrong.write_text("pas du json")
        page.locator('[data-test="import"] input').set_input_files(str(wrong))
        page.wait_for_selector('[data-test="import"] .badge.ko')
        check("Fichier invalide refusé", "illisible" in detail(page, "import"))
        page.locator('[data-test="import"] input').set_input_files(str(exported))
        wait_ok(page, "import")

        photo = OUT / "grande.jpg"
        Image.new("RGB", (4032, 3024), "#3a7bd5").save(photo)
        page.locator('[data-test="photo"] input').set_input_files(str(photo))
        wait_ok(page, "photo")
        check("Photo réduite et enregistrée", "2048×1536" in detail(page, "photo"), detail(page, "photo"))

        calendar(page)

        press(page, "sound", "Jouer un son")
        press(page, "sound", "Oui")
        wait_ok(page, "sound")
        press(page, "weather", "Tester")
        wait_ok(page, "weather")
        check("Météo (réponse simulée)", "7.5" in detail(page, "weather"))
        press(page, "fps", "Mesurer")
        page.wait_for_selector('[data-test="fps"] .badge.ok, [data-test="fps"] .badge.warn', timeout=15000)
        check("Mesure de fluidité", True, detail(page, "fps"))

        block = page.locator(".drag-block")
        block.scroll_into_view_if_needed()
        a, b = block.bounding_box(), page.locator(".drag-target").bounding_box()
        page.mouse.move(a["x"] + 20, a["y"] + 20)
        page.mouse.down()
        page.mouse.move(b["x"] + 30, b["y"] + 30, steps=8)
        page.mouse.up()
        wait_ok(page, "drag")
        check("Déplacement du bloc", True)
        page.set_viewport_size({"width": 768, "height": 1004})
        wait_ok(page, "orientation2")
        check("Orientations détectées", True, detail(page, "orientation2"))
        overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check("Pas de débordement en portrait", overflow <= 0, str(overflow))
        page.evaluate("window.scrollTo(0, 0)")
        page.screenshot(path=str(OUT / "portrait.png"))
        page.set_viewport_size({"width": 1024, "height": 748})
        check("Pas de débordement en paysage",
              page.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0)

        # Mise à jour puis retour
        press(page, "update", "Installer la 0.1.3")
        page.locator("header.top .version", has_text="0.1.3").wait_for(timeout=20000)
        check("Mise à jour 0.1.3", detail(page, "import") != "" and "Réussi" in badge(page, "import"))
        # Hors connexion avec la version choisie
        context.set_offline(True)
        page.reload()
        page.wait_for_selector("header.top")
        check("Hors connexion (0.1.3)", "0.1.3" in version(page))
        wait_ok(page, "offline-launch")
        check("Ouverture sans réseau détectée", True)
        press(page, "update", "Revenir à la 0.1.2")
        page.locator("header.top .version", has_text="0.1.2").wait_for(timeout=20000)
        wait_ok(page, "update")
        check("Retour 0.1.2 hors connexion, données conservées", "Réussi" in badge(page, "photo"))
        context.set_offline(False)
        page.reload()
        page.wait_for_selector("header.top")

        # Panne simulée
        press(page, "rescue", "Simuler une panne")
        page.wait_for_selector("#kot-rescue", timeout=20000)
        page.screenshot(path=str(OUT / "secours.png"))
        check("Mode secours affiché", "0.1.9" in page.locator("#kot-rescue").inner_text())
        page.reload()
        page.wait_for_selector("#kot-rescue", timeout=20000)
        page.reload()
        page.wait_for_selector("#kot-rescue", timeout=20000)
        check("Blocage après deux échecs", "2 reprises" in page.locator("#kot-rescue").inner_text())
        page.get_by_role("button", name="Revenir à la version 0.1.2").click()
        page.wait_for_selector("header.top", timeout=20000)
        wait_ok(page, "rescue")
        check("Retour depuis la panne", "0.1.2" in version(page))

        # Page de secours, en ligne puis hors connexion
        for offline in (False, True):
            context.set_offline(offline)
            page.goto(url + "recovery.html")
            page.get_by_role("button", name="1. Préparer le fichier").click()
            page.locator("#save:enabled").wait_for()
            with page.expect_download() as info:
                page.get_by_role("button", name="2. Enregistrer le fichier").click()
            dump_path = OUT / "secours.json"
            info.value.save_as(dump_path)
            dump = json.loads(dump_path.read_text())
            names = list(dump["databases"])
            photo_row = dump["databases"]["kot-diagnostic"]["stores"]["photos"][0]["value"]["data"]
            check(f"Page de secours{' hors connexion' if offline else ''}",
                  names == ["kot-diagnostic"] and "__base64" in photo_row, str(names))
        created = page.evaluate("indexedDB.databases().then(l => l.map(d => d.name))")
        check("La page de secours ne crée aucune base", created == ["kot-diagnostic"], str(created))
        context.set_offline(False)

        page.goto(url)
        page.wait_for_selector("header.top")
        page.get_by_role("button", name="Rapport", exact=True).click()
        report = page.locator("textarea").input_value()
        check("Rapport", "[OK] Version de ton iPad" in report and "Bruxelles" not in report,
              f"{len(report.splitlines())} lignes")
        page.screenshot(path=str(OUT / "rapport.png"))
        # Nouvelle version publiée : proposée, jamais imposée
        published = root / "kot-dashboard" / "versions.json"
        data = json.loads(published.read_text())
        data["recommended"] = "0.1.3"
        published.write_text(json.dumps(data))
        page.reload()
        page.wait_for_selector("#kot-update")
        check("Mise à jour proposée sans être imposée", "0.1.2" in version(page))
        page.screenshot(path=str(OUT / "proposition.png"))
        page.get_by_role("button", name="Plus tard").click()
        check("« Plus tard » ferme la proposition", page.locator("#kot-update").count() == 0)
        page.reload()
        page.wait_for_selector("#kot-update")
        page.get_by_role("button", name="Mettre à jour").click()
        page.locator("header.top .version", has_text="0.1.3").wait_for(timeout=20000)
        wait_ok(page, "photo")
        check("Mise à jour acceptée, données conservées",
              page.locator("#kot-update").count() == 0 and "Réussi" in badge(page, "photo"))

        unexpected = [e for e in errors if "Panne simulée" not in e and "ERR_INTERNET_DISCONNECTED" not in e]
        check("Aucune erreur inattendue en console", not unexpected, " | ".join(unexpected[:5]))
        browser.close()
    server.shutdown()
    print(f"\n{sum(results)}/{len(results)} vérifications réussies. Captures : {OUT}")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
