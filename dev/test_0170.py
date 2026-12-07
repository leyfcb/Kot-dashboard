#!/usr/bin/env python3
"""Tests de bout en bout de la 0.18.0 (personnalisation, étape 1) : barre de raccourcis (Cuisine, Extras),
bibliothèque d'icônes (Lucide et émojis), style des blocs (fond, dégradé, photo, texte, police, icône,
éléments masqués, nombre de lignes), photos (import réduit, sauvegarde, import), icônes des rubriques.

Chromium, pas Safari 15 (les polices de l'iPad ne sont pas présentes ici). Usage : python3 dev/test_0170.py <dossier_captures>
Toutes les données et images sont inventées (image fabriquée par le test).
"""
import base64
import json
import shutil
import struct
import sys
import zlib

import test_j1 as base
import test_agenda as ag
from test_j1 import OUT, PORTRAIT, button, check, expect, go, title
from test_090 import modal, wait, stored

APP = "0.18.0"


def setting(page, ident):
    found = [r for r in stored(page, "settings") if r["id"] == ident]
    return found[0]["value"] if found else None


def png(width, height, color):
    """Image PNG unie fabriquée ici (aucune photo réelle)."""
    raw = b"".join(b"\x00" + bytes(color) * width for _ in range(height))
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def widget(page, ident):
    return page.locator(f'.widget[data-widget="{ident}"]')


def open_style(page, ident):
    go(page, "accueil")
    if page.locator(".board.editing").count() == 0:
        button(page, "Personnaliser").click()
    expect(page.locator(".board.editing")).to_have_count(1)
    widget(page, ident).locator('button[aria-label^="Style du bloc"]').click()
    expect(modal(page)).to_have_count(1)
    return modal(page)


def save_style(page):
    modal(page).locator('[data-action="style-save"]').click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)


def rail(page):
    go(page, "accueil")
    items = page.locator(".rail-item").evaluate_all("els => els.map(e => e.dataset.rail)")
    check("Raccourcis : Cuisine et Extras, plus de Notes rapides (11)",
          items == ["home", "studies", "exams", "time", "agenda", "tasks", "habits", "budget", "kitchen", "extras", "settings"], str(items))
    fits = page.locator(".rail").evaluate("r => r.scrollHeight <= r.clientHeight + 1")
    check("Raccourcis : les 11 tiennent en paysage sans défiler", fits)
    page.locator('.rail-item[data-rail="kitchen"]').click()
    wait(page, 300)
    check("Raccourci Cuisine : ouvre la Cuisine", page.url.endswith("#/cuisine"))
    page.locator('.rail-item[data-rail="extras"]').click()
    wait(page, 300)
    check("Raccourci Extras : ouvre les Extras", page.url.endswith("#/extras"))
    check("Notes : toujours ouvertes par « + »", page.locator("button.bar-add").is_visible())


def color_background(page):
    box = open_style(page, "clock")
    box.locator('.seg[aria-label="Type de fond"] button[data-value="color"]').click()
    box.locator('.color-pick [data-color="#2a2f6b"]').click()
    page.screenshot(path=str(OUT / "0170-style.png"))
    check("Style : aperçu immédiat de la couleur", "rgb(42, 47, 107)" in box.locator(".style-preview .widget").evaluate("e => e.style.background"))
    save_style(page)
    w = widget(page, "clock")
    check("Style : fond du bloc Heure enregistré et affiché", "rgb(42, 47, 107)" in w.evaluate("e => e.style.background"))
    check("Style : texte clair choisi automatiquement sur fond sombre", w.evaluate("e => e.style.getPropertyValue('--text')") == "#ffffff")
    check("Style : réglage widget:clock", (setting(page, "widget:clock") or {}).get("color") == "#2a2f6b")


def gradient_font(page):
    box = open_style(page, "weather")
    box.locator('.seg[aria-label="Type de fond"] button[data-value="gradient"]').click()
    box.locator('.color-pick[aria-label="Première couleur"] [data-color="#ffc861"]').click()
    box.locator('.color-pick[aria-label="Seconde couleur"] [data-color="#ff6b6b"]').click()
    box.locator('[data-tab="text"]').click()
    box.locator('[data-font="futura"]').click()
    box.locator('.seg[aria-label="Taille du texte"] button[data-value="1.15"]').click()
    box.locator('[data-tab="shape"]').click()
    box.locator('.seg[aria-label="Hauteur"] button[data-value="tall"]').click()
    box.locator('.seg[aria-label="Arrondi"] button[data-value="round"]').click()
    save_style(page)
    w = widget(page, "weather")
    check("Style : dégradé", "linear-gradient" in w.evaluate("e => e.style.background"))
    check("Style : police, taille, hauteur, arrondi", w.get_attribute("data-font") == "futura" and w.get_attribute("data-scale") == "1.15"
          and w.get_attribute("data-height") == "tall" and w.get_attribute("data-radius") == "round")
    check("Style : hauteur appliquée (300 px au moins)", w.bounding_box()["height"] >= 299)


