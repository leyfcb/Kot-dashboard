#!/usr/bin/env python3
"""Tests de bout en bout de la version 0.2.0 (Chromium, tailles de l'iPad mini 4).

Le site est servi sous /kot-dashboard/ comme sur GitHub Pages.
Limite : ce n'est PAS Safari 15 ; la validation finale se fait sur l'iPad.
Usage : python3 dev/test_j1.py [dossier_captures] [copie_du_site_publié]
"""
import functools
import json
import os
import shutil
import sys
import tempfile
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
# Archive ZIP : dev/ et site/ côte à côte. Dépôt GitHub : la racine est le site.
SITE = ROOT / "site" if (ROOT / "site").is_dir() else ROOT
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
OUT.mkdir(parents=True, exist_ok=True)
OLD = Path(sys.argv[2]) if len(sys.argv) > 2 else None
APP = "0.2.0"
START_THEME = ("Nuit", "#0f1226")  # thème d'une installation neuve
THEMES = ("nuit", "ocean", "foret", "jour", "pastel")
NEXT = ("0.2.1", "0.2.2", "0.2.3")  # fausses versions plus récentes que APP
LANDSCAPE = {"width": 1024, "height": 748}
PORTRAIT = {"width": 768, "height": 1004}
ROUTES = ["accueil", "etudes", "agenda", "habitudes", "cuisine", "budget", "temps", "rubriques", "blocus", "taches", "extras", "plus", "notes",
          "ambiance", "musique", "reglages", "reglages/apparence", "reglages/donnees",
          "reglages/instantanes", "reglages/rubriques", "reglages/historique", "reglages/version",
          "reglages/confidentialite"]
results = []
console = []
expect.set_options(timeout=10000)


def check(name, condition, detail=""):
    results.append(bool(condition))
    print(("OK    " if condition else "ÉCHEC ") + name + (f" — {detail}" if detail else ""))


class Quiet(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".webmanifest": "application/manifest+json",
                      ".ics": "text/calendar"}

    def log_message(self, *args):
        pass


def serve(source, ignore=None):
    root = Path(tempfile.mkdtemp())
    shutil.copytree(source, root / "kot-dashboard", ignore=ignore)
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://localhost:{server.server_port}/kot-dashboard/", root / "kot-dashboard"


def watch(page):
    page.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: console.append(str(e)))
    return page


def new_page(browser, viewport=None, **options):
    context = browser.new_context(viewport=viewport or LANDSCAPE, has_touch=True,
                                  accept_downloads=True, locale="fr-BE", **options)
    # Depuis la 0.14.2 : les lectures gardées en mémoire sont gelées, une modification par le code lève une erreur.
    if os.environ.get('KOT_NOFREEZE') != '1':
        context.add_init_script("try { localStorage.setItem('kot.freeze', '1'); } catch (e) {}")
    return context, watch(context.new_page())


def title(page, text):
    expect(page.locator("main h1")).to_have_text(text)


def go(page, route):
    page.evaluate(f"location.hash = '#/{route}'")
    page.wait_for_timeout(120)


def css(page, name):
    return page.evaluate(f"getComputedStyle(document.documentElement).getPropertyValue('--{name}').trim()")


def rows(page, store, database="kot-data"):
    return page.evaluate("""([database, store]) => new Promise((resolve, reject) => {
      const open = indexedDB.open(database);
      open.onsuccess = () => {
        const db = open.result;
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => { db.close(); resolve(request.result); };
        request.onerror = () => reject(request.error);
      };
    })""", [database, store])


def notes(page):
    return sorted(r.get("text", "") for r in rows(page, "notes") if not r.get("deletedAt"))


def reasons(page):
    return [r["reason"] for r in rows(page, "snapshots", "kot-snapshots")]


def toast(page, text):
    expect(page.locator(".toast", has_text=text)).to_be_visible()


def button(scope, name):
    return scope.get_by_role("button", name=name, exact=True)


def add_note(page, text):
    page.locator("button.bar-add, button.nav-add").click()
    page.locator(".modal textarea").fill(text)
    button(page.locator(".modal"), "Enregistrer").click()
    expect(page.locator(".modal")).to_have_count(0)


def open_app(page, url):
    page.goto(url)
    title(page, "Accueil")


def download_backup(page, name):
    go(page, "reglages/donnees")
    save = button(page, "Enregistrer une sauvegarde")
    expect(save).to_be_enabled()
    with page.expect_download() as info:
        save.click()
    target = OUT / name
    info.value.save_as(target)
    return target


