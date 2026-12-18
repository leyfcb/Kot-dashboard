#!/usr/bin/env python3
"""Tests de bout en bout de la 0.10.0 : Blocus (création, frise des examens, sessions d'étude
planifiées à la main, avancement, agenda, clôture et bilan figé, suppression et restauration).

Chromium, pas Safari 15 : la validation finale se fait sur l'iPad.
Usage : python3 dev/test_0100.py <dossier_captures> <copie_du_site_en_0.9.0>
Toutes les données sont inventées.
"""
import shutil
import sys

import test_j1 as base
import test_agenda as ag
from test_j1 import LANDSCAPE, PORTRAIT, OUT, button, check, expect, go
from test_090 import modal, wait, one, add_subject

APP = "0.19.0"
day = ag.day
stored = ag.stored


def add_chapter(page, title):
    button(page.locator(".activity.kind-chapters"), "Ajouter un chapitre").click()
    box = modal(page)
    box.locator('input[aria-label="Titre du chapitre"]').fill(title)
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page)


def add_exam(page, title, offset):
    button(page.locator(".activity.kind-evals"), "Ajouter une évaluation").click()
    box = modal(page)
    box.get_by_role("button", name="Examen", exact=True).click()
    box.locator('input[aria-label="Titre"]').fill(title)
    box.locator('input[aria-label="Date"]').fill(day(offset))
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page)


def sessions(page):
    """Sessions d'étude seulement (depuis la 0.19.0, chaque jour reçoit aussi ses pauses d'office)."""
    return [x for x in stored(page, "studyblocks") if x.get("kind") != "pause"]


def tab(page, name):
    page.locator(f'[data-tab="{name}"]').click()
    wait(page)


def day_tab(page):
    """Depuis la 0.19.0, un blocus s'ouvre sur le calendrier : la vue d'origine est l'onglet « Jour »."""
    tab = page.locator('[data-tab="day"][aria-pressed="false"]')
    if tab.count():
        tab.click()
        wait(page)


def new_blocus(page, name, start, end, day_view=True):
    go(page, "blocus")
    wait(page)
    page.locator('[data-action="new-blocus"]').click()
    box = modal(page)
    box.locator('input[aria-label="Nom du blocus"]').fill(name)
    box.locator('input[aria-label="Début"]').fill(start)
    box.locator('input[aria-label="Fin"]').fill(end)
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 500)
    if day_view:
        day_tab(page)
    return one(page, "blocus", name=name)


def add_block(page, slot=None, start=None, end=None, chapter=None, expect_error=None):
    day_tab(page)
    page.locator('[data-action="new-block"]').click()
    box = modal(page)
    if slot:
        box.get_by_role("button", name=slot, exact=True).click()
    if start:
        box.locator('input[aria-label="Début"]').fill(start)
        box.locator('input[aria-label="Fin"]').fill(end)
    if chapter:
        box.get_by_role("button", name=chapter, exact=True).click()
    button(box, "Enregistrer").click()
    if expect_error:
        wait(page)
        text = box.locator(".notice.ko").inner_text()
        check(f"Session d'étude refusée : « {expect_error} »", expect_error in text, text)
        button(box, "Fermer").click()
        return
    expect(modal(page)).to_have_count(0)
    wait(page)


