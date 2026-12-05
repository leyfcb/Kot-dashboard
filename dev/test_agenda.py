#!/usr/bin/env python3
"""Tests de bout en bout de la 0.7.0 : agenda, « À ne pas oublier », « Aujourd'hui », Bento nuit.

Chromium, pas Safari 15 : la validation finale se fait sur l'iPad.
Usage : python3 dev/test_agenda.py <dossier_captures> <copie_du_site_en_0.6.0>
"""
import datetime
import json
import re
import shutil
import sys

import test_j1 as base
from test_j1 import LANDSCAPE, PORTRAIT, OUT, button, check, expect, go, notes, rows, sync_playwright

APP = "0.12.0"
OLD = base.OLD
# Jeudi au milieu de la matinée : heures passées et à venir, jours avant et après dans la semaine.
NOW = datetime.datetime(2026, 12, 10, 10, 0)
TODAY = NOW.date()


def day(offset):
    return (TODAY + datetime.timedelta(days=offset)).isoformat()


def new_page(browser, viewport=None, clock=True):
    context, page = base.new_page(browser, viewport, service_workers="block", timezone_id="Europe/Brussels")
    context.route("**/*open-meteo.com/**", lambda r: r.abort())
    if clock:
        # 10 h à Bruxelles (UTC+1 en décembre) ; le temps continue ensuite d'avancer,
        # sinon deux changements auraient la même date et l'historique ne saurait pas les ordonner.
        page.clock.install(time=datetime.datetime(2026, 12, 10, 9, 0, tzinfo=datetime.timezone.utc))
    return context, page


def stored(page, store):
    return [r for r in rows(page, store) if not r.get("deletedAt")]


def event(page, title):
    found = [r for r in stored(page, "events") if r["title"] == title]
    return found[0] if found else None


def span(page, title):
    e = event(page, title)
    return e and (e["date"], e["start"], e["end"])


def modal(page):
    return page.locator(".modal")


def agenda(page, mode=None):
    go(page, "agenda")
    expect(page.locator(".cal-bar")).to_be_visible()
    if mode:
        page.locator(f'.cal-bar [data-mode="{mode}"]').click()
        page.wait_for_timeout(150)


def fill_editor(page, title, category, date, start, end, repeat=False, remind=False, alert=None):
    box = modal(page)
    box.locator('input[aria-label="Titre"]').fill(title)
    box.get_by_role("button", name=category, exact=True).click()
    box.locator('input[aria-label="Date"]').fill(date)
    for label, value in (("Début", start), ("Fin", end)):
        field = box.locator(f'input[aria-label="{label}"]')
        field.fill(value)
        field.dispatch_event("change")
    if repeat:
        box.get_by_role("switch", name="Répéter chaque semaine").click()
    if remind:
        box.get_by_role("switch", name="Montrer dans « À ne pas oublier »").click()
    if alert:
        box.locator('select[aria-label="Alerte dans Calendrier"]').select_option(alert)
    button(box, "Enregistrer").click()


def add(page, *args, **kwargs):
    agenda(page)
    button(page.locator(".page-head"), "Ajouter").click()
    fill_editor(page, *args, **kwargs)
    expect(modal(page)).to_have_count(0)
    page.wait_for_timeout(150)


def block(page, title):
    return page.locator(".time-grid .block", has_text=title)


def drag(page, locator, dx, dy, handle=None):
    target = locator.locator(handle) if handle else locator
    target.scroll_into_view_if_needed()
    box = target.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + min(box["height"] / 2, 14 if not handle else box["height"] / 2)
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + dx / 2, y + dy / 2, steps=4)
    page.mouse.move(x + dx, y + dy, steps=4)
    page.mouse.up()
    page.wait_for_timeout(500)


