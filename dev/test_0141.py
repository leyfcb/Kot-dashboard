#!/usr/bin/env python3
"""Tests de bout en bout de la 0.14.1 : évaluations (examens) depuis un calendrier importé ;
socle plus léger (cache d'une seule version, anciennes versions retirées, liste des versions connue si le réseau traîne) ;
mesure de vitesse dans Réglages > Version.

Chromium, pas Safari 15. Usage : python3 dev/test_0141.py <dossier_captures> <copie_du_site_en_0.14.0>
Toutes les données sont inventées.
"""
import json
import shutil
import sys
from pathlib import Path

import test_j1 as base
import test_agenda as ag
import test_080 as t8
from test_j1 import OUT, button, check, expect, go, title, notes
from test_090 import modal, wait, add_subject, stored, one

APP = "0.18.1"
OLD = Path(sys.argv[2]) if len(sys.argv) > 2 else None

EXAMS = t8.ICS.replace("END:VCALENDAR", """BEGIN:VEVENT
UID:exa-1
DTSTART;TZID=Europe/Brussels:20270112T090000
DTEND;TZID=Europe/Brussels:20270112T120000
SUMMARY:ESSA1234 Examen écrit
LOCATION:Auditoire B
END:VEVENT
BEGIN:VEVENT
UID:exa-2
DTSTART;TZID=Europe/Brussels:20270120T140000
DTEND;TZID=Europe/Brussels:20270120T150000
SUMMARY:ESSA1234 Examen oral
END:VEVENT
BEGIN:VEVENT
UID:exa-3
DTSTART;TZID=Europe/Brussels:20261215T083000
DTEND;TZID=Europe/Brussels:20261215T103000
SUMMARY:ESSA1234 Cours magistral
END:VEVENT
BEGIN:VEVENT
UID:exa-4
DTSTART;TZID=Europe/Brussels:20270125T090000
DTEND;TZID=Europe/Brussels:20270125T110000
SUMMARY:ESSA1234 Examen de rattrapage
END:VEVENT
END:VCALENDAR""")


