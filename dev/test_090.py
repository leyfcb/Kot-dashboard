#!/usr/bin/env python3
"""Tests de bout en bout de la 0.9.0 : Études (matières, séances, chapitres, travaux, évaluations,
périodes, séances depuis un calendrier, agenda, accueil) et import de calendrier plus tolérant.

Chromium, pas Safari 15 : la validation finale se fait sur l'iPad.
Usage : python3 dev/test_090.py <dossier_captures> <copie_du_site_en_0.8.0>
Toutes les données sont inventées.
"""
import shutil
import sys

import test_j1 as base
import test_agenda as ag
import test_080 as t8
from test_j1 import LANDSCAPE, PORTRAIT, OUT, button, check, expect, go

APP = "0.15.0"
day = ag.day
stored = ag.stored


def modal(page):
    return page.locator(".modal")


def wait(page, ms=300):
    page.wait_for_timeout(ms)


def one(page, store, **match):
    found = [r for r in stored(page, store) if all(r.get(k) == v for k, v in match.items())]
    return found[0] if found else None


def add_subject(page, name, code="", extra=(), remove=()):
    go(page, "etudes")
    wait(page)
    button(page.locator(".page-head"), "Ajouter une matière").click()
    box = modal(page)
    box.locator('input[aria-label="Nom du cours"]').fill(name)
    if code:
        box.locator('input[aria-label="Code"]').fill(code)
    for label in list(extra) + list(remove):
        box.get_by_role("button", name=label, exact=True).click()
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 500)
    return one(page, "subjects", name=name)


def add_session(page, date, start="", end="", title="", activity=None):
    box_button = page.locator('.activity.kind-sessions' + (f'[data-activity="{activity}"]' if activity else '')).first
    button(box_button, "Ajouter une séance").click()
    box = modal(page)
    if title:
        box.locator('input[aria-label="Titre de la séance"]').fill(title)
    box.locator('input[aria-label="Date"]').fill(date)
    if start:
        box.locator('input[aria-label="Début"]').fill(start)
        box.locator('input[aria-label="Fin"]').fill(end)
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page)


