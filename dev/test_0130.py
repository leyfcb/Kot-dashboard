#!/usr/bin/env python3
"""Tests de bout en bout de la 0.13.0 : blocs d'accueil Blocus du jour, Temps et Budget (nouvelle installation,
données réelles, mise à jour d'une disposition déjà enregistrée).

Chromium, pas Safari 15. Usage : python3 dev/test_0130.py <dossier_captures> <copie_du_site_en_0.12.0>
Toutes les données sont inventées.
"""
import shutil
import sys

import test_j1 as base
import test_agenda as ag
from test_j1 import LANDSCAPE, PORTRAIT, OUT, button, check, expect, go
from test_090 import wait, add_subject
from test_0100 import new_blocus, add_block

APP = "0.14.0"
day = ag.day
stored = ag.stored


def order(page):
    return page.evaluate("Array.from(document.querySelectorAll('.widget'), (w) => w.dataset.widget)")


def widgets_flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    got = order(page)
    check("Nouvelle installation : blocs Blocus du jour, Temps, Budget sur l'accueil", all(x in got for x in ("blocus", "time", "budget")), str(got))
    check("Blocus du jour sans blocus : message", "Aucun blocus" in page.locator('.widget[data-widget="blocus"]').inner_text())
    page.locator('[data-action="w-pomodoro"]').click()
    wait(page, 600)
    w = page.locator('.widget[data-widget="time"]').inner_text()
    check("Bloc Temps : Pomodoro lancé depuis l'accueil", "Pomodoro" in w and ("25:00" in w or "24:5" in w), w)
    go(page, "temps")
    wait(page, 400)
    page.locator('[data-action="discard"]').click()
    wait(page, 400)

    go(page, "budget")
    wait(page, 400)
    box = page.locator(".card", has=page.locator('[data-action="add-money"]'))
    box.get_by_role("button", name="Alimentation", exact=True).click()
    box.locator('input[aria-label="Montant en euros"]').fill("9,90")
    page.locator('[data-action="add-money"]').click()
    wait(page, 500)
    go(page, "accueil")
    wait(page, 600)
    left = page.locator('.widget[data-widget="budget"] .w-money').get_attribute("data-left")
    check("Bloc Budget : restant du mois (−9,90 sans budget)", left == "-990", str(left))

    s = add_subject(page, "Matière d'essai", "ESS1000")
    new_blocus(page, "Blocus d'essai", day(-1), day(10))
    add_block(page, slot="8:30–10:30")
    go(page, "accueil")
    wait(page, 600)
    w = page.locator('.widget[data-widget="blocus"]')
    check("Bloc Blocus du jour : la session d'aujourd'hui", "ESS1000" in w.inner_text() and "08:30" in w.inner_text(), w.inner_text())
    w.get_by_role("button", name="Session de 08:30 faite").click()
    wait(page, 500)
    check("Bloc Blocus du jour : « Fait » coche la session", any(b["done"] for b in stored(page, "studyblocks")))
    page.screenshot(path=str(OUT / "0130-accueil.png"), full_page=True)
    context.close()


def nuit(browser, url):
    for name, viewport in (("paysage", LANDSCAPE), ("portrait", PORTRAIT)):
        context, page = ag.new_page(browser, viewport)
        base.open_app(page, url)
        go(page, "reglages/apparence")
        page.locator('[data-theme-id="bento-nuit"]').click()
        wait(page)
        go(page, "accueil")
        wait(page, 800)
        wide = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(f"{name}, accueil (Bento nuit) : rien ne dépasse en largeur", wide <= 0, str(wide))
        page.screenshot(path=str(OUT / f"0130-nuit-{name}.png"), full_page=True)
        context.close()


def upgrade(browser, url=None):
    if not base.OLD:
        return
    server, old_url, folder = base.serve(base.OLD, shutil.ignore_patterns(".git"))
    context, page = base.new_page(browser, service_workers="block", timezone_id="Europe/Brussels")
    context.route("**/*open-meteo.com/**", lambda r: r.abort())
    page.goto(old_url)
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    button(page, "Personnaliser").click()
    page.locator('.widget[data-widget="clock"]').get_by_role("button", name="Taille grand").click()
    button(page, "Terminé").click()
    wait(page)
    shutil.copytree(base.SITE, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git"))
    page.reload()
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator('.widget[data-widget="budget"]')).to_be_visible(timeout=20000)
    got = order(page)
    check("Mise à jour : nouveaux blocs ajoutés à la disposition déjà enregistrée, à leur place",
          got.index("blocus") == got.index("studies") + 1 and got.index("time") == got.index("habits") + 1 and got.index("budget") == got.index("time") + 1, str(got))
    context.close()
    server.shutdown()


STEPS = [widgets_flow, nuit, upgrade]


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
