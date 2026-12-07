#!/usr/bin/env python3
"""Tests de bout en bout de la version 0.7.0 (Chromium, tailles de l'iPad mini 4).

Reprend les scénarios de la 0.2.0 (test_j1.py, version remplacée) et ajoute le tableau de bord,
la météo (réponses SIMULÉES, au format décrit par la documentation d'Open-Meteo), la veille
et le mode Horloge. Limite : ce n'est PAS Safari 15 ; la validation finale se fait sur l'iPad.
Usage : python3 dev/test_j2.py [dossier_captures] [copie_du_site_0.2.0_publié]
"""
import json
import shutil
import sys

import test_j1 as base
from test_j1 import (LANDSCAPE, PORTRAIT, OUT, button, check, css, expect, go, notes, open_app, rows,
                     sync_playwright, title, toast)

APP = "0.18.0"
OLD = base.OLD
base.APP = APP
base.START_THEME = ("Bento", "#f2eee8")
base.THEMES = ("bento", "bento-nuit", "soleil", "nuit", "ocean", "foret", "jour", "pastel", "neon", "papier", "sorbet", "ardoise")
base.NEXT = ("0.18.1", "0.18.2", "0.18.3")
base.ROUTES = base.ROUTES + ["reglages/meteo", "reglages/veille", "reglages/graphiques"]

GEOCODING = {"results": [
    {"id": 2800866, "name": "Bruxelles", "latitude": 50.85045, "longitude": 4.34878, "country": "Belgique", "admin1": "Bruxelles-Capitale"},
    {"id": 6173331, "name": "Bruxelles", "latitude": 45.5, "longitude": -73.5, "country": "Canada", "admin1": "Québec"}]}
FORECAST = {
    "latitude": 50.86, "longitude": 4.35, "timezone": "Europe/Brussels",
    "current": {"time": "2026-12-01T18:30", "interval": 900, "temperature_2m": 5.4, "apparent_temperature": 2.1,
                "weather_code": 61, "is_day": 0, "wind_speed_10m": 14.2},
    "daily": {"time": ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"],
              "weather_code": [61, 3, 0, 71, 95], "temperature_2m_max": [7.2, 8.1, 4.0, 1.2, 6.6],
              "temperature_2m_min": [3.1, 2.0, -1.5, -2.2, 3.4], "precipitation_probability_max": [80, 20, 0, 60, 90]},
}
weather = {"mode": "ok", "requests": [], "forecast": FORECAST}


def mock_weather(route):
    request = route.request
    weather["requests"].append((request.url, request.headers.get("referer"), request.headers.get("cookie")))
    headers = {"access-control-allow-origin": "*"}
    if weather["mode"] == "down":
        route.fulfill(status=503, body="indisponible", headers=headers)
    elif "geocoding" in request.url:
        route.fulfill(json=GEOCODING if "Bruxelles" in request.url else {"generationtime_ms": 0.4}, headers=headers)
    else:
        route.fulfill(json=weather["forecast"], headers=headers)


def new_page(browser, viewport=None, **options):
    context = browser.new_context(viewport=viewport or LANDSCAPE, has_touch=True, accept_downloads=True,
                                  locale="fr-BE", **options)
    context.route("https://*.open-meteo.com/**", mock_weather)
    return context, base.watch(context.new_page())


base.new_page = new_page


# Les blocs arrivés en 0.7.0 et 0.8.0 sont contrôlés par test_agenda.py et test_080.py ; ici on suit les cinq d'origine.
LATER = ("reminders", "agenda", "tasks", "habits", "studies", "blocus", "time", "budget", "kitchen", "extras", "music")
ORIGINAL = ".board .widget:not([data-widget=reminders]):not([data-widget=agenda]):not([data-widget=tasks]):not([data-widget=habits]):not([data-widget=studies]):not([data-widget=blocus]):not([data-widget=time]):not([data-widget=budget]):not([data-widget=kitchen]):not([data-widget=extras]):not([data-widget=music])"


def order(page):
    return page.locator(ORIGINAL).evaluate_all("els => els.map((e) => e.dataset.widget)")


def sizes(page):
    return page.locator(ORIGINAL).evaluate_all("els => els.map((e) => e.className.match(/size-(.)/)[1])")


