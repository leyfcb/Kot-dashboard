#!/usr/bin/env python3
"""Tests de bout en bout de la 0.18.0 : base de données moins sollicitée (lectures gardées en mémoire
jusqu'à la prochaine écriture ; bloc Sauvegarde qui ne relit plus toute la base) ; mesure de la base dans Réglages > Version.

Chromium, pas Safari 15. Usage : python3 dev/test_0142.py <dossier_captures>
Toutes les données sont inventées.
"""
import re
import shutil
import time
import sys
from collections import Counter

import test_j1 as base
import test_agenda as ag
import test_080 as t8
import test_090 as t9
import test_0100 as t10
import perf
from test_j1 import OUT, button, check, expect, go, title, notes, rows

APP = "0.18.1"
COUNT = """() => { window.__tx = []; const orig = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (names, mode) {
    window.__tx.push({ names: Array.isArray(names) ? names.slice() : [names], mode: mode || 'readonly', db: this.name });
    return orig.apply(this, arguments);
  }; }"""


def tx(page):
    found = page.evaluate("window.__tx")
    page.evaluate("window.__tx = []")
    return [t for t in found if t["db"] in ("kot-data", "kot-media")]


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


def seed(page, app=APP, personal=True):
    """Des données dans toutes les rubriques (calendrier importé de 900 éléments, matière, séance, chapitre, examen,
    blocus, tâche, habitude, note, budget, cuisine, extras, musique, photo, styles, thème personnel, ambiance).
    Renvoie la matière et le blocus créés. Aussi utilisé par test_j13 (app : version dont on appelle les actions ;
    personal=False : sans photo, styles ni thèmes, pour une version antérieure à la 0.18.0)."""
    ag.agenda(page, "week")
    page.locator('[data-action="save"]').click()
    page.locator(".modal").locator('input[type="file"]').set_input_files(str(perf.big_ics(900, OUT)))
    button(page.locator(".modal"), "Importer").click()
    expect(page.locator(".modal")).to_have_count(0, timeout=60000)
    s = t9.add_subject(page, "Matière d'essai", "ESS1000")
    t9.add_session(page, ag.day(-2), "08:30", "10:30")
    t10.add_chapter(page, "Chapitre 1")
    t10.add_exam(page, "Examen d'essai", 12)
    b = t10.new_blocus(page, "Blocus d'essai", ag.day(-1), ag.day(10))
    t10.add_block(page, slot="8:30–10:30")
    t8.add_task(page, "Tâche d'essai")
    t8.add_habit(page, "Habitude d'essai")
    base.add_note(page, "Note d'essai")
    go(page, "budget")
    page.wait_for_timeout(300)
    box = page.locator(".card", has=page.locator('[data-action="add-money"]'))
    box.locator('input[aria-label="Montant en euros"]').fill("4,20")
    page.locator('[data-action="add-money"]').click()
    page.wait_for_timeout(400)
    page.evaluate("""async () => { const a = await import('./releases/""" + app + """/js/core/actions.js');
      const r = await a.dispatch('recipes.add', { title: 'Recette d\\'essai', servings: 2, ingredients: [{ name: 'pâtes', qty: 200, unit: 'g', price: 60, aisle: 'dry' }], steps: [{ text: 'Cuire 10 min', minutes: 10 }] });
      await a.dispatch('meals.add', { date: '2026-12-10', slot: 'dinner', recipe: r.id, servings: 2 });
      await a.dispatch('groceries.add', { name: 'lait', qty: '1 l', aisle: 'dairy', price: 90 });
      await a.dispatch('pantry.add', { name: 'oignon', place: 'fridge', expires: '2026-12-11' }); }""")
    page.evaluate("""async () => { const a = await import('./releases/""" + app + """/js/core/actions.js');
      await a.dispatch('appointments.add', { title: 'Rendez-vous d\\'essai', date: '2026-12-11', start: '09:00', documents: ['Carte'] });
      await a.dispatch('plants.add', { name: 'Plante d\\'essai', every: 3, last: '2026-12-01' });
      await a.dispatch('workouts.add', { date: '2026-12-09', kind: 'Course', minutes: 30, distance: '5' });
      await a.dispatch('music.set', { playlists: [{ title: 'Essai', link: 'spotify:playlist:37i9dQZF1DX8NTLI2TtZa6' }] }); }""")
    if personal:
        # 0.18.0 : une photo (image fabriquée ici) et un style sur chaque bloc, icônes, police, taille du texte.
        page.evaluate("""async () => {
          const m = await import('./releases/""" + app + """/js/data/media.js');
          const c = document.createElement('canvas'); c.width = 1200; c.height = 800;
          const x = c.getContext('2d'); x.fillStyle = '#3080c0'; x.fillRect(0, 0, 1200, 800);
          const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
          const id = await m.addPhoto(new File([blob], 'essai.png', { type: 'image/png' }));
          const a = await import('./releases/""" + app + """/js/core/actions.js');
          const icon = { k: 'e', c: '📚' };
          for (const w of ['reminders', 'agenda', 'studies', 'tasks', 'habits', 'blocus', 'time', 'budget', 'kitchen', 'extras', 'music', 'clock', 'weather', 'notes', 'backup', 'shortcuts']) {
            await a.dispatch('widget.style', { id: w, style: { bg: w === 'agenda' || w === 'clock' ? 'photo' : 'gradient', photo: id, color: '#2a2f6b', color2: '#7c8cff', icon, font: 'futura', scale: '1.15', count: 5 } });
          }
          await a.dispatch('modules.look', { id: 'kitchen', icon, color: '#ff6b6b' });
          // 0.18.0 : thème personnel avec photo de fond, ambiance programmée.
          await a.dispatch('themes.setCustom', { list: [{ id: 'essai', name: 'Essai', base: 'bento', tiles: 'pastel', font: 'futura', backdrop: { kind: 'photo', photo: id } }] });
          await a.dispatch('themes.setSchedule', { rules: [{ kind: 'season', season: 'autumn', theme: 'custom:essai' }] }); }""")
    return s, b


