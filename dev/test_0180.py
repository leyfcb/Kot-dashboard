#!/usr/bin/env python3
"""Tests de bout en bout de la 0.18.0 (personnalisation, étapes 2 et 3) : thèmes de départ nouveaux, thèmes personnels
(couleurs, fond de l'application, police, formes), ambiances programmées, tableau de veille (éléments, éditeur,
contexte, éléments touchables). L'étape 1 est contrôlée par test_0170.py.

Chromium, pas Safari 15. Usage : python3 dev/test_0180.py <dossier_captures>
Toutes les données sont inventées.
"""
import shutil
import sys

import test_j1 as base
import test_agenda as ag
from test_j1 import OUT, PORTRAIT, button, check, expect, go, title
from test_090 import modal, wait, stored

APP = "0.18.1"


def setting(page, ident):
    found = [r for r in stored(page, "settings") if r["id"] == ident]
    return found[0]["value"] if found else None


def root(page, name):
    return page.evaluate(f"document.documentElement.getAttribute('{name}')")


def var(page, name):
    return page.evaluate(f"getComputedStyle(document.documentElement).getPropertyValue('--{name}').trim()")


def starting_themes(page):
    go(page, "reglages/apparence")
    title(page, "Apparence")
    check("Thèmes : 12 de départ (Néon, Papier, Sorbet, Ardoise ajoutés)", page.locator(".tiles [data-theme-id]").count() == 12)
    page.locator('[data-theme-id="papier"]').click()
    wait(page, 400)
    check("Papier : police serif, petits arrondis, bordure fine", root(page, "data-font") == "serif" and root(page, "data-radius") == "square" and root(page, "data-border") == "thin")
    check("Papier : police appliquée au texte", "New York" in page.evaluate("getComputedStyle(document.body).fontFamily") or "serif" in page.evaluate("getComputedStyle(document.body).fontFamily"))
    page.locator('[data-theme-id="neon"]').click()
    wait(page, 400)
    check("Néon : sombre, habillage bento lumineux", root(page, "data-look") == "bento" and root(page, "data-vivid") is not None and var(page, "bg") == "#07061a")
    page.screenshot(path=str(OUT / "0180-neon.png"))
    page.locator('[data-theme-id="ardoise"]').click()
    wait(page, 300)
    check("Ardoise : espacement serré, pas de police serif", root(page, "data-density") == "compact" and root(page, "data-font") == "avenir")
    page.locator('[data-theme-id="bento"]').click()
    wait(page, 300)
    check("Retour à Bento : attributs retirés", root(page, "data-font") is None and root(page, "data-radius") is None)