def subject_flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    go(page, "etudes")
    wait(page)
    check("Études : page d'accueil des études sans matière", "Commence par tes matières" in page.locator("main").inner_text())
    s = add_subject(page, "Physiologie végétale", "ESSA1240", extra=("Travaux pratiques",))
    kinds = [a["kind"] for a in s["activities"]] if s else []
    check("Matière : activités choisies (CM, synthèse, travaux, évaluations, TP)",
          s and kinds == ["sessions", "chapters", "works", "evals", "sessions"], str(kinds))
    check("Matière : on arrive sur son tableau de bord", page.locator(".page-head h1").inner_text() == "Physiologie végétale")
    cm = s["activities"][0]

    # Séances : passées, futures ; une case par étape.
    add_session(page, day(-7), "08:30", "10:30", "Chapitre 1", activity=cm["id"])
    add_session(page, day(-9), "08:30", "10:30", "Chapitre 2", activity=cm["id"])
    add_session(page, day(-2), "08:30", "10:30", "Chapitre 2 bis", activity=cm["id"])
    add_session(page, day(5), "08:30", "10:30", "Chapitre 3", activity=cm["id"])
    check("Séances : quatre enregistrées", len(stored(page, "sessions")) == 4)
    first = one(page, "sessions", title="Chapitre 1")
    row = page.locator(f'[data-session="{first["id"]}"]')
    for label in ("Assisté", "Notes prises", "Mises au propre", "Intégrées à la synthèse"):
        row.get_by_role("button", name=label).click()
        wait(page, 250)
    check("Séance : toutes les étapes cochées = à jour", "À jour" in page.locator(f'[data-session="{first["id"]}"]').inner_text())
    second = one(page, "sessions", title="Chapitre 2")
    bis = one(page, "sessions", title="Chapitre 2 bis")
    text = page.locator(f'[data-session="{bis["id"]}"]').inner_text()
    check("Séance d'il y a 2 jours, rien coché : pas en retard, « à terminer d'ici » (délai de 7 jours)", "À terminer d'ici" in text, text)
    check("Séance passée sans case, délai dépassé : à rattraper", "À rattraper" in page.locator(f'[data-session="{second["id"]}"]').inner_text())
    page.locator(f'[data-session="{second["id"]}"]').get_by_role("button", name="Assisté").click()
    wait(page)
    check("Séance assistée mais pas mise à jour : à mettre à jour", "À mettre à jour" in page.locator(f'[data-session="{second["id"]}"]').inner_text())
    head = page.locator(f'.activity[data-activity="{cm["id"]}"] h2').inner_text()
    check("Compte réel du cours magistral : 1/2 (le futur et le délai en cours ne comptent pas)", "1/2" in head, head)
    # Délai réglable par activité : 1 jour pour les cours magistraux.
    button(page.locator(".page-head"), "Modifier").click()
    modal(page).locator('input[aria-label="Délai de Cours magistraux"]').fill("1")
    button(modal(page), "Enregistrer").click()
    wait(page, 500)
    check("Délai réglé à 1 jour : la séance d'il y a 2 jours devient à rattraper", "À rattraper" in page.locator(f'[data-session="{bis["id"]}"]').inner_text()
          and one(page, "subjects", name="Physiologie végétale")["activities"][0]["grace"] == 1)
    button(page.locator(".page-head"), "Modifier").click()
    modal(page).locator('input[aria-label="Délai de Cours magistraux"]').fill("7")
    button(modal(page), "Enregistrer").click()
    wait(page, 500)

    # Chapitres : arbre, états, objectif.
    button(page.locator(".activity.kind-chapters"), "Ajouter un chapitre").click()
    modal(page).locator('input[aria-label="Titre du chapitre"]').fill("Hormones végétales")
    button(modal(page), "Enregistrer").click()
    wait(page)
    parent = one(page, "chapters", title="Hormones végétales")
    page.get_by_role("button", name="Ajouter une sous-partie à Hormones végétales").click()
    modal(page).locator('input[aria-label="Titre du chapitre"]').fill("Auxines")
    modal(page).locator('input[aria-label="Date limite"]').fill(day(-1))
    button(modal(page), "Enregistrer").click()
    wait(page)
    page.get_by_role("button", name="Ajouter une sous-partie à Hormones végétales").click()
    modal(page).locator('input[aria-label="Titre du chapitre"]').fill("Gibbérellines")
    button(modal(page), "Enregistrer").click()
    wait(page)
    kids = [c for c in stored(page, "chapters") if c["parent"] == parent["id"]]
    check("Chapitres : deux sous-parties sous le chapitre", len(kids) == 2)
    page.get_by_role("button", name="État de Gibbérellines : À commencer. Changer.").click()
    modal(page).get_by_role("button", name="Synthèse réalisée").click()
    wait(page)
    check("État changé en un toucher", one(page, "chapters", title="Gibbérellines")["state"] == "done")
    check("Chapitre parent : 1/2 sous-parties à jour", "1/2" in page.locator(f'[data-chapter="{parent["id"]}"] .chapter-count').first.inner_text())

    # Travail : étapes types, répartir en tâches, tâche cochée = étape cochée.
    button(page.locator(".activity.kind-works"), "Ajouter un travail").click()
    box = modal(page)
    box.locator('input[aria-label="Titre du travail"]').fill("Rapport TP hormones")
    box.locator('input[aria-label="Date limite"]').fill(day(6))
    button(box, "Étapes types d'un rapport").click()
    button(box, "Enregistrer").click()
    wait(page)
    work = one(page, "works", title="Rapport TP hormones")
    check("Travail : 5 étapes types", work and len(work["steps"]) == 5)
    page.locator(f'[data-work="{work["id"]}"]').get_by_role("button", name="Plan").click()
    wait(page)
    button(page.locator(f'[data-work="{work["id"]}"]'), "Répartir en tâches").click()
    box = modal(page)
    expect(box.locator("h2")).to_have_text("Répartir en tâches")
    button(box, "Créer les tâches").click()
    wait(page, 600)
    linked = [t for t in stored(page, "tasks") if t.get("link")]
    dues = sorted(t["due"] for t in linked)
    check("Répartir : 4 tâches (étapes restantes), datées d'aujourd'hui à la veille de l'échéance",
          len(linked) == 4 and dues[0] == day(0) and dues[-1] == day(5) and all(t["subject"] == s["id"] for t in linked), str(dues))
    task = [t for t in linked if t["title"].endswith("Rédaction")][0]
    tasks_box = page.locator(".card", has_text="Tâches de ce cours")
    tasks_box.locator(f'[data-task="{task["id"]}"] button.check').click()
    wait(page, 500)
    work = one(page, "works", title="Rapport TP hormones")
    check("Cocher la tâche coche l'étape du travail", [x["done"] for x in work["steps"] if x["text"] == "Rédaction"] == [True])

    # Évaluation reliée aux chapitres.
    button(page.locator(".activity.kind-evals"), "Ajouter une évaluation").click()
    box = modal(page)
    box.locator('input[aria-label="Date"]').fill(day(3))
    box.locator('input[aria-label="Heure"]').fill("14:00")
    box.get_by_role("button", name="Auxines", exact=True).click()
    box.get_by_role("button", name="Gibbérellines", exact=True).click()
    button(box, "Enregistrer").click()
    wait(page)
    ev = stored(page, "evals")
    check("Évaluation : chapitres reliés", ev and len(ev[0]["chapters"]) == 2)
    check("Évaluation : 1/2 chapitres prêts", "1 chapitre prêt sur 2" in page.locator(".activity.kind-evals").inner_text(), page.locator(".activity.kind-evals").inner_text()[:200])
    page.screenshot(path=str(OUT / "090-matiere.png"), full_page=True)

    # Vue générale : à surveiller, cartes, travaux, évaluations.
    go(page, "etudes")
    wait(page, 500)
    watch = page.locator(".study-watch").inner_text()
    check("À surveiller : chapitre en retard, interrogation, travail, séances", all(x in watch for x in ("Auxines", "Interrogation", "Rapport TP hormones", "à mettre à jour")), watch[:500])
    check("Vue générale : carte de la matière avec anneau", page.locator('.subject-card .ring').count() == 1)
    check("Vue générale : travaux à rendre et évaluations", "Rapport TP hormones" in page.locator(".study-columns").inner_text())
    page.screenshot(path=str(OUT / "090-etudes.png"), full_page=True)

    # Agenda : évaluation et travail en lecture seule, séance saisie avec heures.
    ag.agenda(page, "week")
    wait(page, 500)
    check("Agenda : l'interrogation apparaît (lecture seule)", page.locator(".time-grid .block.imported", has_text="Interro").count() == 1)
    page.locator(".time-grid .block.imported", has_text="Interro").click()
    wait(page)
    check("Agenda : toucher l'interrogation ouvre la matière", "etudes/" in page.url)
    # Accueil.
    go(page, "accueil")
    wait(page, 500)
    tile = page.locator('.widget[data-widget="studies"]')
    check("Accueil : bloc Études avec anneau et à surveiller", tile.locator(".ring").count() == 1 and tile.locator(".watch").count() >= 2, tile.inner_text()[:300])
    page.screenshot(path=str(OUT / "090-accueil.png"), full_page=True)
    order = page.evaluate("Array.from(document.querySelectorAll('.widget'), (w) => w.dataset.widget)")
    check("Accueil : Études juste après « À ne pas oublier »", order[:2] == ["reminders", "studies"], str(order))
    go(page, "reglages/donnees")
    wait(page)
    text = page.locator("main").inner_text()
    check("Sauvegarde : matières, séances, chapitres comptés", all(x in text for x in ("1 matière", "4 séances", "3 chapitres")), text[:400])
    context.close()


