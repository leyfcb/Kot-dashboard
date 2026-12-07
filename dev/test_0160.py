#!/usr/bin/env python3
"""Tests de bout en bout de la 0.18.0 (J12) : Musique (raccourcis Spotify, sons d'ambiance, mode Musique),
Ambiance (paysages, diaporama, veille), Extras (avant de partir, rendez-vous dans l'agenda, plantes, sport),
blocs d'accueil Au kot et Musique.

Chromium, pas Safari 15 (le son n'est pas écouté ici, seulement son état). Usage : python3 dev/test_0160.py <dossier_captures>
Toutes les données sont inventées.
"""
import json
import shutil
import sys

import test_j1 as base
import test_agenda as ag
from test_j1 import OUT, PORTRAIT, button, check, expect, go, title
from test_090 import modal, wait, stored, one

APP = "0.18.1"
LINK = "https://open.spotify.com/intl-fr/playlist/37i9dQZF1DX8NTLI2TtZa6?si=abc123"


def setting(page, ident):
    found = [r for r in stored(page, "settings") if r["id"] == ident]
    return found[0]["value"] if found else None


def music(page):
    go(page, "musique")
    title(page, "Musique et ambiance")
    check("Musique : bouton « Ouvrir Spotify » vers l'application", page.locator('[data-action="open-spotify"]').get_attribute("href") == "spotify:")
    page.locator('[data-action="add-playlist"]').click()
    box = modal(page)
    box.locator('input[aria-label="Nom"]').fill("Travail calme")
    box.locator('input[aria-label="Lien Spotify"]').fill("pas un lien")
    button(box, "Enregistrer").click()
    wait(page, 300)
    check("Musique : lien non reconnu refusé", modal(page).count() == 1 and "non reconnu" in modal(page).inner_text())
    box.locator('input[aria-label="Lien Spotify"]').fill(LINK)
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    tile = page.locator(".mu-tile").first
    check("Musique : raccourci ouvert dans l'application Spotify", tile.locator("a").get_attribute("href") == "spotify:playlist:37i9dQZF1DX8NTLI2TtZa6", tile.locator("a").get_attribute("href"))
    check("Musique : raccourci enregistré", setting(page, "music")["playlists"][0]["title"] == "Travail calme")
    page.locator('[data-sound="rain"]').click()
    wait(page, 300)
    check("Sons : pluie en cours", page.locator('[data-sound="rain"]').get_attribute("aria-pressed") == "true")
    page.locator('button[aria-label="Moins fort"]').click()
    check("Sons : volume 50 %", page.locator("[data-volume]").get_attribute("data-volume") == "50")
    go(page, "accueil")
    wait(page, 600)
    w = page.locator('.widget[data-widget="music"]')
    expect(w.locator(".mu-tile")).to_have_count(1)
    check("Accueil : bloc Musique (raccourci, son en cours)", w.locator('[data-sound="rain"]').get_attribute("aria-pressed") == "true")
    w.locator('[data-sound="rain"]').click()
    wait(page, 300)
    check("Accueil : son arrêté depuis le bloc", w.locator('[data-sound="rain"]').get_attribute("aria-pressed") == "false")
    page.screenshot(path=str(OUT / "0160-accueil.png"), full_page=True)
    go(page, "musique")
    page.locator('[data-action="music-mode"]').click()
    mode = page.locator(".mode.music-mode")
    expect(mode).to_be_visible()
    mode.locator('[data-sound="waves"]').click()
    check("Mode Musique : un bouton ne ferme pas le mode", page.locator(".mode.music-mode").count() == 1)
    page.screenshot(path=str(OUT / "0160-mode-musique.png"))
    page.mouse.click(10, 10)
    expect(page.locator(".mode")).to_have_count(0)
    title(page, "Accueil")
    go(page, "musique")
    wait(page, 300)
    check("Mode Musique : un toucher sur le fond ramène à l'accueil ; le son continue", page.locator('[data-sound="waves"]').get_attribute("aria-pressed") == "true")
    page.locator('[data-action="stop-sound"]').click()
    wait(page, 200)
    check("Sons : arrêtés", page.locator('.mu-sound[aria-pressed="true"]').count() == 0)