def agenda_basics(browser, url):
    context, page = new_page(browser)
    page.goto(url)
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    heads = [page.locator(".widget").nth(i).get_attribute("data-widget") for i in range(5)]
    check("Accueil neuf : « À ne pas oublier » en tête, tuile « Aujourd'hui » présente",
          heads[0] == "reminders" and "agenda" in heads, str(heads))
    expect(page.locator('.widget[data-widget="agenda"]')).to_contain_text("Rien de prévu")
    agenda(page)
    check("Paysage : l'agenda s'ouvre sur la semaine", page.locator(".week-head").count() == 7)
    # Saisie refusée : fin avant début
    button(page.locator(".page-head"), "Ajouter").click()
    fill_editor(page, "Erreur", "Étude", day(0), "11:00", "11:00")
    box = modal(page)
    box.locator('input[aria-label="Fin"]').fill("10:00")
    button(box, "Enregistrer").click()
    expect(box.locator(".notice.ko")).to_contain_text("La fin doit être après le début")
    button(box, "Fermer").click()
    check("Saisie incohérente refusée, rien d'enregistré", not stored(page, "events"))
    add(page, "Cours de biologie", "Cours", day(0), "08:00", "09:30", repeat=True, alert="15")
    add(page, "Révision", "Étude", day(0), "11:00", "12:30")
    expect(block(page, "Révision")).to_have_count(1)
    check("Éléments ajoutés et visibles dans la semaine", block(page, "Cours de biologie").count() == 1 and len(stored(page, "events")) == 2)
    # Fiche : boutons ±15 min, historique et annulation
    block(page, "Révision").click()
    box = modal(page)
    expect(box).to_contain_text("11:00 – 12:30 (1 h 30)")
    box.locator(".step", has_text="Heure").get_by_role("button", name="+ 15 min").click()
    expect(box).to_contain_text("11:15 – 12:45")
    box.locator(".step", has_text="Durée").get_by_role("button", name="− 15 min").click()
    expect(box).to_contain_text("11:15 – 12:30")
    box.locator(".step", has_text="Jour").get_by_role("button", name="Le lendemain →").click()
    expect(box).to_contain_text("vendredi 11 décembre")
    check("Boutons de la fiche : heure, durée et jour modifiés", span(page, "Révision") == (day(1), "11:15", "12:30"), str(span(page, "Révision")))
    button(box, "Fermer").click()
    go(page, "reglages/historique")
    expect(page.locator("main")).to_contain_text("« Révision » déplacé")
    page.get_by_role("button", name="Annuler").first.click()
    page.wait_for_timeout(400)
    check("Historique : le dernier déplacement est annulable", span(page, "Révision") == (day(0), "11:15", "12:30"), str(span(page, "Révision")))
    # Glissements
    agenda(page, "week")
    drag(page, block(page, "Révision"), 0, 96)
    check("Glisser vers le bas : deux heures plus tard", span(page, "Révision") == (day(0), "13:15", "14:30"), str(span(page, "Révision")))
    check("Un glissement n'ouvre ni fiche ni saisie", modal(page).count() == 0)
    column = page.locator(".column").first.bounding_box()["width"] + 4
    drag(page, block(page, "Révision"), column, 0)
    check("Glisser de côté : le jour suivant", span(page, "Révision") == (day(1), "13:15", "14:30"), str(span(page, "Révision")))
    drag(page, block(page, "Révision"), 0, 24, handle=".block-end")
    check("Étirer par le bas : 30 minutes de plus", span(page, "Révision") == (day(1), "13:15", "15:00"), str(span(page, "Révision")))
    button(page.locator(".toast"), "Annuler").click()
    page.wait_for_timeout(400)
    check("« Annuler » après un glissement remet l'ancienne durée", span(page, "Révision") == (day(1), "13:15", "14:30"), str(span(page, "Révision")))
    # Toucher un endroit libre
    target = page.locator(f'.column[data-date="{day(2)}"]')
    target.scroll_into_view_if_needed()
    target.click(position={"x": 30, "y": 48 * 9 + 30})
    box = modal(page)
    check("Toucher la grille : saisie préremplie (jour et heure)",
          box.locator('input[aria-label="Date"]').input_value() == day(2) and box.locator('input[aria-label="Début"]').input_value() == "16:30")
    button(box, "Fermer").click()
    # Répétition hebdomadaire
    button(page.locator(".cal-bar"), "Aujourd'hui").click()
    page.locator('.cal-bar [aria-label="Suivant"]').click()
    page.wait_for_timeout(200)
    check("Élément hebdomadaire présent la semaine suivante, l'autre non",
          block(page, "Cours de biologie").count() == 1 and block(page, "Révision").count() == 0)
    button(page.locator(".cal-bar"), "Aujourd'hui").click()
    # Conflit et jauge
    add(page, "Sport", "Sport", day(0), "09:00", "10:30")
    expect(page.locator(".cal .notice.ko")).to_contain_text("se chevauchent")
    check("Chevauchement signalé en rouge, rien n'est déplacé",
          page.locator(".block.clash").count() == 2 and span(page, "Sport") == (day(0), "09:00", "10:30"))
    agenda(page, "day")
    expect(page.locator(".cal > .gauge")).to_contain_text("2 h 30 prévues sur 8 h")
    free = page.locator(".free").inner_text()
    check("Créneaux libres du jour (à partir de maintenant)", "10:30 – 23:00" in free, free)
    # Placer un bloc
    button(page.locator(".page-head"), "Placer un bloc").click()
    box = modal(page)
    button(box, "Repos").click()
    button(box, "45 min").click()
    button(box, "Choisir le créneau").click()
    expect(page.locator(".placing")).to_contain_text("Repos")
    page.locator(".free .btn").first.click()
    page.wait_for_timeout(500)
    check("Bloc placé sur le créneau touché", span(page, "Repos") == (day(0), "10:30", "11:15"), str(span(page, "Repos")))
    expect(page.locator(".cal > .gauge")).to_contain_text("2 h 30 prévues")
    check("Le repos ne compte pas dans la jauge", True)
    expect(page.locator(".placing")).to_have_count(0)
    # Seuil
    page.locator('[aria-label="Réglages de l\'agenda"]').click()
    modal(page).locator('select[aria-label="Seuil d\'heures prévues par jour"]').select_option("4")
    page.wait_for_timeout(300)
    button(modal(page), "Fermer").click()
    expect(page.locator(".cal > .gauge")).to_contain_text("sur 4 h")
    # Suppression et corbeille
    block(page, "Repos").click()
    button(modal(page), "Supprimer").click()
    button(modal(page), "Supprimer").click()
    page.wait_for_timeout(300)
    check("Suppression", event(page, "Repos") is None)
    page.locator('[aria-label="Réglages de l\'agenda"]').click()
    modal(page).locator("li", has_text="Repos").get_by_role("button", name="Restaurer").click()
    page.wait_for_timeout(300)
    button(modal(page), "Fermer").click()
    check("Restauration depuis la corbeille", event(page, "Repos") is not None)
    # Mois
    agenda(page, "month")
    expect(page.locator(f'.cell[data-date="{day(0)}"] .mini')).to_have_count(3)
    check("Mois : les éléments du jour sont listés", True)
    page.screenshot(path=str(OUT / "mois.png"), full_page=True)
    page.locator(f'.cell[data-date="{day(1)}"]').click()
    expect(page.locator(".cal-title")).to_contain_text("11 décembre")
    check("Toucher un jour du mois ouvre sa journée", block(page, "Révision").count() == 1)
    # Envoi vers Calendrier
    page.locator('[aria-label="Envoyer vers Calendrier"]').click()
    modal(page).get_by_role("button", name=re.compile("Tout ce qui vient")).click()
    link = modal(page).get_by_role("link", name="Ouvrir dans Calendrier")
    check("Envoi : lien d'ouverture prêt (fichier groupé)",
          link.get_attribute("href").startswith("blob:") and link.get_attribute("target") == "_blank")
    expect(modal(page)).to_contain_text("4 éléments dans un seul fichier")
    button(modal(page), "Fermer").click()
    ics = page.evaluate("""async () => {
      const m = await import(new URL('releases/0.12.0/js/modules/agenda/ics.js', location.href).href);
      return m.calendarText([
        { id: 'a', title: 'Cours ; salle, 2', date: '2026-12-10', start: '08:00', end: '09:30', allDay: false, repeat: 'weekly', until: '2026-12-31', alert: '15', note: 'Ligne 1\\nLigne 2' },
        { id: 'b', title: 'Très long intitulé accentué éééééééééééééééééééééééééééééééééééééééééééééé', date: '2026-12-31', allDay: true, repeat: 'none', alert: '1440', note: '' },
      ]);
    }""")
    lines = ics.split("\r\n")
    wanted = ["BEGIN:VCALENDAR", "UID:a@kot-dashboard", "DTSTART:20261210T080000", "DTEND:20261210T093000",
              "RRULE:FREQ=WEEKLY;UNTIL=20261231T235959", "SUMMARY:Cours \\; salle\\, 2", "DESCRIPTION:Ligne 1\\nLigne 2",
              "TRIGGER:-PT15M", "DTSTART;VALUE=DATE:20261231", "DTEND;VALUE=DATE:20270101", "END:VCALENDAR"]
    missing = [w for w in wanted if w not in lines]
    check("Fichier .ics : contenu attendu", not missing, str(missing) + (" dans " + repr(lines) if missing else ""))
    check("Fichier .ics : lignes de 75 octets au plus, fins de ligne CRLF",
          all(len(l.encode()) <= 75 for l in lines) and "\n" not in ics.replace("\r\n", ""))
    # Accueil : tuile du jour
    go(page, "accueil")
    tile = page.locator('.widget[data-widget="agenda"]')
    expect(tile).to_contain_text("maintenant · 10:00")
    expect(tile).to_contain_text("Cours de biologie")
    check("Tuile « Aujourd'hui » : frise, ligne maintenant, créneau libre", "Libre :" in tile.inner_text(), tile.inner_text())
    tile.get_by_role("link", name="Placer un bloc").click()
    expect(modal(page)).to_contain_text("Choisis le type et la durée")
    button(modal(page), "Fermer").click()
    check("Depuis l'accueil, « Placer un bloc » ouvre le choix dans l'agenda", page.evaluate("location.hash") == "#/agenda")
    context.close()


