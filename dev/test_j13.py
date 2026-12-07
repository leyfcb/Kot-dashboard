#!/usr/bin/env python3
"""J13 (07/12/2026) : vérification complète de la version publiée, sans rien ajouter.

Chromium, pas Safari 15 (voir aussi dev/compat.mjs et la liste d'essai sur l'iPad dans INSTALL.md).
Usage : python3 dev/test_j13.py <dossier_captures> <copie du site en 0.16.0>
  (copie : mkdir ../a0160 && git archive c3ab686 | tar -x -C ../a0160)
1. Tour complet : données dans toutes les rubriques, chaque page en paysage et en portrait : aucune erreur,
   aucun débordement horizontal, boutons assez grands pour le doigt, captures pour relecture.
2. Fenêtres d'édition de chaque page ouvertes puis fermées ; menus « + » et Modes ; les six modes.
3. Données : mise à jour 0.16.0 → version actuelle avec des données partout, réouverture, sauvegarde puis
   restauration sur un appareil vide, fusion sans doublon, hors connexion, retour à la 0.16.0.
Toutes les données sont inventées.
"""
import datetime
import json
import os
import re
import shutil
import sys
from pathlib import Path

import test_j1 as base
import test_agenda as ag
import test_0142 as t142
from test_j1 import OUT, button, check, expect, go, title, notes, rows

APP = "0.18.1"
OLD = Path(sys.argv[2]) if len(sys.argv) > 2 else None
LANDSCAPE = {"width": 1024, "height": 748}
PORTRAIT = {"width": 768, "height": 1004}
TARGET = 44   # cible tactile recommandée (points)
TOO_SMALL = 32  # en dessous : difficile à toucher sur 7,9 pouces

PROBE = """(scope) => {
  const W = innerWidth;
  const root = (scope && document.querySelector(scope)) || document;
  const label = (e) => {
    const cls = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '';
    const text = (e.getAttribute('aria-label') || e.getAttribute('data-action') || e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 30);
    return `${e.tagName.toLowerCase()}${cls} « ${text} »`;
  };
  const shown = (e) => {
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let p = e; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false;
    }
    return true;
  };
  const clippedBy = (e) => {
    for (let p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      if (getComputedStyle(p).overflowX !== 'visible') return p;
    }
    return null;
  };
  const all = [...document.querySelectorAll('body *')];
  const wide = all.filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && (r.right > W + 1 || r.left < -1) && !clippedBy(e) && getComputedStyle(e).position !== 'fixed' && shown(e);
  }).slice(0, 6).map(label);
  const targets = [...root.querySelectorAll('button, a[href], select, input:not([type=hidden]):not([type=file]), textarea, [role=button], [role=switch], [role=tab]')]
    .filter(shown)
    .filter((e) => !(e.tagName === 'A' && e.closest('p, small, li > span')))
    .map((e) => {
      const host = (e.tagName === 'INPUT' && e.closest('label')) || e;  // le libellé entier se touche
      const r = host.getBoundingClientRect();
      return { name: label(e), w: Math.round(r.width), h: Math.round(r.height) };
    })
    .filter((t) => Math.min(t.w, t.h) < """ + str(TARGET) + """);
  const cut = [...root.querySelectorAll('*')].filter((e) => {
    if (e.closest('.sr-only') || !shown(e) || !e.childNodes.length || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return false;
    const s = getComputedStyle(e);
    return s.overflowX !== 'visible' && s.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0;
  }).slice(0, 6).map(label);
  // Boutons empilés en colonne alors qu'ils devraient être côte à côte (J13 : Réglages > Rubriques, Écran de veille).
  const active = (c) => c.matches('button, a, select, input, [role=switch]') || c.querySelector('button, a, select, input, [role=switch]');
  const stacked = [...root.querySelectorAll('.actions, .entries li > div')].filter((e) => shown(e) && getComputedStyle(e).flexDirection === 'column'
    && [...e.children].filter((c) => shown(c) && active(c)).length > 1).slice(0, 3).map(label);
  return { overflow: document.scrollingElement.scrollWidth - W, wide, targets, cut, stacked };
}"""