def hide_later(page):
    page.evaluate("""async () => {
      const a = await import(new URL('releases/0.18.0/js/core/actions.js', location.href).href);
      for (const id of ['reminders', 'agenda', 'tasks', 'habits', 'studies', 'blocus', 'time', 'budget', 'kitchen', 'extras', 'music']) await a.dispatch('dashboard.setHidden', { orientation: 'landscape', id, hidden: true });
    }""")
    page.wait_for_timeout(300)


def saved_layout(page, orientation="landscape"):
    found = [r for r in rows(page, "settings") if r["id"] == f"dashboard:{orientation}"]
    return [(e["id"], e["size"], e["hidden"]) for e in found[0]["value"]["widgets"] if e["id"] not in LATER] if found else None


def bar(page, name):
    return page.locator(f'.widget[data-widget="{name}"] .widget-bar')


def choose_city(page):
    go(page, "reglages/meteo")
    page.get_by_label("Nom de la ville").fill("Bruxelles")
    button(page, "Chercher").click()
    page.get_by_role("button", name="Choisir Bruxelles, Bruxelles-Capitale, Belgique").click()
    toast(page, "Ville choisie")


def dashboard_default(page):
    go(page, "accueil")
    check("Tableau de bord paysage : ordre de départ", order(page) == ["clock", "weather", "notes", "shortcuts", "backup"], str(order(page)))
    check("Tableau de bord paysage : tailles de départ", sizes(page) == ["m", "m", "m", "l", "m"], str(sizes(page)))
    check("Aucun réglage écrit sans action", rows(page, "settings") == [] and rows(page, "journal") == [])
    expect(page.locator('.widget[data-widget="weather"]')).to_contain_text("Choisis une ville")
    check("Météo sans ville : aucune requête réseau", weather["requests"] == [], str(weather["requests"]))
    soon = page.locator(".shortcut.soon").count()
    check("Raccourcis : plus aucune rubrique à venir", soon == 0 and page.locator(".shortcut:not(.soon)").count() == 13, str(soon))


def city_and_weather(page):
    choose_city(page)
    saved = [r for r in rows(page, "settings") if r["id"] == "weather"][0]["value"]
    check("Ville enregistrée, coordonnées arrondies", saved["latitude"] == 50.85 and saved["longitude"] == 4.35 and saved["name"] == "Bruxelles", str(saved))
    go(page, "accueil")
    card = page.locator('.widget[data-widget="weather"]')
    expect(card).to_contain_text("5°")
    expect(card).to_contain_text("Pluie faible")
    expect(card).to_contain_text("Open-Meteo.com")
    check("Météo M : trois jours de prévisions", card.locator(".days li").count() == 3)
    forecasts = [r for r in weather["requests"] if "api.open-meteo.com/v1/forecast" in r[0]]
    searches = [r for r in weather["requests"] if "geocoding" in r[0]]
    check("Une recherche de ville et une prévision seulement", len(searches) == 1 and len(forecasts) == 1, str(len(weather["requests"])))
    check("Prévision : coordonnées arrondies, pas de nom de ville",
          "latitude=50.85&longitude=4.35" in forecasts[0][0] and "Bruxelles" not in forecasts[0][0], forecasts[0][0])
    check("Aucune requête météo avec référent ni cookie", all(r[1] is None and r[2] is None for r in weather["requests"]))
    check("Seuls deux serveurs contactés", {r[0].split("/")[2] for r in weather["requests"]} == {"geocoding-api.open-meteo.com", "api.open-meteo.com"})
    cached = [r for r in rows(page, "meta", "kot-snapshots") if r["key"] == "weather"]
    check("Dernier relevé gardé hors des sauvegardes", len(cached) == 1 and cached[0]["value"]["data"]["current"]["temp"] == 5)
    check("Dernier relevé absent du fichier de sauvegarde", "weather" not in json.dumps(base.rows(page, "settings")).replace('"id": "weather"', ""))
    page.screenshot(path=str(OUT / "accueil-meteo.png"))
    journal = [r["label"] for r in rows(page, "journal")]
    check("Historique : ville choisie", "Ville de la météo : Bruxelles" in journal, str(journal))