def blocus_flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    go(page, "rubriques")
    wait(page)
    check("Rubriques : le Blocus n'est plus « Bientôt »", page.locator('main a[href="#/blocus"]').count() == 1)
    go(page, "blocus")
    wait(page)
    check("Blocus : explication quand il n'y en a aucun", "Crée un blocus" in page.locator("main").inner_text())

    s = add_subject(page, "Géologie générale", "GEO1000")
    page.locator('[data-action="quick-contents"]').click()
    modal(page).locator('textarea[aria-label="Table des matières"]').fill("Minéraux\nRoches\n- Magmatiques\n- Sédimentaires")
    button(modal(page), "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 500)
    chs = [c for c in stored(page, "chapters") if c["subject"] == s["id"]]
    roches = [c for c in chs if c["title"] == "Roches"]
    check("Table des matières rapide : 4 chapitres, 2 sous-parties sous « Roches »",
          len(chs) == 4 and roches and sorted(c["title"] for c in chs if c["parent"] == roches[0]["id"]) == ["Magmatiques", "Sédimentaires"], str([(c["title"], c["parent"]) for c in chs]))
    # Séance de cours : créneaux proposés.
    button(page.locator('.activity.kind-sessions').first, "Ajouter une séance").click()
    box = modal(page)
    box.locator('input[aria-label="Date"]').fill(day(1))
    box.get_by_role("button", name="10:45–12:45", exact=True).click()
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page)
    check("Séance de cours : créneau 10:45–12:45 d'un toucher", any(x["start"] == "10:45" and x["end"] == "12:45" for x in stored(page, "sessions")))
    add_exam(page, "Écrit", 12)
    add_exam(page, "Hors blocus", 40)

    b = new_blocus(page, "Blocus d'essai", day(-3), day(20))
    check("Nouveau blocus : enregistré, on arrive dessus", b and page.locator(".page-head h1").inner_text() == "Blocus d'essai")
    days = page.locator(".bl-day")
    check("Frise : un jour par jour du blocus (24)", days.count() == 24, str(days.count()))
    check("Frise : l'examen dans le blocus est marqué, pas celui d'après",
          page.locator(f'.bl-day.bl-exam[data-day="{day(12)}"]').count() == 1 and page.locator(".bl-exam").count() == 1)
    check("Frise : aujourd'hui choisi au départ", page.locator(f'.bl-day.bl-picked[data-day="{day(0)}"]').count() == 1)
    tab(page, "progress")
    main = page.locator("main").inner_text()
    check("Prochain examen annoncé (onglet Avancement)", "Écrit" in main and "GEO1000" in main, main[:400])
    check("Pas de « À surveiller » dans le blocus", "surveiller" not in main.lower())
    tab(page, "day")

    add_block(page, slot="14:30–16:30", chapter="Minéraux")
    blocks = sessions(page)
    check("Session d'étude : créneau 14:30–16:30, chapitre, matière",
          len(blocks) == 1 and blocks[0]["start"] == "14:30" and blocks[0]["end"] == "16:30" and len(blocks[0]["chapters"]) == 1 and blocks[0]["subject"] == s["id"], str(blocks))
    add_block(page, start="18:00", end="17:00", expect_error="La fin est avant le début")

    page.locator(f'.bl-day[data-day="{day(-1)}"]').click()
    wait(page)
    check("Toucher un jour de la frise le choisit", page.locator(f'.bl-day.bl-picked[data-day="{day(-1)}"]').count() == 1)
    add_block(page, slot="8:30–10:30")
    page.locator(f'.bl-day[data-day="{day(3)}"]').click()
    wait(page)
    add_block(page, start="09:00", end="10:30")
    check("Trois sessions d'étude enregistrées", len(sessions(page)) == 3)

    page.locator(f'.bl-day[data-day="{day(-1)}"]').click()
    wait(page)
    page.locator('.bl-block button[aria-label$=" faite"]').first.click()
    wait(page, 500)
    done = [x for x in sessions(page) if x["done"]]
    check("« Fait » coche la session d'étude", len(done) == 1 and done[0]["date"] == day(-1))
    tab(page, "progress")
    main = page.locator("main").inner_text()
    check("Avancement : 1 faite sur 3, 2 h faites sur 5 h 30 prévues", "2 h faites sur 5 h 30 prévues" in main, main[:600])
    card = page.locator(f'.bl-subject[data-subject="{s["id"]}"]').inner_text()
    check("Avancement de la matière : sessions, heures, chapitres prêts", "1 / 3 faites" in card and "0 / 3 prêts" in card and "0 / 3 étudiés" in card, card)
    page.screenshot(path=str(OUT / "0100-blocus.png"), full_page=True)
    tab(page, "day")

    # Chapitre visé coché « fini » dans la session du jour.
    page.locator(f'.bl-day[data-day="{day(0)}"]').click()
    wait(page)
    page.locator(".bl-chapters .step").first.click()
    wait(page, 500)
    fin = [x for x in sessions(page) if x["finished"]]
    tab(page, "progress")
    card = page.locator(f'.bl-subject[data-subject="{s["id"]}"]').inner_text()
    check("Chapitre fini pendant la session : compté pour la matière (étudié)", len(fin) == 1 and "1 / 3 étudiés" in card, card)
    tab(page, "day")

    # Modifier une session : passer à 2 h.
    page.locator(f'.bl-day[data-day="{day(3)}"]').click()
    wait(page)
    page.locator(".bl-block-main").first.click()
    box = modal(page)
    box.locator('input[aria-label="Fin"]').fill("11:00")
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page)
    check("Modifier une session d'étude", any(x["end"] == "11:00" for x in sessions(page)))

    # Agenda : les sessions apparaissent en lecture seule ; toucher ouvre le blocus.
    go(page, "agenda")
    wait(page, 600)
    text = page.locator("main").inner_text()
    check("Agenda : la session d'étude du jour apparaît", "Étude · GEO1000" in text, text[:500])
    page.get_by_text("Étude · GEO1000").first.click()
    wait(page, 600)
    check("Toucher la session dans l'agenda ouvre le blocus", page.url.endswith(f"#/blocus/{b['id']}"), page.url)

    # Sauvegarde : comptée.
    go(page, "reglages/donnees")
    wait(page, 600)
    text = page.locator("main").inner_text()
    check("Sauvegarde : blocus et éléments du blocus comptés", "1 blocus" in text and "éléments du blocus (sessions et pauses)" in text, text[:500])

    # Clôture : bilan figé.
    go(page, f"blocus/{b['id']}")
    wait(page)
    button(page.locator(".page-head"), "Clôturer").click()
    button(modal(page), "Clôturer").click()
    wait(page, 600)
    rec = one(page, "blocus", name="Blocus d'essai")
    check("Clôture : bilan enregistré (1 faite sur 3)", rec["closed"] and rec["summary"]["done"] == 1 and rec["summary"]["planned"] == 3, str(rec.get("summary"))[:300])
    main = page.locator("main").inner_text()
    check("Bilan affiché à la place du planning", "Bilan" in main and page.locator(".bl-frise").count() == 0, main[:300])
    page.screenshot(path=str(OUT / "0100-bilan.png"), full_page=True)
    go(page, "blocus")
    wait(page)
    check("Liste : blocus clôturé rangé avec les bilans", "Blocus clôturés" in page.locator("main").inner_text())
    go(page, f"blocus/{b['id']}")
    wait(page)
    button(page.locator(".page-head"), "Rouvrir").click()
    wait(page, 500)
    check("Rouvrir : le calendrier revient", page.locator(".bc-grid").count() == 1 and not one(page, "blocus", name="Blocus d'essai")["closed"])

    # Suppression et restauration.
    button(page.locator(".page-head"), "Modifier").click()
    button(modal(page), "Supprimer").click()
    button(modal(page), "Supprimer").click()
    wait(page, 600)
    check("Supprimer : retour à la liste, blocus restaurable", page.url.endswith("#/blocus") and "Supprimés" in page.locator("main").inner_text())
    button(page.locator(".bl-trash"), "Restaurer").click()
    wait(page, 500)
    check("Restaurer : le blocus revient", one(page, "blocus", name="Blocus d'essai") is not None and page.locator(".bl-row").count() == 1)

    # Pauses et enchaînement : après 8:30–10:30, la pause 10:30–11:00 est déjà là (mise d'office, 0.19.0) ;
    # le bouton « Pause » ne la double pas ; la session suivante propose 11:00–13:00.
    page.locator(".bl-row").first.click()
    wait(page)
    day_tab(page)
    page.locator(f'.bl-day[data-day="{day(-1)}"]').click()
    wait(page)
    page.locator('[data-action="pause"]').click()
    wait(page, 400)
    pause = [x for x in stored(page, "studyblocks") if x.get("kind") == "pause" and x["date"] == day(-1) and x["start"] == "10:30"]
    check("Pause : déjà mise d'office juste après la session (10:30–11:00), pas de doublon", len(pause) == 1 and pause[0]["end"] == "11:00", str(pause))
    page.locator('[data-action="new-block"]').click()
    box = modal(page)
    check("Session suivante : proposée à 11:00–13:00", box.locator('input[aria-label="Début"]').input_value() == "11:00" and box.locator('input[aria-label="Fin"]').input_value() == "13:00")
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page)
    page.locator('[data-action="lunch"]').click()
    wait(page, 400)
    lunch = [x for x in stored(page, "studyblocks") if x.get("label") == "Pause de midi" and x["date"] == day(-1)]
    check("Pause de midi : déjà là (13:00–14:30), pas de doublon", len(lunch) == 1 and lunch[0]["start"] == "13:00" and lunch[0]["end"] == "14:30", str(lunch))
    tab(page, "progress")
    main = page.locator("main").inner_text()
    check("Les pauses ne comptent pas dans les heures d'étude", "sur 8 h prévues" in main, main[:300])
    tab(page, "day")

    # Durée des pauses modifiable (les créneaux du blocus sont devenus les cases du calendrier en 0.19.0).
    page.locator('[data-action="blocus-slots"]').click()
    box = modal(page)
    check("« Durée des pauses » : plus de liste de créneaux", box.locator('input[aria-label="Début du créneau 1"]').count() == 0)
    box.locator('input[aria-label="Durée de la pause (minutes)"]').fill("20")
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    saved = [r for r in base.rows(page, "settings") if r["id"] == "slots"]
    check("Durée de la pause modifiée et enregistrée", saved and saved[0]["value"]["pause"] == 20, str(saved)[:300])
    check("Bouton pause mis à jour", "Pause (20 min)" in page.locator('[data-action="pause"]').inner_text())

    # Barre de raccourcis.
    check("Barre de raccourcis : Blocus marqué comme page actuelle", page.locator('.rail-item[data-rail="exams"][aria-current]').count() == 1)
    page.locator('.rail-item[data-rail="agenda"]').click()
    wait(page, 400)
    check("Barre de raccourcis : ouvre l'agenda", page.url.endswith("#/agenda"))
    context.close()