def new_page(browser, viewport=None, workers=False):
    """Comme test_agenda.new_page (10/12/2026 10 h à Bruxelles), avec ou sans Service Worker."""
    options = {"timezone_id": "Europe/Brussels"}
    if not workers:
        options["service_workers"] = "block"
    context, page = base.new_page(browser, viewport, **options)
    context.route("**/*open-meteo.com/**", lambda r: r.abort())
    page.clock.install(time=datetime.datetime(2026, 12, 10, 9, 0, tzinfo=datetime.timezone.utc))
    failed = []
    page.on("response", lambda r: failed.append(f"{r.status} {r.url}") if r.status >= 400 and "localhost" in r.url else None)
    page.on("requestfailed", lambda r: failed.append(f"échec {r.url}") if "localhost" in r.url else None)
    page.failed = failed
    return context, page


def errors_since(start):
    return base.console[start:]


def routes_for(s, b, recipe):
    return ["accueil", "rubriques", "etudes", f"etudes/{s['id']}", "blocus", f"blocus/{b['id']}", "agenda", "agenda/placer",
            "taches", "habitudes", "temps", "budget", "cuisine", "cuisine/courses", "cuisine/recettes", f"cuisine/{recipe}",
            "cuisine/placards", "notes", "extras", "extras/rendez-vous", "extras/plantes", "extras/sport", "musique", "ambiance",
            "reglages", "reglages/apparence", "reglages/graphiques", "reglages/donnees", "reglages/instantanes",
            "reglages/rubriques", "reglages/historique", "reglages/meteo", "reglages/veille", "reglages/version",
            "reglages/confidentialite"]


def shot_name(orient, route):
    return f"j13-{orient}-{re.sub(r'[^a-z0-9]+', '-', route)[:40].strip('-') or 'accueil'}.png"


def tour(page, routes, orient, report, shots=True):
    for route in routes:
        start = len(base.console)
        go(page, route)
        page.wait_for_timeout(700)
        heading = page.locator("main h1")
        probe = page.evaluate(PROBE, None)
        issues = []
        if heading.count() != 1:
            issues.append("pas de titre de page")
        if probe["overflow"] > 1:
            issues.append(f"page plus large que l'écran de {probe['overflow']} px : {probe['wide']}")
        small = [t for t in probe["targets"] if min(t["w"], t["h"]) < TOO_SMALL]
        if small:
            issues.append(f"{len(small)} cible(s) < {TOO_SMALL} px : {[(t['name'], t['w'], t['h']) for t in small[:4]]}")
        if probe["stacked"]:
            issues.append(f"boutons empilés : {probe['stacked']}")
        if probe["cut"]:
            issues.append(f"texte coupé sans « … » : {probe['cut'][:3]}")
        errors = errors_since(start)
        if errors:
            issues.append(f"erreurs : {errors[:3]}")
        report.append((orient, route, issues, probe["targets"]))
        if shots:
            page.screenshot(path=str(OUT / shot_name(orient, route)))


DANGER = re.compile(r"(delete|remove|trash|clear|reset|discard|done|finish|close|cancel|stop|water|toggle|quit|restore|revert|undo|"
                    r"import|export|save|apply|use|copy|measure|check|start|skip|pause|resume|^w-|try|next|prev|music-mode|^cook$|"
                    r"sound|volume|spotify|install|update|rollback|reload|download|share|photo-add|snapshot|back|forget|confirm|"
                    r"idle|ambient-idle|done|sync|lock|unlock)")


def overlays(page):
    return page.evaluate("""() => ['.modal', '.gp', '.vb-edit', '.mode'].filter((s) => document.querySelector(s))""")


def shut(page):
    """Ferme ce qui est ouvert : Échap, puis Annuler / Fermer / Quitter, puis closeModal."""
    for _ in range(4):
        open_ = overlays(page)
        if not open_:
            return True
        page.keyboard.press("Escape")
        page.wait_for_timeout(250)
        if not overlays(page):
            return True
        for sel in ['[data-action="vb-cancel"]', '[data-action="kitchen-quit"]', '[data-action="glyph-close"]']:
            if page.locator(sel).count():
                page.locator(sel).first.click()
                page.wait_for_timeout(250)
        for name in ("Annuler", "Fermer", "Quitter", "Plus tard"):
            found = page.get_by_role("button", name=name, exact=True)
            if overlays(page) and found.count():
                found.last.click()
                page.wait_for_timeout(250)
        if overlays(page):
            page.evaluate("async () => { const m = await import('./releases/" + APP + "/js/ui/modal.js'); m.closeModal(); }")
            page.wait_for_timeout(250)
    return not overlays(page)


