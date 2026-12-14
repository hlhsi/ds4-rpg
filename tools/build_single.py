"""Bundle the game into one self-contained HTML file (offline friendly).

    python tools/build_single.py
Output: dist/pixel-blade-echo.html
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "index.html")
OUT_DIR = os.path.join(ROOT, "dist")
OUT = os.path.join(OUT_DIR, "pixel-blade-echo.html")


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


def main():
    html = read("index.html")
    css = read("css/style.css")
    html = html.replace('<link rel="stylesheet" href="css/style.css">', "<style>\n" + css + "\n</style>")
    for rel in ["js/sprites.js", "js/monster_sprites.js", "js/test_sprite.js", "js/core.js", "js/audio.js", "js/pixelfx.bundle.js", "js/pixelfx_damage.js", "js/scene.js", "js/game.js"]:
        code = read(rel).replace("</script", "<\\/script")
        tag = '<script src="%s"></script>' % rel
        if tag not in html:
            raise SystemExit("missing script tag: " + tag)
        html = html.replace(tag, "<script>\n" + code + "\n</script>")
    if re.search(r'<script src="|href="css/', html):
        raise SystemExit("external asset reference remains in bundle")
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print("wrote", OUT, round(os.path.getsize(OUT) / 1024, 1), "KB")


if __name__ == "__main__":
    main()