def at_rest(browser, url):
    """Précaution (06/12) : chaque page, avec des données dans toutes les rubriques, reste au repos :
    presque aucune lecture de la base en 3 s, et la page répond tout de suite (pas de boucle)."""
    context, page = ag.new_page(browser)
    context.add_init_script("(" + COUNT + ")()")
    base.open_app(page, url)
    s, b = seed(page)
    routes = ["accueil", "musique", "ambiance", "extras", "extras/rendez-vous", "extras/plantes", "extras/sport", "cuisine", "cuisine/courses", "cuisine/recettes", "cuisine/placards", "etudes", f"etudes/{s['id']}", "agenda", "blocus", f"blocus/{b['id']}", "temps", "budget", "habitudes",
              "taches", "notes", "rubriques", "plus", "reglages", "reglages/version", "reglages/donnees", "reglages/instantanes",
              "reglages/historique", "reglages/apparence", "reglages/rubriques", "reglages/veille", "accueil"]

    def quiet(label):
        page.wait_for_timeout(1200)
        tx(page)
        page.wait_for_timeout(3000)
        t0 = time.time()
        page.evaluate("1")
        answer = (time.time() - t0) * 1000
        found = tx(page)
        return label, len(found), answer, Counter(",".join(t["names"]) for t in found).most_common(3)

    results = []
    for route in routes:
        go(page, route)
        results.append(quiet(route))
    # 0.18.0 : tableau de veille ouvert (écran Informatif : agenda, tâches, habitudes, échéances…).
    page.evaluate("async () => { const m = await import('./releases/" + APP + "/js/core/modes.js'); await m.openMode('board'); }")
    results.append(quiet("veille : tableau Informatif"))
    page.mouse.click(5, 5)
    # Minuteur en cours : une mise à jour par seconde à l'écran, mais aucune lecture de la base.
    go(page, "accueil")
    page.locator('[data-action="w-pomodoro"]').click()
    results.append(quiet("accueil, Pomodoro en cours"))
    go(page, "temps")
    results.append(quiet("temps, Pomodoro en cours"))
    go(page, "blocus/" + b["id"])
    results.append(quiet("blocus, Pomodoro en cours"))
    busy = [r for r in results if r[1] > 3 or r[2] > 500]
    for r in results:
        print(f"      {r[0]:<32} {r[1]:>3} lectures en 3 s, réponse {r[2]:4.0f} ms {r[3] if r[1] else ''}")
    check(f"{len(results)} pages au repos : au plus 3 opérations de la base en 3 s, page qui répond", not busy, str(busy)[:600])
    page.locator('[data-action="discard"]').click() if page.locator('[data-action="discard"]').count() else None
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
        for run in (flow, no_loop, at_rest):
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