FITS = """() => {
  const box = document.querySelector('.modal .modal-box, .gp, .vb-edit, .mode');
  if (!box) return null;
  const r = box.getBoundingClientRect();
  const inner = [...box.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > innerWidth + 1 || q.left < -1); });
  let clipped = false;
  for (let p = box.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflowX === 'hidden') clipped = true;
  return { left: Math.round(r.left), right: Math.round(r.right), outside: inner.slice(0, 3).map((e) => e.tagName + '.' + (e.className || '') + ' ' + (e.textContent || '').trim().slice(0, 20)) };
}"""


def editors(page, routes, report):
    """Chaque bouton d'une page qui ouvre une fenêtre : elle s'ouvre, tient dans l'écran, se ferme sans erreur."""
    opened = 0
    for route in routes:
        go(page, route)
        page.wait_for_timeout(600)
        if overlays(page):  # page qui ouvre elle-même une fenêtre (agenda/placer) : déjà vue au tour
            shut(page)
            continue
        actions = page.evaluate("""() => [...new Set([...document.querySelectorAll('main [data-action]')]
          .filter((e) => e.getBoundingClientRect().width > 0 && !e.disabled).map((e) => e.getAttribute('data-action')))]""")
        for action in actions:
            if DANGER.search(action):
                continue
            go(page, route)
            page.wait_for_timeout(350)
            target = page.locator(f'main [data-action="{action}"]').first
            if not target.count() or not target.is_visible():
                continue
            start = len(base.console)
            try:
                target.click(timeout=3000)
            except Exception as error:
                report.append((route, action, [f"clic impossible : {str(error)[:120]}"]))
                continue
            page.wait_for_timeout(500)
            issues = []
            if overlays(page):
                opened += 1
                fit = page.evaluate(FITS)
                if fit and (fit["left"] < -1 or fit["right"] > page.viewport_size["width"] + 1 or fit["outside"]):
                    issues.append(f"fenêtre plus large que l'écran : {fit}")
                probe = page.evaluate(PROBE, ".modal .modal-box, .gp, .vb-edit")
                small = [t for t in probe["targets"] if min(t["w"], t["h"]) < TOO_SMALL]
                if small:
                    issues.append(f"cibles < {TOO_SMALL} px : {[(t['name'], t['w'], t['h']) for t in small[:3]]}")
                if opened <= 60:
                    page.screenshot(path=str(OUT / f"j13-fenetre-{re.sub(r'[^a-z0-9]+', '-', route)[:20]}-{action}.png"))
                if not shut(page):
                    issues.append("ne se ferme pas")
            errors = errors_since(start)
            if errors:
                issues.append(f"erreurs : {errors[:3]}")
            report.append((route, action, issues))
    return opened


def menus_and_modes(page):
    start = len(base.console)
    go(page, "accueil")
    page.wait_for_timeout(400)
    page.locator("button.bar-add").click()
    page.wait_for_timeout(300)
    check("Menu « + » : s'ouvre et se ferme", bool(overlays(page)) and shut(page))
    page.locator("button.bar-modes, [data-action='modes']").first.click()
    page.wait_for_timeout(300)
    modes = page.locator(".modal button.row").count()
    check("Menu Modes : six modes", modes == 6, str(modes))
    shut(page)
    for mode in ("board", "clock", "study", "kitchen", "ambient", "music"):
        go(page, "accueil")
        page.wait_for_timeout(300)
        page.evaluate("async (id) => { const m = await import('./releases/" + APP + "/js/core/modes.js'); await m.openMode(id); }", mode)
        page.wait_for_timeout(1200)
        shown = page.locator(".mode").count() == 1
        page.screenshot(path=str(OUT / f"j13-mode-{mode}.png"))
        closed = shut(page) if mode == "kitchen" else (page.mouse.click(5, 5) or page.wait_for_timeout(400) or shut(page))
        check(f"Mode {mode} : s'ouvre et se ferme", shown and closed)
    errors = errors_since(start)
    check("Menus et modes : aucune erreur", not errors, str(errors[:3]))