def choose(page, path):
    go(page, "reglages/donnees")
    title(page, "Sauvegarde et restauration")
    page.locator('input[type="file"]').set_input_files(str(path))


def refused(page, content, expected, label):
    bad = OUT / "refus.json"
    bad.write_text(content, encoding="utf-8")
    before = rows(page, "notes")
    choose(page, bad)
    expect(page.locator(".notice.ko")).to_contain_text(expected)
    check(f"Import refusé : {label}", rows(page, "notes") == before)
    go(page, "accueil")


def confirm_import(page, mode, message):
    button(page.locator(".preview-box"), mode).click()
    button(page.locator(".modal"), mode).click()
    toast(page, message)


def navigation(page):
    expect(page.locator(".bar-home")).to_have_attribute("aria-current", "page")
    check("Barre haute : plus de barre latérale", page.locator(".nav, .nav-item").count() == 0)
    page.locator(".bar-sections").click()
    title(page, "Toutes les rubriques")
    check("Barre : écran Rubriques", page.locator(".bar-sections").get_attribute("aria-current") == "page"
          and page.locator(".section").count() == 13)
    page.locator('.section[data-section="extras"]').click()
    title(page, "Extras")
    expect(page.locator("main")).to_contain_text("Avant de quitter le kot")
    check("Rubrique Extras ouverte depuis l'écran Rubriques", True)
    page.locator("main a.back").click()
    title(page, "Toutes les rubriques")
    page.locator('.section[data-section="settings"]').click()
    title(page, "Réglages")
    page.locator("a.row", has_text="Apparence").click()
    title(page, "Apparence")
    page.get_by_role("link", name="Retour").click()
    title(page, "Réglages")
    page.locator(".bar-home").click()
    title(page, "Accueil")
    check("Barre : retour à l'accueil", True)
    go(page, "nimporte")
    title(page, "Accueil")
    check("Adresse inconnue : accueil", True)


def note_cycle(page):
    go(page, "accueil")
    add_note(page, "Première note")
    expect(page.locator(".excerpts")).to_contain_text("Première note")
    check("Note ajoutée et visible à l'accueil", notes(page) == ["Première note"])
    page.locator("button.bar-add").click()
    button(page.locator(".modal"), "Enregistrer").click()
    expect(page.locator(".modal .notice.ko")).to_contain_text("vide")
    page.locator(".modal textarea").fill("Brouillon à garder")
    button(page.locator(".modal"), "Fermer").click()
    page.reload()
    title(page, "Accueil")
    page.locator("button.bar-add").click()
    check("Brouillon retrouvé après rechargement",
          page.locator(".modal textarea").input_value() == "Brouillon à garder")
    page.locator(".modal textarea").fill("")
    button(page.locator(".modal"), "Fermer").click()
    go(page, "notes")
    button(page, "Modifier").click()
    page.locator(".modal textarea").fill("Première note, corrigée")
    button(page.locator(".modal"), "Enregistrer").click()
    expect(page.locator(".note-text")).to_have_text("Première note, corrigée")
    check("Note modifiée", notes(page) == ["Première note, corrigée"])
    button(page, "Supprimer").click()
    button(page.locator(".toast"), "Annuler").click()
    expect(page.locator(".note-text")).to_have_text("Première note, corrigée")
    check("Suppression annulée", len(notes(page)) == 1)
    button(page, "Supprimer").click()
    button(page, "Corbeille (1)").click()
    button(page, "Restaurer").click()
    expect(page.locator(".note-text")).to_have_text("Première note, corrigée")
    check("Note restaurée depuis la corbeille", len(notes(page)) == 1)
    add_note(page, "<img src=x onerror=alert(1)> à jeter")
    expect(page.locator(".note-text")).to_have_count(2)
    check("Texte affiché sans être interprété", page.locator("main img").count() == 0)
    page.locator("article.note", has_text="à jeter").get_by_role("button", name="Supprimer").click()
    page.get_by_role("button", name="Corbeille (1)").click()
    button(page, "Vider la corbeille").click()
    button(page.locator(".modal"), "Annuler").click()
    check("Vider la corbeille : annulable avant", any(r.get("deletedAt") and r.get("text") for r in rows(page, "notes")))
    button(page, "Vider la corbeille").click()
    button(page.locator(".modal"), "Vider").click()
    expect(page.get_by_role("button", name="Corbeille")).to_have_count(0)
    purged = [r for r in rows(page, "notes") if r.get("purged")]
    check("Corbeille vidée : contenu effacé", len(purged) == 1 and "text" not in purged[0])