def reminder_zone(browser, url):
    context, page = new_page(browser)
    page.goto(url)
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    zone = page.locator('.widget[data-widget="reminders"]')

    def remind(text, date="", pin=False):
        zone.get_by_role("button", name="Ajouter", exact=True).click()
        box = modal(page)
        box.locator('input[aria-label="À ne pas oublier"]').fill(text)
        box.locator('input[aria-label="Pour le"]').fill(date)
        if pin:
            box.get_by_role("switch", name="Épingler").click()
        button(box, "Enregistrer").click()
        expect(box).to_have_count(0)
        page.wait_for_timeout(200)

    def shown():
        return zone.locator(".alert strong").all_inner_texts()

    remind("Sans date")
    remind("En retard", day(-2))
    remind("Dans trois jours", day(3))
    remind("Pour aujourd'hui", day(0))
    remind("Dans un mois", day(30))
    remind("Épinglé", day(60), pin=True)
    order = ["★ Épinglé", "Pour aujourd'hui", "Dans trois jours", "En retard", "Sans date"]
    check("Ordre : épinglé, aujourd'hui, à venir, retard, sans date ; le lointain attend", shown() == order, str(shown()))
    expect(zone).to_contain_text("en retard de 2 jours")
    for n in range(3):
        remind(f"Encore {n}")
    check("Cinq lignes par défaut, le reste dans « Tout voir »", len(shown()) == 5 and zone.get_by_role("button", name=re.compile(r"Tout voir \(\+ 3\)")).count() == 1, str(shown()))
    zone.get_by_role("button", name=re.compile("Tout voir")).click()
    expect(modal(page)).to_contain_text("Plus tard")
    check("Liste complète : tous les rappels, y compris plus tard", modal(page).locator(".alert").count() == 9)
    button(modal(page), "Fermer").click()
    zone.get_by_role("button", name="Marquer comme fait : Pour aujourd'hui").click()
    page.wait_for_timeout(300)
    check("Cocher : le rappel quitte la zone", "Pour aujourd'hui" not in shown())
    button(page.locator(".toast"), "Annuler").click()
    page.wait_for_timeout(300)
    check("Cocher puis annuler", "Pour aujourd'hui" in shown())
    add(page, "Examen de test", "Examen", day(5), "09:00", "11:00", remind=True)
    add(page, "Trop loin", "Examen", day(20), "09:00", "11:00", remind=True)
    page.locator('[aria-label="Réglages de l\'agenda"]').click()
    modal(page).locator('select[aria-label="« À ne pas oublier » : lignes visibles"]').select_option("50")
    page.wait_for_timeout(300)
    button(modal(page), "Fermer").click()
    go(page, "accueil")
    page.wait_for_timeout(400)
    check("Élément d'agenda signalé : présent à 5 jours, absent à 20", "Examen de test" in shown() and "Trop loin" not in shown(), str(shown()))
    check("« Toutes les lignes » : plus de trois éléments visibles (D47)", len(shown()) == 9, str(len(shown())))
    # Sauvegarde
    go(page, "reglages/donnees")
    expect(page.locator("main")).to_contain_text("2 événements, 9 rappels")
    with page.expect_download() as info:
        button(page, "Enregistrer une sauvegarde").click()
    info.value.save_as(OUT / "sauvegarde-070.json")
    dump = json.loads((OUT / "sauvegarde-070.json").read_text(encoding="utf-8"))
    check("Sauvegarde : agenda et rappels inclus", len(dump["stores"]["events"]) == 2 and len(dump["stores"]["reminders"]) == 9)
    context.close()
    # Reprise sur une installation vide
    context, page = new_page(browser)
    page.goto(url)
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    go(page, "reglages/donnees")
    page.locator('input[type="file"]').set_input_files(str(OUT / "sauvegarde-070.json"))
    page.get_by_role("button", name=re.compile("Fusionner")).first.click()
    button(modal(page), "Fusionner").click()
    page.wait_for_timeout(2000)
    check("Import sur une installation vide : tout revient", len(stored(page, "events")) == 2 and len(stored(page, "reminders")) == 9)
    context.close()