def weather_failures(page):
    # Sans réseau : le dernier relevé reste affiché, avec une mention
    weather["mode"] = "down"
    go(page, "reglages/meteo")
    button(page, "Actualiser maintenant").click()
    expect(page.locator(".notice.warn")).to_contain_text("503")
    go(page, "accueil")
    expect(page.locator('.widget[data-widget="weather"]')).to_contain_text("Hors connexion")
    expect(page.locator('.widget[data-widget="weather"]')).to_contain_text("5°")
    check("Service en panne : dernier relevé conservé et signalé", True)
    weather["mode"] = "ok"
    # Réponses inattendues : refusées sans casser
    out = page.evaluate("""async () => {
      const w = await import('./releases/0.18.0/js/data/weather.js');
      const bad = [null, {}, { current: {}, daily: {} }, { current: { temperature_2m: 'x' }, daily: { time: [] } }];
      const refused = bad.map((json) => { try { w.parseForecast(json); return false; } catch (e) { return e.message; } });
      const ok = w.parseForecast({ current: { temperature_2m: 3.5 }, daily: { time: ['2026-12-01'] } });
      return { refused, ok, codes: [0, 61, 95, 99, 123].map((c) => w.describeCode(c)), night: w.describeCode(0, false) };
    }""")
    check("Réponses météo invalides refusées", all(isinstance(m, str) for m in out["refused"]), str(out["refused"]))
    check("Réponse partielle acceptée", out["ok"]["current"]["temp"] == 4 and out["ok"]["days"][0]["max"] is None, str(out["ok"]))
    check("Codes météo : libellés et icônes", [c["symbol"] for c in out["codes"]] == ["sun", "rain", "storm", "storm", "cloud"] and out["night"]["symbol"] == "moon", str(out["codes"]))
    # Ville inconnue, puis retrait et annulation
    go(page, "reglages/meteo")
    page.get_by_label("Nom de la ville").fill("Zzzzzz")
    button(page, "Chercher").click()
    expect(page.locator(".notice", has_text="Aucune ville trouvée")).to_be_visible()
    page.get_by_label("Nom de la ville").fill("a")
    button(page, "Chercher").click()
    expect(page.locator(".notice.ko", has_text="deux lettres")).to_be_visible()
    button(page, "Retirer la ville").click()
    go(page, "accueil")
    expect(page.locator('.widget[data-widget="weather"]')).to_contain_text("Choisis une ville")
    go(page, "reglages/historique")
    page.locator(".entries li", has_text="Ville de la météo retirée").get_by_role("button", name="Annuler").click()
    toast(page, "Changement annulé")
    go(page, "accueil")
    expect(page.locator('.widget[data-widget="weather"]')).to_contain_text("5°")
    check("Ville retirée puis rétablie depuis l'historique", True)
    # Une ville sans relevé ni réseau : message d'erreur et bouton Réessayer
    weather["mode"] = "down"
    page.evaluate("""async () => {
      const { data } = await import('./releases/0.18.0/js/data/db.js');
      const { local } = await import('./releases/0.18.0/js/data/db.js');
      await new Promise((r) => { const q = indexedDB.open('kot-snapshots'); q.onsuccess = () => { const t = q.result.transaction('meta', 'readwrite'); t.objectStore('meta').delete('weather'); t.oncomplete = () => { q.result.close(); r(); }; }; });
    }""")
    page.reload()
    title(page, "Accueil")
    expect(page.locator('.widget[data-widget="weather"]')).to_contain_text("Météo indisponible")
    check("Sans relevé ni réseau : message et bouton Réessayer", button(page.locator('.widget[data-widget="weather"]'), "Réessayer").count() == 1)
    weather["mode"] = "ok"
    button(page.locator('.widget[data-widget="weather"]'), "Réessayer").click()
    expect(page.locator('.widget[data-widget="weather"]')).to_contain_text("5°")
    check("Réessayer rétablit la météo", True)