def first_snapshot(browser, url):
    context, page = new_page(browser)
    page.clock.install()
    open_app(page, url)
    check("Base vide : aucun instantané", reasons(page) == [])
    add_note(page, "Première donnée")
    page.clock.fast_forward("01:05")
    for _ in range(40):
        if reasons(page) == ["daily"]:
            break
        page.wait_for_timeout(250)
    check("Premier instantané du jour sans redémarrer", reasons(page) == ["daily"], str(reasons(page)))
    context.close()


def themes(page):
    go(page, "reglages/apparence")
    check(f"Thème de départ : {START_THEME[0]}", css(page, "bg") == START_THEME[1], css(page, "bg"))
    page.locator('[data-theme-id="jour"]').click()
    expect(page.locator('[data-theme-id="jour"]')).to_have_attribute("aria-pressed", "true")
    check("Thème Jour appliqué", css(page, "bg") == "#f1f2f9", css(page, "bg"))
    page.locator('[data-accent="rose"]').click()
    expect(page.locator('[data-accent="rose"]')).to_have_attribute("aria-pressed", "true")
    page.reload()
    title(page, "Apparence")
    check("Thème et couleur conservés", css(page, "bg") == "#f1f2f9" and css(page, "accent") == "#f07ac2")
    page.screenshot(path=str(OUT / "apparence-jour.png"))
    go(page, "reglages/historique")
    expect(page.locator(".entries li")).to_have_count(2)
    check("Historique : seul le dernier changement est annulable", button(page, "Annuler").count() == 1)
    button(page, "Annuler").click()
    toast(page, "Changement annulé")
    check("Annulation : couleur d'avant", css(page, "accent") == "#5163e0", css(page, "accent"))
    expect(page.locator(".entries li").first.locator(".tag")).to_have_text("Annulé")
    button(page, "Annuler").click()
    expect(page.locator(".entries .tag")).to_have_count(2)
    check("Annulation : thème d'avant", css(page, "bg") == START_THEME[1], css(page, "bg"))
    go(page, "reglages/apparence")
    page.get_by_role("switch").click()
    expect(page.locator("select")).to_have_count(2)
    page.locator("select").first.select_option("foret")
    expect(page.locator("select").first).to_have_value("foret")
    times = page.locator('input[type="time"]')
    times.nth(0).fill("00:00")
    times.nth(0).dispatch_event("change")
    expect(times.nth(0)).to_have_value("00:00")
    times.nth(1).fill("23:59")
    times.nth(1).dispatch_event("change")
    expect(times.nth(1)).to_have_value("23:59")
    page.wait_for_timeout(200)
    check("Thème automatique selon l'heure", css(page, "bg") == "#0d1d16", css(page, "bg"))
    page.screenshot(path=str(OUT / "apparence-auto.png"))
    page.get_by_role("switch").click()
    expect(page.locator("[data-theme-id]")).to_have_count(len(THEMES))
    check("Retour au thème choisi", css(page, "bg") == START_THEME[1], css(page, "bg"))


def modules(page):
    card = page.locator('.section[data-section="budget"]')
    go(page, "reglages/rubriques")
    page.locator('[data-module="budget"] .switch').click()
    expect(page.locator('[data-module="budget"] .switch')).to_have_attribute("aria-checked", "false")
    page.reload()
    title(page, "Rubriques affichées")
    go(page, "rubriques")
    expect(page.locator(".section")).to_have_count(12)
    check("Rubrique masquée, conservé après rechargement", card.count() == 0)
    go(page, "budget")
    expect(page.locator("main")).to_contain_text("Rubrique masquée")
    go(page, "reglages/historique")
    page.locator(".entries li", has_text="Budget").get_by_role("button", name="Annuler").click()
    toast(page, "Changement annulé")
    go(page, "rubriques")
    expect(card).to_have_count(1)
    check("Rubrique rétablie depuis l'historique", True)
    go(page, "reglages/rubriques")
    page.locator('[data-module="notes"] .switch').click()
    expect(page.locator("button.bar-add")).to_be_hidden()
    go(page, "accueil")
    expect(page.locator("main h2", has_text="Notes rapides")).to_have_count(0)
    check("Notes masquées : bouton + et bloc retirés", len(notes(page)) == 1)
    go(page, "reglages/rubriques")
    page.locator('[data-module="notes"] .switch').click()
    expect(page.locator("button.bar-add")).to_be_visible()


