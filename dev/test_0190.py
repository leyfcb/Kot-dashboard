#!/usr/bin/env python3
"""Tests de bout en bout de la 0.19.0 : calendrier de tout le blocus (cases, pauses mises d'office, glisser à la souris
et au doigt, échange, « Déplacer », « Annuler »), part de chapitre et « relire », chapitres étudiés et relus par matière,
« Décaler la suite », cases modifiées, jours spéciaux, sessions sans chapitre, vue compacte, PDF du planning,
ancien blocus ouvert dans le calendrier, accès depuis Études.

Chromium, pas Safari 15 : le glisser au doigt doit encore être essayé sur l'iPad.
Usage : python3 dev/test_0190.py <dossier_captures>
Toutes les données sont inventées.
"""
import shutil
import sys

import test_j1 as base
import test_agenda as ag
from test_j1 import OUT, PORTRAIT, button, check, expect, go
from test_090 import modal, wait, one, add_subject
from test_0100 import add_exam, new_blocus
from test_0142 import COUNT, tx

APP = "0.19.0"
day = ag.day
stored = ag.stored


def cell(page, d, i):
    return page.locator(f'.bc-cell[data-day="{d}"][data-case="{i}"]')


def center(loc):
    b = loc.bounding_box()
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def item(page, ident):
    return page.locator(f'[data-drag="{ident}"]')


def blocks(page, kind="study"):
    return [b for b in stored(page, "studyblocks") if b["kind"] == kind]


def find(page, **match):
    found = [b for b in stored(page, "studyblocks") if all(b.get(k) == v for k, v in match.items())]
    return found[0] if found else None


def mouse_drag(page, src, dst):
    x0, y0 = center(src)
    x1, y1 = center(dst)
    page.mouse.move(x0, y0)
    page.mouse.down()
    page.mouse.move(x0 + 8, y0 + 8, steps=2)
    page.mouse.move(x1, y1, steps=10)
    page.mouse.up()
    wait(page, 700)


def touch_drag(cdp, page, src, dst, hold=500):
    x0, y0 = center(src)
    x1, y1 = center(dst)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x0, "y": y0}]})
    page.wait_for_timeout(hold)
    for k in range(1, 11):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x0 + (x1 - x0) * k / 10, "y": y0 + (y1 - y0) * k / 10}]})
        page.wait_for_timeout(25)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    wait(page, 700)


def add_in_cell(page, d, i, code, chapters=(), parts=None, review=(), topic=None):
    cell(page, d, i).locator(".bc-add").click()
    button(modal(page), "Session d'étude").click()
    box = modal(page)
    box.get_by_role("button", name=code, exact=True).click()
    if topic:
        box.locator('[aria-label="Type de session"]').get_by_role("button", name=topic, exact=True).click()
    for c in chapters:
        box.locator('[aria-label="Chapitres visés"]').get_by_role("button", name=c).click()
    for c, part in (parts or {}).items():
        box.locator(".bl-goal", has_text=c).get_by_role("button", name=part, exact=True).click()
    for c in review:
        box.locator(".bl-goal", has_text=c).get_by_role("button", name="Relire", exact=True).click()
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 500)


def sheet(page, ident):
    item(page, ident).click()
    expect(modal(page)).to_have_count(1)
    return modal(page)