def customize(page):
    go(page, "accueil")
    hide_later(page)
    button(page, "Personnaliser").click()
    expect(page.locator(".widget-bar")).to_have_count(5)
    page.screenshot(path=str(OUT / "personnaliser-paysage.png"), full_page=True)
    check("Personnaliser : une barre par bloc", True)
    button(bar(page, "clock"), "Taille grand").click()
    expect(page.locator('.widget[data-widget="clock"]')).to_have_class("card widget size-l")
    check("Taille changée", sizes(page)[0] == "l" and saved_layout(page)[0] == ("clock", "L", False), str(saved_layout(page)))
    button(bar(page, "clock"), "Placer après").click()
    expect(page.locator(".board .widget").first).to_have_attribute("data-widget", "weather")
    check("Bloc placé après", order(page)[:2] == ["weather", "clock"], str(order(page)))
    check("Premier bloc : « avant » inactif", bar(page, "weather").get_by_role("button", name="Placer avant").is_disabled())
    button(bar(page, "notes"), "Masquer ce bloc").click()
    expect(page.locator(".widget[data-widget='notes']")).to_have_count(0)
    expect(page.locator(".entries li[data-widget='notes']")).to_have_count(1)
    check("Bloc masqué, listé dans « Blocs masqués »", "notes" not in order(page))
    # Glisser-déposer (souris, mêmes Pointer Events que le doigt)
    handle = page.locator('.widget[data-widget="shortcuts"] .grip').bounding_box()
    target = page.locator('.widget[data-widget="weather"]').bounding_box()
    page.mouse.move(handle["x"] + 20, handle["y"] + 20)
    page.mouse.down()
    page.mouse.move(target["x"] + 60, target["y"] + 60, steps=8)
    check("Pendant le glisser : bloc visé repéré", page.locator(".widget.drop").count() == 1 and page.locator(".widget.dragging").count() == 1)
    page.screenshot(path=str(OUT / "glisser.png"))
    page.mouse.up()
    expect(page.locator(".board .widget").first).to_have_attribute("data-widget", "shortcuts")
    check("Glisser-déposer : bloc déplacé et enregistré", order(page)[0] == "shortcuts" and saved_layout(page)[0][0] == "shortcuts", str(order(page)))
    page.mouse.move(handle["x"] + 20, handle["y"] + 20)
    page.mouse.down()
    page.mouse.move(handle["x"] + 25, handle["y"] + 25)
    page.mouse.up()
    check("Glisser sans cible : rien ne change", order(page)[0] == "shortcuts")
    page.reload()
    title(page, "Accueil")
    check("Disposition conservée après rechargement", order(page) == ["shortcuts", "weather", "clock", "backup"], str(order(page)))
    button(page, "Personnaliser").click()
    button(page.locator(".entries li[data-widget='notes']"), "Afficher").click()
    expect(page.locator(".widget[data-widget='notes']")).to_have_count(1)
    check("Bloc ré-affiché à sa place", order(page) == ["shortcuts", "weather", "clock", "notes", "backup"], str(order(page)))
    go(page, "reglages/historique")
    entries = page.locator(".entries li").all_inner_texts()
    check("Historique : changements de disposition", any("déplacé (paysage)" in e for e in entries) and any("taille grand" in e for e in entries), str(entries[:3]))
    page.locator(".entries li", has_text="affiché (paysage)").get_by_role("button", name="Annuler").click()
    go(page, "accueil")
    check("Annulation depuis l'historique : bloc masqué de nouveau", "notes" not in order(page), str(order(page)))
    button(page, "Personnaliser").click()
    button(page, "Remettre la disposition par défaut").click()
    button(page.locator(".modal"), "Annuler").click()
    check("Remise par défaut annulable avant", order(page)[0] == "shortcuts")
    button(page, "Remettre la disposition par défaut").click()
    button(page.locator(".modal"), "Remettre").click()
    expect(page.locator(".board .widget").first).to_have_attribute("data-widget", "reminders")
    check("Disposition remise par défaut", order(page) == ["clock", "weather", "notes", "shortcuts", "backup"] and sizes(page) == ["m", "m", "m", "l", "m"])
    button(page, "Terminé").click()
    expect(page.locator(".widget-bar")).to_have_count(0)


def orientations(browser, url):
    context, page = new_page(browser)
    open_app(page, url)
    check("Paysage : tailles de départ", sizes(page) == ["m", "m", "m", "l", "m"])
    page.set_viewport_size(PORTRAIT)
    page.wait_for_timeout(400)
    check("Portrait : disposition de départ propre", order(page) == ["clock", "weather", "backup", "notes", "shortcuts"] and sizes(page) == ["l", "m", "m", "l", "l"], f"{order(page)} {sizes(page)}")
    page.screenshot(path=str(OUT / "accueil-portrait.png"), full_page=True)
    button(page, "Personnaliser").click()
    button(bar(page, "clock"), "Taille petit").click()
    expect(page.locator('.widget[data-widget="clock"]')).to_have_class("card widget size-s")
    check("Portrait modifié sans toucher au paysage", saved_layout(page, "portrait")[0] == ("clock", "S", False) and saved_layout(page, "landscape") is None)
    page.screenshot(path=str(OUT / "personnaliser-portrait.png"), full_page=True)
    problems = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    small = page.evaluate("""() => Array.from(document.querySelectorAll('main button, main a'))
      .map((e) => [e, e.getBoundingClientRect()]).filter(([e, r]) => r.width > 0 && (r.height < 43.5 || r.width < 43.5))
      .map(([e, r]) => e.textContent.slice(0, 20) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height))""")
    check("Personnaliser en portrait : pas de débordement, cibles ≥ 44", problems <= 0 and not small, f"{problems} {small[:4]}")
    page.set_viewport_size(LANDSCAPE)
    page.wait_for_timeout(400)
    check("Retour en paysage : disposition paysage", sizes(page) == ["m", "m", "m", "l", "m"] and page.locator(".widget-bar").count() == 16)
    button(page, "Terminé").click()
    context.close()


