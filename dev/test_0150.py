#!/usr/bin/env python3
"""Tests de bout en bout de la 0.18.0 : Cuisine (J11) — liste de courses seule, produits habituels, recettes,
repas de la semaine, liste depuis les repas, courses terminées (Budget, placards), placards et anti-gaspillage,
mode Cuisine pas à pas avec minuteur, bloc d'accueil Repas ; garde-fou des lectures en boucle.

Chromium, pas Safari 15. Usage : python3 dev/test_0150.py <dossier_captures>
Toutes les données sont inventées.
"""
import json
import shutil
import sys

import test_j1 as base
import test_agenda as ag
from test_j1 import OUT, LANDSCAPE, PORTRAIT, button, check, expect, go, title
from test_090 import modal, wait, stored, one

APP = "0.18.1"
PASTA = """200 g spaghetti ; 0,60
2 oignons ; 0,40
1 boîte de tomates pelées ; 0,89
100 g lardons ; 1,50
sel"""
STEPS = """Faire revenir les oignons et les lardons
Ajouter les tomates et laisser mijoter 10 min
Cuire les pâtes 8 min et mélanger"""


def new_recipe(page, name, ingredients=PASTA, steps=STEPS, servings="2", tags=("Rapide",)):
    go(page, "cuisine/recettes")
    wait(page)
    page.locator('[data-action="new-recipe"]').click()
    box = modal(page)
    box.locator('input[aria-label="Nom de la recette"]').fill(name)
    box.locator('input[aria-label="Portions"]').fill(servings)
    box.locator('input[aria-label="Préparation (min)"]').fill("10")
    box.locator('input[aria-label="Cuisson (min)"]').fill("15")
    for t in tags:
        box.get_by_role("button", name=t, exact=True).click()
    box.locator('textarea[aria-label="Ingrédients"]').fill(ingredients)
    box.locator('textarea[aria-label="Étapes"]').fill(steps)
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 500)
    return one(page, "recipes", title=name)


def groceries_alone(page):
    go(page, "cuisine/courses")
    title(page, "Cuisine")
    line = page.locator('input[aria-label="Produit à ajouter"]')
    line.fill("2 l lait ; 1,80")
    line.press("Enter")
    wait(page, 400)
    line.fill("pain")
    page.locator('[data-action="add-grocery"]').click()
    wait(page, 400)
    line.fill("1 l lait ; 0,90")
    line.press("Enter")
    wait(page, 400)
    rows = stored(page, "groceries")
    milk = [g for g in rows if g["name"] == "lait"]
    check("Courses : produit ajouté d'un trait (quantité, prix, rayon deviné)", len(rows) == 2 and milk and milk[0]["aisle"] == "dairy", json.dumps(rows)[:300])
    check("Courses : même produit additionné (3 l, 2,70 €)", milk and milk[0]["qty"] == "3 l" and milk[0]["price"] == 270, json.dumps(milk)[:200])
    total = page.locator(".k-total")
    check("Courses : coût estimé total", total.get_attribute("data-total") == "270", total.get_attribute("data-total"))
    # Produit habituel.
    page.locator('[data-grocery] .k-item-main', has_text="pain").click()
    box = modal(page)
    box.get_by_role("switch", name="Produit habituel (à ajouter d'un toucher)").click()
    box.locator('input[aria-label="Prix estimé (€)"]').fill("2,10")
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 500)
    check("Courses : produit habituel enregistré", page.locator('[data-usual="pain"]').count() == 1)
    page.locator('.k-check[aria-label="Acheté : pain"]').click()
    wait(page, 400)
    check("Courses : produit coché (acheté)", one(page, "groceries", name="pain")["done"] is True)
    page.screenshot(path=str(OUT / "0150-courses.png"), full_page=True)