def prepare(page):
    s = add_subject(page, "Géologie générale", "GEO1000")
    page.locator('[data-action="quick-contents"]').click()
    modal(page).locator('textarea[aria-label="Table des matières"]').fill("Minéraux\nRoches\nFossiles\nCartes")
    button(modal(page), "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    add_exam(page, "Écrit", 9)
    c = add_subject(page, "Chimie générale", "CHIM1")
    return s, c


def calendar_flow(browser, url):
    context, page = ag.new_page(browser)
    context.add_init_script("(" + COUNT + ")()")
    base.open_app(page, url)
    cdp = context.new_cdp_session(page)
    geo, chim = prepare(page)
    go(page, "etudes")
    wait(page)
    check("Études : bouton « Blocus » dans l'en-tête", page.locator('main .page-head a[href="#/blocus"]').count() == 1)

    b = new_blocus(page, "Blocus d'essai", day(-2), day(10), day_view=False)
    wait(page, 600)
    check("Nouveau blocus : cases de départ enregistrées (9)", len(b.get("grid") or []) == 9 and b["grid"][3] == {"start": "13:00", "end": "14:30", "kind": "pause", "label": "Pause de midi"}, str(b.get("grid"))[:300])
    check("Calendrier ouvert d'office", page.locator('[data-tab="calendar"][aria-pressed="true"]').count() == 1)
    check("Une colonne par jour (13)", page.locator(".bc-day").count() == 13)
    pauses = blocks(page, "pause")
    check("Pauses mises d'office : 4 par jour", len(pauses) == 52 and all(p["date"] for p in pauses), str(len(pauses)))
    check("Aujourd'hui en couleur, l'examen dans l'en-tête de son jour",
          page.locator(f'.bc-day.bc-today[data-day="{day(0)}"]').count() == 1 and page.locator(f'.bc-day[data-day="{day(9)}"] .bc-exam').count() == 1)
    times = page.locator(".bc-times").bounding_box()
    today = page.locator(f'.bc-day[data-day="{day(0)}"]').bounding_box()
    check("Au départ, aujourd'hui est la première colonne visible", today["x"] >= times["x"] + times["width"] - 2 and today["x"] < times["x"] + times["width"] + 60, f"{today} {times}")
    page.screenshot(path=str(OUT / "0190-calendrier.png"))

    add_in_cell(page, day(0), 0, "GEO1000", chapters=("Minéraux", "Roches"), parts={"Roches": "Le début"})
    g = find(page, subject=geo["id"])
    chs = {c["title"]: c["id"] for c in stored(page, "chapters") if c["subject"] == geo["id"]}
    check("Session depuis une case : heures de la case, chapitres, « Roches : le début »",
          g and g["start"] == "08:30" and g["end"] == "10:30" and g["parts"] == {chs["Roches"]: "start"} and g["review"] == [] and len(g["chapters"]) == 2, str(g))
    add_in_cell(page, day(0), 2, "CHIM1", topic="Exercices")
    k = find(page, subject=chim["id"])
    check("Session sans chapitre : « Exercices »", k and k["topic"] == "exercises" and k["start"] == "11:00")
    text = cell(page, day(0), 0).inner_text()
    check("La case montre la matière et la part visée", "GEO1000" in text and "Roches (début)" in text, text)
    check("La case CHIM montre « Exercices »", "Exercices" in cell(page, day(0), 2).inner_text())

    tx(page)
    mouse_drag(page, item(page, g["id"]), cell(page, day(1), 4))
    g2 = find(page, id=g["id"])
    check("Glisser à la souris : la session prend le jour et les heures de la case", (g2["date"], g2["start"], g2["end"]) == (day(1), "14:30", "16:30"), str(g2))
    writes = [t for t in tx(page) if t["mode"] == "readwrite"]
    check("Un déplacement = une seule écriture", len(writes) == 1, str(writes))
    check("Après un glissement, aucune fenêtre ne s'ouvre", modal(page).count() == 0)
    page.locator(".toast", has_text="Déplacé").get_by_role("button", name="Annuler").click()
    wait(page, 600)
    g3 = find(page, id=g["id"])
    check("« Annuler » remet la session à sa place", (g3["date"], g3["start"]) == (day(0), "08:30"), str(g3))

    touch_drag(cdp, page, item(page, g["id"]), cell(page, day(0), 2))
    g4, k4 = find(page, id=g["id"]), find(page, id=k["id"])
    check("Glisser au doigt sur une case prise : les deux s'échangent", g4["start"] == "11:00" and k4["start"] == "08:30" and g4["date"] == k4["date"] == day(0), f"{g4['start']} {k4['start']}")
    check("Après un glissement au doigt, aucune fenêtre ne s'ouvre", modal(page).count() == 0)
    # Un glissement rapide (sans attendre) ne déplace rien : c'est un défilement.
    touch_drag(cdp, page, item(page, g["id"]), cell(page, day(2), 0), hold=0)
    check("Glissement rapide au doigt : rien ne bouge (défilement)", find(page, id=g["id"])["date"] == day(0))
    if modal(page).count():
        button(modal(page), "Fermer").click()

    # Fenêtre d'une session : cocher les chapitres.
    box = sheet(page, g["id"])
    check("Toucher une session ouvre sa fenêtre", "GEO1000" in box.inner_text())
    box.locator(f'[data-chapter="{chs["Minéraux"]}"]').click()
    wait(page, 400)
    box.locator(f'[data-chapter="{chs["Roches"]}"]').click()
    wait(page, 400)
    check("Chapitres cochés depuis la fenêtre", sorted(find(page, id=g["id"])["finished"]) == sorted([chs["Minéraux"], chs["Roches"]]))
    button(box, "Déplacer").click()
    wait(page)
    check("« Déplacer » : bandeau « Touche la case… »", page.locator(".bc-move-bar").count() == 1)
    cell(page, day(3), 6).locator(".bc-add").click()
    wait(page, 600)
    g5 = find(page, id=g["id"])
    check("« Déplacer » puis toucher une case : session déplacée", (g5["date"], g5["start"]) == (day(3), "17:00") and page.locator(".bc-move-bar").count() == 0, str(g5))
    counts = page.locator(f'.bl-chap[data-subject="{geo["id"]}"] .bl-chap-counts').get_attribute("data-counts")
    check("Chapitres par matière : 1 étudié (Roches : début = commencé), 0 relu, 4 en tout", counts == "1/0/4", counts)

    # Relire un chapitre déjà étudié.
    add_in_cell(page, day(5), 0, "GEO1000", chapters=("✓ Minéraux", "Fossiles"))
    r = [x for x in blocks(page) if x["date"] == day(5)][0]
    check("Chapitre déjà étudié : proposé « Relire » d'office", r["review"] == [chs["Minéraux"]], str(r))
    box = sheet(page, r["id"])
    box.locator(f'[data-chapter="{chs["Minéraux"]}"]').click()
    wait(page, 400)
    button(box, "Fermer").click()
    wait(page, 400)
    counts = page.locator(f'.bl-chap[data-subject="{geo["id"]}"] .bl-chap-counts').get_attribute("data-counts")
    check("Relu coché : 1 étudié, 1 relu", counts == "1/1/4", counts)
    button(page.locator(f'.bl-chap[data-subject="{geo["id"]}"]'), "Voir les chapitres").click()
    wait(page)
    lst = page.locator(f'.bl-chap[data-subject="{geo["id"]}"] .bl-chap-list').inner_text()
    check("Liste des chapitres : relu, commencé, prévu, pas placé", "Relu" in lst and "Commencé" in lst and "prévu" in lst and "pas placé" in lst, lst)
    page.screenshot(path=str(OUT / "0190-chapitres.png"), full_page=True)

    # Décaler la suite (matière, d'une case) puis « Annuler ».
    add_in_cell(page, day(4), 0, "GEO1000")
    box = sheet(page, g["id"])
    button(box, "Décaler la suite").click()
    box = modal(page)
    wait(page)
    preview = box.locator(".bl-shift").inner_text()
    check("Décaler : aperçu (3 sessions GEO reculent)", "3 sessions reculent" in preview, preview)
    box.locator('[data-action="shift-go"]').click()
    wait(page, 700)
    moved = sorted((x["date"], x["start"]) for x in blocks(page) if x["subject"] == geo["id"])
    check("Décaler d'une case : chaque session GEO prend la case d'étude libre suivante",
          moved == sorted([(day(3), "20:00"), (day(4), "11:00"), (day(5), "11:00")]), str(moved))
    page.locator(".toast", has_text="décalée").get_by_role("button", name="Annuler").click()
    wait(page, 700)
    back = sorted((x["date"], x["start"]) for x in blocks(page) if x["subject"] == geo["id"])
    check("« Annuler » remet tout comme avant", back == sorted([(day(3), "17:00"), (day(4), "08:30"), (day(5), "08:30")]), str(back))

    # Jour spécial : repos (pauses retirées), puis décaler d'un jour en sautant le repos.
    page.locator(f'[data-day-head="{day(7)}"]').click()
    button(modal(page), "Jour spécial…").click()
    box = modal(page)
    box.get_by_role("button", name="Repos", exact=True).click()
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 600)
    b = one(page, "blocus", name="Blocus d'essai")
    check("Jour de repos enregistré, ses pauses retirées",
          [s["date"] for s in b["special"]] == [day(7)] and not [p for p in blocks(page, "pause") if p["date"] == day(7)] and page.locator(f'.bc-day.bc-rest[data-day="{day(7)}"]').count() == 1)
    add_in_cell(page, day(6), 0, "CHIM1")
    c6 = [x for x in blocks(page) if x["date"] == day(6)][0]
    box = sheet(page, c6["id"])
    button(box, "Décaler la suite").click()
    box = modal(page)
    box.get_by_role("button", name="D'un jour", exact=True).click()
    wait(page)
    box.locator('[data-action="shift-go"]').click()
    wait(page, 700)
    c7 = find(page, id=c6["id"])
    check("Décaler d'un jour : le jour de repos est sauté", (c7["date"], c7["start"]) == (day(8), "08:30"), str(c7))

    page.locator(f'[data-day-head="{day(9)}"]').click()
    button(modal(page), "Jour spécial…").click()
    box = modal(page)
    box.get_by_role("button", name="Matin seulement", exact=True).click()
    check("Matin seulement : 3 cases proposées", box.locator("[data-case-row]").count() == 3)
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 600)
    left = sorted(p["start"] for p in blocks(page, "pause") if p["date"] == day(9))
    check("Matin seulement : seule la pause du matin reste", left == ["10:30"], str(left))

    # Cases modifiées : la session de la case 11:00 suit, le souper disparaît.
    add_in_cell(page, day(2), 2, "CHIM1")
    page.locator('[data-action="blocus-grid"]').click()
    box = modal(page)
    row = box.locator('[data-case-row="2"]')
    row.locator('input[aria-label="Début de la case 3"]').fill("11:15")
    row.locator('input[aria-label="Début de la case 3"]').dispatch_event("change")
    box.locator('[data-case-row="7"]').get_by_role("button", name="Retirer la case 8").click()
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 800)
    moved = [x for x in blocks(page) if x["date"] == day(2)][0]
    check("Case 11:00 → 11:15 : la session suit", (moved["start"], moved["end"]) == ("11:15", "13:00"), str(moved))
    check("Case « Souper » retirée : ses pauses aussi", not [p for p in blocks(page, "pause") if p["start"] == "19:00"])
    b = one(page, "blocus", name="Blocus d'essai")
    check("Nouvelles cases enregistrées (8)", len(b["grid"]) == 8 and b["grid"][2]["start"] == "11:15")

    # Case libre : pause d'un toucher.
    k_gone = find(page, id=k["id"])
    cell(page, day(1), 0).locator(".bc-add").click()
    button(modal(page), "Pause").click()
    wait(page, 500)
    check("Case libre → « Pause » : pause ajoutée", any(p["date"] == day(1) and p["start"] == "08:30" for p in blocks(page, "pause")) and k_gone)

    page.screenshot(path=str(OUT / "0190-calendrier-rempli.png"))
    page.locator('[data-action="cal-compact"]').click()
    wait(page, 500)
    sc = page.evaluate("(() => { const s = document.querySelector('.bc-scroll'); return [s.scrollWidth, s.clientWidth]; })()")
    check("« Tout le blocus » : les 13 jours tiennent dans la largeur", sc[0] <= sc[1] + 2, str(sc))
    page.screenshot(path=str(OUT / "0190-compact.png"))
    page.locator('[data-action="cal-compact"]').click()
    wait(page, 400)

    # PDF du planning (téléchargé dans Chromium : pas de feuille de partage).
    page.locator('[data-action="blocus-pdf"]').click()
    box = modal(page)
    box.locator('[data-action="pdf-make"]').click()
    expect(box.locator('[data-action="pdf-share"]')).to_be_visible(timeout=15000)
    with page.expect_download() as info:
        box.locator('[data-action="pdf-share"]').click()
    path = info.value.path()
    raw = open(path, "rb").read()
    check("PDF : fichier valide, deux pages (deux semaines)", raw.startswith(b"%PDF-1.4") and b"/Count 2" in raw and raw.rstrip().endswith(b"%%EOF") and len(raw) > 20000, f"{len(raw)} {raw[:12]}")
    shutil.copy(path, OUT / "0190-planning.pdf")
    button(box, "Fermer").click()

    # Onglets Jour et Avancement.
    page.locator('[data-tab="day"]').click()
    wait(page, 500)
    check("Onglet Jour : frise et planning du jour", page.locator(".bl-day").count() == 13 and page.locator('[data-action="new-block"]').count() == 1)
    page.locator('[data-action="new-block"]').click()
    box = modal(page)
    start = box.locator('input[aria-label="Début"]').input_value()
    check("Jour : nouvelle session dans la première case d'étude libre (11:15 depuis le changement des cases)", start == "11:15", start)
    button(box, "Fermer").click()
    page.locator('[data-tab="progress"]').click()
    wait(page, 500)
    main = page.locator("main").inner_text()
    check("Onglet Avancement : chapitres étudiés et relus", "Chapitres étudiés pendant le blocus" in main and "Chapitres relus" in main)
    page.locator('[data-tab="calendar"]').click()
    wait(page, 400)
    page.set_viewport_size(PORTRAIT)
    wait(page, 500)
    page.screenshot(path=str(OUT / "0190-portrait.png"), full_page=True)
    context.close()