def icons(page):
    box = open_style(page, "tasks")
    box.locator('[data-tab="icon"]').click()
    box.locator('[data-action="style-icon"]').click()
    picker = page.locator(".gp")
    expect(picker).to_have_count(1)
    expect(picker.locator(".gp-item").first).to_be_visible(timeout=8000)
    check("Sélecteur : s'ouvre par-dessus la fenêtre de style", modal(page).count() == 1)
    cats = picker.locator(".gp-cats .choice").count()
    check("Sélecteur : catégories en français", cats > 40 and picker.locator(".gp-cats").inner_text().find("Études") >= 0, str(cats))
    picker.locator(".gp-search").fill("café")
    wait(page, 300)
    found = picker.locator(".gp-item").evaluate_all("els => els.map(e => e.dataset.glyph)")
    check("Recherche en français : « café » trouve coffee", "coffee" in found, str(found[:8]))
    picker.locator('.gp-item[data-glyph="coffee"]').click()
    picker.locator('.color-pick[aria-label="Couleur de l\'icône"] [data-color="#ff6b6b"]').click()
    picker.locator('.seg[aria-label="Forme"] button[data-value="round"]').click()
    page.screenshot(path=str(OUT / "0170-selecteur.png"))
    picker.locator('[data-action="glyph-choose"]').click()
    expect(page.locator(".gp")).to_have_count(0)
    check("Icône : visible dans l'aperçu", box.locator(".style-preview .w-glyph svg").count() == 1)
    save_style(page)
    w = widget(page, "tasks")
    check("Icône : devant le titre du bloc Tâches", w.locator("h2.w-title .glyph-round svg path, h2.w-title .glyph-round svg circle, h2.w-title .glyph-round svg *").count() >= 1)
    saved = (setting(page, "widget:tasks") or {}).get("icon") or {}
    check("Icône : dessin copié dans le réglage (bibliothèque non nécessaire à l'accueil)", saved.get("n") == "coffee" and isinstance(saved.get("s"), list) and saved.get("color") == "#ff6b6b")
    # Émoji, et titre masqué.
    box = open_style(page, "habits")
    box.locator('[data-tab="icon"]').click()
    box.locator('[data-action="style-icon"]').click()
    picker = page.locator(".gp")
    expect(picker.locator(".gp-item").first).to_be_visible(timeout=8000)
    picker.locator(".gp-tabs button", has_text="Émojis").click()
    picker.locator(".gp-search").fill("plante")
    wait(page, 300)
    first = picker.locator(".gp-item").first
    emoji = first.get_attribute("data-glyph")
    first.click()
    picker.locator('[data-action="glyph-choose"]').click()
    expect(page.locator(".gp")).to_have_count(0)
    box.locator('button[aria-label="Afficher le titre"]').click()
    save_style(page)
    w = widget(page, "habits")
    check("Émoji devant un titre masqué", w.locator(".glyph-emoji").inner_text() == emoji and not w.locator(".w-title-text").is_visible(), emoji)
    check("Récents : gardés sur l'appareil", page.evaluate("JSON.parse(localStorage.getItem('kot.glyphs') || '[]').length") >= 2)


def content(page):
    box = open_style(page, "clock")
    box.locator('[data-tab="content"]').click()
    box.locator('li[data-part="date"] button[role="switch"]').click()
    save_style(page)
    button(page, "Terminé").click()
    wait(page, 300)
    check("Contenu : date masquée dans le bloc Heure", not widget(page, "clock").locator(".today").is_visible())
    box = open_style(page, "notes")
    box.locator('[data-tab="content"]').click()
    box.locator('.seg[aria-label="Nombre de lignes"] button[data-value="5"]').click()
    box.locator('li[data-part="buttons"] button[role="switch"]').click()
    save_style(page)
    button(page, "Terminé").click()
    for i in range(6):
        base.add_note(page, f"Note {i}")
    go(page, "accueil")
    wait(page, 500)
    w = widget(page, "notes")
    check("Contenu : 5 notes au lieu de 3 (bloc moyen)", w.locator(".excerpts li").count() == 5, str(w.locator(".excerpts li").count()))
    check("Contenu : boutons masqués", not w.locator(".actions").first.is_visible())