def recipes_and_meals(page):
    r = new_recipe(page, "Pâtes à l'essai")
    check("Recette : ingrédients lus (quantités, unités, prix, rayons)",
          len(r["ingredients"]) == 5 and r["ingredients"][0] == {"name": "spaghetti", "qty": 200, "unit": "g", "price": 60, "aisle": "dry"}
          and r["ingredients"][2]["unit"] == "boîte" and r["ingredients"][4]["qty"] is None, json.dumps(r["ingredients"])[:400])
    check("Recette : étapes et minuteur détecté (10 min)", [s["minutes"] for s in r["steps"]] == [0, 10, 8], json.dumps(r["steps"]))
    check("Recette : portions, temps, catégorie", r["servings"] == 2 and r["prep"] == 10 and r["cook"] == 15 and r["tags"] == ["quick"])
    go(page, f"cuisine/{r['id']}")
    wait(page)
    text = page.locator("main").inner_text()
    check("Fiche : coût estimé et par portion", "3,39" in text and "1,70" in text, text[:300])
    page.screenshot(path=str(OUT / "0150-recette.png"), full_page=True)
    # Planifier ce soir pour 3 portions.
    page.locator('[data-action="plan-recipe"]').click()
    box = modal(page)
    box.locator('input[aria-label="Portions"]').fill("3")
    box.locator('[data-action="confirm-plan"]').click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    meals = stored(page, "meals")
    check("Planifier : repas créé aujourd'hui au soir, 3 portions", len(meals) == 1 and meals[0]["date"] == "2026-12-10" and meals[0]["slot"] == "dinner" and meals[0]["servings"] == 3, json.dumps(meals))
    # Repas libre demain midi, depuis la semaine.
    go(page, "cuisine")
    wait(page)
    day = page.locator('.k-day[data-day="2026-12-11"]')
    day.locator('[data-slot="lunch"] .k-meal-add').click()
    box = modal(page)
    box.locator('input[aria-label="Autre chose"]').fill("Resto U")
    box.locator('[data-action="save-free-meal"]').click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    check("Semaine : repas libre enregistré (demain midi)", page.locator('.k-day[data-day="2026-12-11"] .k-meal', has_text="Resto U").count() == 1)
    check("Semaine : la recette apparaît ce soir", page.locator('.k-day[data-day="2026-12-10"] [data-slot="dinner"] .k-meal', has_text="Pâtes à l'essai").count() == 1)
    page.screenshot(path=str(OUT / "0150-semaine.png"), full_page=True)
    return r


def from_meals(page):
    # Un oignon dans les placards : décoché dans la liste tirée des repas.
    go(page, "cuisine/placards")
    wait(page)
    page.locator('[data-action="add-pantry"]').click()
    box = modal(page)
    box.locator('input[aria-label="Produit"]').fill("Oignon")
    box.locator('input[aria-label="À consommer avant"]').fill("2026-12-11")
    box.get_by_role("button", name="Frigo", exact=True).click()
    button(box, "Enregistrer").click()
    expect(modal(page)).to_have_count(0)
    wait(page, 400)
    go(page, "cuisine/courses")
    wait(page)
    page.locator('[data-action="from-meals"]').click()
    box = modal(page)
    wait(page, 300)
    labels = box.locator(".k-pick li")
    texts = [labels.nth(i).inner_text() for i in range(labels.count())]
    checked = [labels.nth(i).locator("input").is_checked() for i in range(labels.count())]
    got = dict(zip([t.split("Pour :")[0].strip() for t in texts], checked))
    check("Depuis les repas : quantités pour 3 portions (300 g, 1,5 boîte)", "300 g spaghetti" in got and "1,5 boîte tomates pelées" in got, str(got))
    check("Depuis les repas : oignons des placards et sel décochés", got.get("3 oignons") is False and got.get("sel") is False, str(got))
    box.locator('[data-action="meals-to-list"]').click()
    expect(modal(page)).to_have_count(0)
    wait(page, 500)
    names = sorted(g["name"] for g in stored(page, "groceries"))
    check("Depuis les repas : produits ajoutés (pas les décochés)", names == ["lait", "lardons", "pain", "spaghetti", "tomates pelées"], str(names))