def portrait_and_themes(browser, url):
    context, page = new_page(browser, PORTRAIT)
    page.goto(url)
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    add(page, "Cours", "Cours", day(0), "08:00", "10:00")
    agenda(page)
    check("Portrait : l'agenda s'ouvre sur le jour", page.locator(".free").count() == 1 and page.locator(".week-head").count() == 0)

    def wide():
        return page.evaluate("document.documentElement.scrollWidth - window.innerWidth")

    page.screenshot(path=str(OUT / "portrait-jour.png"), full_page=True)
    check("Portrait, jour : rien ne dépasse en largeur", wide() <= 0, str(wide()))
    agenda(page, "week")
    page.screenshot(path=str(OUT / "portrait-semaine.png"), full_page=True)
    check("Portrait, semaine : rien ne dépasse en largeur", wide() <= 0, str(wide()))
    agenda(page, "month")
    check("Portrait, mois : rien ne dépasse en largeur", wide() <= 0, str(wide()))
    go(page, "reglages/apparence")
    page.locator('[data-theme-id="bento-nuit"]').click()
    expect(page.locator('[data-theme-id="bento-nuit"]')).to_have_attribute("aria-pressed", "true")
    check("Bento nuit : thème sombre aux zones colorées", page.evaluate("document.documentElement.hasAttribute('data-vivid') && getComputedStyle(document.documentElement).colorScheme === 'dark'"))
    go(page, "accueil")
    page.wait_for_timeout(500)
    painted = page.evaluate("Array.from(document.querySelectorAll('.widget'), (w) => [w.dataset.widget, getComputedStyle(w).backgroundImage.includes('linear-gradient')])")
    check("Chaque zone de l'accueil a sa couleur", len(painted) >= 7 and all(ok for _, ok in painted), str(painted))
    page.screenshot(path=str(OUT / "nuit-portrait.png"), full_page=True)
    check("Accueil portrait : rien ne dépasse en largeur", wide() <= 0, str(wide()))
    # Contraste du texte blanc sur les deux couleurs de chaque dégradé, reflet compris dans les coins.
    stops = page.evaluate("""async () => {
      const m = await import(new URL('releases/0.12.0/js/core/theme.js', location.href).href);
      return Object.entries(m.THEMES['bento-nuit'].tiles).map(([id, v]) => [id, v.match(/#[0-9a-f]{6}/g).map((c) => m.contrast(c, '#ffffff'))]);
    }""")
    low = [(i, r) for i, r in stops if min(r) < 4.5]
    check("Texte blanc lisible sur chaque couleur de zone (contraste ≥ 4,5)", not low, str(low))
    go(page, "reglages/apparence")
    page.locator('[data-theme-id="bento"]').click()
    page.wait_for_timeout(300)
    go(page, "accueil")
    page.wait_for_timeout(500)
    check("Retour au Bento clair : plus de dégradé", page.evaluate("!document.documentElement.hasAttribute('data-vivid') && !getComputedStyle(document.querySelector('.widget')).backgroundImage.includes('gradient')"))
    page.screenshot(path=str(OUT / "clair-portrait.png"), full_page=True)
    context.close()


