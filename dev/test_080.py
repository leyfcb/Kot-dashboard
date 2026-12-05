#!/usr/bin/env python3
"""Tests de bout en bout écrits pour la 0.8.0 (import de calendrier, tâches, habitudes), appliqués à la version recommandée.

Chromium, pas Safari 15 : la validation finale se fait sur l'iPad.
Usage : python3 dev/test_080.py <dossier_captures> <copie_du_site_en_0.7.0>
Le calendrier d'essai est inventé (aucune donnée personnelle).
"""
import datetime
import shutil
import sys

import test_j1 as base
import test_agenda as ag
from test_j1 import LANDSCAPE, PORTRAIT, OUT, button, check, expect, go, rows, sync_playwright

APP = "0.10.0"
ICS = """BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Essai//FR
X-WR-CALNAME:Horaire d'essai
X-WR-TIMEZONE:Europe/Brussels
BEGIN:VEVENT
UID:essai-1
DTSTART;TZID=Europe/Brussels:20261207T083000
DTEND;TZID=Europe/Brussels:20261207T103000
RRULE:FREQ=WEEKLY;UNTIL=20261231T225959Z;BYDAY=MO,TH
EXDATE;TZID=Europe/Brussels:20261214T083000
SUMMARY:Cours d\\, essai
LOCATION:Salle A
END:VEVENT
BEGIN:VEVENT
UID:essai-2
DTSTART;VALUE=DATE:20261211
DTEND;VALUE=DATE:20261213
SUMMARY:Week-end d'essai
END:VEVENT
BEGIN:VEVENT
UID:essai-3
DTSTART:20261210T150000Z
DURATION:PT1H
SUMMARY:Appel d'essai
END:VEVENT
BEGIN:VEVENT
UID:deja@kot-dashboard
DTSTART:20261210T120000
DTEND:20261210T130000
SUMMARY:Déjà dans KOT
END:VEVENT
END:VCALENDAR
"""


def day(offset):
    return ag.day(offset)


def write_ics(name, text):
    path = OUT / name
    path.write_text(text.replace("\n", "\r\n"), encoding="utf-8")
    return path


def modal(page):
    return page.locator(".modal")