def photos(page):
    box = open_style(page, "agenda")
    box.locator('.seg[aria-label="Type de fond"] button[data-value="photo"]').click()
    box.locator('[data-action="style-photo"]').click()
    picker = page.locator(".gp")
    expect(picker).to_have_count(1)
    picker.locator('input[type="file"]').set_input_files(files=[{"name": "essai.png", "mimeType": "image/png", "buffer": png(3000, 2000, (40, 120, 200))}])
    expect(picker.locator(".ph-item")).to_have_count(1, timeout=10000)
    check("Photo : ajoutée et choisie", picker.locator('.ph-item[aria-pressed="true"]').count() == 1)
    picker.locator('[data-action="photo-choose"]').click()
    expect(page.locator(".gp")).to_have_count(0)
    box.locator('.seg[aria-label="Voile"] button[data-value="45"]').click()
    save_style(page)
    wait(page, 500)
    w = widget(page, "agenda")
    check("Photo : fond du bloc (adresse blob:)", "blob:" in w.locator(".w-photo").evaluate("e => e.style.backgroundImage"))
    check("Photo : voile à 45 %", w.locator(".w-veil").evaluate("e => e.style.opacity") == "0.45")
    size = page.evaluate("""async () => {
      const m = await import('./releases/0.18.0/js/data/media.js');
      const list = await m.listPhotos();
      const url = await m.photoUrl(list[0].id);
      const img = new Image(); img.src = url; await img.decode();
      return [list.length, img.naturalWidth, img.naturalHeight, list[0].size];
    }""")
    check("Photo : réduite à 2048 px, JPEG léger", size[0] == 1 and size[1] == 2048 and size[2] == 1365 and size[3] < 400000, str(size))
    snap = page.evaluate("""async () => {
      const s = await import('./releases/0.18.0/js/data/backup.js');
      const d = await s.buildDump('test'); return Object.keys(d.stores).includes('photos') || JSON.stringify(d).length;
    }""")
    check("Photo : jamais copiée dans les instantanés automatiques", snap is not True and snap < 200000, str(snap))


def undo(page):
    go(page, "reglages/historique")
    page.locator(".entries li", has_text="Heure et date").first.get_by_role("button", name="Annuler").click()
    wait(page, 400)
    go(page, "accueil")
    wait(page, 300)
    check("Historique : le dernier style du bloc Heure est annulé (date de nouveau visible)", widget(page, "clock").locator(".today").is_visible())


def module_looks(page):
    go(page, "reglages/rubriques")
    title(page, "Rubriques affichées")
    page.locator('[data-module="kitchen"] [data-action="module-look"]').click()
    box = modal(page)
    box.locator('[data-action="look-icon"]').click()
    picker = page.locator(".gp")
    expect(picker.locator(".gp-item").first).to_be_visible(timeout=8000)
    picker.locator(".gp-search").fill("pizza")
    wait(page, 300)
    picker.locator('.gp-item[data-glyph="pizza"]').click()
    picker.locator('[data-action="glyph-choose"]').click()
    expect(page.locator(".gp")).to_have_count(0)
    box.locator('.color-pick [data-color="#ff6b6b"]').click()
    box.locator('[data-action="look-save"]').click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    rail_item = page.locator('.rail-item[data-rail="kitchen"]')
    check("Rubrique : icône choisie dans la barre de raccourcis", rail_item.locator(".glyph svg").count() == 1)
    check("Rubrique : couleur choisie", rail_item.evaluate("e => e.style.getPropertyValue('--rail')") == "#ff6b6b")
    go(page, "rubriques")
    wait(page, 300)
    check("Rubrique : icône sur sa carte de l'écran Rubriques", page.locator('.section[data-section="kitchen"] .glyph svg').count() == 1)
    go(page, "accueil")
    wait(page, 500)
    check("Rubrique : icône dans le bloc Raccourcis", page.locator('.shortcut[href="#/cuisine"] .glyph svg').count() == 1)
    look = setting(page, "look:modules") or {}
    check("Rubrique : réglage look:modules", look.get("kitchen", {}).get("color") == "#ff6b6b" and look["kitchen"]["icon"]["n"] == "pizza")


