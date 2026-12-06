#!/usr/bin/env python3
"""Mesure de lenteur (Chromium ralenti, approximation grossière d'un iPad mini 4, pas Safari 15).

Usage : python3 dev/perf.py [ralentissement=6] [nombre_de_cours=900]
Données inventées : un horaire d'essai, un cours par séance (comme un export d'horaire universitaire).
"""
import datetime
import sys
import time

import test_j1 as base
import test_agenda as ag
from test_090 import modal

SLOW = 6
COUNT = 900


def big_ics(count, folder=None):
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Essai//FR", "X-WR-CALNAME:Horaire long"]
    start = datetime.date(2026, 9, 14)
    for i in range(count):
        d = start + datetime.timedelta(days=(i // 5) % 260)
        h = 8 + (i % 5) * 2
        lines += ["BEGIN:VEVENT", f"UID:essai-{i}@exemple", f"DTSTAMP:20261201T000000Z",
                  f"DTSTART:{d:%Y%m%d}T{h:02d}3000", f"DTEND:{d:%Y%m%d}T{h + 2:02d}3000",
                  f"SUMMARY:Cours d'essai {i % 23}", f"LOCATION:Salle {i % 40}",
                  "DESCRIPTION:" + ("Groupe A\\nEnseignant d'essai\\nRemarque " * 4), "END:VEVENT"]
    lines.append("END:VCALENDAR")
    path = (folder or base.OUT) / "long.ics"
    path.write_text("\r\n".join(lines), encoding="utf-8")
    return path


def timed(page, label, action, ready):
    t = time.time()
    action()
    ready()
    ms = (time.time() - t) * 1000
    print(f"{label:<45} {ms:7.0f} ms")
    return ms


def main():
    global SLOW, COUNT
    SLOW = float(sys.argv[1]) if len(sys.argv) > 1 else 6
    COUNT = int(sys.argv[2]) if len(sys.argv) > 2 else 900
    server, url, folder = base.serve(base.SITE)
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        context, page = ag.new_page(browser, clock=False)
        cdp = context.new_cdp_session(page)
        page.goto(url)
        base.title(page, "Accueil")
        ag.agenda(page, "week")
        page.locator('[data-action="save"]').click()
        modal(page).locator('input[type="file"]').set_input_files(str(big_ics(COUNT)))
        base.button(modal(page), "Importer").click()
        page.wait_for_selector(".modal", state="detached", timeout=60000)
        base.go(page, "accueil")
        page.wait_for_timeout(1500)
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": SLOW})
        print(f"Ralentissement x{SLOW}, {COUNT} cours importés")
        page.evaluate("""() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); }""")
        timed(page, "Rechargement jusqu'à l'accueil", lambda: page.reload(), lambda: base.title(page, "Accueil"))
        page.evaluate("""() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); }""")
        page.wait_for_timeout(3000)
        print("Tâches longues pendant 3 s après l'accueil :", page.evaluate("window.__long"))
        for route, title in [("agenda", "Agenda"), ("etudes", "Études"), ("blocus", "Blocus"), ("temps", "Temps"),
                             ("budget", "Budget"), ("habitudes", "Habitudes"), ("taches", "Tâches"), ("accueil", "Accueil")]:
            page.evaluate("window.__long = []")
            timed(page, f"Aller à {title}", lambda: page.evaluate(f"location.hash = '#/{route}'"),
                  lambda: base.title(page, title))
            page.wait_for_timeout(800)
            print("   tâches longues :", page.evaluate("window.__long"))
        page.evaluate("window.__long = []")
        timed(page, "Nouvelle note (ouvrir la fenêtre)", lambda: page.locator("button.bar-add").click(),
              lambda: page.locator(".modal textarea").wait_for())
        page.keyboard.press("Escape")
        page.wait_for_timeout(5000)
        print("Tâches longues pendant 5 s au repos :", page.evaluate("window.__long"))
        browser.close()
    server.shutdown()


if __name__ == "__main__":
    main()