def backups(page):
    add_note(page, "Note B")
    go(page, "accueil")
    expect(page.locator("main")).to_contain_text("Aucune sauvegarde dans un fichier")
    first = download_backup(page, "sauvegarde.json")
    button(page, "Non").click()
    expect(page.locator("main")).to_contain_text("Rien n'est noté")
    check("Sauvegarde non confirmée : rien noté", not any(
        r["key"] == "lastBackupAt" for r in rows(page, "meta", "kot-snapshots")))
    with page.expect_download():
        button(page, "Enregistrer une sauvegarde").click()
    button(page, "Oui, il est enregistré").click()
    expect(page.locator("main")).to_contain_text("Dernière sauvegarde aujourd'hui")
    check("Sauvegarde confirmée et datée", True)
    dump = json.loads(first.read_text(encoding="utf-8"))
    check("Fichier : contenu complet sans secrets",
          dump["app"] == "kot-dashboard" and sorted(dump["stores"]) == ["appointments", "blocus", "calendars", "chapters", "evals", "events", "groceries", "habits", "journal", "meals", "money", "notes", "pantry", "periods", "plants", "recipes", "reminders", "sessions", "settings", "studyblocks", "subjects", "tasks", "timelogs", "workouts", "works"],
          str(sorted(dump["stores"])))

    refused(page, "pas du json", "illisible", "fichier illisible")
    refused(page, json.dumps({"app": "kot-diagnostic", "token": "x"}), "test de l'iPad", "fichier du diagnostic")
    refused(page, json.dumps({**dump, "format": 2}), "plus récente", "format plus récent")
    refused(page, json.dumps({**dump, "stores": {**dump["stores"], "futur": [{"id": "t"}]}}),
            "rubriques inconnues", "rubrique inconnue")
    refused(page, json.dumps({**dump, "stores": {**dump["stores"], "notes": [{"text": "sans id"}]}}),
            "identifiant", "élément sans identifiant")
    refused(page, json.dumps({**dump, "stores": {"notes": "abc"}}), "abîmée", "contenu abîmé")
    refused(page, json.dumps({"app": "autre"}), "n'est pas une sauvegarde", "autre application")

    # Fusion : A mise à jour (plus récente), B gardée (plus ancienne dans le fichier), C ajoutée
    stored = {r["text"]: r for r in dump["stores"]["notes"] if r.get("text")}
    a, b = stored["Première note, corrigée"], stored["Note B"]
    now = int(time.time() * 1000)
    merged = json.loads(json.dumps(dump))
    merged["stores"]["notes"] = [
        {**a, "text": "A venue du fichier", "updatedAt": now + 60000},
        {**b, "text": "B ancienne", "updatedAt": b["updatedAt"] - 1000},
        {"id": "c-1", "text": "Note C", "createdAt": now, "updatedAt": now, "deletedAt": None},
    ]
    merge_file = OUT / "fusion.json"
    merge_file.write_text(json.dumps(merged), encoding="utf-8")
    choose(page, merge_file)
    box = page.locator(".preview-box")
    expect(box).to_contain_text("1 ajout, 1 mise à jour")
    expect(box).to_contain_text("Gardés : « Note B »")
    page.screenshot(path=str(OUT / "apercu-import.png"), full_page=True)
    button(box, "Fusionner").click()
    button(page.locator(".modal"), "Annuler").click()
    check("Import annulé : rien ne change", notes(page) == ["Note B", "Première note, corrigée"])
    confirm_import(page, "Fusionner", "Sauvegarde fusionnée")
    check("Fusion : la plus récente gagne", notes(page) == ["A venue du fichier", "Note B", "Note C"], str(notes(page)))

    replaced = json.loads(json.dumps(dump))
    replaced["stores"]["notes"] = [merged["stores"]["notes"][2]]
    replaced["stores"]["settings"] = [{"id": "theme", "value": {"theme": "ocean"}, "createdAt": 1,
                                       "updatedAt": 1, "deletedAt": None}]
    del replaced["stores"]["journal"]
    journal_before = len(rows(page, "journal"))
    replace_file = OUT / "remplacement.json"
    replace_file.write_text(json.dumps(replaced), encoding="utf-8")
    choose(page, replace_file)
    expect(page.locator(".preview-box")).to_contain_text("Absent du fichier, donc non modifié")
    confirm_import(page, "Remplacer", "Données remplacées")
    check("Remplacement : exactement le fichier", notes(page) == ["Note C"] and css(page, "bg") == "#071b2a")
    check("Remplacement : rubrique absente du fichier intacte", len(rows(page, "journal")) == journal_before)

    found = reasons(page)
    check("Instantané avant chaque import", found.count("before-import") == 2, str(found))
    go(page, "reglages/instantanes")
    page.locator('li[data-reason="before-import"]').last.get_by_role("button", name="Restaurer").click()
    button(page.locator(".modal"), "Restaurer").click()
    toast(page, "Instantané restauré")
    check("Restauration d'un instantané", notes(page) == ["Note B", "Première note, corrigée"], str(notes(page)))
    check("Instantané avant restauration", "before-restore" in reasons(page))
    page.reload()
    page.reload()
    title(page, "Instantanés")
    expect(page.locator('li[data-reason="daily"]')).to_have_count(1)
    check("Un seul instantané du jour", reasons(page).count("daily") == 1)
    button(page, "Créer un instantané maintenant").click()
    toast(page, "Instantané créé")
    expect(page.locator('li[data-reason="manual"]')).to_have_count(1)
    page.screenshot(path=str(OUT / "instantanes.png"), full_page=True)
    kept = page.evaluate("""async () => {
      const s = await import('./releases/__APP__/js/data/snapshots.js');
      for (let i = 0; i < 14; i += 1) await s.takeSnapshot('manual', '__APP__');
      const list = await s.listSnapshots();
      return [list.filter((x) => x.reason !== 'daily').length, list.filter((x) => x.reason === 'daily').length];
    }""".replace("__APP__", APP))
    check("Nombre d'instantanés limité", kept == [10, 1], str(kept))
    contents = rows(page, "contents", "kot-snapshots")
    check("Aucun contenu orphelin", len(contents) == 11, str(len(contents)))
    return first