def exams_flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    ag.agenda(page, "week")
    page.locator('[data-action="save"]').click()
    modal(page).locator('input[type="file"]').set_input_files(str(t8.write_ics("examens.ics", EXAMS)))
    button(modal(page), "Importer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    # Masquer l'examen de rattrapage dans l'agenda : il ne doit pas être proposé.
    page.evaluate("location.hash = '#/agenda'")
    for _ in range(7):
        page.locator('button[aria-label="Suivant"]').click()
        wait(page, 150)
    blk = page.locator(".time-grid .block.imported", has_text="rattrapage")
    check("Agenda : l'examen de rattrapage est visible (semaine du 25/01)", blk.count() == 1)
    blk.first.click()
    page.locator('[data-action="imported-hide"]').click()
    wait(page, 400)

    s = add_subject(page, "Matière d'essai", "ESSA1234")
    page.locator('[data-action="evals-from-calendar"]').click()
    box = modal(page)
    expect(box.locator("h2")).to_have_text("Évaluations depuis un calendrier")
    box.locator('input[aria-label="Mots du titre"]').fill("essa1234 examen")
    wait(page)
    text = box.inner_text()
    check("Examens trouvés : tous les mots du titre (cours et rattrapage masqué exclus)", "2 éléments trouvés" in text and "2 nouvelles évaluations" in text, text[:300])
    box.locator('input[aria-label="Mots du titre"]').fill("essa1234")
    wait(page)
    check("Avec le code seul : le cours aussi (3 éléments)", "3 éléments trouvés" in box.inner_text(), box.inner_text()[:200])
    box.locator('input[aria-label="Mots du titre"]').fill("essa1234 examen")
    wait(page)
    button(box, "Importer les évaluations").click()
    wait(page, 600)
    evals = stored(page, "evals")
    check("Deux examens créés (type Examen, heure, lieu en note, clé)",
          len(evals) == 2 and all(e["kind"] == "exam" and e["uid"] and e["subject"] == s["id"] for e in evals)
          and sorted(e["start"] for e in evals) == ["09:00", "14:00"] and any(e["note"] == "Auditoire B" for e in evals), json.dumps(evals)[:400])
    check("Fiche de la matière : examens listés", page.locator(".eval").count() == 2)
    first = sorted(evals, key=lambda e: e["date"])[0]
    page.locator(f'[data-eval="{first["id"]}"] .eval-head').click()
    modal(page).locator('input[aria-label="Résultat"]').fill("15/20")
    button(modal(page), "Enregistrer").click()
    wait(page, 400)
    page.locator('[data-action="evals-from-calendar"]').click()
    modal(page).locator('input[aria-label="Mots du titre"]').fill("essa1234 examen")
    wait(page)
    check("Nouvel import : rien à ajouter", "0 nouvelle évaluation" in modal(page).inner_text(), modal(page).inner_text()[:200])
    button(modal(page), "Fermer").click()
    check("Nouvel import : le résultat et la clé restent", one(page, "evals", id=first["id"])["result"] == "15/20" and one(page, "evals", id=first["id"])["uid"])
    # Agenda : pas de doublon (l'examen y est déjà par le calendrier importé).
    ag.agenda(page, "week")
    n = 0
    for arrow in ["Précédent"] * 8 + ["Suivant"] * 16:
        n = max(n, page.locator(".time-grid .block", has_text="Examen écrit").count())
        page.locator(f'button[aria-label="{arrow}"]').click()
        wait(page, 120)
    check("Agenda : l'examen importé n'apparaît qu'une fois", n == 1, str(n))
    # Blocus : la frise connaît les examens importés.
    go(page, "etudes")
    wait(page)
    page.screenshot(path=str(OUT / "0141-examens.png"))
    context.close()


def speed(browser, url):
    context, page = ag.new_page(browser, clock=False)
    base.open_app(page, url)
    go(page, "reglages/version")
    card = page.locator(".card").filter(has=page.get_by_role("heading", name="Vitesse", exact=True))
    expect(card).to_be_visible()
    text = card.inner_text()
    check("Réglages > Version : durée du dernier démarrage", "Dernier démarrage" in text and "Code" in text, text[:300])
    check("Réglages > Version : blocages comptés", "blocage" in text, text[:300])
    t = json.loads(page.evaluate("localStorage.getItem('kot.timings')"))
    check("Durées enregistrées dans l'ordre", t["launcher"] <= t["list"] <= t["css"] <= t["code"] <= t["ready"] and t["version"] == APP, str(t))
    page.screenshot(path=str(OUT / "0141-vitesse.png"))

    # Réseau lent : on démarre avec la dernière liste connue, la nouvelle arrive ensuite.
    real = json.loads((base.SITE / "versions.json").read_text(encoding="utf-8"))
    newer = json.loads(json.dumps(real))
    copy = dict(next(v for v in real["versions"] if v["id"] == APP))
    copy["id"] = "0.18.2"
    newer["versions"].append(copy)
    newer["recommended"] = "0.18.2"

    def slow(route):
        page.wait_for_timeout(3500)
        route.fulfill(status=200, content_type="application/json", body=json.dumps(newer))
    page.route("**/versions.json", slow)
    go(page, "accueil")
    page.reload()
    title(page, "Accueil")
    t = json.loads(page.evaluate("localStorage.getItem('kot.timings')"))
    check("Réseau lent : démarrage avec la dernière liste connue (moins de 3 s d'attente)", t.get("oldList") is True and t["list"] < 3200, str(t))
    expect(page.locator("#kot-update")).to_contain_text("0.18.2", timeout=8000)
    check("Réseau lent : la mise à jour est proposée quand la liste arrive", True)
    stored_list = json.loads(page.evaluate("localStorage.getItem('kot.manifest')"))
    check("Liste à jour gardée pour la fois suivante", stored_list["recommended"] == "0.18.2")
    context.close()


def upgrade(browser):
    """iPad déjà installé en 0.14.0 (ancien socle, plusieurs versions en cache), puis envoi de la 0.14.1."""
    server, url, folder = base.serve(OLD, shutil.ignore_patterns(".git"))
    context, page = base.new_page(browser)
    page.goto(url)
    title(page, "Accueil")
    base.add_note(page, "Avant 0.14.1")
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.wait_for_timeout(800)
    page.evaluate("""async () => {
      for (const id of ['0.12.0', '0.13.0']) { const c = await caches.open('kot-release-' + id); await c.put('releases/' + id + '/x.txt', new Response('x')); }
    }""")
    names = page.evaluate("caches.keys()")
    check("Avant : socle kot-core-4 et anciennes versions en cache", "kot-core-4" in names and "kot-release-0.12.0" in names, str(names))
    shutil.copytree(base.SITE, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git", "__pycache__"))
    page.reload()
    title(page, "Accueil")
    for _ in range(60):
        names = page.evaluate("caches.keys()")
        if "kot-core-5" in names and "kot-core-4" not in names:
            break
        page.wait_for_timeout(250)
    check("Après : nouveau socle kot-core-5, ancien supprimé", "kot-core-5" in names and "kot-core-4" not in names, str(names))
    page.reload()
    title(page, "Accueil")
    bar = page.locator("#kot-update")
    expect(bar).to_contain_text(APP)
    button(bar, "Mettre à jour").click()
    page.wait_for_timeout(1500)
    title(page, "Accueil")
    check("Mise à jour vers la 0.14.1 : note conservée", notes(page) == ["Avant 0.14.1"])
    page.wait_for_timeout(21500)
    names = page.evaluate("caches.keys()")
    check("Anciennes versions retirées du cache (0.14.1 et 0.14.0 gardées)",
          "kot-release-0.12.0" not in names and "kot-release-0.13.0" not in names and f"kot-release-{APP}" in names and "kot-release-0.14.0" in names, str(names))
    context.set_offline(True)
    page.reload()
    title(page, "Accueil")
    check("Hors connexion : démarre (fichiers lus dans le cache de la version)", notes(page) == ["Avant 0.14.1"])
    go(page, "budget")
    title(page, "Budget")
    go(page, "etudes")
    title(page, "Études")
    check("Hors connexion : rubriques ouvertes depuis le cache", True)
    context.set_offline(False)
    context.close()
    server.shutdown()


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        for flow in (exams_flow, speed):
            try:
                flow(browser, url)
            except Exception as error:
                check(f"{flow.__name__} sans interruption", False, str(error)[:600])
        if OLD:
            try:
                upgrade(browser)
            except Exception as error:
                check("upgrade sans interruption", False, str(error)[:600])
        browser.close()
    server.shutdown()
    check("Aucune erreur dans la console", not base.console, str(base.console[:5]))
    print(f"\n{sum(base.results)} / {len(base.results)} contrôles réussis")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