def periods_flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    go(page, "etudes")
    wait(page)
    button(page.locator(".study-welcome"), "Créer une période (quadrimestre)").click()
    modal(page).locator('input[aria-label="Nom de la période"]').fill("Quadrimestre 1")
    button(modal(page), "Enregistrer").click()
    wait(page)
    add_subject(page, "Chimie organique", "LCHM1111")
    check("Matière rattachée à la période affichée", one(page, "subjects", name="Chimie organique")["period"] == one(page, "periods", name="Quadrimestre 1")["id"])
    go(page, "etudes")
    wait(page)
    page.locator('[data-action="study-settings"]').click()
    button(modal(page), "Nouvelle période").click()
    modal(page).locator('input[aria-label="Nom de la période"]').fill("Quadrimestre 2")
    button(modal(page), "Enregistrer").click()
    wait(page, 500)
    check("Nouvelle période : vue vide, l'ancienne matière dans l'historique",
          page.locator(".subject-card").count() == 0 and "Chimie organique" in page.locator(".archived").text_content())
    page.locator('[data-action="study-settings"]').click()
    button(modal(page).locator("li", has_text="Quadrimestre 1"), "Afficher").click()
    wait(page, 500)
    check("Revenir à la période 1 : la matière revient", page.locator(".subject-card").count() == 1)
    context.close()