def versions(page, folder):
    """Publie une fausse 0.2.1 : mise à jour proposée, instantané, retour arrière."""
    shutil.copytree(folder / "releases" / APP, folder / "releases" / NEXT[0])
    manifest = json.loads((folder / "versions.json").read_text(encoding="utf-8"))
    real = next(v for v in manifest["versions"] if v["id"] == APP)
    manifest["versions"].append({**real, "id": NEXT[0], "label": "Essai de mise à jour"})
    manifest["recommended"] = NEXT[0]
    (folder / "versions.json").write_text(json.dumps(manifest), encoding="utf-8")
    kept = notes(page)
    open_app(page, page.url.split("#")[0])
    expect(page.locator("#kot-update")).to_contain_text(NEXT[0])
    page.screenshot(path=str(OUT / "mise-a-jour.png"))
    go(page, "reglages/version")
    expect(page.locator("main h2").first).to_have_text(f"Version {APP}")
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator("main h2").first).to_have_text(f"Version {NEXT[0]}", timeout=20000)
    before = [r for r in rows(page, "snapshots", "kot-snapshots") if r["reason"] == "before-update"]
    check("Mise à jour : instantané avant, données gardées",
          len(before) == 1 and before[0]["appVersion"] == APP and notes(page) == kept)
    page.locator("li", has_text=f"Version {APP}").get_by_role("button", name="Revenir à cette version").first.click()
    button(page.locator(".modal"), "Continuer").click()
    expect(page.locator("main h2").first).to_have_text(f"Version {APP}", timeout=20000)
    check("Retour à la version précédente, données gardées", notes(page) == kept)

    # Version cassée : le lanceur propose de revenir
    for name, target in ((NEXT[1], "js/app.js"), (NEXT[2], "js/modules/home.js")):
        shutil.copytree(folder / "releases" / APP, folder / "releases" / name)
        (folder / "releases" / name / target).write_text("ceci n'est pas du code(", encoding="utf-8")
        manifest["versions"].append({**real, "id": name})
        manifest["recommended"] = name
        (folder / "versions.json").write_text(json.dumps(manifest), encoding="utf-8")
        go(page, "accueil")
        page.reload()
        title(page, "Accueil")
        button(page.locator("#kot-update"), "Mettre à jour").click()
        page.locator("#kot-rescue").wait_for(timeout=20000)
        text = page.locator("#kot-rescue").inner_text()
        check(f"Panne ({target}) : mode secours",
              f"Revenir à la version {APP}" in text and "test de l'iPad" in text)
        if name == NEXT[1]:
            page.screenshot(path=str(OUT / "secours.png"))
        button(page, f"Revenir à la version {APP}").click()
        title(page, "Accueil")
        check(f"Retour après panne ({target})", notes(page) == kept)
    manifest["recommended"] = APP
    (folder / "versions.json").write_text(json.dumps(manifest), encoding="utf-8")