def nuit(browser, url):
    for name, viewport in (("paysage", LANDSCAPE), ("portrait", PORTRAIT)):
        context, page = ag.new_page(browser, viewport)
        base.open_app(page, url)
        add_subject(page, "Matière d'essai", "ESS1000")
        add_exam(page, "Oral", 5)
        new_blocus(page, "Blocus nuit", day(-2), day(30))
        add_block(page, slot="Soirée")
        go(page, "reglages/apparence")
        page.locator('[data-theme-id="bento-nuit"]').click()
        wait(page)
        go(page, "blocus")
        wait(page, 400)
        page.locator(".bl-row").first.click()
        wait(page, 500)
        wide = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(f"{name}, blocus (Bento nuit) : rien ne dépasse en largeur", wide <= 0, str(wide))
        page.screenshot(path=str(OUT / f"0100-nuit-{name}.png"), full_page=True)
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
    new_blocus(page, "Blocus gardé", day(0), day(10))
    add_block(page, slot="8:30–10:30")
    check("Mise à jour vers la 0.10.0 : matière gardée, blocus créé",
          one(page, "subjects", name="Gardée") is not None and len(sessions(page)) == 1)
    go(page, "reglages/version")
    page.locator("li", has_text="0.9.0").get_by_role("button", name="Revenir à cette version").click()
    button(page.locator(".modal"), "Continuer").click()
    wait(page, 2500)
    go(page, "accueil")
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    go(page, "etudes")
    wait(page, 600)
    check("Retour à la 0.9.0 : démarre, Études intactes, blocus gardé dans la base",
          "Gardée" in page.locator("main").inner_text() and len(base.rows(page, "blocus")) == 1)
    page.goto(old_url)
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    go(page, "blocus")
    wait(page, 500)
    check("De nouveau en 0.10.0 : le blocus est là", "Blocus gardé" in page.locator("main").inner_text())
    context.close()
    server.shutdown()


STEPS = [blocus_flow, nuit, upgrade]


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