def from_calendar(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    ag.agenda(page, "week")
    page.locator('[data-action="save"]').click()
    modal(page).locator('input[type="file"]').set_input_files(str(t8.write_ics("horaire.ics", t8.ICS)))
    button(modal(page), "Importer").click()
    wait(page, 500)
    s = add_subject(page, "Cours d'essai", "", remove=("Synthèse et révisions", "Rapports et travaux", "Interrogations et examens"))
    button(page.locator(".activity.kind-sessions"), "Depuis un calendrier importé").click()
    box = modal(page)
    box.locator('input[aria-label="Mots du titre"]').fill("cours d")
    wait(page)
    text = box.inner_text()
    check("Depuis un calendrier : séances trouvées par un mot du titre", "nouvelles séances" in text, text[:300])
    button(box, "Importer les séances").click()
    wait(page, 600)
    sessions = stored(page, "sessions")
    check("Séances créées depuis l'horaire (lundi et jeudi, sans l'exception)", len(sessions) >= 6 and all(x["uid"] for x in sessions) and day(4) not in [x["date"] for x in sessions], str(len(sessions)))
    first = sorted(sessions, key=lambda x: x["date"])[0]
    page.locator(f'[data-session="{first["id"]}"]').get_by_role("button", name="Assisté").click()
    wait(page)
    button(page.locator(".activity.kind-sessions"), "Depuis un calendrier importé").click()
    modal(page).locator('input[aria-label="Mots du titre"]').fill("cours d")
    wait(page)
    check("Nouvel import : rien à ajouter", "0 nouvelle séance" in modal(page).inner_text(), modal(page).inner_text()[:200])
    button(modal(page), "Fermer").click()
    check("Nouvel import : les cases cochées restent", one(page, "sessions", id=first["id"])["checks"])
    ag.agenda(page, "week")
    check("Agenda : pas de doublon (les séances venues du calendrier n'y sont pas ajoutées)",
          page.locator(".time-grid .block", has_text="Cours d, essai").count() == page.locator(".time-grid .block.imported", has_text="Cours d, essai").count())
    context.close()


def tolerant_import(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    ag.agenda(page, "week")
    page.locator('[data-action="save"]').click()
    odd = "﻿\r\n" + t8.ICS.replace("BEGIN:VEVENT\nUID:essai-3", "BEGIN:VEVENT\nUID:cassé\nDTSTART:pas-une-date\nEND:VEVENT\nBEGIN:VEVENT\nUID:essai-3")
    modal(page).locator('input[type="file"]').set_input_files(str(t8.write_ics("bizarre.ics", odd)))
    expect(modal(page).locator("h2")).to_have_text("Importer un calendrier")
    text = modal(page).inner_text()
    check("Import tolérant : marque BOM acceptée, élément cassé compté et ignoré", "illisible" in text and "éléments entre" in text, text[:300])
    button(modal(page), "Annuler").click()
    page.locator('[data-action="save"]').click()
    path = OUT / "pas-un-calendrier.ics"
    path.write_text("<html><body>Connexion requise</body></html>", encoding="utf-8")
    modal(page).locator('input[type="file"]').set_input_files(str(path))
    wait(page, 500)
    problem = modal(page).locator(".notice.ko").inner_text()
    check("Fichier qui n'est pas un calendrier : message clair qui reste affiché", "page web" in problem, problem)
    context.close()


def nuit(browser, url):
    for name, viewport in (("paysage", LANDSCAPE), ("portrait", PORTRAIT)):
        context, page = ag.new_page(browser, viewport)
        base.open_app(page, url)
        add_subject(page, "Matière d'essai", "ESS1000")
        go(page, "reglages/apparence")
        page.locator('[data-theme-id="bento-nuit"]').click()
        wait(page)
        for route in ("accueil", "etudes"):
            go(page, route)
            wait(page, 500)
            wide = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check(f"{name}, {route} (Bento nuit) : rien ne dépasse en largeur", wide <= 0, str(wide))
            page.screenshot(path=str(OUT / f"090-nuit-{name}-{route}.png"), full_page=True)
        page.locator(".subject-card").click()
        wait(page, 500)
        wide = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(f"{name}, matière : rien ne dépasse en largeur", wide <= 0, str(wide))
        page.screenshot(path=str(OUT / f"090-nuit-{name}-matiere.png"), full_page=True)
        context.close()


def upgrade(browser, url=None):
    if not base.OLD:
        return
    server, old_url, folder = base.serve(base.OLD, shutil.ignore_patterns(".git"))
    context, page = base.new_page(browser, service_workers="block", timezone_id="Europe/Brussels")
    context.route("**/*open-meteo.com/**", lambda r: r.abort())
    page.goto(old_url)
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    base.add_note(page, "Écrite en 0.8.0")
    t8.add_task(page, "Tâche de 0.8.0")
    go(page, "accueil")
    button(page, "Personnaliser").click()
    page.locator('.widget[data-widget="clock"]').get_by_role("button", name="Taille grand").click()
    button(page, "Terminé").click()
    wait(page)
    shutil.copytree(base.SITE, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git"))
    page.reload()
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator('.widget[data-widget="studies"]')).to_be_visible(timeout=20000)
    order = page.evaluate("Array.from(document.querySelectorAll('.widget'), (w) => w.dataset.widget)")
    check("Mise à jour 0.8.0 → 0.9.0 : Études après « À ne pas oublier », note et tâche gardées",
          order[:2] == ["reminders", "studies"] and base.notes(page) == ["Écrite en 0.8.0"] and "Tâche de 0.8.0" in page.locator('.widget[data-widget="tasks"]').inner_text(), str(order))
    add_subject(page, "Gardée")
    go(page, "reglages/version")
    page.locator("li", has_text="0.8.0").get_by_role("button", name="Revenir à cette version").click()
    button(page.locator(".modal"), "Continuer").click()
    wait(page, 2500)
    go(page, "accueil")
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    wait(page, 600)
    check("Retour à la 0.8.0 : démarre, tâches et notes intactes, matière gardée dans la base",
          page.locator('.widget[data-widget="studies"]').count() == 0 and base.notes(page) == ["Écrite en 0.8.0"]
          and [r["name"] for r in base.rows(page, "subjects")] == ["Gardée"])
    page.goto(old_url)
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator('.widget[data-widget="studies"]')).to_be_visible(timeout=20000)
    check("De nouveau en 0.9.0 : la matière est là", "Gardée" in page.locator('.widget[data-widget="studies"]').inner_text())
    context.close()
    server.shutdown()


def exam_delay(browser, url):
    """Examens : « à surveiller » 7 jours avant (choix du 05/12)."""
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    add_subject(page, "Géologie", "LGEO1000")
    for offset in (6, 10):
        button(page.locator(".activity.kind-evals"), "Ajouter une évaluation").click()
        box = modal(page)
        box.get_by_role("button", name="Examen", exact=True).click()
        box.locator('input[aria-label="Titre"]').fill(f"Examen J+{offset}")
        box.locator('input[aria-label="Date"]').fill(day(offset))
        button(box, "Enregistrer").click()
        wait(page)
    go(page, "etudes")
    wait(page, 500)
    watch = page.locator(".study-watch").inner_text()
    check("Examens : visibles 7 jours avant, pas 10", "Examen J+6" in watch and "Examen J+10" not in watch, watch[:300])
    context.close()


STEPS = [subject_flow, periods_flow, from_calendar, tolerant_import, exam_delay, nuit, upgrade]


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
