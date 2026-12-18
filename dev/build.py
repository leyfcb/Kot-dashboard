#!/usr/bin/env python3
"""Génère versions.json (et, sur demande, les icônes).

Aucune compilation : chaque dossier de site/releases/ est une version complète.
Usage : python3 dev/build.py
"""
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
# Archive ZIP : dev/ et site/ côte à côte. Dépôt GitHub : la racine est le site.
SITE = ROOT / "site" if (ROOT / "site").is_dir() else ROOT
RELEASES = SITE / "releases"

# Versions déjà publiées : leurs dossiers ne changent JAMAIS (décision D22).
# Après publication d'une version, l'ajouter ici avec l'empreinte de ses fichiers.
PUBLISHED = Path(__file__).resolve().parent / "published.json"
RECOMMENDED = "0.19.0"

# numéro, nom, date, marque (None = version de l'application), styles dans l'ordre
ENTRIES = [
    ("0.1.0", "Test de l'iPad (ancien)", "2026-11-30", "old", ["css/app.css"]),
    ("0.1.1", "Test de mise à jour (ancien)", "2026-11-30", "old", ["css/app.css"]),
    ("0.1.2", "Test de l'iPad", "2026-12-01", "diagnostic", ["css/app.css"]),
    ("0.1.3", "Test de mise à jour (ancien)", "2026-12-01", "old", ["css/app.css"]),
    ("0.1.9", "Panne simulée", "2026-11-30", "broken", []),
    ("0.2.0", "Navigation, thèmes et sauvegarde", "2026-12-01", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css"]),
    ("0.3.0", "Tableau de bord, météo et veille", "2026-12-01", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/modes.css"]),
    ("0.4.0", "Nouveaux thèmes Bento et Soleil", "2026-12-04", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/modes.css"]),
    ("0.5.0", "Graphiques de progression", "2026-12-04", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/modes.css"]),
    ("0.6.0", "Nouvelle navigation", "2026-12-04", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/modes.css"]),
    ("0.7.0", "Bento nuit, agenda et rappels", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/modes.css"]),
    ("0.8.0", "Tâches, habitudes et import de calendrier", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/modes.css"]),
    ("0.9.0", "Études : matières, séances, synthèses, travaux, évaluations", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/modes.css"]),
    ("0.9.1", "Études : délai avant « en retard », examens à 7 jours", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/modes.css"]),
    ("0.10.0", "Blocus : planning des sessions d'étude, frise des examens, avancement, bilan", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/modes.css"]),
    ("0.11.0", "Temps : chrono, Pomodoro, minuteur, temps par matière, objectifs ; mode Étude", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/modes.css"]),
    ("0.12.0", "Budget : dépenses, revenus, budget du mois, catégories, comparaison", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/budget.css", "css/modes.css"]),
    ("0.13.0", "Accueil : blocs Blocus du jour, Temps et Budget", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/budget.css", "css/modes.css"]),
    ("0.14.0", "Calendriers importés : masquer ou modifier un élément", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/budget.css", "css/modes.css"]),
    ("0.14.1", "Examens depuis un calendrier importé ; démarrage plus léger ; mesure de vitesse", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/budget.css", "css/modes.css"]),
    ("0.14.2", "iPad mini 4 : base de données moins sollicitée, touchers plus rapides", "2026-12-05", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/budget.css", "css/modes.css"]),
    ("0.15.0", "Cuisine : repas de la semaine, courses, recettes, placards, mode Cuisine", "2026-12-06", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/budget.css", "css/kitchen.css", "css/modes.css"]),
    ("0.16.0", "Musique, Ambiance et Extras (avant de partir, rendez-vous, plantes, sport)", "2026-12-06", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/budget.css", "css/kitchen.css", "css/extras.css", "css/modes.css"]),
    ("0.18.0", "Personnalisation : icônes, style des blocs, photos, thèmes et ambiances, tableau de veille ; Cuisine et Extras dans les raccourcis", "2026-12-07", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/budget.css", "css/kitchen.css", "css/extras.css", "css/custom.css", "css/veille.css", "css/modes.css"]),
    ("0.18.1", "Vérification complète (J13) : corrections d'affichage, rien d'ajouté", "2026-12-07", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/budget.css", "css/kitchen.css", "css/extras.css", "css/custom.css", "css/veille.css", "css/modes.css"]),
    ("0.19.0", "Blocus : calendrier de tout le blocus, cases, glisser, décaler, jours spéciaux, chapitres étudiés et relus, PDF", "2026-12-18", None,
     ["css/tokens.css", "css/base.css", "css/layout.css", "css/components.css", "css/dashboard.css", "css/charts.css",
      "css/sections.css", "css/agenda.css", "css/tasks.css", "css/studies.css", "css/blocus.css", "css/time.css", "css/budget.css", "css/kitchen.css", "css/extras.css", "css/custom.css", "css/veille.css", "css/modes.css"]),
]


def files(version):
    root = RELEASES / version
    return sorted(p.relative_to(root).as_posix() for p in root.rglob("*")
                  if p.is_file() and not p.name.startswith("."))


def digest(version):
    total = hashlib.sha256()
    for name in files(version):
        total.update(name.encode() + b"\0" + (RELEASES / version / name).read_bytes() + b"\0")
    return total.hexdigest()


def check_published():
    for version, expected in json.loads(PUBLISHED.read_text(encoding="utf-8")).items():
        if digest(version) != expected:
            raise SystemExit(f"Refus : la version publiée {version} a été modifiée.")


def manifest():
    versions = []
    for version, label, date, test, css in ENTRIES:
        present = files(version)
        assert all(name in present for name in css), version
        entry = {"id": version, "label": label, "date": date, "css": css, "files": present}
        if test:
            entry["test"] = test
        versions.append(entry)
    assert sorted(v["id"] for v in versions) == sorted(p.name for p in RELEASES.iterdir())
    data = {"recommended": RECOMMENDED, "versions": versions}
    (SITE / "versions.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def icons():
    """Icône originale : quatre blocs colorés (les modules du tableau de bord)."""
    size = 1024
    image = Image.new("RGB", (size, size), "#0f1226")
    draw = ImageDraw.Draw(image)
    boxes = [((176, 176, 488, 600), "#7c8cff"), ((536, 176, 848, 424), "#4ade9a"),
             ((176, 648, 488, 848), "#ffc861"), ((536, 472, 848, 848), "#ff7a85")]
    for box, color in boxes:
        draw.rounded_rectangle(box, radius=72, fill=color)
    folder = SITE / "assets" / "icons"
    folder.mkdir(parents=True, exist_ok=True)
    for target in (152, 167, 180, 192, 512):
        image.resize((target, target), Image.LANCZOS).save(folder / f"icon-{target}.png", optimize=True)


if __name__ == "__main__":
    check_published()
    manifest()
    print("Versions :", ", ".join(v[0] for v in ENTRIES), "— recommandée :", RECOMMENDED)