def offline(context, page, url):
    open_app(page, url)
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    context.set_offline(True)
    page.reload()
    title(page, "Accueil")
    for route, heading in (("reglages/historique", "Historique des réglages"), ("notes", "Notes rapides"),
                           ("reglages/donnees", "Sauvegarde et restauration"), ("budget", "Budget")):
        go(page, route)
        title(page, heading)
    add_note(page, "Écrite hors connexion")
    page.reload()
    title(page, "Budget")
    check("Hors connexion : pages et enregistrement", "Écrite hors connexion" in notes(page))
    context.set_offline(False)


def newer_database(page, url):
    """Une version plus récente a ajouté une rubrique : l'ancienne doit la préserver."""
    open_app(page, url)
    page.evaluate("""async () => {
      const { data } = await import('./releases/__APP__/js/data/db.js');
      const old = await data.open();
      const next = old.version + 1;
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('kot-data', next);
        request.onupgradeneeded = () => request.result.createObjectStore('futur', { keyPath: 'id' });
        request.onsuccess = () => {
          const tx = request.result.transaction('futur', 'readwrite');
          tx.objectStore('futur').put({ id: 't1', updatedAt: 5, blob: new Uint8Array([1, 2, 250]).buffer });
          tx.objectStore('futur').transaction.oncomplete = () => { request.result.close(); resolve(); };
        };
        request.onerror = () => reject(request.error);
      });
      const s = await import('./releases/__APP__/js/data/db.js');
      await s.data.put('secrets', { id: 'cle', value: 'NE-PAS-EXPORTER' });
    }""".replace("__APP__", APP))
    page.reload()
    title(page, "Accueil")
    add_note(page, "Note à retrouver")
    path = download_backup(page, "avec-nouvelle-rubrique.json")
    text = path.read_text(encoding="utf-8")
    dump = json.loads(text)
    check("Export : rubrique inconnue incluse (binaire compris)",
          dump["stores"]["futur"][0]["blob"] == {"__base64": "AQL6"})
    check("Export : secrets exclus", "NE-PAS-EXPORTER" not in text)
    choose(page, path)
    confirm_import(page, "Remplacer", "Données remplacées")
    back = page.evaluate("""() => new Promise((resolve) => {
      const open = indexedDB.open('kot-data');
      open.onsuccess = () => {
        const tx = open.result.transaction(['futur', 'secrets']);
        const task = tx.objectStore('futur').get('t1');
        const secret = tx.objectStore('secrets').get('cle');
        tx.oncomplete = () => resolve([Array.from(new Uint8Array(task.result.blob)), secret.result.value]);
      };
    })""")
    check("Import : binaire restauré, secrets intacts", back == [[1, 2, 250], "NE-PAS-EXPORTER"], str(back))
    page.goto(url + "recovery.html")
    button(page, "1. Préparer le fichier").click()
    page.locator("#save:enabled").wait_for()
    with page.expect_download() as info:
        button(page, "2. Enregistrer le fichier").click()
    target = OUT / "secours.json"
    info.value.save_as(target)
    text = target.read_text(encoding="utf-8")
    databases = json.loads(text)["databases"]
    check("Page de secours : bases KOT sans secrets",
          {"kot-data", "kot-snapshots"} <= set(databases) and "NE-PAS-EXPORTER" not in text, str(list(databases)))
    return target


def recovery_import(browser, url, recovery):
    context, page = new_page(browser)
    open_app(page, url)
    choose(page, recovery)
    page.wait_for_selector(".preview-box, .notice.ko")
    # La base neuve ne connaît pas « futur » : refus attendu, expliqué
    expect(page.locator(".notice.ko")).to_contain_text("futur")
    data = json.loads(recovery.read_text(encoding="utf-8"))
    del data["databases"]["kot-data"]["stores"]["futur"]
    cleaned = OUT / "secours-sans-taches.json"
    cleaned.write_text(json.dumps(data), encoding="utf-8")
    choose(page, cleaned)
    confirm_import(page, "Fusionner", "Sauvegarde fusionnée")
    check("Fichier de secours importable sur une installation neuve", notes(page) == ["Note à retrouver"])
    context.close()


