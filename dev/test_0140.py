#!/usr/bin/env python3
"""Tests de bout en bout de la 0.14.0 : calendrier importé, masquer ou modifier un élément (ce jour-là ou la série)
sans toucher aux autres ; changements gardés au réimport ; tout rétablir.

Chromium, pas Safari 15. Usage : python3 dev/test_0140.py <dossier_captures> <copie_du_site_en_0.13.0>
Toutes les données sont inventées.
"""
import shutil
import sys

import test_j1 as base
import test_agenda as ag
import test_080 as t8
from test_j1 import OUT, button, check, expect
from test_090 import modal, wait

APP = "0.14.0"


def blocks(page, text):
    return page.locator(".time-grid .block.imported", has_text=text)


def changes(page):
    cals = [c for c in base.rows(page, "calendars") if not c.get("deletedAt")]
    return cals[0].get("changes", {}) if cals else {}


def flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    ag.agenda(page, "week")
    page.locator('[data-action="save"]').click()
    modal(page).locator('input[type="file"]').set_input_files(str(t8.write_ics("essai.ics", t8.ICS)))
    expect(modal(page).locator("h2")).to_have_text("Importer un calendrier")
    button(modal(page), "Importer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    n = blocks(page, "Cours d, essai").count()
    check("Semaine : deux cours importés (lundi, jeudi)", n == 2, str(n))

    blocks(page, "Cours d, essai").first.click()
    page.locator('[data-action="imported-hide"]').click()
    wait(page, 500)
    check("Masquer ce jour-là : un seul cours caché, l'autre reste", blocks(page, "Cours d, essai").count() == 1 and len(changes(page)) == 1)

    blocks(page, "Cours d, essai").first.click()
    page.locator('[data-action="imported-edit"]').click()
    box = modal(page)
    box.locator('input[aria-label="Titre"]').fill("Cours déplacé")
    box.locator('input[aria-label="Début"]').fill("09:00")
    box.locator('input[aria-label="Fin"]').fill("11:00")
    box.locator('input[aria-label="Note"]').fill("Salle changée")
    button(box, "Enregistrer").click()
    wait(page, 500)
    moved = blocks(page, "Cours déplacé")
    check("Modifier ce jour-là : titre et heures changés dans KOT", moved.count() == 1 and "09:00" in moved.first.inner_text())
    page.locator('button[aria-label="Suivant"]').click()
    wait(page, 400)
    check("Semaine suivante (un seul cours, lundi exclu par le fichier) : l'original", blocks(page, "Cours d, essai").count() == 1 and blocks(page, "Cours déplacé").count() == 0)

    blocks(page, "Cours d, essai").first.click()
    page.locator('[data-action="imported-hide-series"]').click()
    wait(page, 500)
    check("Masquer toute la série : plus aucun cours de la série", blocks(page, "Cours d, essai").count() == 0)
    page.locator(".toast button").first.click()
    wait(page, 500)
    check("Annuler : la série revient", blocks(page, "Cours d, essai").count() == 1)

    # Réimport : les changements restent.
    page.locator('[data-action="save"]').click()
    modal(page).locator('input[type="file"]').first.set_input_files(str(t8.write_ics("essai2.ics", t8.ICS.replace("SUMMARY:Appel d'essai", "SUMMARY:Appel déplacé"))))
    expect(modal(page).locator("h2")).to_have_text("Importer un calendrier")
    button(modal(page), "Importer").click()
    wait(page, 600)
    check("Réimport : masquage et modification gardés", len(changes(page)) == 2, str(changes(page)))
    page.locator('[data-action="save"]').click()
    box = modal(page)
    wait(page, 600)
    check("Calendriers importés : changements comptés", "2 changements dans KOT" in box.inner_text(), box.inner_text()[:300])
    box.locator('[data-action="calendar-reset"]').click()
    wait(page, 500)
    check("Tout rétablir : plus aucun changement", changes(page) == {})
    page.screenshot(path=str(OUT / "0140-calendriers.png"))
    context.close()


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            flow(browser, url)
        except Exception as error:
            check("flow sans interruption", False, str(error)[:600])
        browser.close()
    server.shutdown()
    check("Aucune erreur dans la console", not base.console, str(base.console[:5]))
    print(f"\n{sum(base.results)} / {len(base.results)} contrôles réussis")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
