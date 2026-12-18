#!/usr/bin/env python3
"""Tests de bout en bout de la 0.11.0 : Temps (chrono, Pomodoro, minuteur, temps par matière, objectifs,
historique, réglages), minuteur qui survit au rechargement, mode Étude, lien avec le Blocus.

Chromium, pas Safari 15 : la validation finale se fait sur l'iPad.
Usage : python3 dev/test_0110.py <dossier_captures> <copie_du_site_en_0.10.0>
Toutes les données sont inventées.
"""
import shutil
import sys

import test_j1 as base
import test_agenda as ag
from test_j1 import LANDSCAPE, PORTRAIT, OUT, button, check, expect, go
from test_090 import modal, wait, one, add_subject
from test_0100 import new_blocus, add_block

APP = "0.19.0"
day = ag.day
stored = ag.stored


def logs(page):
    return stored(page, "timelogs")


def start(page, kind, subject=None, preset=None):
    go(page, "temps")
    wait(page, 400)
    box = page.locator(".card", has=page.locator('[data-action="start"]'))
    box.get_by_role("button", name=kind, exact=True).click()
    if subject:
        box.get_by_role("button", name=subject, exact=True).click()
    if preset:
        box.get_by_role("button", name=preset, exact=True).click()
    page.locator('[data-action="start"]').click()
    wait(page, 500)


def forward(page, ms, keep_mode=False):
    page.clock.fast_forward(ms)
    wait(page, 1500)
    # La veille (10 min sans toucher) ouvre le mode Étude quand un minuteur tourne.
    if page.locator(".mode").count() and not keep_mode:
        route = page.evaluate("location.hash").lstrip("#/")
        page.locator(".mode").click(position={"x": 5, "y": 5})
        wait(page, 400)
        go(page, route)
        wait(page, 500)


def time_flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    s = add_subject(page, "Géologie générale", "GEO1000")
    go(page, "rubriques")
    wait(page)
    check("Rubriques : Temps disponible", page.locator('.section[data-section="time"]').count() == 1
          and "Bientôt" not in page.locator('.section[data-section="time"]').inner_text())
    check("Barre de raccourcis : Temps", page.locator('.rail-item[data-rail="time"]').count() == 1)

    start(page, "Pomodoro", "GEO1000")
    check("Pomodoro lancé : grand affichage et pastille dans la barre",
          page.locator('[data-running="pomodoro"]').count() == 1 and page.locator(".bar-timer").is_visible()
          and page.locator(".tm-big").inner_text() in ("25:00", "24:59", "24:58"), page.locator(".tm-big").inner_text())
    forward(page, 25 * 60 * 1000 + 2000)
    got = logs(page)
    check("Fin du travail : 25 min enregistrées pour la matière", len(got) == 1 and got[0]["minutes"] == 25 and got[0]["subject"] == s["id"] and got[0]["kind"] == "pomodoro", str(got))
    check("Puis pause courte automatique", "Pause courte" in page.locator(".tm-what").inner_text())
    page.locator('[data-action="stop"]').click()
    wait(page, 500)
    check("Arrêter pendant une pause : rien de plus enregistré", len(logs(page)) == 1 and page.locator('[data-action="start"]').count() == 1)

    start(page, "Chrono", "GEO1000")
    page.clock.fast_forward(10 * 60 * 1000 + 1000)
    wait(page, 1500)
    check("Veille pendant un minuteur : mode Étude (pas l'horloge)", page.locator(".study-mode").count() == 1 and page.locator(".clock-mode").count() == 0)
    page.locator(".study-mode").click(position={"x": 5, "y": 5})
    wait(page, 400)
    go(page, "temps")
    wait(page, 500)
    page.locator('[data-action="pause"]').click()
    wait(page)
    forward(page, 5 * 60 * 1000)
    page.locator('[data-action="resume"]').click()
    wait(page)
    page.locator('[data-action="stop"]').click()
    wait(page, 600)
    chrono = [x for x in logs(page) if x["kind"] == "chrono"]
    check("Chrono : 10 min (la pause ne compte pas)", len(chrono) == 1 and chrono[0]["minutes"] == 10, str(chrono))

    start(page, "Minuteur", "GEO1000", preset="5 min")
    forward(page, 5 * 60 * 1000 + 2000)
    timer = [x for x in logs(page) if x["kind"] == "timer"]
    check("Minuteur 5 min : terminé seul et enregistré", len(timer) == 1 and timer[0]["minutes"] == 5 and page.locator('[data-action="start"]').count() == 1, str(timer))
    text = page.locator("main").inner_text()
    check("Semaine : 40 min aujourd'hui", "40 min aujourd'hui" in text, text[:400])

    page.locator('[data-action="goals"]').click()
    modal(page).locator('input[aria-label="Objectif de GEO1000 (heures par semaine)"]').fill("2")
    button(modal(page), "Enregistrer").click()
    wait(page, 500)
    card = page.locator(f'.tm-subject[data-subject="{s["id"]}"]').inner_text()
    check("Objectif : 0,7 h sur 2 h", "0,7 / 2 h" in card, card)

    page.locator('[data-action="add-log"]').click()
    box = modal(page)
    box.get_by_role("button", name="GEO1000", exact=True).click()
    box.locator('input[aria-label="Durée en minutes"]').fill("30")
    button(box, "Enregistrer").click()
    wait(page, 500)
    check("Ajouter un temps oublié", len(logs(page)) == 4)
    page.locator(".tm-log").first.click()
    button(modal(page), "Supprimer").click()
    wait(page, 500)
    check("Supprimer un temps (annulable)", len(logs(page)) == 3)

    page.locator('[data-action="time-settings"]').click()
    modal(page).locator('input[aria-label="Travail (minutes)"]').fill("50")
    button(modal(page), "Enregistrer").click()
    wait(page, 500)
    saved = [r for r in base.rows(page, "settings") if r["id"] == "time"]
    check("Réglages du temps : travail 50 min", saved and saved[0]["value"]["work"] == 50, str(saved))

    # Le minuteur survit au rechargement.
    start(page, "Chrono", "GEO1000")
    forward(page, 3 * 60 * 1000)
    page.reload()
    expect(page.locator(".board, .time-page").first).to_be_visible(timeout=20000)
    go(page, "temps")
    wait(page, 800)
    check("Après rechargement : chrono toujours en cours, pastille visible", page.locator('[data-running="chrono"]').count() == 1 and page.locator(".bar-timer").is_visible())

    # Mode Étude.
    button(page.locator(".tm-running"), "Mode Étude").click()
    wait(page, 600)
    overlay = page.locator(".study-mode")
    check("Mode Étude : ouvert, temps et matière", overlay.count() == 1 and "GEO1000" in overlay.inner_text(), overlay.inner_text()[:200] if overlay.count() else "")
    page.screenshot(path=str(OUT / "0110-mode-etude.png"))
    overlay.get_by_role("button", name="Pause", exact=True).click()
    wait(page, 400)
    check("Mode Étude : « Pause » agit sans fermer le mode", page.locator(".study-mode").count() == 1 and "en pause" in page.locator(".study-what").inner_text())
    page.locator(".study-now").click()
    wait(page, 400)
    check("Mode Étude : toucher le fond le ferme", page.locator(".study-mode").count() == 0)
    go(page, "temps")
    wait(page, 500)
    page.locator('[data-action="discard"]').click()
    wait(page, 500)
    check("Annuler : rien enregistré, pastille cachée, de quoi redémarrer", len(logs(page)) == 3 and not page.locator(".bar-timer").is_visible() and page.locator('[data-action="start"]').count() == 1)
    page.screenshot(path=str(OUT / "0110-temps.png"), full_page=True)
    context.close()


