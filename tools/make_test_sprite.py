import base64
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(ROOT, "assets", "test_knight_docx.png")
dst_img = os.path.join(ROOT, "assets", "test_knight.png")
dst_js = os.path.join(ROOT, "js", "test_sprite.js")

with open(src, "rb") as f:
    data = f.read()

with open(dst_img, "wb") as f:
    f.write(data)

uri = "data:image/png;base64," + base64.b64encode(data).decode("ascii")
with open(dst_js, "w", encoding="utf-8") as f:
    f.write("/* User-provided image for the 500 HP test knight (from the design doc). */\n")
    f.write("window.SPRITES = window.SPRITES || {};\n")
    f.write("window.SPRITE_SIZES = window.SPRITE_SIZES || {};\n")
    f.write("window.SPRITES.test_knight = %s;\n" % repr(uri).replace("'", '"'))
    f.write("window.SPRITE_SIZES.test_knight = [653, 644];\n")
print("wrote", dst_js, len(uri), "chars")