def finish(page):
    go(page, "cuisine/courses")
    wait(page)
    for name in ("lait", "spaghetti"):
        page.locator(f'.k-check[aria-label="Acheté : {name}"]').click()
        wait(page, 300)
    page.locator('[data-action="open-finish"]').click()
    box = modal(page)
    check("Courses terminées : montant proposé = prix estimés cochés (pain 2,10 + lait 2,70 + spaghetti 0,90)",
          box.locator('input[aria-label="Montant payé (€)"]').input_value() == "5,70", box.locator('input[aria-label="Montant payé (€)"]').input_value())
    box.locator('input[aria-label="Montant payé (€)"]').fill("6,20")
    box.locator(".check-line", has_text="placards").locator("input").check()
    box.locator('[data-action="finish-shopping"]').click()
    expect(modal(page)).to_have_count(0)
    wait(page, 600)
    left = sorted(g["name"] for g in stored(page, "groceries"))
    check("Courses terminées : seuls les produits non achetés restent", left == ["lardons", "tomates pelées"], str(left))
    money = stored(page, "money")
    check("Courses terminées : dépense dans le Budget (Alimentation, 6,20 €)", len(money) == 1 and money[0]["amount"] == 620 and money[0]["category"] == "food", json.dumps(money))
    pantry = sorted(p["name"] for p in stored(page, "pantry"))
    check("Courses terminées : produits rangés dans les placards", pantry == ["Oignon", "lait", "pain", "spaghetti"], str(pantry))
    page.locator(".toast button", has_text="Annuler").click()
    wait(page, 600)
    check("Annuler : liste, budget et placards rétablis", len(stored(page, "groceries")) == 5 and not stored(page, "money") and len(stored(page, "pantry")) == 1)


def pantry_ideas(page, r):
    go(page, "cuisine/placards")
    wait(page)
    urgent = page.locator(".card", has=page.get_by_role("heading", name="À consommer vite", exact=True))
    check("Placards : l'oignon (demain) est à consommer vite", urgent.locator('[data-pantry]', has_text="Oignon").count() == 1)
    for name in ("spaghetti", "lardons"):
        page.locator('[data-action="add-pantry"]').click()
        box = modal(page)
        box.locator('input[aria-label="Produit"]').fill(name)
        button(box, "Enregistrer").click()
        expect(modal(page)).to_have_count(0)
        wait(page, 300)
    idea = page.locator(f'[data-idea="{r["id"]}"]')
    text = idea.inner_text() if idea.count() else ""
    check("Anti-gaspillage : recette proposée (3/4 ingrédients, utilise l'oignon), il manque les tomates", "3/4" in text and "Oignon" in text and "tomates pelées" in text, text)
    page.screenshot(path=str(OUT / "0150-placards.png"), full_page=True)


def cooking(page, r):
    go(page, f"cuisine/{r['id']}")
    wait(page)
    page.locator('[data-action="cook"]').click()
    mode = page.locator(".mode.kitchen-mode")
    expect(mode).to_be_visible()
    check("Mode Cuisine : ouvert sur la recette (2 portions)", mode.locator("[data-servings]").get_attribute("data-servings") == "2")
    mode.locator('[data-action="more"]').click()
    check("Mode Cuisine : portions ajustées (300 g)", "300 g" in mode.inner_text())
    mode.locator(".k-ing").first.click()
    check("Mode Cuisine : ingrédient coché", mode.locator(".k-ing.k-got").count() == 1)
    page.mouse.click(5, 300)
    check("Mode Cuisine : un toucher sur le fond ne ferme pas", mode.count() == 1)
    mode.locator('[data-action="next-step"]').click()
    mode.locator('[data-action="next-step"]').click()
    check("Mode Cuisine : étape 2 sur 3", "Étape 2 sur 3" in mode.inner_text())
    mode.locator('[data-action="step-timer"]').click()
    expect(mode.locator(".k-timer")).to_contain_text("10:00")
    page.screenshot(path=str(OUT / "0150-mode-cuisine.png"))
    page.clock.fast_forward(5 * 60000)
    wait(page, 1200)
    shown = mode.locator(".k-timer strong").inner_text()
    check("Minuteur : décompte", shown in ("5:00", "4:59", "4:58"), shown)
    page.clock.fast_forward(5 * 60000 + 2000)
    wait(page, 1200)
    check("Minuteur : terminé", mode.locator(".k-timer.k-ring").count() == 1)
    mode.locator(".k-timer").click()
    mode.locator('[data-action="next-step"]').click()
    mode.locator('[data-action="cook-done"]').click()
    expect(page.locator(".mode")).to_have_count(0)
    check("Mode Cuisine : fermé par « Terminé »", True)