def upgrade(browser):
    """0.6.0 installée avec des données, passage en 0.7.0, retour à la 0.6.0, puis de nouveau la 0.7.0."""
    server, url, folder = base.serve(OLD, shutil.ignore_patterns(".git"))
    context, page = base.new_page(browser, service_workers="block", timezone_id="Europe/Brussels")
    context.route("**/*open-meteo.com/**", lambda r: r.abort())
    page.goto(url)
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    base.add_note(page, "Écrite en 0.6.0")
    go(page, "accueil")
    button(page, "Personnaliser").click()
    page.locator('.widget[data-widget="clock"]').get_by_role("button", name="Taille grand").click()
    button(page, "Terminé").click()
    page.wait_for_timeout(300)
    shutil.copytree(base.SITE, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git"))
    page.reload()
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator('.widget[data-widget="reminders"]')).to_be_visible(timeout=20000)
    first = page.locator(".widget").first.get_attribute("data-widget")
    check("Mise à jour 0.6.0 → 0.7.0 : notes et disposition gardées, « À ne pas oublier » placé en tête",
          notes(page) == ["Écrite en 0.6.0"] and first == "reminders" and "size-l" in page.locator('.widget[data-widget="clock"]').get_attribute("class"), first)
    snaps = [r for r in rows(page, "snapshots", "kot-snapshots") if r["reason"] == "before-update"]
    check("Instantané pris avant la mise à jour (0.6.0)", len(snaps) == 1 and snaps[0]["appVersion"] == "0.6.0", str(snaps))
    add(page, "Gardé", "Étude", "2027-01-15", "09:00", "10:00")
    go(page, "reglages/version")
    page.locator("li", has_text="0.6.0").get_by_role("button", name="Revenir à cette version").click()
    button(page.locator(".modal"), "Continuer").click()
    page.wait_for_timeout(2500)
    expect(page.locator("main h1")).to_be_visible(timeout=20000)
    go(page, "accueil")
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    page.wait_for_timeout(600)
    check("Retour à la 0.6.0 : démarre avec la nouvelle base, notes intactes",
          page.locator('.widget[data-widget="reminders"]').count() == 0 and notes(page) == ["Écrite en 0.6.0"])
    check("Retour à la 0.6.0 : l'agenda reste dans la base", [r["title"] for r in rows(page, "events")] == ["Gardé"])
    page.goto(url)
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator('.widget[data-widget="reminders"]')).to_be_visible(timeout=20000)
    check("De nouveau en 0.7.0 : tout est retrouvé", event(page, "Gardé") is not None and notes(page) == ["Écrite en 0.6.0"])
    context.close()
    server.shutdown()


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for step in (agenda_basics, reminder_zone, portrait_and_themes):
            try:
                step(browser, url)
            except Exception as error:  # l'étape suivante doit quand même être essayée
                check(f"{step.__name__} sans interruption", False, str(error)[:600])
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