def ambient(page):
    go(page, "ambiance")
    title(page, "Musique et ambiance")
    check("Ambiance : six choix de paysage (dont selon l'heure)", page.locator(".am-choice").count() == 6)
    page.locator('.am-choice[data-scene="night"]').click()
    wait(page, 300)
    check("Ambiance : nuit étoilée choisie", setting(page, "ambient")["scene"] == "night")
    page.screenshot(path=str(OUT / "0160-ambiance.png"), full_page=True)
    page.locator('[data-action="start-ambient"]').click()
    mode = page.locator(".mode.ambient-mode")
    expect(mode).to_be_visible()
    check("Mode Ambiance : paysage nuit, heure affichée", mode.locator('.am-scene[data-scene="night"]').count() == 1 and mode.locator(".mode-time").inner_text() == "10:00", mode.locator(".mode-time").inner_text())
    page.screenshot(path=str(OUT / "0160-mode-ambiance.png"))
    page.mouse.click(400, 300)
    expect(page.locator(".mode")).to_have_count(0)
    go(page, "ambiance")
    wait(page, 300)
    # Selon l'heure (10 h : collines).
    page.locator('.am-choice[data-scene="auto"]').click()
    wait(page, 300)
    page.locator('[data-action="start-ambient"]').click()
    expect(page.locator(".mode.ambient-mode .am-scene")).to_have_count(1)
    check("Selon l'heure : collines à 10 h", page.locator('.mode .am-scene[data-scene="day"]').count() == 1)
    page.mouse.click(400, 300)
    expect(page.locator(".mode")).to_have_count(0)
    go(page, "ambiance")
    wait(page, 300)
    # Veille : ouvrir l'ambiance.
    page.locator('[data-action="ambient-idle"]').click()
    wait(page, 300)
    check("Veille réglée sur l'ambiance", setting(page, "idle")["mode"] == "ambient")
    go(page, "accueil")
    wait(page, 300)
    page.clock.fast_forward(10 * 60000 + 2000)
    wait(page, 1200)
    check("Veille : l'ambiance s'ouvre après 10 min", page.locator(".mode.ambient-mode").count() == 1)
    page.mouse.click(400, 300)
    expect(page.locator(".mode")).to_have_count(0)


def departure(page):
    go(page, "extras")
    title(page, "Extras")
    items = page.locator(".ex-check[data-item]")
    check("Avant de partir : liste de départ (7 éléments)", items.count() == 7)
    items.nth(0).click()
    wait(page, 300)
    items.nth(1).click()
    wait(page, 300)
    check("Avant de partir : 2 / 7", page.locator(".ex-progress").get_attribute("data-done") == "2")
    page.locator('[data-action="edit-departure"]').click()
    box = modal(page)
    area = box.locator("textarea")
    area.fill(area.input_value() + "\nPoubelles sorties")
    box.locator('[data-action="save-departure"]').click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    check("Avant de partir : élément ajouté, cases du jour gardées", page.locator(".ex-check[data-item]").count() == 8 and page.locator(".ex-progress").get_attribute("data-done") == "2")
    page.screenshot(path=str(OUT / "0160-depart.png"), full_page=True)
    go(page, "accueil")
    wait(page, 600)
    page.locator('[data-action="w-departure"]').click()
    box = modal(page)
    for i in range(8):
        b = box.locator(".ex-check").nth(i)
        if b.get_attribute("aria-pressed") == "false":
            b.click()
            wait(page, 150)
    check("Fenêtre rapide : tout est bon", "Tout est bon" in box.inner_text())
    box.locator('[data-action="close-departure"]').click()
    expect(page.locator('[data-action="w-departure"]')).to_contain_text("Prêt à partir")
    page.clock.fast_forward(24 * 3600 * 1000)
    wait(page, 800)
    go(page, "extras")
    wait(page, 400)
    check("Le lendemain : cases décochées", page.locator(".ex-progress").get_attribute("data-done") == "0")


def appointments(page):
    go(page, "extras/rendez-vous")
    wait(page)
    page.locator('[data-action="new-appointment"]').click()
    box = modal(page)
    box.locator('input[aria-label="Rendez-vous"]').fill("Mutuelle d'essai")
    box.locator('input[aria-label="Date"]').fill("2026-12-14")
    box.locator('input[aria-label="Heure"]').fill("10:30")
    box.locator('textarea[aria-label="Documents à emporter"]').fill("Carte d'identité\nAttestation")
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    a = one(page, "appointments", title="Mutuelle d'essai")
    check("Rendez-vous : enregistré avec deux documents", a["start"] == "10:30" and len(a["documents"]) == 2)
    page.locator(f'[data-appointment="{a["id"]}"] .ex-docs .ex-check').first.click()
    wait(page, 300)
    check("Rendez-vous : document coché", one(page, "appointments", id=a["id"])["documents"][0]["done"] is True)
    ag.agenda(page, "week")
    n = 0
    for arrow in ["Précédent"] * 3 + ["Suivant"] * 6:
        n = max(n, page.locator(".time-grid .block", has_text="Mutuelle d'essai").count())
        page.locator(f'button[aria-label="{arrow}"]').click()
        wait(page, 150)
    check("Agenda : le rendez-vous apparaît", n == 1, str(n))
    go(page, "accueil")
    wait(page, 600)
    check("Accueil : prochain rendez-vous dans le bloc Au kot", "Mutuelle d'essai" in page.locator('.widget[data-widget="extras"]').inner_text())


