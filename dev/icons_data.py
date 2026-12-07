#!/usr/bin/env python3
"""Fabrique les données de la bibliothèque d'icônes de KOT (0.17.0) : data/lucide.json et data/emoji.json.

Sources (libres) : paquet npm « lucide-static » (licence ISC) pour le dessin des icônes, dépôt GitHub
lucide-icons/lucide (dossiers icons/*.json et categories/*.json) pour les catégories et les mots-clés,
paquet npm « emojibase-data » (licence MIT, noms français issus du CLDR) pour les émojis.
Usage : python3 dev/icons_data.py <node_modules> <clone_lucide> <dossier_version>
  ex. : npm install lucide-static emojibase-data ; git clone --depth 1 --filter=blob:none --sparse
        https://github.com/lucide-icons/lucide ; git sparse-checkout set --no-cone 'icons/*.json' 'categories/*.json'
"""
import json
import sys
from pathlib import Path

NODE, REPO, OUT = (Path(a) for a in sys.argv[1:4])

# Catégories de Lucide, en français, dans l'ordre d'affichage (les plus utiles à un étudiant d'abord).
CATEGORIES = [
    ("education", "Études"), ("time", "Temps"), ("home", "Maison"), ("food-beverage", "Nourriture et boissons"),
    ("sports", "Sport"), ("nature", "Nature"), ("weather", "Météo"), ("finance", "Argent"), ("shopping", "Achats"),
    ("transportation", "Transports"), ("travel", "Voyage"), ("medical", "Santé"), ("science", "Sciences"),
    ("math", "Maths"), ("multimedia", "Musique et vidéo"), ("communication", "Communication"), ("people", "Personnes"),
    ("emoji", "Visages"), ("animals", "Animaux"), ("gaming", "Jeux"), ("photography", "Photo"), ("files", "Fichiers"),
    ("text", "Texte"), ("tools", "Outils"), ("devices", "Appareils"), ("shapes", "Formes"), ("arrows", "Flèches"),
    ("charts", "Graphiques"), ("notifications", "Notifications"), ("navigation", "Lieux et cartes"),
    ("buildings", "Bâtiments"), ("mail", "Courrier"), ("security", "Sécurité"), ("social", "Social"),
    ("sustainability", "Écologie"), ("design", "Dessin"), ("layout", "Mise en page"), ("letters-digits", "Lettres et chiffres"),
    ("account", "Compte"), ("connectivity", "Connexion"), ("development", "Code"), ("logistics", "Logistique"),
    ("cursors", "Curseurs"), ("accessibility", "Accessibilité"), ("ai", "IA"),
]
ATTRIBUTES = ("d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "width", "height", "points")
TAGS = ("path", "circle", "ellipse", "line", "polyline", "polygon", "rect")


def lucide():
    nodes = json.loads((NODE / "lucide-static" / "icon-nodes.json").read_text(encoding="utf-8"))
    order = [c for c, _ in CATEGORIES]
    known = {p.stem for p in (REPO / "categories").glob("*.json")}
    assert known <= set(order), known - set(order)
    icons = []
    for name in sorted(nodes):
        meta = json.loads((REPO / "icons" / f"{name}.json").read_text(encoding="utf-8"))
        cats = sorted(order.index(c) for c in meta.get("categories", []) if c in order)
        shape = []
        for tag, attrs in nodes[name]:
            assert tag in TAGS, (name, tag)
            shape.append([TAGS.index(tag)] + [attrs.get(a, "") if a in attrs else None for a in ATTRIBUTES])
        # Forme compacte : [n° de balise, valeurs dans l'ordre d'ATTRIBUTES] ; les valeurs absentes en fin de liste sont retirées.
        for part in shape:
            while part and part[-1] is None:
                part.pop()
        icons.append([name, cats, " ".join(meta.get("tags", [])[:8]), shape])
    return {"source": "Lucide (lucide.dev), licence ISC", "attributes": ATTRIBUTES, "tags": TAGS,
            "categories": [label for _, label in CATEGORIES], "icons": icons}


def emoji():
    data = json.loads((NODE / "emojibase-data" / "fr" / "data.json").read_text(encoding="utf-8"))
    groups = json.loads((NODE / "emojibase-data" / "fr" / "messages.json").read_text(encoding="utf-8"))["groups"]
    keep = [g for g in groups if g["key"] != "component"]
    index = {g["order"]: i for i, g in enumerate(keep)}
    rows = []
    # iPadOS 15.4 et plus affiche les émojis jusqu'à la version 14.
    for e in sorted(data, key=lambda e: e.get("order", 99999)):
        if e.get("group") not in index or e.get("version", 99) > 14:
            continue
        words = " ".join([e["label"]] + [t for t in e.get("tags", []) if t not in e["label"]][:6])
        rows.append([e["emoji"], index[e["group"]], words])
    return {"source": "Emojibase (MIT) et CLDR (Unicode)", "groups": [g["message"].capitalize() for g in keep], "emoji": rows}


def main():
    folder = OUT / "data"
    folder.mkdir(exist_ok=True)
    for name, content in (("lucide.json", lucide()), ("emoji.json", emoji())):
        (folder / name).write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    licence = (NODE / "lucide-static" / "LICENSE").read_text(encoding="utf-8")
    emoji_licence = (NODE / "emojibase-data" / "LICENSE").read_text(encoding="utf-8")
    (folder / "LICENSES.txt").write_text(
        "Icônes : Lucide (https://lucide.dev)\n\n" + licence + "\n\nNoms des émojis : Emojibase (https://emojibase.dev), d'après le CLDR (Unicode, Inc., licence Unicode)\n\n" + emoji_licence,
        encoding="utf-8")
    for name in ("lucide.json", "emoji.json"):
        print(name, (folder / name).stat().st_size, "octets")


if __name__ == "__main__":
    main()