def import_calendar(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    ag.agenda(page, "week")
    page.locator('[data-action="save"]').click()
    box = modal(page)
    expect(box.locator("h2")).to_have_text("Calendriers importés")
    box.locator('input[type="file"]').set_input_files(str(write_ics("essai.ics", ICS)))
    expect(box.locator("h2")).to_have_text("Importer un calendrier")
    text = box.inner_text()
    check("Import : aperçu du nombre d'éléments", "éléments entre" in text, text[:300])
    check("Import : l'élément envoyé par KOT est ignoré", "envoyé depuis KOT" in text, text[:400])
    check("Import : nom proposé depuis le fichier", box.locator('input[aria-label="Nom du calendrier"]').input_value() == "Horaire d'essai")
    button(box, "Importer").click()
    expect(modal(page)).to_have_count(0)
    page.wait_for_timeout(300)
    cals = [c for c in rows(page, "calendars") if not c.get("deletedAt")]
    check("Import : un calendrier enregistré", len(cals) == 1, str(len(cals)))
    items = cals[0]["items"] if cals else []
    dates = sorted({i["date"] for i in items if i["title"] == "Cours d, essai"})
    check("Import : répétition lundi et jeudi, exception respectée",
          dates[:4] == ["2026-12-07", "2026-12-10", "2026-12-17", "2026-12-21"], str(dates[:6]))
    call = [i for i in items if i["title"] == "Appel d'essai"]
    check("Import : heure UTC convertie à l'heure de Bruxelles", call and call[0]["start"] == "16:00" and call[0]["end"] == "17:00", str(call))
    weekend = sorted(i["date"] for i in items if i["title"] == "Week-end d'essai")
    check("Import : journée entière sur deux jours", weekend == ["2026-12-11", "2026-12-12"], str(weekend))
    check("Import : rien en double avec KOT", not [i for i in items if i["title"] == "Déjà dans KOT"])

    # Semaine du 7 au 13 décembre : blocs visibles, en lecture seule.
    block = page.locator(".time-grid .block.imported", has_text="Cours d, essai")
    check("Agenda : blocs importés visibles dans la semaine", block.count() >= 2, str(block.count()))
    before = rows(page, "events")
    block.first.click()
    expect(box.locator("h2")).to_have_text("Calendrier importé")
    check("Fiche importée : lieu affiché", "Salle A" in modal(page).inner_text())
    button(modal(page), "Fermer").click()
    check("Agenda : toucher un bloc importé ne crée rien", rows(page, "events") == before)
    page.screenshot(path=str(OUT / "080-import-semaine.png"))

    # Réimport : remplace, ne double pas.
    page.locator('[data-action="save"]').click()
    changed = ICS.replace("SUMMARY:Appel d'essai", "SUMMARY:Appel déplacé")
    modal(page).locator('input[type="file"]').first.set_input_files(str(write_ics("essai2.ics", changed)))
    expect(modal(page).locator("h2")).to_have_text("Importer un calendrier")
    check("Réimport : remplacement proposé", modal(page).get_by_role("button", name="Remplacer « Horaire d'essai »").count() == 1)
    button(modal(page), "Importer").click()
    page.wait_for_timeout(300)
    cals = [c for c in rows(page, "calendars") if not c.get("deletedAt")]
    titles = {i["title"] for c in cals for i in c["items"]}
    check("Réimport : un seul calendrier, contenu remplacé", len(cals) == 1 and "Appel déplacé" in titles and "Appel d'essai" not in titles,
          f"{len(cals)} {sorted(titles)}")

    # Masquer puis afficher.
    page.locator('[data-action="save"]').click()
    modal(page).get_by_role("switch", name="Afficher Horaire d'essai").click()
    page.wait_for_timeout(300)
    button(modal(page), "Fermer").click()
    check("Calendrier masqué : plus de blocs importés", page.locator(".block.imported").count() == 0)
    page.locator('[data-action="save"]').click()
    modal(page).get_by_role("switch", name="Afficher Horaire d'essai").click()
    page.wait_for_timeout(300)
    button(modal(page), "Fermer").click()

    # Envoi vers Calendrier : les importés ne repartent pas.
    page.locator('[data-action="share"]').click()
    label = modal(page).locator("button").first.inner_text()
    check("Envoi vers Calendrier : les importés ne sont pas comptés", "(0)" in label, label)
    button(modal(page), "Fermer").click()

    # Tuile « Aujourd'hui » (jeudi 10 décembre) : le cours importé y figure.
    go(page, "accueil")
    page.wait_for_timeout(300)
    today = page.locator('.widget[data-widget="agenda"]')
    check("Aujourd'hui : élément importé visible", "Cours d, essai" in today.inner_text(), today.inner_text()[:200])

    # Sauvegarde : le calendrier en fait partie.
    go(page, "reglages/donnees")
    page.wait_for_timeout(300)
    check("Sauvegarde : calendrier importé compté", "calendrier importé" in page.locator("main").inner_text())
    context.close()


def series_end(browser, url):
    """Défaut de la 0.7.0 : déplacer une série vers plus tard ne doit plus perdre la dernière séance."""
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    ag.agenda(page)
    button(page.locator(".page-head"), "Ajouter").click()
    box = modal(page)
    box.locator('input[aria-label="Titre"]').fill("Série d'essai")
    box.get_by_role("button", name="Cours", exact=True).click()
    box.locator('input[aria-label="Date"]').fill(day(0))
    box.get_by_role("switch", name="Répéter chaque semaine").click()
    box.locator('input[aria-label="Jusqu\'au"]').fill(day(14))
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    page.wait_for_timeout(200)
    ag.agenda(page, "day")
    page.locator(".time-grid .block", has_text="Série d'essai").click()
    button(modal(page), "Le lendemain →").click()
    page.wait_for_timeout(300)
    e = ag.event(page, "Série d'essai")
    check("Série : date de fin déplacée avec la série", e and e["date"] == day(1) and e["until"] == day(15), str(e and (e["date"], e["until"])))
    button(modal(page), "Fermer").click()
    go(page, "reglages/historique")
    page.wait_for_timeout(200)
    button(page.locator("main"), "Annuler").first.click()
    page.wait_for_timeout(300)
    e = ag.event(page, "Série d'essai")
    check("Série : annulation remet aussi la date de fin", e and e["date"] == day(0) and e["until"] == day(14), str(e and (e["date"], e["until"])))
    context.close()


def tasks_page(page):
    go(page, "taches")
    expect(page.locator(".page-head h1")).to_have_text("Tâches")


def task(page, title):
    found = [r for r in rows(page, "tasks") if not r.get("deletedAt") and r["title"] == title]
    return found[0] if found else None


def add_task(page, title, category="Études", priority=None, due=None, repeat=None, subtasks=(), length=None):
    tasks_page(page)
    button(page.locator(".page-head"), "Ajouter").click()
    box = modal(page)
    box.locator('input[aria-label="Titre"]').fill(title)
    box.get_by_role("button", name=category, exact=True).click()
    if priority:
        box.get_by_role("button", name=priority, exact=True).click()
    if due is not None:
        box.locator('input[aria-label="Pour le"]').fill(due)
    if repeat:
        box.locator('select[aria-label="Répéter"]').select_option(label=repeat)
    if length:
        box.locator('select[aria-label="Durée prévue"]').select_option(length)
    for i, text in enumerate(subtasks):
        button(box, "Ajouter une sous-tâche").click()
        box.locator(f'input[aria-label="Sous-tâche {i + 1}"]').fill(text)
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    page.wait_for_timeout(200)


def tasks_flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    tasks_page(page)
    add_task(page, "Rendre le rapport", priority="Haute", due=day(-1), subtasks=("Introduction", "Résultats", "Discussion"), length="90")
    add_task(page, "Payer le loyer", category="Administratif", due=day(0), repeat="Chaque mois")
    add_task(page, "Acheter du café", category="Courses", due=day(3))
    add_task(page, "Ranger le bureau", category="Maison")
    t = task(page, "Rendre le rapport")
    check("Tâche : enregistrée avec priorité, date, sous-tâches et durée",
          t and t["priority"] == 1 and t["due"] == day(-1) and len(t["subtasks"]) == 3 and t["length"] == 90, str(t))
    groups = page.locator(".task-group h3").all_inner_texts()
    check("À faire : groupes en retard, aujourd'hui, cette semaine, sans date",
          groups == ["En retard (1)", "Aujourd'hui (1)", "Cette semaine (1)", "Sans date (1)"], str(groups))
    first = page.locator(".tasks .task").first.inner_text()
    check("La tâche en retard et prioritaire est en tête", "Rendre le rapport" in first, first)

    # Sous-tâches : cocher dans la fiche, barre de progression.
    page.locator(".task-text", has_text="Rendre le rapport").click()
    box = modal(page)
    box.get_by_role("button", name="Cocher : Introduction").click()
    page.wait_for_timeout(300)
    check("Sous-tâche cochée (1/3)", "1 / 3" in box.inner_text() and [s["done"] for s in task(page, "Rendre le rapport")["subtasks"]] == [True, False, False])
    # Planifier dans l'agenda : bloc lié de 1 h 30.
    button(box, "Planifier dans l'agenda").click()
    expect(page.locator(".placing")).to_be_visible()
    check("Planifier : l'agenda attend un créneau de 1 h 30", "1 h 30" in page.locator(".placing").inner_text(), page.locator(".placing").inner_text())
    page.locator(".free .btn").first.click()
    page.wait_for_timeout(400)
    linked = [e for e in rows(page, "events") if e.get("source") and e["source"].get("module") == "tasks"]
    check("Bloc placé et relié à la tâche", len(linked) == 1 and linked[0]["title"] == "Rendre le rapport" and linked[0]["category"] == "study",
          str(linked))
    if linked:
        page.locator(".time-grid .block", has_text="Rendre le rapport").click()
        button(modal(page), "Voir la tâche").click()
        expect(modal(page).locator("h2")).to_have_text("Tâche")
        check("Depuis l'agenda : la tâche s'ouvre, le créneau y est rappelé", "Prévu dans l'agenda" in modal(page).inner_text())
        button(modal(page), "Fermer").click()

    # Cocher une tâche répétée : la suivante apparaît, « Annuler » défait les deux.
    tasks_page(page)
    page.locator(".task", has_text="Payer le loyer").locator("button.check").click()
    page.wait_for_timeout(400)
    loyer = [r for r in rows(page, "tasks") if r["title"] == "Payer le loyer" and not r.get("deletedAt")]
    nxt = [r for r in loyer if not r["done"]]
    check("Tâche répétée : faite, et la suivante créée un mois plus tard",
          len(loyer) == 2 and len(nxt) == 1 and nxt[0]["due"] == "2027-01-10", str([(r["due"], r["done"]) for r in loyer]))
    button(page.locator(".toast"), "Annuler").click()
    page.wait_for_timeout(400)
    loyer = [r for r in rows(page, "tasks") if r["title"] == "Payer le loyer" and not r.get("deletedAt")]
    check("Annuler : une seule tâche, de nouveau à faire", len(loyer) == 1 and not loyer[0]["done"], str(loyer))
    page.locator(".task", has_text="Acheter du café").locator("button.check").click()
    page.wait_for_timeout(300)

    # Statistiques réelles.
    rings = page.locator(".task-stats .ring").all_inner_texts()
    check("Statistiques : anneaux du jour et de la semaine", len(rings) == 2 and "1/3" in rings[0] and "1/3" in rings[1], str(rings))
    # Vues.
    page.locator('[data-mode="week"]').click()
    page.wait_for_timeout(300)
    check("Vue semaine : 7 jours", page.locator(".week-day").count() == 7)
    page.screenshot(path=str(OUT / "080-taches-semaine.png"), full_page=True)
    page.locator('[data-mode="month"]').click()
    page.wait_for_timeout(300)
    check("Vue mois : compte des tâches du jour", page.locator('.cell[data-date="%s"] .count' % day(0)).count() == 1)
    page.locator('[data-mode="done"]').click()
    page.wait_for_timeout(300)
    check("Vue faites : la tâche cochée", "Acheter du café" in page.locator("main").inner_text())
    page.locator('[data-mode="todo"]').click()
    page.wait_for_timeout(300)
    page.screenshot(path=str(OUT / "080-taches.png"), full_page=True)

    # Catégories personnalisables.
    page.locator('[data-action="categories"]').click()
    box = modal(page)
    button(box, "Ajouter une catégorie").click()
    box.locator('input[aria-label="Nom de la catégorie 7"]').fill("Kot")
    button(box, "Enregistrer").click()
    page.wait_for_timeout(300)
    button(page.locator(".page-head"), "Ajouter").click()
    check("Nouvelle catégorie proposée à la saisie", modal(page).get_by_role("button", name="Kot", exact=True).count() == 1)
    button(modal(page), "Fermer").click()

    # « À ne pas oublier » : tâches datées proches ou en retard, à cocher d'ici.
    go(page, "accueil")
    page.wait_for_timeout(400)
    zone = page.locator('.widget[data-widget="reminders"]')
    check("À ne pas oublier : tâches datées (retard et aujourd'hui)", "Rendre le rapport" in zone.inner_text() and "Payer le loyer" in zone.inner_text(), zone.inner_text()[:300])
    check("À ne pas oublier : tâche sans date absente", "Ranger le bureau" not in zone.inner_text())
    tile = page.locator('.widget[data-widget="tasks"]')
    check("Bloc Tâches : anneau et liste à cocher", tile.locator(".ring").count() >= 1 and tile.locator(".task").count() >= 3, tile.inner_text()[:300])
    zone.locator("li", has_text="Rendre le rapport").locator("button.check.task").click()
    page.wait_for_timeout(400)
    check("Cocher depuis l'accueil : la tâche est faite", task(page, "Rendre le rapport")["done"] is True)
    page.screenshot(path=str(OUT / "080-accueil-taches.png"), full_page=True)
    context.close()


def habit(page, name):
    found = [r for r in rows(page, "habits") if not r.get("deletedAt") and r["name"] == name]
    return found[0] if found else None


def add_habit(page, name, kind="Chaque jour", target=None, days=None, times=None):
    go(page, "habitudes")
    button(page.locator(".page-head"), "Ajouter").click()
    box = modal(page)
    box.locator('input[aria-label="Nom"]').fill(name)
    box.get_by_role("button", name=kind, exact=True).click()
    if days is not None:
        for label in ("Lun", "Mar", "Mer", "Jeu", "Ven"):
            if label not in days:
                box.get_by_role("button", name=label, exact=True).click()
    if times:
        box.get_by_role("button", name=f"{times} fois", exact=True).click()
    if target:
        box.locator('input[aria-label="Objectif par jour"]').fill(str(target))
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    page.wait_for_timeout(200)


def habits_flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    add_habit(page, "Lire")
    add_habit(page, "Boire de l'eau", target=8)
    add_habit(page, "Courir", kind="X fois par semaine", times=2)
    add_habit(page, "Réviser", kind="Certains jours", days=("Lun", "Mer", "Ven"))
    h = habit(page, "Réviser")
    check("Habitude : jours choisis (lundi, mercredi, vendredi)", h and h["frequency"] == {"kind": "days", "days": [1, 3, 5]}, str(h and h["frequency"]))
    # Jeudi : « Réviser » n'est pas prévu aujourd'hui.
    pills = page.locator(".habit-pills .habit-name").all_inner_texts()
    check("Aujourd'hui : seulement ce qui est prévu", any("Lire" in p for p in pills) and not any("Réviser" in p for p in pills), str(pills))
    page.locator('.habit-pill[data-habit="%s"] .habit-dot' % habit(page, "Lire")["id"]).first.click()
    page.wait_for_timeout(300)
    check("Un toucher coche l'habitude du jour", habit(page, "Lire")["log"].get(day(0)) == 1)
    water = page.locator('.habit-pill[data-habit="%s"] .habit-dot' % habit(page, "Boire de l'eau")["id"]).first
    for _ in range(3):
        water.click()
        page.wait_for_timeout(200)
    check("Objectif 8 : chaque toucher ajoute 1 (3/8)", habit(page, "Boire de l'eau")["log"].get(day(0)) == 3 and "3/8" in water.inner_text(), water.inner_text())
    # Rattraper les jours passés dans la fiche.
    page.locator(".habit-card .habit-title", has_text="Lire").click()
    box = modal(page)
    for n in (1, 2, 3):
        box.locator(".day-check").nth(6 - n).click()
        page.wait_for_timeout(200)
    page.wait_for_timeout(200)
    check("Série : 4 jours (aujourd'hui et les 3 précédents)", "4" in box.locator(".figure").first.inner_text(), box.locator(".figure").first.inner_text())
    check("Calendrier visuel : 16 semaines", box.locator(".heat-col").count() == 16)
    page.screenshot(path=str(OUT / "080-habitude-fiche.png"))
    # Suspendre : l'habitude quitte la liste du jour, son historique reste.
    button(box, "Suspendre").click()
    page.wait_for_timeout(300)
    button(modal(page), "Fermer").click()
    h = habit(page, "Lire")
    check("Suspendre : historique gardé", h["paused"] is True and len(h["log"]) == 4, str(h))
    pills = page.locator(".card .habit-pills .habit-name").all_inner_texts()
    check("Suspendue : absente d'aujourd'hui", not any("Lire" in p for p in pills), str(pills))
    button(page.locator("li", has_text="Lire"), "Reprendre").click()
    page.wait_for_timeout(300)
    check("Reprendre : l'habitude revient", habit(page, "Lire")["paused"] is False)
    page.screenshot(path=str(OUT / "080-habitudes.png"), full_page=True)
    go(page, "accueil")
    page.wait_for_timeout(400)
    tile = page.locator('.widget[data-widget="habits"]')
    check("Bloc Habitudes : pastilles du jour et barre de la semaine", tile.locator(".habit-pill").count() == 3 and tile.locator(".meter").count() == 1, tile.inner_text()[:200])
    # Sauvegarde.
    go(page, "reglages/donnees")
    page.wait_for_timeout(300)
    check("Sauvegarde : habitudes comptées", "4 habitudes" in page.locator("main").inner_text())
    context.close()


def themes_and_sizes(browser, url):
    for name, viewport in (("paysage", LANDSCAPE), ("portrait", PORTRAIT)):
        context, page = ag.new_page(browser, viewport)
        base.open_app(page, url)
        add_task(page, "Tâche d'essai", due=day(0))
        add_habit(page, "Habitude d'essai")
        go(page, "reglages/apparence")
        page.locator('[data-theme-id="bento-nuit"]').click()
        page.wait_for_timeout(300)
        for route in ("accueil", "taches", "habitudes"):
            go(page, route)
            page.wait_for_timeout(500)
            wide = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check(f"{name}, {route} (Bento nuit) : rien ne dépasse en largeur", wide <= 0, str(wide))
            page.screenshot(path=str(OUT / f"080-nuit-{name}-{route}.png"), full_page=True)
        go(page, "accueil")
        page.wait_for_timeout(400)
        painted = page.evaluate("Array.from(document.querySelectorAll('.widget'), (w) => [w.dataset.widget, getComputedStyle(w).backgroundImage.includes('linear-gradient')])")
        check(f"{name} : chaque zone colorée, Tâches et Habitudes comprises", all(ok for _, ok in painted) and {"tasks", "habits"} <= {w for w, _ in painted}, str(painted))
        context.close()


def upgrade(browser, url=None):
    """0.7.0 avec une disposition enregistrée : passage en 0.8.0, les nouveaux blocs viennent après l'agenda."""
    if not base.OLD:
        return
    server, url, folder = base.serve(base.OLD, shutil.ignore_patterns(".git"))
    context, page = base.new_page(browser, service_workers="block", timezone_id="Europe/Brussels")
    context.route("**/*open-meteo.com/**", lambda r: r.abort())
    page.goto(url)
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    base.add_note(page, "Écrite en 0.7.0")
    go(page, "accueil")
    button(page, "Personnaliser").click()
    page.locator('.widget[data-widget="clock"]').get_by_role("button", name="Taille grand").click()
    button(page, "Terminé").click()
    page.wait_for_timeout(300)
    shutil.copytree(base.SITE, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git"))
    page.reload()
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator('.widget[data-widget="tasks"]')).to_be_visible(timeout=20000)
    order = page.evaluate("Array.from(document.querySelectorAll('.widget'), (w) => w.dataset.widget)")
    at = order.index("agenda") if "agenda" in order else -9
    check("Mise à jour 0.7.0 → 0.8.0 : Tâches et Habitudes placées après l'agenda, note gardée",
          order[at + 1:at + 3] == ["tasks", "habits"] and base.notes(page) == ["Écrite en 0.7.0"]
          and "size-l" in page.locator('.widget[data-widget="clock"]').get_attribute("class"), str(order))
    add_task(page, "Gardée")
    go(page, "reglages/version")
    page.locator("li", has_text="0.7.0").get_by_role("button", name="Revenir à cette version").click()
    button(page.locator(".modal"), "Continuer").click()
    page.wait_for_timeout(2500)
    go(page, "accueil")
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    page.wait_for_timeout(600)
    check("Retour à la 0.7.0 : démarre, notes intactes, tâches gardées dans la base",
          page.locator('.widget[data-widget="tasks"]').count() == 0 and base.notes(page) == ["Écrite en 0.7.0"]
          and [r["title"] for r in rows(page, "tasks")] == ["Gardée"])
    page.goto(url)
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator('.widget[data-widget="tasks"]')).to_be_visible(timeout=20000)
    check("De nouveau en 0.8.0 : la tâche est là", "Gardée" in page.locator('.widget[data-widget="tasks"]').inner_text())
    context.close()
    server.shutdown()


STEPS = [import_calendar, series_end, tasks_flow, habits_flow, themes_and_sizes, upgrade]


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    with sync_playwright() as p:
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