def custom_theme(page):
    go(page, "reglages/apparence")
    page.locator('[data-action="theme-new"]').click()
    box = modal(page)
    box.locator('input[aria-label="Nom du thème"]').fill("Forêt de nuit")
    box.locator('.seg[aria-label="Thème de départ"] button[data-value="nuit"]').click()
    box.locator('.color-pick[aria-label="Couleur principale"] [data-color="#4ade9a"]').click()
    wait(page, 200)
    check("Éditeur : aperçu en direct sur tout l'écran", var(page, "accent") == "#4ade9a", var(page, "accent"))
    box.locator('[data-tab="blocks"]').click()
    box.locator('.seg[aria-label="Couleur des blocs"] button[data-value="pastel"]').click()
    box.locator('[data-tab="backdrop"]').click()
    box.locator('.seg[aria-label="Fond de l\'application"] button[data-value="gradient"]').click()
    box.locator('[data-tab="text"]').click()
    box.locator('[data-font="futura"]').click()
    box.locator('[data-tab="shape"]').click()
    box.locator('.seg[aria-label="Ombres"] button[data-value="soft"]').click()
    box.locator('.seg[aria-label="Arrondis"] button[data-value="round"]').click()
    page.screenshot(path=str(OUT / "0180-editeur-theme.png"))
    box.locator('[data-action="theme-save"]').click()
    expect(modal(page)).to_have_count(0)
    wait(page, 500)
    custom = (setting(page, "themes:custom") or {}).get("list", [])
    check("Thème personnel enregistré", len(custom) == 1 and custom[0]["name"] == "Forêt de nuit" and custom[0]["font"] == "futura", str(custom)[:300])
    theme = (setting(page, "theme") or {}).get("theme", "")
    check("Thème personnel appliqué", theme == f"custom:{custom[0]['id']}" and root(page, "data-font") == "futura" and root(page, "data-shadow") == "soft")
    check("Fond de l'application : dégradé sous le contenu", "linear-gradient" in page.evaluate("(document.querySelector('.kot-backdrop') || {style: {}}).style.background || ''"))
    check("Blocs en couleurs douces (habillage bento)", root(page, "data-look") == "bento")
    check("Liste « Mes thèmes »", page.locator("[data-custom-theme]").count() == 1)
    check("Tuile du thème personnel parmi les thèmes", page.locator(f'.tiles [data-theme-id="custom:{custom[0]["id"]}"]').count() == 1)
    go(page, "accueil")
    wait(page, 400)
    page.screenshot(path=str(OUT / "0180-theme-personnel.png"))
    # Fermer l'éditeur sans enregistrer : le thème réglé revient.
    go(page, "reglages/apparence")
    page.locator('[data-theme-id="jour"]').click()
    wait(page, 300)
    page.locator('[data-action="theme-edit"]').click()
    expect(modal(page)).to_have_count(1)
    wait(page, 300)
    check("Modifier : l'aperçu montre le thème personnel", root(page, "data-font") == "futura")
    button(modal(page), "Fermer").click()
    wait(page, 300)
    check("Fermer sans enregistrer : retour au thème choisi (Jour)", root(page, "data-font") is None and var(page, "bg") == "#f1f2f9", var(page, "bg"))


def schedule(page):
    go(page, "reglages/apparence")
    page.locator('.seg[aria-label="Type de règle"] button[data-value="season"]').click()
    card = page.locator(".card", has=page.locator('[data-action="rule-add"]'))
    card.locator('select[aria-label="Saison"]').select_option("autumn")
    card.locator('select[aria-label="Thème"]').select_option("neon")
    page.locator('[data-action="rule-add"]').click()
    wait(page, 500)
    rules = (setting(page, "themes:schedule") or {}).get("rules", [])
    check("Ambiance : règle « Automne → Néon » enregistrée", len(rules) == 1 and rules[0]["season"] == "autumn" and rules[0]["theme"] == "neon", str(rules))
    check("Ambiance : appliquée tout de suite (10 décembre = automne)", var(page, "bg") == "#07061a", var(page, "bg"))
    page.locator('[data-action="rule-remove"]').click()
    wait(page, 400)
    check("Ambiance retirée : thème habituel", var(page, "bg") == "#f1f2f9", var(page, "bg"))
    page.locator('[data-theme-id="bento"]').click()
    wait(page, 300)