def tour_all(browser, url):
    context, page = new_page(browser, LANDSCAPE)
    base.open_app(page, url)
    s, b = t142.seed(page)
    recipe = [r for r in rows(page, "recipes") if not r.get("deletedAt")][0]["id"]
    routes = routes_for(s, b, recipe)
    # Tour 1 : thème de départ (Bento), sans l'ambiance programmée du jeu de données.
    page.evaluate("async () => { const a = await import('./releases/" + APP + "/js/core/actions.js'); await a.dispatch('themes.setSchedule', { rules: [] }); }")
    report = []
    tour(page, routes, "paysage", report)
    page.set_viewport_size(PORTRAIT)
    tour(page, routes, "portrait", report)
    # Tour 2 : thème personnel avec photo de fond (ambiance programmée « automne »), paysage.
    page.set_viewport_size(LANDSCAPE)
    page.evaluate("async () => { const a = await import('./releases/" + APP + "/js/core/actions.js'); await a.dispatch('themes.setSchedule', { rules: [{ kind: 'season', season: 'autumn', theme: 'custom:essai' }] }); }")
    tour(page, routes, "theme-photo", report, shots=False)
    for route in ("accueil", "reglages/apparence", "etudes"):
        go(page, route)
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT / shot_name("theme-photo", route)))
    bad = [(o, r, i) for o, r, i, _ in report if i]
    for o, r, i in bad:
        print(f"      [{o}] {r} : {' | '.join(i)}")
    pages = len({r for _, r, _, _ in report})
    check(f"Tour complet : {pages} pages × 3 passages (paysage, portrait, thème avec photo) sans erreur ni débordement", not bad, f"{len(bad)} page(s) à revoir")
    # Cibles entre 32 et 44 px : relevées pour information (le doigt les atteint, mais de justesse).
    medium = {}
    for o, r, _, targets in report:
        for t in targets:
            if min(t["w"], t["h"]) >= TOO_SMALL:
                medium.setdefault(t["name"], (t["w"], t["h"], r))
    print(f"      Info : {len(medium)} sorte(s) de boutons entre {TOO_SMALL} et {TARGET} px, par exemple {list(medium.items())[:8]}")
    # Fenêtres d'édition (paysage, thème de départ).
    page.evaluate("async () => { const a = await import('./releases/" + APP + "/js/core/actions.js'); await a.dispatch('themes.setSchedule', { rules: [] }); }")
    window_report = []
    opened = editors(page, routes, window_report)
    bad = [(r, a, i) for r, a, i in window_report if i]
    for r, a, i in bad:
        print(f"      [fenêtre] {r} › {a} : {' | '.join(i)}")
    check(f"Fenêtres : {opened} fenêtres ouvertes depuis {len(window_report)} boutons, toutes dans l'écran et refermées sans erreur", not bad, f"{len(bad)} à revoir")
    menus_and_modes(page)
    check("Tour : aucune requête du site en échec", not page.failed, str(page.failed[:5]))
    context.close()


DUMP = """async () => {
  const open = (name) => new Promise((ok, ko) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const out = {};
  for (const name of ['kot-data', 'kot-media']) {
    const db = await open(name);
    for (const store of db.objectStoreNames) {
      out[name + '/' + store] = await new Promise((ok) => { const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => ok(q.result); });
    }
    db.close();
  }
  // Les photos sont des octets : on compare leur taille.
  for (const k of Object.keys(out)) if (k.startsWith('kot-media/')) out[k] = out[k].map((r) => ({ id: r.id, size: (r.data && (r.data.byteLength || r.data.size)) || JSON.stringify(r).length }));
  return out;
}"""


def dump(page):
    raw = page.evaluate(DUMP)
    return {k: sorted((json.dumps(r, sort_keys=True, ensure_ascii=False) for r in v)) for k, v in raw.items()}


def differences(before, after, ignore=()):
    out = []
    for k in sorted(set(before) | set(after)):
        if any(k.endswith("/" + i) for i in ignore):
            continue
        a, b = before.get(k, []), after.get(k, [])
        if a != b:
            out.append(f"{k} : {len(a)} → {len(b)}" + ("" if len(a) != len(b) else " (contenu modifié)"))
    return out