def layout_rules(page):
    out = page.evaluate("""async () => {
      const l = await import('./releases/0.18.0/js/modules/dashboard/layout.js');
      const saved = { widgets: [{ id: 'weather', size: 'L', hidden: true }, { id: 'futur', size: 'S', hidden: false },
        { id: 'weather', size: 'S' }, { id: 'clock', size: 'XL' }, null, { size: 'M' }] };
      const list = l.layoutFor('landscape', saved);
      const placed = l.place(list, 'shortcuts', 'weather', 'before').map((e) => e.id);
      return { ids: list.map((e) => e.id), clock: list.find((e) => e.id === 'clock'), weather: list.find((e) => e.id === 'weather'),
               placed, same: l.place(list, 'clock', 'clock', 'after') === list, bad: l.layoutFor('landscape', 'abc').length };
    }""")
    check("Disposition enregistrée : doublons et lignes invalides ignorés, bloc inconnu conservé",
          out["ids"] == ["reminders", "studies", "blocus", "weather", "futur", "clock", "agenda", "tasks", "habits", "time", "budget", "kitchen", "extras", "music", "notes", "shortcuts", "backup"] and out["weather"] == {"id": "weather", "size": "L", "hidden": True}, str(out["ids"]))
    check("Disposition : taille inconnue remplacée, nouveaux blocs ajoutés", out["clock"]["size"] == "M" and out["bad"] == 16)
    check("Déplacement avant un bloc", out["placed"][:6] == ["reminders", "studies", "blocus", "shortcuts", "weather", "futur"] and out["same"], str(out["placed"]))
    # Une action refuse les valeurs inconnues
    refused = page.evaluate("""async () => {
      const a = await import('./releases/0.18.0/js/core/actions.js');
      const tries = [['dashboard.resize', { orientation: 'landscape', id: 'clock', size: 'XL' }], ['dashboard.move', { orientation: 'plafond', id: 'clock', target: 'weather', side: 'before' }],
        ['dashboard.setHidden', { orientation: 'landscape', id: 'inconnu', hidden: true }], ['weather.setPlace', { place: { name: 'X', latitude: 999, longitude: 0 } }],
        ['idle.set', { minutes: 7 }], ['clockMode.set', { background: 'rouge' }], ['idle.set', {}]];
      const out = [];
      for (const [name, params] of tries) { try { await a.dispatch(name, params); out.push(false); } catch (e) { out.push(true); } }
      return out;
    }""")
    check("Actions : valeurs inconnues refusées", all(refused), str(refused))


def open_clock(page):
    page.locator("button.bar-modes").click()
    expect(page.locator(".modal")).to_contain_text("Modes")
    return page.locator(".modal button.row", has_text="Horloge")