def board(page):
    go(page, "reglages/veille")
    title(page, "Écran de veille et modes")
    check("Veille : « Tableau de veille » par défaut", page.locator('select[aria-label="Mode"]').input_value() == "board")
    check("Tableau de veille : deux écrans de départ (Informatif, Minimaliste)", page.locator("[data-board]").count() == 2)
    base.add_note(page, "Note d'essai")
    go(page, "reglages/veille")
    page.locator('[data-board="info"] [data-action="board-try"]').click()
    mode = page.locator(".mode.board-mode")
    expect(mode).to_be_visible()
    wait(page, 1200)
    kinds = mode.locator(".vb-item").evaluate_all("els => els.map(e => e.dataset.kind)")
    check("Informatif : heure, date, météo, cours, agenda, tâches, habitudes, échéances", sorted(kinds) == sorted(["clock", "date", "weather", "nextclass", "today", "tasks", "habits", "deadlines"]), str(kinds))
    check("Heure affichée", mode.locator(".vb-clock").inner_text() == "10:00")
    check("Agenda réutilisé (bloc Aujourd'hui)", mode.locator('[data-kind="today"] .today-list, [data-kind="today"] p').count() >= 1)
    page.screenshot(path=str(OUT / "0180-veille-informatif.png"))
    mode.locator('[data-kind="tasks"] .vb-hit').click()
    wait(page, 500)
    check("Toucher un élément ouvre sa rubrique (Tâches) et ferme la veille", page.locator(".mode").count() == 0 and page.url.endswith("#/taches"), page.url)
    # Éditeur
    go(page, "reglages/veille")
    page.locator('[data-board="info"] [data-action="board-edit"]').click()
    editor = page.locator(".vb-edit")
    expect(editor).to_be_visible()
    wait(page, 600)
    editor.locator('.vb-item[data-kind="deadlines"] .vb-hit').click()
    editor.locator('[data-action="vb-item-remove"]').click()
    wait(page, 300)
    check("Éditeur : élément retiré", editor.locator('.vb-item[data-kind="deadlines"]').count() == 0)
    editor.locator('[data-action="vb-add"]').click()
    modal(page).locator('[data-kind="countdown"]').click()
    wait(page, 400)
    check("Éditeur : élément ajouté et choisi", editor.locator('.vb-item.selected[data-kind="countdown"]').count() == 1)
    editor.locator('button[aria-label="Vers la droite"]').click()
    editor.locator('[data-action="vb-item-style"]').click()
    box = modal(page)
    box.locator('input[aria-label="Titre"]').fill("Session de janvier")
    box.locator('input[aria-label="Date"]').fill("2026-12-22")
    box.locator('[data-action="vb-style-apply"]').click()
    wait(page, 400)
    check("Compte à rebours : J-12", "J-12" in editor.locator('[data-kind="countdown"]').inner_text(), editor.locator('[data-kind="countdown"]').inner_text())
    editor.locator('.vb-item[data-kind="clock"] .vb-hit').click()
    editor.locator('.seg[aria-label="Style de l\'heure"] button[data-value="analog"]').click()
    wait(page, 300)
    check("Heure à aiguilles", editor.locator(".vb-analog .vb-hand").count() == 2)
    editor.locator('[data-action="vb-bg"]').click()
    modal(page).locator('.seg[aria-label="Fond du tableau"] button[data-value="scene"]').click()
    modal(page).locator('[data-action="vb-bg-apply"]').click()
    wait(page, 600)
    check("Fond : paysage animé", editor.locator(".vb-bg.scene .am-scene").count() == 1)
    page.screenshot(path=str(OUT / "0180-editeur-veille.png"))
    editor.locator('[data-action="vb-save"]').click()
    expect(page.locator(".vb-edit")).to_have_count(0)
    wait(page, 400)
    saved = setting(page, "veille:board") or {}
    info = [x for x in saved.get("screens", []) if x["id"] == "info"]
    count = [i for i in info[0]["items"] if i["kind"] == "countdown"] if info else []
    check("Enregistré : compte à rebours, heure à aiguilles, paysage", count and count[0]["date"] == "2026-12-22" and info[0]["bg"]["kind"] == "scene"
          and [i for i in info[0]["items"] if i["kind"] == "clock"][0]["style"] == "analog", str(info)[:300])
    # Fond clair : texte foncé automatique ; case colorée claire : texte foncé ; case colorée sombre : texte blanc.
    light = page.evaluate("""async () => {
      const r = await import('./releases/0.18.1/js/modules/board/render.js');
      const m = await import('./releases/0.18.1/js/modules/board/model.js');
      const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:1024px;height:748px;z-index:99';
      document.body.append(host);
      const screen = m.cleanScreen({ name: 'Clair', bg: { kind: 'color', color: '#fff1b8' }, items: [
        { kind: 'text', note: 'Sur le fond', x: 0, y: 0, w: 4, h: 1, bg: 'none' },
        { kind: 'text', note: 'Case claire', x: 4, y: 0, w: 4, h: 2, bg: 'color', color: '#bfe8ff' },
        { kind: 'text', note: 'Case sombre', x: 8, y: 0, w: 4, h: 2, bg: 'color', color: '#1e1b4b' }] });
      const stop = r.renderScreen(host, screen, {});
      const ink = (sel) => getComputedStyle(host.querySelector(sel)).color;
      const out = { cls: host.querySelector('.vb-screen').className, a: ink('[data-kind="text"]:nth-child(1) .vb-text'),
        b: ink('[data-kind="text"]:nth-child(2) .vb-text'), c: ink('[data-kind="text"]:nth-child(3) .vb-text') };
      stop(); host.remove(); return out; }""")
    dark = "rgb(20, 19, 42)"
    check("Fond clair : texte foncé automatique, cases colorées lisibles", "on-light" in light["cls"] and light["a"] == dark and light["b"] == dark
          and light["c"] == "rgb(255, 255, 255)", str(light))
    # Contexte : le matin (10 h) → Minimaliste
    page.locator('select[data-context="morning"]').select_option("minimal")
    wait(page, 400)
    page.evaluate("async () => { const m = await import('./releases/0.18.1/js/core/modes.js'); await m.openMode('board'); }")
    wait(page, 800)
    kinds = page.locator(".mode.board-mode .vb-item").evaluate_all("els => els.map(e => e.dataset.kind)")
    check("Contexte : le matin, l'écran Minimaliste", sorted(kinds) == ["clock", "date", "weather"], str(kinds))
    page.screenshot(path=str(OUT / "0180-veille-minimaliste.png"))
    FITS = """() => [...document.querySelectorAll('.mode.board-mode .vb-clock, .mode.board-mode .vb-date')]
      .map((e) => [e.className, e.scrollWidth <= e.closest('.vb-item').clientWidth + 1, e.getBoundingClientRect().height <= e.closest('.vb-item').getBoundingClientRect().height + 1])"""
    fits = page.evaluate(FITS)
    check("Minimaliste : heure et date agrandies sans dépasser leur case (paysage)", len(fits) == 2 and all(a and b for _, a, b in fits), str(fits))
    page.set_viewport_size({"width": 768, "height": 1004})
    wait(page, 600)
    fits = page.evaluate(FITS)
    check("Minimaliste : heure et date dans leur case (portrait)", len(fits) == 2 and all(a and b for _, a, b in fits), str(fits))
    page.screenshot(path=str(OUT / "0180-veille-minimaliste-portrait.png"))
    page.set_viewport_size({"width": 1024, "height": 748})
    wait(page, 600)
    page.mouse.click(5, 5)
    expect(page.locator(".mode")).to_have_count(0)
    # Veille automatique : après 10 minutes sans toucher, le tableau de veille s'ouvre.
    go(page, "accueil")
    page.clock.fast_forward("10:30")
    expect(page.locator(".mode.board-mode")).to_be_visible(timeout=5000)
    check("Veille automatique : le tableau de veille s'ouvre", True)
    page.mouse.click(5, 5)


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    flows = [starting_themes, custom_theme, schedule, board]
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        context, page = ag.new_page(browser)
        base.open_app(page, url)
        for flow in flows:
            try:
                flow(page)
            except Exception as error:
                check(f"{flow.__name__} sans interruption", False, str(error)[:600])
        context.close()
        browser.close()
    server.shutdown()
    check("Aucune erreur dans la console", not base.console, str(base.console[:5]))
    print(f"\n{sum(base.results)} / {len(base.results)} contrôles réussis")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