def data_flow(browser):
    """Le chemin réel : un iPad en 0.16.0 avec des données partout, puis la mise à jour."""
    if not OLD:
        check("Données : copie du site 0.16.0 fournie (2e argument)", False)
        return
    server, url, folder = base.serve(OLD, shutil.ignore_patterns(".git"))
    context, page = new_page(browser, LANDSCAPE, workers=True)
    base.open_app(page, url)
    check("Départ : site en 0.16.0", "0.16.0" in page.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('kot.launcher') || '{}'))"))
    t142.seed(page, app="0.16.0", personal=False)
    page.evaluate("""async () => { const a = await import('./releases/0.16.0/js/core/actions.js');
      await a.dispatch('theme.set', { theme: 'ocean' }).catch(() => {});
      await a.dispatch('idle.set', { mode: 'clock', minutes: 15 }).catch(() => {}); }""")
    page.wait_for_timeout(500)
    go(page, "accueil")
    before = dump(page)
    filled = [k for k, v in before.items() if v and k.startswith("kot-data/")]
    print(f"      0.16.0 : {len(filled)} rubriques remplies, {sum(len(v) for v in before.values())} enregistrements")
    # Envoi de la nouvelle version sur le site, puis « Mettre à jour » comme sur l'iPad.
    shutil.copytree(base.SITE, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git", "__pycache__"))
    page.reload()
    title(page, "Accueil")
    bar = page.locator("#kot-update")
    expect(bar).to_contain_text(APP, timeout=20000)
    button(bar, "Mettre à jour").click()
    page.wait_for_timeout(2000)
    title(page, "Accueil")
    check(f"Mise à jour 0.16.0 → {APP} : la nouvelle version tourne", APP in page.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('kot.launcher') || '{}'))"))
    after = dump(page)
    lost = differences(before, after, ignore=("journal",))
    check("Mise à jour : aucune donnée perdue ni modifiée (toutes les rubriques comparées)", not lost, str(lost[:6]))
    snaps = [(r.get("reason"), r.get("appVersion")) for r in rows(page, "snapshots", "kot-snapshots")]
    check("Mise à jour : instantané de la 0.16.0 créé avant", any(v == "0.16.0" for _, v in snaps), str(snaps[-3:]))
    theme = page.evaluate("async () => (await import('./releases/" + APP + "/js/core/theme.js')).themeConfig().theme")
    idle = page.evaluate("async () => { const m = await import('./releases/" + APP + "/js/core/idle.js'); return m.idleConfig ? m.idleConfig() : null; }")
    check("Mise à jour : thème et veille choisis en 0.16.0 gardés (Océan, Horloge, 15 min)",
          theme == "ocean" and (idle is None or (idle.get("mode") == "clock" and idle.get("minutes") == 15)), f"{theme} {idle}")
    start = len(base.console)
    for route in ("etudes", "agenda", "blocus", "cuisine", "budget", "extras", "reglages/veille", "reglages/apparence", "accueil"):
        go(page, route)
        page.wait_for_timeout(500)
    check("Après la mise à jour : les rubriques s'ouvrent sans erreur", not errors_since(start), str(errors_since(start)[:3]))
    # 0.18.0 : ajouts propres à la nouvelle version (photo, styles, thème personnel), puis fermer et rouvrir.
    page.evaluate("""async () => {
      const m = await import('./releases/""" + APP + """/js/data/media.js');
      const c = document.createElement('canvas'); c.width = 900; c.height = 600;
      const x = c.getContext('2d'); x.fillStyle = '#c05030'; x.fillRect(0, 0, 900, 600);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg'));
      const id = await m.addPhoto(new File([blob], 'essai.jpg', { type: 'image/jpeg' }));
      const a = await import('./releases/""" + APP + """/js/core/actions.js');
      await a.dispatch('widget.style', { id: 'notes', style: { bg: 'photo', photo: id } });
      await a.dispatch('themes.setCustom', { list: [{ id: 'mien', name: 'Le mien', base: 'papier', backdrop: { kind: 'photo', photo: id } }] });
      await a.dispatch('theme.set', { theme: 'custom:mien' });
      await a.dispatch('veille.set', { screens: [{ id: 'un', name: 'Un', items: [{ kind: 'clock', x: 0, y: 0, w: 4, h: 2 }] }] }); }""")
    page.wait_for_timeout(500)
    go(page, "accueil")
    full = dump(page)
    page.close()
    page = base.watch(context.new_page())
    page.goto(url)
    title(page, "Accueil")
    page.wait_for_timeout(800)
    check("Fermer puis rouvrir : tout est retrouvé à l'identique (photos comprises)", not differences(full, dump(page)), str(differences(full, dump(page))[:4]))
    # Sauvegarde complète, puis restauration sur un appareil vide.
    saved = base.download_backup(page, "j13-sauvegarde.json")
    content = json.loads(saved.read_text(encoding="utf-8"))
    check("Sauvegarde : toutes les rubriques et les photos dans le fichier",
          set(k.split("/")[1] for k, v in full.items() if k.startswith("kot-data/") and k != "kot-data/secrets") <= set(content["stores"]) and "media" in content,
          str(sorted(set(k.split('/')[1] for k in full if k.startswith('kot-data/')) - set(content['stores']))))
    blank, fresh = new_page(browser, LANDSCAPE, workers=True)
    base.open_app(fresh, url)
    base.choose(fresh, saved)
    base.confirm_import(fresh, "Remplacer", "Données remplacées")
    fresh.wait_for_timeout(1500)
    restored = dump(fresh)
    missing = differences(full, restored, ignore=("journal", "secrets"))
    check("Restauration sur un appareil vide : données et photos identiques", not missing, str(missing[:6]))
    go(fresh, "accueil")
    fresh.wait_for_timeout(600)
    check("Restauration : thème personnel avec photo appliqué", fresh.locator(".kot-backdrop").count() == 1)
    blank.close()
    # Fusion du même fichier : rien ne change, aucun doublon.
    base.choose(page, saved)
    base.confirm_import(page, "Fusionner", "Sauvegarde fusionnée")
    page.wait_for_timeout(1200)
    merged = differences(full, dump(page), ignore=("journal",))
    check("Fusion du même fichier : aucun doublon, rien de modifié", not merged, str(merged[:6]))
    # Hors connexion.
    page.wait_for_timeout(1500)
    go(page, "accueil")
    context.set_offline(True)
    page.reload()
    title(page, "Accueil")
    start = len(base.console)
    for route in ("etudes", "cuisine", "reglages/veille"):
        go(page, route)
        page.wait_for_timeout(500)
    check("Hors connexion : démarre et ouvre les rubriques", page.locator("main h1").count() == 1 and notes(page))
    context.set_offline(False)
    # Retour à la 0.16.0 (proposé dans INSTALL) : démarre, données gardées, rien d'effacé de la 0.18.0.
    go(page, "reglages/version")
    page.wait_for_timeout(500)
    page.locator("li", has_text="0.16.0").get_by_role("button", name="Revenir à cette version").click()
    button(page.locator(".modal"), "Continuer").click()
    page.wait_for_timeout(2500)
    go(page, "accueil")
    expect(page.locator(".board")).to_be_visible(timeout=20000)
    back = dump(page)
    check("Retour à la 0.16.0 : démarre, aucune donnée perdue (réglages 0.18.0 gardés dans la base)",
          not differences(full, back, ignore=("journal",)), str(differences(full, back, ignore=("journal",))[:4]))
    context.close()
    server.shutdown()


def main():
    server, url, folder = base.serve(base.SITE, shutil.ignore_patterns(".git"))
    with base.sync_playwright() as p:
        browser = p.chromium.launch()
        parts = {"tour": lambda: tour_all(browser, url), "donnees": lambda: data_flow(browser)}
        # J13_PART=tour ou donnees pour n'en lancer qu'une partie.
        for name, run in parts.items():
            if os.environ.get("J13_PART", name) != name:
                continue
            try:
                run()
            except Exception as error:
                check("Vérification sans interruption", False, str(error)[:700])
        browser.close()
    server.shutdown()
    check("Aucune erreur dans la console", not base.console, str(base.console[:5]))
    print(f"\n{sum(base.results)} / {len(base.results)} contrôles réussis")
    sys.exit(0 if all(base.results) else 1)


if __name__ == "__main__":
    main()
