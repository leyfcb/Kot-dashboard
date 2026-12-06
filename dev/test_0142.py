#!/usr/bin/env python3
"""Tests de bout en bout de la 0.14.2 : base de données moins sollicitée (lectures gardées en mémoire
jusqu'à la prochaine écriture ; bloc Sauvegarde qui ne relit plus toute la base) ; mesure de la base dans Réglages > Version.

Chromium, pas Safari 15. Usage : python3 dev/test_0142.py <dossier_captures>
Toutes les données sont inventées.
"""
import re
import shutil
import sys
from collections import Counter

import test_j1 as base
import test_agenda as ag
import test_080 as t8
import test_090 as t9
from test_j1 import OUT, button, check, expect, go, title, notes, rows

APP = "0.14.2"
COUNT = """() => { window.__tx = []; const orig = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (names, mode) {
    window.__tx.push({ names: Array.isArray(names) ? names.slice() : [names], mode: mode || 'readonly', db: this.name });
    return orig.apply(this, arguments);
  }; }"""


def tx(page):
    found = page.evaluate("window.__tx")
    page.evaluate("window.__tx = []")
    return [t for t in found if t["db"] == "kot-data"]


def flow(browser, url):
    context, page = ag.new_page(browser, clock=False)
    context.add_init_script("(" + COUNT + ")()")
    base.open_app(page, url)
    base.add_note(page, "Une note")
    page.wait_for_timeout(800)
    tx(page)
    base.add_note(page, "Deuxième note")
    page.wait_for_timeout(1200)
    after = tx(page)
    full = [t for t in after if len(t["names"]) > 5]
    check("Ajouter une note : la base n'est plus relue en entier", not full, str(full)[:300])
    reads = [t for t in after if t["mode"] == "readonly"]
    check("Ajouter une note : peu de lectures (seulement les notes)", len(reads) <= 3, str(Counter(",".join(t["names"]) for t in reads)))
    check("Les deux notes sont là", sorted(notes(page)) == ["Deuxième note", "Une note"])

    go(page, "agenda")
    title(page, "Agenda")
    page.wait_for_timeout(600)
    tx(page)
    go(page, "accueil")
    title(page, "Accueil")
    page.wait_for_timeout(1200)
    back = [t for t in tx(page) if t["mode"] == "readonly"]
    check("Retour à l'accueil : rubriques déjà lues servies depuis la mémoire", len(back) <= 4, str(Counter(",".join(t["names"]) for t in back)))

    # Une écriture faite ailleurs (autre rubrique) se voit tout de suite : la mémoire est oubliée à chaque écriture.
    t8.add_task(page, "Tâche d'essai")
    expect(page.locator("main")).to_contain_text("Tâche d'essai")
    go(page, "accueil")
    title(page, "Accueil")
    expect(page.locator('.widget[data-widget="tasks"]')).to_contain_text("Tâche d'essai")
    check("Écriture puis lecture : la nouvelle tâche apparaît sur l'accueil", True)

    go(page, "reglages/version")
    card = page.locator(".card").filter(has=page.get_by_role("heading", name="Vitesse", exact=True))
    expect(card).to_contain_text("Base de données")
    card.locator('[data-action="measure-data"]').click()
    expect(card.locator("[data-sizes]")).to_be_visible()
    text = card.inner_text()
    check("Vitesse : opérations de la base et taille des rubriques", "2 notes" in text and "Instantanés gardés" in text and "1 tâche" in text, text[:500])
    page.screenshot(path=str(OUT / "0142-vitesse.png"))
    context.close()


def no_loop(browser, url):
    """0.9.0 à 0.14.1 : le bloc Études relisait les études sans fin dès qu'une matière existait (nom masqué)."""
    context, page = ag.new_page(browser, clock=False)
    context.add_init_script("(" + COUNT + ")()")
    base.open_app(page, url)
    t9.add_subject(page, "Matière d'essai", "ESS1000")
    go(page, "accueil")
    title(page, "Accueil")
    page.wait_for_timeout(800)
    tx(page)
    page.wait_for_timeout(3000)
    quiet = tx(page)
    check("Accueil avec une matière : la base reste au repos (3 s)", len(quiet) <= 3, f"{len(quiet)} {Counter(','.join(t['names']) for t in quiet).most_common(4)}")
    ring = page.locator('.widget[data-widget="studies"] .study-ring').first
    check("Anneau de la matière à sa couleur", "--subject" in (ring.get_attribute("style") or "") or ring.evaluate("e => getComputedStyle(e).getPropertyValue('--subject').trim() !== ''"))
    context.close()


def shadowing():
    """Aucun nom importé redéfini dans le même fichier (cause de la boucle ci-dessus)."""
    found = []
    for f in (base.SITE / "releases" / APP / "js").rglob("*.js"):
        s = f.read_text(encoding="utf-8")
        names = set()
        for m in re.finditer(r"import\s*\{([^}]*)\}\s*from", s):
            for part in m.group(1).split(","):
                if part.strip():
                    names.add(part.strip().split(" as ")[-1].strip())
        for n in names:
            if re.search(r"(?:function\s+|(?:const|let|var)\s+)" + re.escape(n) + r"\b", s) or re.search(r"[(,]\s*" + re.escape(n) + r"\s*[,)]\s*=>", s):
                found.append(f"{f.name}: {n}")
    check("Aucun nom importé masqué par un nom local", not found, str(found))


def main():
    shadowing()
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        for run in (flow, no_loop):
            try:
                run(browser, url)
            except Exception as error:
                check(f"{run.__name__} sans interruption", False, str(error)[:600])
        browser.close()
    server.shutdown()
    check("Aucune erreur dans la console", not base.console, str(base.console[:5]))
    print(f"\n{sum(base.results)} / {len(base.results)} contrôles réussis")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