SHARE_MOCK = """
  window.__shared = [];
  window.__mode = 'ok';
  navigator.canShare = (d) => window.__mode !== 'text' || d.files[0].type === 'text/plain';
  navigator.share = (d) => {
    window.__shared.push([d.files[0].name, navigator.userActivation.isActive]);
    if (window.__mode !== 'cancel') return Promise.resolve();
    return Promise.reject(new DOMException('annulé', 'AbortError'));
  };
"""


def sharing(browser, url):
    context, page = new_page(browser)
    page.add_init_script(SHARE_MOCK)
    open_app(page, url)
    go(page, "reglages/donnees")
    expect(button(page, "Enregistrer une sauvegarde")).to_be_disabled()
    check("Rien à sauvegarder : bouton inactif", True)
    add_note(page, "À partager")
    save = button(page, "Enregistrer une sauvegarde")
    expect(save).to_be_enabled()
    page.evaluate("window.__mode = 'cancel'")
    save.click()
    page.wait_for_timeout(200)
    check("Partage annulé : aucune question", button(page, "Oui, il est enregistré").count() == 0)
    page.evaluate("window.__mode = 'ok'")
    save.click()
    expect(button(page, "Oui, il est enregistré")).to_be_visible()
    shared = page.evaluate("window.__shared")
    check("Partage lancé directement par le toucher",
          shared[-1][0].startswith("kot-sauvegarde-") and shared[-1][0].endswith(".json") and shared[-1][1],
          str(shared))
    page.evaluate("window.__mode = 'text'")
    save.click()
    page.wait_for_timeout(200)
    check("Repli en fichier texte", page.evaluate("window.__shared").pop()[0].endswith(".txt"))
    context.close()


def broken_database(browser, url):
    context, page = new_page(browser)
    page.add_init_script("IDBFactory.prototype.open = () => { throw new DOMException('Base inaccessible', 'UnknownError'); };")
    before = len(console)
    page.goto(url)
    page.locator("#kot-rescue").wait_for(timeout=20000)
    check("Base inaccessible : mode secours, pas d'écran vide",
          "Sauvegarder mes données" in page.locator("#kot-rescue").inner_text())
    del console[before:]
    context.close()


def layout(browser, url):
    context, page = new_page(browser)
    open_app(page, url)
    add_note(page, "Acheter du café et relire le chapitre 3 avant jeudi.")
    add_note(page, "Mot de passe du Wi-Fi à demander au propriétaire")
    download_backup(page, "captures.json")
    for size, name in ((LANDSCAPE, "paysage"), (PORTRAIT, "portrait")):
        page.set_viewport_size(size)
        problems, small = [], []
        for route in ROUTES:
            go(page, route)
            page.wait_for_timeout(250)
            extra = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            if extra > 0:
                problems.append(f"{route} +{extra}")
            small += [f"{route}: {s}" for s in page.evaluate("""() => Array.from(
              document.querySelectorAll('main a, main button, main select, main input, nav a, nav button'))
              .map((e) => [e, e.getBoundingClientRect()])
              .filter(([e, r]) => r.width > 0 && (r.height < 43.5 || r.width < 43.5))
              .map(([e, r]) => `${e.tagName} ${e.textContent.slice(0, 20)} ${Math.round(r.width)}×${Math.round(r.height)}`)""")]
            page.screenshot(path=str(OUT / f"{name}-{route.replace('/', '-')}.png"), full_page=True)
        check(f"Pas de débordement en {name}", not problems, ", ".join(problems))
        check(f"Cibles tactiles ≥ 44 points en {name}", not small, " | ".join(small[:6]))
        go(page, "accueil")
        page.wait_for_timeout(250)
        add_note(page, f"Message en {name}")
        toast_box = page.locator(".toast").bounding_box()
        bar = page.locator(".bar").bounding_box()
        clear = toast_box["y"] >= bar["y"] + bar["height"] and toast_box["y"] + toast_box["height"] <= size["height"]
        check(f"Message sans chevauchement de la barre en {name}", clear, str(toast_box))
        page.screenshot(path=str(OUT / f"{name}-message.png"))
        # Depuis la 0.10.0 : barre de raccourcis à gauche en paysage (84 points), en bas en portrait.
        rail = page.locator(".rail").bounding_box() if page.locator(".rail").count() else None
        left = 84 if rail and rail["height"] > rail["width"] else 0
        check(f"Barre placée en haut, sur toute la largeur restante, en {name}", bar["x"] == left and bar["y"] == 0 and bar["width"] == size["width"] - left, str(bar))
        if rail:
            check(f"Raccourcis : {'à gauche' if left else 'en bas'} en {name}, sans chevaucher le message",
                  (rail["x"] == 0 and rail["height"] == size["height"]) if left else (rail["y"] + rail["height"] == size["height"] and toast_box["y"] + toast_box["height"] <= rail["y"]), str(rail))
        hidden = page.evaluate("(() => { const n = document.querySelector('.bar-inner'); return n.scrollWidth - n.clientWidth; })()")
        check(f"Barre entièrement visible en {name}", hidden <= 0, str(hidden))
    page.set_viewport_size(LANDSCAPE)
    for theme in [t for t in THEMES if t != START_THEME[0].lower()]:
        go(page, "reglages/apparence")
        page.locator(f'[data-theme-id="{theme}"]').click()
        page.wait_for_timeout(150)
        go(page, "accueil")
        page.wait_for_timeout(250)
        page.screenshot(path=str(OUT / f"theme-{theme}.png"))
    page.locator("button.bar-add").click()
    check("Nouvelle note : saisie prête dès le toucher",
          page.evaluate("document.activeElement.tagName") == "TEXTAREA")
    page.screenshot(path=str(OUT / "nouvelle-note.png"))
    context.close()