# Blocus créé avant la 0.19.0 (sans cases) : cases de départ et pauses là où rien n'est placé ; « Annuler ».
def upgrade_flow(browser, url):
    context, page = ag.new_page(browser)
    base.open_app(page, url)
    s = add_subject(page, "Physique", "PHY1")
    ident = page.evaluate(f"""async () => {{
      const repo = await import('./releases/{APP}/js/data/repo.js');
      const b = await repo.add('blocus', {{ name: 'Ancien blocus', period: '', from: '{day(0)}', to: '{day(2)}', note: '', closed: false, closedAt: 0, summary: null }});
      await repo.add('studyblocks', {{ blocus: b.id, kind: 'study', label: '', subject: '{s["id"]}', date: '{day(0)}', start: '08:30', end: '10:30', chapters: [], finished: [], note: '', done: false }});
      await repo.add('studyblocks', {{ blocus: b.id, kind: 'pause', label: 'Pause', subject: '', date: '{day(0)}', start: '10:30', end: '11:00', chapters: [], finished: [], note: '', done: false }});
      await repo.add('studyblocks', {{ blocus: b.id, kind: 'study', label: '', subject: '{s["id"]}', date: '{day(1)}', start: '09:00', end: '12:00', chapters: [], finished: [], note: '', done: false }});
      return b.id; }}""")
    go(page, f"blocus/{ident}")
    wait(page, 1200)
    b = one(page, "blocus", name="Ancien blocus")
    pauses = blocks(page, "pause")
    check("Ancien blocus : cases de départ ajoutées à l'ouverture", len(b.get("grid") or []) == 9)
    check("Pauses mises d'office sans doublon ni chevauchement", len([p for p in pauses if p["date"] == day(0)]) == 4 and len([p for p in pauses if p["date"] == day(1)]) == 3 and len(pauses) == 11, str(sorted((p["date"], p["start"]) for p in pauses)))
    text = page.locator(f'.bc-cell[data-day="{day(1)}"][data-case="0"]').inner_text()
    check("Session hors des heures d'une case : montrée dans la case qu'elle recouvre le plus, avec ses heures", "09:00–12:00" in text, text)
    page.locator(".toast", has_text="Calendrier prêt").get_by_role("button", name="Annuler").click()
    wait(page, 700)
    check("« Annuler » retire les pauses ajoutées, garde les anciennes", len(blocks(page, "pause")) == 1)
    page.locator(".page-head").get_by_role("button", name="Modifier").click()
    box = modal(page)
    box.locator('input[aria-label="Nom du blocus"]').fill("Ancien blocus (renommé)")
    box.locator('input[aria-label="Fin"]').fill(day(3))
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 700)
    b = one(page, "blocus", name="Ancien blocus (renommé)")
    check("Blocus modifié : les cases restent", len(b.get("grid") or []) == 9)
    check("Blocus allongé d'un jour : le nouveau jour reçoit ses pauses", len([p for p in blocks(page, "pause") if p["date"] == day(3)]) == 4)
    context.close()


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    flows = [calendar_flow, upgrade_flow]
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        for flow in flows:
            try:
                flow(browser, url)
            except Exception as error:
                check(f"{flow.__name__} sans interruption", False, str(error)[:800])
        browser.close()
    server.shutdown()
    check("Aucune erreur dans la console", not base.console, str(base.console[:5]))
    print(f"\n{sum(base.results)} / {len(base.results)} contrôles réussis")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