def blocus_link(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    s = add_subject(page, "Matière d'essai", "ESS1000")
    new_blocus(page, "Blocus d'essai", day(-2), day(10))
    add_block(page, slot="8:30–10:30")
    page.locator('[data-action="start-block"]').click()
    wait(page, 500)
    check("Session du blocus : « Démarrer » lance le chrono lié", page.locator(".bar-timer").is_visible() and page.locator('[data-action="start-block"]').count() == 0)
    forward(page, 30 * 60 * 1000)
    go(page, "temps")
    wait(page, 500)
    page.locator('[data-action="stop"]').click()
    wait(page, 500)
    got = logs(page)
    check("Temps enregistré avec la session et la matière", len(got) == 1 and got[0]["block"] and got[0]["subject"] == s["id"] and got[0]["minutes"] == 30, str(got))
    go(page, "blocus")
    wait(page)
    page.locator(".bl-row").first.click()
    wait(page, 500)
    page.locator('[data-tab="progress"]').click()  # 0.19.0 : l'avancement a son onglet
    wait(page, 400)
    card = page.locator(f'.bl-subject[data-subject="{s["id"]}"]').inner_text()
    check("Blocus : temps mesuré affiché pour la matière", "Temps mesuré" in card and "30 min" in card, card)
    context.close()


def nuit(browser, url):
    for name, viewport in (("paysage", LANDSCAPE), ("portrait", PORTRAIT)):
        context, page = ag.new_page(browser, viewport)
        base.open_app(page, url)
        add_subject(page, "Matière d'essai", "ESS1000")
        go(page, "reglages/apparence")
        page.locator('[data-theme-id="bento-nuit"]').click()
        wait(page)
        start(page, "Pomodoro", "ESS1000")
        wide = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(f"{name}, Temps (Bento nuit) : rien ne dépasse en largeur", wide <= 0, str(wide))
        page.screenshot(path=str(OUT / f"0110-nuit-{name}.png"), full_page=True)
        context.close()


def upgrade(browser, url=None):
    if not base.OLD:
        return
    server, old_url, folder = base.serve(base.OLD, shutil.ignore_patterns(".git"))
    context, page = base.new_page(browser, service_workers="block", timezone_id="Europe/Brussels")
    context.route("**/*open-meteo.com/**", lambda r: r.abort())
    page.goto(old_url)
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    add_subject(page, "Gardée", "GAR1000")
    go(page, "accueil")
    shutil.copytree(base.SITE, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git"))
    page.reload()
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    go(page, "temps")
    wait(page, 500)
    page.locator('[data-action="add-log"]').click()
    box = modal(page)
    box.get_by_role("button", name="GAR1000", exact=True).click()
    button(box, "Enregistrer").click()
    wait(page, 500)
    check("Mise à jour vers la 0.11.0 : matière gardée, temps enregistré", len(stored(page, "timelogs")) == 1)
    go(page, "reglages/version")
    page.locator("li", has_text="0.10.0").get_by_role("button", name="Revenir à cette version").click()
    button(page.locator(".modal"), "Continuer").click()
    wait(page, 2500)
    go(page, "accueil")
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    go(page, "blocus")
    wait(page, 600)
    check("Retour à la 0.10.0 : démarre, temps gardé dans la base", page.locator(".blocus").count() == 1 and len(base.rows(page, "timelogs")) == 1)
    go(page, "accueil")
    page.goto(old_url)
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    go(page, "temps")
    wait(page, 600)
    check("De nouveau en 0.11.0 : le temps est là", page.locator(".tm-log").count() == 1)
    context.close()
    server.shutdown()


STEPS = [time_flow, blocus_link, nuit, upgrade]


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