def backup_photos(browser, url, page):
    go(page, "reglages/donnees")
    expect(page.locator(".photo-option button[role='switch']")).to_have_count(1)
    expect(page.get_by_text("photo", exact=False).first).to_be_visible()
    expect(page.locator("main")).to_contain_text("1 photo", timeout=8000)
    with page.expect_download() as info:
        button(page, "Enregistrer une sauvegarde").click()
    path = OUT / "0170-sauvegarde.json"
    info.value.save_as(path)
    dump = json.loads(path.read_text(encoding="utf-8"))
    check("Sauvegarde : photos incluses (section media, en base64)", len(dump.get("media", {}).get("photos", [])) == 1
          and "__base64" in dump["media"]["photos"][0]["bytes"])
    check("Sauvegarde : les photos ne sont pas une rubrique de données", "photos" not in dump["stores"])
    page.locator(".photo-option button[role='switch']").click()
    wait(page, 600)
    with page.expect_download() as info:
        button(page, "Enregistrer une sauvegarde").click()
    light = OUT / "0170-sans-photos.json"
    info.value.save_as(light)
    check("Sauvegarde : case décochée → fichier sans photos", "media" not in json.loads(light.read_text(encoding="utf-8")))
    # Restauration sur un iPad vierge : style et photo retrouvés.
    context, fresh = ag.new_page(browser)
    base.open_app(fresh, url)
    go(fresh, "reglages/donnees")
    fresh.locator('input[aria-label="Choisir un fichier de sauvegarde"]').set_input_files(str(path))
    expect(fresh.locator(".preview-box")).to_contain_text("1 photo")
    button(fresh, "Remplacer").click()
    button(fresh.locator(".modal"), "Remplacer").click()
    fresh.wait_for_timeout(1500)
    go(fresh, "accueil")
    fresh.wait_for_timeout(800)
    w = fresh.locator('.widget[data-widget="agenda"]')
    check("Restauration : photo du bloc retrouvée", "blob:" in w.locator(".w-photo").evaluate("e => e.style.backgroundImage"))
    check("Restauration : icône de la rubrique retrouvée", fresh.locator('.rail-item[data-rail="kitchen"] .glyph svg').count() == 1)
    context.close()


def pick_in_picker(page, query, name=None):
    picker = page.locator(".gp")
    expect(picker.locator(".gp-item").first).to_be_visible(timeout=8000)
    picker.locator(".gp-search").fill(query)
    wait(page, 300)
    (picker.locator(f'.gp-item[data-glyph="{name}"]') if name else picker.locator(".gp-item").first).click()
    picker.locator('[data-action="glyph-choose"]').click()
    expect(page.locator(".gp")).to_have_count(0)


def item_icons(page):
    # Habitude
    go(page, "habitudes")
    button(page.locator(".page-head"), "Ajouter").click()
    box = modal(page)
    box.locator('input[aria-label="Nom"]').fill("Lire")
    box.locator('[data-action="pick-glyph"]').click()
    pick_in_picker(page, "livre", "book-open")
    check("Habitude : icône choisie visible dans la fenêtre", box.locator(".glyph-field .glyph svg").count() == 1)
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    habit = [r for r in stored(page, "habits") if r["name"] == "Lire"][0]
    check("Habitude : icône enregistrée", (habit.get("icon") or {}).get("n") == "book-open")
    go(page, "accueil")
    wait(page, 500)
    check("Habitude : icône dans sa pastille de l'accueil", page.locator('.habit-pill .habit-dot .glyph svg').count() == 1)
    # Matière
    go(page, "etudes")
    wait(page)
    button(page.locator(".page-head"), "Ajouter une matière").click()
    box = modal(page)
    box.locator('input[aria-label="Nom du cours"]').fill("Matière d'essai")
    box.locator('[data-action="pick-glyph"]').click()
    pick_in_picker(page, "science", "flask-conical")
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 600)
    check("Matière : icône dans l'en-tête de la matière", page.locator("main h1 .glyph svg").count() == 1)
    go(page, "etudes")
    wait(page, 400)
    check("Matière : icône sur sa carte", page.locator(".subject-card .subject-name .glyph svg").count() == 1)
    # Catégorie de tâches
    go(page, "taches")
    wait(page)
    page.get_by_role("button", name="Catégories").first.click()
    box = modal(page)
    box.locator('.cat-edit').first.locator('[data-action="pick-glyph"]').click()
    pick_in_picker(page, "maison", "house")
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 300)
    cats = (setting(page, "tasks") or {}).get("categories", [])
    check("Catégorie de tâches : icône enregistrée", (cats[0].get("icon") or {}).get("n") == "house", str(cats[:1])[:200])


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        context, page = ag.new_page(browser)
        base.open_app(page, url)
        for flow in (rail, color_background, gradient_font, icons, content, photos, undo, module_looks, item_icons):
            try:
                flow(page)
            except Exception as error:
                check(f"{flow.__name__} sans interruption", False, str(error)[:600])
        try:
            backup_photos(browser, url, page)
        except Exception as error:
            check("backup_photos sans interruption", False, str(error)[:600])
        page.screenshot(path=str(OUT / "0170-accueil.png"), full_page=True)
        context.close()
        browser.close()
    server.shutdown()
    check("Aucune erreur dans la console", not base.console, str(base.console[:5]))
    print(f"\n{sum(base.results)} / {len(base.results)} contrôles réussis")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