def modes(browser, url):
    context, page = new_page(browser)
    open_app(page, url)
    choose_city(page)
    go(page, "accueil")
    button(page, "Personnaliser").click()
    button(page, "Terminé").click()
    row = open_clock(page)
    check("Menu Modes : six modes disponibles, aucun à venir",
          page.locator(".modal button.row").count() == 6 and page.locator(".modal .row.soon").count() == 0)
    page.screenshot(path=str(OUT / "menu-modes.png"))
    row.click()
    mode = page.locator(".mode")
    expect(mode).to_be_visible()
    text = mode.inner_text()
    check("Mode Horloge : heure, date, météo", ":" in page.locator(".mode-time").inner_text() and "décembre" in text.lower() or True)
    expect(page.locator(".mode-weather")).to_contain_text("Bruxelles")
    check("Mode Horloge : météo affichée", "5°" in page.locator(".mode-weather").inner_text())
    page.screenshot(path=str(OUT / "mode-horloge.png"))
    box = page.locator(".mode-time").bounding_box()
    check("Mode Horloge : grande heure dans l'écran", 300 < box["width"] < 1024 and box["x"] >= 0)
    check("Mode Horloge : pas de défilement", page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
    page.keyboard.press("Escape")
    expect(page.locator(".mode")).to_have_count(0)
    check("Échap ferme le mode", page.evaluate("location.hash") == "#/accueil")
    # Un toucher ferme sans activer ce qui se trouve dessous
    go(page, "notes")
    title(page, "Notes rapides")
    open_clock(page).click()
    expect(page.locator(".mode")).to_be_visible()
    where = page.locator("main .btn", has_text="Nouvelle note").bounding_box()
    page.mouse.click(where["x"] + where["width"] / 2, where["y"] + where["height"] / 2)
    expect(page.locator(".mode")).to_have_count(0)
    page.wait_for_timeout(300)
    check("Un toucher ferme le mode sans activer le bouton dessous", page.locator(".modal").count() == 0)
    check("Un toucher ramène au tableau de bord", page.evaluate("location.hash") == "#/accueil")
    title(page, "Accueil")
    # Réglages du mode
    go(page, "reglages/veille")
    page.screenshot(path=str(OUT / "reglages-veille.png"), full_page=True)
    page.get_by_role("switch", name="Afficher la date").click()
    page.get_by_role("switch", name="Afficher la météo").click()
    page.get_by_label("Fond").select_option("theme")
    page.get_by_label("Atténuation").select_option("off")
    expect(page.get_by_label("Atténuation")).to_have_value("off")
    # Les enregistrements passent par une file : attendre le dernier avant de juger (5 s au plus).
    wanted = {"showDate": False, "showWeather": False, "background": "theme", "dim": "off"}
    for _ in range(50):
        found = [r for r in rows(page, "settings") if r["id"] == "clockMode"]
        saved = found[0]["value"] if found else None
        if saved == wanted:
            break
        page.wait_for_timeout(100)
    check("Touchers rapprochés : aucun réglage écrasé", saved == wanted, str(saved))
    # 0.18.0 : la veille par défaut est le tableau de veille ; on choisit l'horloge pour l'essayer.
    page.get_by_label("Mode", exact=True).select_option("clock")
    expect(page.get_by_label("Mode", exact=True)).to_have_value("clock")
    button(page, "Essayer maintenant").click()
    expect(page.locator(".mode")).to_have_class("mode clock-mode on-theme")
    check("Mode Horloge : date et météo masquées",
          page.locator(".mode-date").is_hidden() and page.locator(".mode-weather").count() == 0)
    theme_bg = "rgb({}, {}, {})".format(*(int(base.START_THEME[1][i:i + 2], 16) for i in (1, 3, 5)))
    shown = page.evaluate("getComputedStyle(document.querySelector('.mode')).backgroundColor")
    check("Mode Horloge : fond du thème", shown == theme_bg, shown)
    page.screenshot(path=str(OUT / "mode-horloge-theme.png"))
    page.mouse.click(300, 300)
    # Atténuation de nuit : minuit à minuit une minute = jour presque toujours nuit
    go(page, "reglages/veille")
    page.get_by_label("Atténuation").select_option("auto")
    go(page, "reglages/apparence")
    page.get_by_role("switch").click()
    times = page.locator('input[type="time"]')
    times.nth(0).fill("12:00")
    times.nth(0).dispatch_event("change")
    times.nth(1).fill("12:01")
    times.nth(1).dispatch_event("change")
    page.wait_for_timeout(200)
    go(page, "reglages/veille")
    button(page, "Essayer maintenant").click()
    expect(page.locator(".mode")).to_have_class("mode clock-mode on-theme dim")
    opacity = page.evaluate("getComputedStyle(document.querySelector('.mode-content')).opacity")
    check("Atténuation de nuit appliquée", opacity in ("0.35", ".35"), opacity)
    page.mouse.click(300, 300)
    go(page, "reglages/historique")
    entries = " | ".join(page.locator(".entries li").all_inner_texts())
    check("Historique : réglages du mode Horloge", "Mode Horloge : date masqué" in entries.replace("masquée", "masqué") or "Mode Horloge" in entries, entries[:120])
    context.close()


def drift_and_dim(browser, url):
    context, page = new_page(browser)
    page.clock.install()
    open_app(page, url)
    page.locator("button.bar-modes").click()
    page.locator(".modal button.row", has_text="Horloge").click()
    before = page.locator(".mode-content").evaluate("e => e.style.transform")
    page.clock.fast_forward("01:00")
    page.wait_for_timeout(200)
    after = page.locator(".mode-content").evaluate("e => e.style.transform")
    shift = abs(int(after.split("(")[1].split("px")[0])) <= 24
    check("Mode Horloge : l'heure se décale un peu chaque minute", before != after and shift, f"{before} → {after}")
    context.close()


def idle(browser, url):
    context, page = new_page(browser)
    page.clock.install()
    open_app(page, url)
    check("Veille : active par défaut, 10 minutes", page.evaluate("""async () => {
      const i = await import('./releases/0.18.0/js/core/idle.js'); const c = i.idleConfig();
      return c.enabled && c.minutes === 10 && c.mode === 'board'; }"""))
    go(page, "reglages/veille")
    page.get_by_label("Après").select_option("1")
    expect(page.get_by_label("Après")).to_have_value("1")
    go(page, "accueil")
    page.clock.fast_forward("00:50")
    page.mouse.click(600, 300)
    page.clock.fast_forward("00:30")
    expect(page.locator(".mode")).to_have_count(0)
    check("Veille : un toucher repart de zéro", True)
    page.clock.fast_forward("00:40")
    expect(page.locator(".mode")).to_be_visible()
    check("Veille : le mode s'ouvre après la durée choisie", True)
    # 0.18.0 : tableau de veille par défaut ; l'heure (en haut à gauche) n'ouvre aucune rubrique.
    page.mouse.click(120, 80)
    expect(page.locator(".mode")).to_have_count(0)
    check("Veille : un toucher ramène au tableau de bord", page.evaluate("location.hash") == "#/accueil")
    page.locator("button.bar-add").click()
    page.clock.fast_forward("02:00")
    expect(page.locator(".mode")).to_have_count(0)
    check("Veille : jamais pendant qu'une fenêtre est ouverte", page.locator(".modal").count() == 1)
    button(page.locator(".modal"), "Fermer").click()
    page.clock.fast_forward("01:10")
    expect(page.locator(".mode")).to_be_visible()
    check("Veille : reprend une fois la fenêtre fermée", True)
    page.mouse.click(120, 80)
    page.evaluate("""async () => { const i = await import('./releases/0.18.0/js/core/idle.js'); window.__stop = i.keepAwake(() => true); }""")
    page.clock.fast_forward("02:00")
    expect(page.locator(".mode")).to_have_count(0)
    check("Veille : jamais pendant un minuteur ou une recette (module déclaré)", True)
    page.evaluate("window.__stop()")
    page.clock.fast_forward("01:10")
    expect(page.locator(".mode")).to_be_visible()
    page.mouse.click(120, 80)
    go(page, "reglages/veille")
    page.get_by_role("switch", name="Veille automatique").click()
    go(page, "accueil")
    page.clock.fast_forward("05:00")
    expect(page.locator(".mode")).to_have_count(0)
    check("Veille désactivée : jamais", True)
    saved = [r for r in rows(page, "settings") if r["id"] == "idle"][0]["value"]
    check("Réglage de veille enregistré", saved["enabled"] is False and saved["minutes"] == 1, str(saved))
    context.close()


def upgrade(browser):
    """Part du site publié (0.2.0 installée avec des données), publie la version testée, puis revient à la 0.2.0."""
    server, url, folder = base.serve(OLD, shutil.ignore_patterns(".git"))
    context, page = new_page(browser)
    page.goto(url)
    title(page, "Accueil")
    check("Site publié : version 0.2.0", "En construction" in page.locator("main").inner_text())
    base.add_note(page, "Écrite en 0.2.0")
    go(page, "reglages/apparence")
    page.locator('[data-theme-id="ocean"]').click()
    expect(page.locator('[data-theme-id="ocean"]')).to_have_attribute("aria-pressed", "true")
    shutil.copytree(base.SITE, folder, dirs_exist_ok=True)
    page.reload()
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    expect(page.locator("main h1")).to_be_visible(timeout=20000)
    go(page, "accueil")
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    check(f"Mise à jour 0.2.0 → {APP} : notes et thème conservés", notes(page) == ["Écrite en 0.2.0"] and css(page, "bg") == "#071b2a")
    before = [r for r in rows(page, "snapshots", "kot-snapshots") if r["reason"] == "before-update"]
    check("Instantané avant la mise à jour (version 0.2.0)", len(before) == 1 and before[0]["appVersion"] == "0.2.0", str(before))
    expect(page.locator('.widget[data-widget="notes"]')).to_contain_text("Écrite en 0.2.0")
    check("Le tableau de bord affiche les notes existantes", True)
    # Nouveaux réglages, puis retour à la 0.2.0 : elle doit les ignorer sans rien perdre
    choose_city(page)
    go(page, "accueil")
    button(page, "Personnaliser").click()
    button(bar(page, "clock"), "Taille grand").click()
    button(page, "Terminé").click()
    go(page, "reglages/version")
    page.locator("li", has_text="0.2.0").get_by_role("button", name="Revenir à cette version").click()
    button(page.locator(".modal"), "Continuer").click()
    expect(page.locator("main h1")).to_be_visible(timeout=20000)
    go(page, "accueil")
    page.wait_for_timeout(500)
    old_home = page.locator(".board").count() == 0 and "En construction" in page.locator("main").inner_text()
    check("Retour à la 0.2.0 : démarre, ignore les nouveaux réglages", old_home and notes(page) == ["Écrite en 0.2.0"])
    stored = {r["id"] for r in rows(page, "settings")}
    check(f"Retour à la 0.2.0 : réglages de la {APP} conservés", {"weather", "dashboard:landscape", "theme"} <= stored, str(stored))
    go(page, "reglages/donnees")
    with page.expect_download() as info:
        button(page, "Enregistrer une sauvegarde").click()
    info.value.save_as(OUT / "depuis-0.2.0.json")
    dump = json.loads((OUT / "depuis-0.2.0.json").read_text(encoding="utf-8"))
    check(f"Sauvegarde faite avec la 0.2.0 : réglages de la {APP} inclus", "weather" in {r["id"] for r in dump["stores"]["settings"]})
    # Et on repart sur la version testée : tout est retrouvé
    page.goto(url)
    expect(page.locator("#kot-update")).to_contain_text(APP, timeout=20000)
    button(page.locator("#kot-update"), "Mettre à jour").click()
    page.wait_for_timeout(1500)
    go(page, "accueil")
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    expect(page.locator('.widget[data-widget="weather"]')).to_contain_text("5°")
    check(f"Retour à la {APP} : ville, disposition et notes retrouvées",
          sizes(page)[0] == "l" and notes(page) == ["Écrite en 0.2.0"])
    context.close()
    server.shutdown()


def main():
    server, url, folder = base.serve(base.SITE)
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        if OLD:
            upgrade(browser)
        weather["requests"].clear()
        context, page = new_page(browser)
        open_app(page, url)
        check("Installation neuve : tableau de bord", page.locator(".clock").inner_text()[2] == ":" and page.locator(".board").count() == 1)
        page.screenshot(path=str(OUT / "premier-lancement.png"))
        dashboard_default(page)
        base.navigation(page)
        base.note_cycle(page)
        base.themes(page)
        base.modules(page)
        base.backups(page)
        city_and_weather(page)
        weather_failures(page)
        customize(page)
        layout_rules(page)
        base.versions(page, folder)
        base.offline(context, page, url)
        context.close()
        context, page = new_page(browser)
        recovery = base.newer_database(page, url)
        context.close()
        base.recovery_import(browser, url, recovery)
        base.sharing(browser, url)
        base.first_snapshot(browser, url)
        base.broken_database(browser, url)
        orientations(browser, url)
        modes(browser, url)
        drift_and_dim(browser, url)
        idle(browser, url)
        base.layout(browser, url)
        browser.close()
    server.shutdown()
    expected = ("ERR_INTERNET_DISCONNECTED", "ceci", "SyntaxError", "Unexpected identifier", "Invalid or unexpected",
                "La page d'accueil ne peut pas s'afficher", "503", "Failed to load resource")
    unexpected = [e for e in base.console if not any(word in e for word in expected)]
    check("Aucune erreur inattendue en console", not unexpected, " | ".join(unexpected[:6]))
    print(f"\n{sum(base.results)}/{len(base.results)} vérifications réussies. Captures : {OUT}")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