def plants(page):
    go(page, "extras/plantes")
    wait(page)
    for name, every, last in (("Basilic", "2", "2026-12-07"), ("Cactus", "14", "2026-12-08")):
        page.locator('[data-action="new-plant"]').click()
        box = modal(page)
        box.locator('input[aria-label="Plante"]').fill(name)
        box.locator('input[aria-label="Arroser tous les (jours)"]').fill(every)
        box.locator('input[aria-label="Dernier arrosage"]').fill(last)
        button(box, "Enregistrer").click()
        expect(modal(page)).to_have_count(0)
        wait(page, 300)
    text = page.locator("main").inner_text()
    check("Plantes : basilic en retard, cactus plus tard", "en retard de 1 j" in text and "dans 12 j" in text, text[:400])
    go(page, "accueil")
    wait(page, 600)
    w = page.locator('.widget[data-widget="extras"]')
    expect(w.locator("[data-water]")).to_have_count(1)
    w.locator("[data-water]").click()
    wait(page, 500)
    p = one(page, "plants", name="Basilic")
    check("Accueil : basilic arrosé d'un toucher", p["last"] == ag.day(0) and w.locator("[data-water]").count() == 0, json.dumps(p))


def sport(page):
    go(page, "extras/sport")
    wait(page)
    for kind, minutes, dist, date in (("Course", "40", "6,5", ag.day(0)), ("Musculation", "50", "", ag.day(-1)), ("Course", "30", "5", ag.day(-8))):
        page.locator('[data-action="new-workout"]').click()
        box = modal(page)
        box.get_by_role("button", name=kind, exact=True).click()
        box.locator('input[aria-label="Date"]').fill(date)
        box.locator('input[aria-label="Durée (min)"]').fill(minutes)
        if dist:
            box.locator('input[aria-label="Distance (km)"]').fill(dist)
        button(box, "Enregistrer").click()
        expect(modal(page)).to_have_count(0)
        wait(page, 300)
    stats = page.locator(".ex-stats").get_attribute("data-week")
    check("Sport : cette semaine 2 séances, 1 h 30", stats == "2|90", stats)
    check("Sport : distance (6,5 km) et 2 semaines d'affilée", "6,5 km" in page.locator(".ex-stats").inner_text() and "2" in page.locator(".ex-stats").inner_text())
    bars = [page.locator(".ex-week").nth(i).get_attribute("data-minutes") for i in range(8)]
    check("Sport : 8 semaines (30 min la semaine passée, 90 cette semaine)", bars[-1] == "90" and bars[-2] == "30", str(bars))
    page.screenshot(path=str(OUT / "0160-sport.png"), full_page=True)


def portrait(browser, url):
    context, page = ag.new_page(browser, viewport=PORTRAIT)
    base.open_app(page, url)
    for route in ("musique", "ambiance", "extras", "extras/rendez-vous", "extras/plantes", "extras/sport"):
        go(page, route)
        wait(page, 300)
        width = page.evaluate("document.documentElement.scrollWidth")
        check(f"Portrait : {route} sans débordement horizontal", width <= 768, str(width))
    context.close()


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        context, page = ag.new_page(browser)
        base.open_app(page, url)
        for flow in (music, ambient, appointments, plants, sport, departure):
            try:
                flow(page)
            except Exception as error:
                check(f"{flow.__name__} sans interruption", False, str(error)[:600])
        context.close()
        try:
            portrait(browser, url)
        except Exception as error:
            check("portrait sans interruption", False, str(error)[:600])
        browser.close()
    server.shutdown()
    check("Aucune erreur dans la console", not base.console, str(base.console[:5]))
    print(f"\n{sum(base.results)} / {len(base.results)} contrôles réussis")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