def widget(page):
    go(page, "accueil")
    wait(page, 600)
    w = page.locator('.widget[data-widget="kitchen"]')
    expect(w.locator(".w-shop")).to_be_visible()
    text = w.inner_text()
    check("Accueil : bloc Repas (ce soir, courses, à consommer vite)", "Pâtes à l'essai" in text and "Courses : 2 à acheter" in text and "Oignon" in text, text)
    w.locator('[data-action="w-cook"]').click()
    expect(page.locator(".mode.kitchen-mode")).to_be_visible()
    for _ in range(3):
        page.locator('[data-action="next-step"]').click()
    page.locator('[data-action="cook-done"]').click()
    wait(page, 500)
    check("Repas fait depuis l'accueil", one(page, "meals", slot="dinner")["cooked"] is True)
    page.screenshot(path=str(OUT / "0150-accueil.png"), full_page=True)


def portrait(browser, url):
    context, page = ag.new_page(browser, viewport=PORTRAIT)
    base.open_app(page, url)
    new_recipe(page, "Soupe d'essai", "2 carottes\n1 poireau", "Couper les légumes\nCuire 20 min")
    for route in ("cuisine", "cuisine/courses", "cuisine/recettes", "cuisine/placards"):
        go(page, route)
        wait(page, 300)
        width = page.evaluate("document.documentElement.scrollWidth")
        check(f"Portrait : {route} sans débordement horizontal", width <= 768, str(width))
    page.screenshot(path=str(OUT / "0150-portrait.png"), full_page=True)
    context.close()


def runaway(browser, url):
    """Garde-fou : lectures en boucle freinées et signalées (Réglages > Version)."""
    context, page = ag.new_page(browser, clock=False)
    base.open_app(page, url)
    page.evaluate(f"""async () => {{ const m = await import('./releases/{APP}/js/data/repo.js');
      for (let i = 0; i < 125; i++) await m.all('notes'); }}""")
    go(page, "reglages/version")
    note = page.locator("[data-runaway]")
    check("Garde-fou : rubrique lue en boucle signalée", note.count() == 1 and note.get_attribute("data-runaway") == "notes", note.inner_text() if note.count() else "")
    context.close()


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        context, page = ag.new_page(browser)
        base.open_app(page, url)
        recipe = None
        for flow in (groceries_alone, recipes_and_meals, from_meals, finish, pantry_ideas, cooking, widget):
            try:
                result = flow(page, recipe) if flow in (pantry_ideas, cooking) else flow(page)
                if flow is recipes_and_meals:
                    recipe = result
            except Exception as error:
                check(f"{flow.__name__} sans interruption", False, str(error)[:600])
        context.close()
        for flow in (portrait, runaway):
            try:
                flow(browser, url)
            except Exception as error:
                check(f"{flow.__name__} sans interruption", False, str(error)[:600])
        browser.close()
    server.shutdown()
    check("Aucune erreur dans la console", not base.console, str(base.console[:5]))
    print(f"\n{sum(base.results)} / {len(base.results)} contrôles réussis")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
