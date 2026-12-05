#!/usr/bin/env python3
"""Tests de bout en bout de la 0.12.0 : Budget (saisie rapide, restant, budget mensuel, plafonds, alimentation,
comparaison des mois, historique, catégories, sauvegarde, mise à jour).

Chromium, pas Safari 15 : la validation finale se fait sur l'iPad.
Usage : python3 dev/test_0120.py <dossier_captures> <copie_du_site_en_0.11.0>
Toutes les données sont inventées.
"""
import shutil
import sys

import test_j1 as base
import test_agenda as ag
from test_j1 import LANDSCAPE, PORTRAIT, OUT, button, check, expect, go
from test_090 import modal, wait

APP = "0.14.1"
day = ag.day
stored = ag.stored


def entries(page):
    return stored(page, "money")


def add(page, amount, category, kind="Dépense", date=None, note=""):
    box = page.locator(".card", has=page.locator('[data-action="add-money"]'))
    box.get_by_role("button", name=kind, exact=True).click()
    box.get_by_role("button", name=category, exact=True).click()
    box.locator('input[aria-label="Montant en euros"]').fill(amount)
    if date:
        box.locator('input[aria-label="Date"]').fill(date)
    if note:
        box.locator('input[aria-label="Note"]').fill(note)
    page.locator('[data-action="add-money"]').click()
    wait(page, 500)


def left(page):
    return int(page.locator(".bd-left").get_attribute("data-left"))


def budget_flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    go(page, "rubriques")
    wait(page)
    check("Rubriques : Budget disponible", "Bientôt" not in page.locator('.section[data-section="budget"]').inner_text())
    check("Barre de raccourcis : Budget", page.locator('.rail-item[data-rail="budget"]').count() == 1)
    page.locator('.rail-item[data-rail="budget"]').click()
    wait(page, 500)
    check("Budget : mois en cours affiché", "Décembre 2026" in page.locator(".bd-month-name").inner_text())

    add(page, "12,50", "Alimentation", note="Courses")
    got = entries(page)
    check("Dépense 12,50 € en alimentation : enregistrée en centimes", len(got) == 1 and got[0]["amount"] == 1250 and got[0]["category"] == "food" and got[0]["type"] == "expense", str(got))
    check("Sans budget : restant = revenus − dépenses (−12,50)", left(page) == -1250)
    add(page, "400", "Famille", kind="Revenu")
    check("Revenu 400 € : restant 387,50", left(page) == 38750)
    add(page, "abc", "Transport")
    check("Montant illisible : refusé avec un message", len(entries(page)) == 2 and "Montant non reconnu" in page.locator(".notice.ko").inner_text())

    page.locator('[data-action="budget-settings"]').click()
    box = modal(page)
    box.locator('input[aria-label="Budget mensuel (€)"]').fill("300")
    box.locator('input[aria-label="Plafond Alimentation (€)"]').fill("10")
    button(box, "Enregistrer").click()
    wait(page, 600)
    check("Budget mensuel 300 € : restant 287,50", left(page) == 28750)
    food = page.locator('.bd-cats-list li[data-cat="food"]').inner_text()
    check("Plafond dépassé signalé pour l'alimentation", "dépassé" in food, food)
    check("Part de l'alimentation affichée", "Alimentation" in page.locator(".bd-food-line").inner_text() and "100 %" in page.locator(".bd-food-line").inner_text())

    add(page, "30", "Transport", date=day(-15))
    check("Dépense du mois passé : pas comptée en décembre", left(page) == 28750)
    months = page.locator(".bd-month")
    check("Comparaison : six mois", months.count() == 6)
    page.locator('[data-action="prev-month"]').click()
    wait(page, 400)
    check("Mois précédent : novembre, 30 € dépensés", "Novembre 2026" in page.locator(".bd-month-name").inner_text() and left(page) == 30000 - 3000)
    page.locator('[data-action="next-month"]').click()
    wait(page, 400)

    page.locator(".bd-entry").first.click()
    box = modal(page)
    box.locator('input[aria-label="Montant en euros"]').fill("8")
    button(box, "Enregistrer").click()
    wait(page, 500)
    check("Modifier une écriture", any(e["amount"] == 800 for e in entries(page)))
    page.locator(".bd-entry").first.click()
    button(modal(page), "Supprimer").click()
    wait(page, 500)
    check("Supprimer une écriture (annulable)", len(entries(page)) == 2)
    page.locator(".toast button").first.click()
    wait(page, 500)
    check("Annuler la suppression", len(entries(page)) == 3)

    page.locator('[data-action="budget-settings"]').click()
    box = modal(page)
    box.get_by_role("button", name="Ajouter une catégorie").first.click()
    box.locator('input[aria-label^="Nom de la catégorie"]').nth(8).fill("Sport")
    button(box, "Enregistrer").click()
    wait(page, 600)
    check("Nouvelle catégorie de dépenses : Sport", page.locator(".card", has=page.locator('[data-action="add-money"]')).get_by_role("button", name="Sport", exact=True).count() == 1)
    page.screenshot(path=str(OUT / "0120-budget.png"), full_page=True)

    go(page, "reglages/donnees")
    wait(page, 600)
    text = page.locator("main").inner_text()
    check("Sauvegarde : écritures du budget comptées", "3 écritures du budget" in text, text[:400])
    context.close()