def upgrade(browser):
    """Part du site publié (0.1.2 installée avec des résultats), publie la 0.2.0."""
    server, url, folder = serve(OLD, shutil.ignore_patterns(".git"))
    context, page = new_page(browser)
    page.goto(url)
    page.wait_for_selector('[data-test="offline-ready"] .badge.ok', timeout=30000)
    page.locator('[data-test="device"] input').fill("15.8.8")
    button(page.locator('[data-test="device"]'), "Enregistrer").click()
    page.wait_for_selector('[data-test="device"] .badge.ok')
    before = len(rows(page, "results", "kot-diagnostic"))
    shutil.copytree(SITE, folder, dirs_exist_ok=True)
    page.reload()
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    check("Depuis le site publié : 0.2.0 proposée", "0.1.2" in page.locator("header.top .version").inner_text())
    button(page.locator("#kot-update"), "Mettre à jour").click()
    title(page, "Accueil")
    check("Passage à la 0.2.0", len(rows(page, "results", "kot-diagnostic")) >= before)
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    for _ in range(40):
        names = page.evaluate("caches.keys()")
        if "kot-core-3" in names and "kot-core-2" not in names:
            break
        page.wait_for_timeout(250)
    check("Nouveau cache du socle", "kot-core-3" in names and "kot-core-2" not in names, str(names))
    add_note(page, "Avant le test")
    go(page, "reglages/version")
    button(page, "Lancer le test de l'iPad").click()
    button(page.locator(".modal"), "Continuer").click()
    page.locator("header.top .version", has_text="0.1.2").wait_for(timeout=20000)
    page.wait_for_selector('[data-test="device"] .badge.ok')
    check("Test de l'iPad lancé depuis les réglages, résultats gardés", True)
    expect(page.locator("#kot-update")).to_contain_text(APP)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator("main")).to_contain_text("Version", timeout=20000)
    check("Retour à l'application depuis le test", notes(page) == ["Avant le test"])
    context.close()
    server.shutdown()


def main():
    server, url, folder = serve(SITE)
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        if OLD:
            upgrade(browser)
        context, page = new_page(browser)
        open_app(page, url)
        check("Installation neuve : 0.2.0", page.locator(".clock").inner_text()[2] == ":")
        expect(page.locator("main")).to_contain_text("Rien à sauvegarder")
        check("Aucun réglage écrit sans action", rows(page, "settings") == [] and rows(page, "journal") == [])
        page.screenshot(path=str(OUT / "premier-lancement.png"))
        navigation(page)
        note_cycle(page)
        themes(page)
        modules(page)
        backups(page)
        versions(page, folder)
        offline(context, page, url)
        context.close()
        context, page = new_page(browser)
        recovery = newer_database(page, url)
        context.close()
        recovery_import(browser, url, recovery)
        sharing(browser, url)
        first_snapshot(browser, url)
        broken_database(browser, url)
        layout(browser, url)
        browser.close()
    server.shutdown()
    expected = ("ERR_INTERNET_DISCONNECTED", "ceci", "SyntaxError", "Unexpected identifier", "Invalid or unexpected",
                "La page d'accueil ne peut pas s'afficher")
    unexpected = [e for e in console if not any(word in e for word in expected)]
    check("Aucune erreur inattendue en console", not unexpected, " | ".join(unexpected[:6]))
    print(f"\n{sum(results)}/{len(results)} vérifications réussies. Captures : {OUT}")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