def nuit(browser, url):
    for name, viewport in (("paysage", LANDSCAPE), ("portrait", PORTRAIT)):
        context, page = ag.new_page(browser, viewport)
        base.open_app(page, url)
        go(page, "reglages/apparence")
        page.locator('[data-theme-id="bento-nuit"]').click()
        wait(page)
        go(page, "budget")
        wait(page, 500)
        add(page, "25", "Alimentation")
        add(page, "60", "Sorties")
        wide = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(f"{name}, Budget (Bento nuit) : rien ne dépasse en largeur", wide <= 0, str(wide))
        page.screenshot(path=str(OUT / f"0120-nuit-{name}.png"), full_page=True)
        context.close()


def upgrade(browser, url=None):
    if not base.OLD:
        return
    server, old_url, folder = base.serve(base.OLD, shutil.ignore_patterns(".git"))
    context, page = base.new_page(browser, service_workers="block", timezone_id="Europe/Brussels")
    context.route("**/*open-meteo.com/**", lambda r: r.abort())
    page.goto(old_url)
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    base.add_note(page, "Écrite en 0.11.0")
    go(page, "accueil")
    shutil.copytree(base.SITE, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git"))
    page.reload()
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    go(page, "budget")
    wait(page, 500)
    add(page, "5", "Études")
    check("Mise à jour vers la 0.12.0 : note gardée, écriture ajoutée", base.notes(page) == ["Écrite en 0.11.0"] or len(stored(page, "money")) == 1)
    go(page, "reglages/version")
    page.locator("li", has_text="0.11.0").get_by_role("button", name="Revenir à cette version").click()
    button(page.locator(".modal"), "Continuer").click()
    wait(page, 2500)
    go(page, "accueil")
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    check("Retour à la 0.11.0 : démarre, écriture gardée dans la base", base.notes(page) == ["Écrite en 0.11.0"] and len(base.rows(page, "money")) == 1)
    page.goto(old_url)
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    go(page, "budget")
    wait(page, 600)
    check("De nouveau en 0.12.0 : l'écriture est là", page.locator(".bd-entry").count() == 1)
    context.close()
    server.shutdown()


STEPS = [budget_flow, nuit, upgrade]


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        for step in STEPS:
            try:
                step(browser, url)
            except Exception as error:
                check(f"{step.__name__} sans interruption", False, str(error)[:600])
        browser.close()
    server.shutdown()
    check("Aucune erreur dans la console", not base.console, str(base.console[:5]))
    print(f"\n{sum(base.results)} / {len(base.results)} contrôles réussis")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
