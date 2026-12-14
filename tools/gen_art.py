"""Generate pixel-art enemy sprites as PNG data URIs for Pixel Blade: Echo.

Run with the bundled Python:
  python tools/gen_art.py
Outputs:
  assets/preview_sheet.png   (scaled inspection sheet)
  assets/<id>.png            (1x sprites)
  js/sprites.js              (base64 data URIs used by the game)
"""
import base64
import io
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
JS = os.path.join(ROOT, "js")

OUTLINE = (14, 9, 22, 255)

# Common palette
GOLD = (214, 164, 74, 255)
GOLD_L = (246, 210, 128, 255)
GOLD_D = (140, 98, 38, 255)
RED = (146, 40, 58, 255)
RED_L = (206, 76, 92, 255)
STEEL_D = (38, 42, 62, 255)
STEEL = (78, 86, 118, 255)
STEEL_L = (136, 146, 180, 255)
STEEL_XL = (204, 212, 236, 255)
INK = (20, 16, 34, 255)


def new(w, h):
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


def add_outline(img, color=OUTLINE):
    alpha = img.split()[3]
    grown = alpha.filter(ImageFilter.MaxFilter(3))
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.paste(color, (0, 0), grown)
    out.alpha_composite(img)
    return out


def save(img, name, scale=5, bg=(23, 17, 37, 255)):
    os.makedirs(ASSETS, exist_ok=True)
    img.save(os.path.join(ASSETS, name + ".png"))
    preview = Image.new("RGBA", img.size, bg)
    preview.alpha_composite(img)
    preview = preview.resize((img.width * scale, img.height * scale), Image.NEAREST)
    return preview


def px(d, x, y, color):
    d.point((x, y), fill=color)


def rect(d, x0, y0, x1, y1, color):
    d.rectangle((x0, y0, x1, y1), fill=color)


def line(d, pts, color, width=2):
    d.line(pts, fill=color, width=width, joint="curve")


def poly(d, pts, color):
    d.polygon(pts, fill=color)


def ellipse(d, x0, y0, x1, y1, color):
    d.ellipse((x0, y0, x1, y1), fill=color)


# ---------------------------------------------------------------- knight
def draw_knight(d, boss=False):
    w, h = (64, 76) if boss else (64, 72)
    # cape (boss)
    if boss:
        poly(d, [(18, 24), (46, 24), (54, 66), (44, 60), (36, 70), (28, 60), (12, 68)], (92, 26, 44, 255))
        poly(d, [(18, 24), (46, 24), (52, 60), (44, 54), (36, 64), (28, 54), (14, 62)], (122, 32, 52, 255))
        line(d, [(32, 26), (32, 62)], (70, 18, 34, 255), 1)

    steel_d, steel, steel_l, steel_xl = STEEL_D, STEEL, STEEL_L, STEEL_XL
    if boss:
        steel_d, steel, steel_l, steel_xl = (70, 46, 20, 255), (150, 106, 44, 255), (214, 164, 74, 255), (250, 214, 138, 255)

    # legs
    rect(d, 23, 48, 30, 64, steel_d)
    rect(d, 34, 48, 41, 64, steel_d)
    rect(d, 24, 50, 30, 62, steel)
    rect(d, 35, 50, 41, 62, steel)
    rect(d, 24, 54, 29, 57, steel_l)
    rect(d, 35, 54, 40, 57, steel_l)
    # knees
    rect(d, 23, 57, 30, 60, GOLD_D)
    rect(d, 34, 57, 41, 60, GOLD_D)
    rect(d, 24, 58, 29, 59, GOLD)
    rect(d, 35, 58, 40, 59, GOLD)
    # sabatons
    poly(d, [(20, 64), (31, 64), (33, 69), (18, 69)], steel_d)
    poly(d, [(33, 64), (44, 64), (46, 69), (31, 69)], steel_d)
    rect(d, 21, 65, 30, 67, steel)
    rect(d, 34, 65, 43, 67, steel)
    rect(d, 19, 68, 32, 69, INK)
    rect(d, 32, 68, 45, 69, INK)
    rect(d, 21, 65, 25, 66, steel_l)
    rect(d, 34, 65, 38, 66, steel_l)

    # tassets / skirt
    poly(d, [(19, 42), (45, 42), (43, 55), (36, 52), (32, 56), (28, 52), (21, 55)], steel)
    poly(d, [(21, 43), (44, 43), (42, 50), (32, 50), (22, 50)], steel_l)
    rect(d, 20, 50, 44, 52, steel_d)
    line(d, [(26, 44), (25, 53)], steel_d, 1)
    line(d, [(38, 44), (39, 53)], steel_d, 1)
    rect(d, 25, 52, 39, 55, GOLD_D)
    rect(d, 26, 52, 38, 53, GOLD)

    # torso
    poly(d, [(20, 26), (44, 26), (46, 42), (18, 42)], steel)
    poly(d, [(22, 26), (32, 26), (32, 41), (20, 41)], steel_l)
    line(d, [(32, 27), (32, 41)], steel_d, 1)
    rect(d, 19, 39, 45, 43, steel_d)
    # chest gold trim
    line(d, [(22, 28), (28, 34), (36, 34), (42, 28)], GOLD_D, 2)
    line(d, [(23, 27), (29, 32), (35, 32), (41, 27)], GOLD, 1)
    # emblem
    poly(d, [(32, 33), (36, 36), (32, 41), (28, 36)], GOLD)
    poly(d, [(32, 34), (34, 36), (32, 39), (30, 36)], GOLD_L)
    # belt
    rect(d, 19, 43, 45, 46, INK)
    rect(d, 30, 43, 34, 46, GOLD)
    rect(d, 31, 44, 33, 45, GOLD_L)

    # pauldrons
    for sx in (1, -1):
        cx = 32 + sx * 16
        ellipse(d, cx - 9, 24, cx + 9, 37, steel_d)
        ellipse(d, cx - 8, 24, cx + 8, 35, steel)
        ellipse(d, cx - 7, 25, cx + 2, 31, steel_l)
        rect(d, cx - 8, 33, cx + 8, 36, GOLD_D)
        rect(d, cx - 7, 33, cx + 6, 34, GOLD)
    # pauldron spikes
    poly(d, [(15, 25), (18, 17), (21, 26)], steel_l)
    poly(d, [(49, 25), (46, 17), (43, 26)], steel_l)

    # arms
    rect(d, 16, 35, 21, 44, steel_d)
    rect(d, 17, 36, 20, 43, steel)
    rect(d, 43, 35, 48, 44, steel_d)
    rect(d, 44, 36, 47, 43, steel)

    # shield (viewer left)
    poly(d, [(6, 34), (22, 32), (24, 48), (14, 59), (5, 48)], steel_d)
    poly(d, [(8, 35), (21, 34), (22, 47), (14, 56), (7, 47)], (48, 32, 66, 255))
    poly(d, [(10, 36), (20, 35), (21, 46), (14, 53), (9, 46)], (72, 48, 94, 255))
    line(d, [(14, 36), (14, 52)], (112, 82, 36, 255), 1)
    line(d, [(10, 42), (19, 42)], (112, 82, 36, 255), 1)
    poly(d, [(14, 37), (19, 42), (14, 50), (9, 42)], GOLD)
    poly(d, [(14, 39), (17, 42), (14, 47), (11, 42)], GOLD_L)
    for i in range(3):
        rect(d, 16 + i * 2, 52 - i * 2, 18 + i * 2, 54 - i * 2, GOLD_D)

    # sword arm / sword
    rect(d, 44, 38, 49, 47, steel_d)
    rect(d, 45, 39, 48, 46, steel)
    # blade
    poly(d, [(51, 8), (56, 8), (58, 33), (53, 30)], steel_l)
    poly(d, [(52, 9), (55, 9), (56, 31), (53, 28)], steel_xl)
    line(d, [(53, 12), (55, 29)], (255, 255, 255, 160), 1)
    # guard
    rect(d, 48, 31, 60, 34, GOLD_D)
    rect(d, 49, 31, 59, 32, GOLD)
    # grip
    rect(d, 53, 33, 56, 39, (88, 56, 34, 255))
    rect(d, 53, 36, 56, 37, (56, 34, 22, 255))
    rect(d, 52, 39, 57, 41, GOLD)

    # helmet
    poly(d, [(23, 14), (41, 14), (43, 25), (38, 30), (26, 30), (21, 25)], steel)
    rect(d, 23, 14, 41, 16, steel_l)
    rect(d, 22, 22, 42, 25, steel_d)
    # visor
    rect(d, 24, 18, 40, 21, INK)
    rect(d, 26, 19, 38, 20, (255, 122, 72, 255))
    rect(d, 27, 19, 37, 19, (255, 196, 120, 255))
    # gold brow
    rect(d, 22, 16, 42, 18, GOLD_D)
    rect(d, 23, 16, 41, 17, GOLD)
    # cheek guards
    poly(d, [(21, 22), (26, 22), (26, 30), (22, 27)], steel_l)
    poly(d, [(43, 22), (38, 22), (38, 30), (42, 27)], steel_l)
    # breathing holes
    for i in range(4):
        rect(d, 30 + i * 2, 24, 31 + i * 2, 25, INK)
    # crest
    poly(d, [(30, 14), (34, 14), (33, 7), (35, 3), (30, 5), (28, 9)], RED)
    poly(d, [(31, 13), (33, 13), (32, 8), (33, 5), (31, 7)], RED_L)

    if boss:
        # crown
        poly(d, [(24, 13), (24, 6), (28, 9), (32, 3), (36, 9), (40, 6), (40, 13)], GOLD_D)
        poly(d, [(25, 12), (25, 8), (28, 10), (32, 5), (36, 10), (39, 8), (39, 12)], GOLD)
        for cx in (25, 32, 39):
            rect(d, cx - 1, 9, cx + 1, 12, RED_L)
        rect(d, 31, 8, 33, 11, (110, 220, 255, 255))
    return w, h


def make_knight(boss=False):
    w, h = (64, 76) if boss else (64, 72)
    img = new(w, h)
    d = ImageDraw.Draw(img)
    draw_knight(d, boss)
    img = add_outline(img)
    return img


# ---------------------------------------------------------------- slime
def make_slime():
    w, h = 64, 52
    img = new(w, h)
    d = ImageDraw.Draw(img)
    body_d = (44, 82, 50, 255)
    body = (86, 148, 76, 255)
    body_l = (142, 196, 104, 255)
    body_xl = (208, 236, 160, 255)
    # ground shadow
    ellipse(d, 8, 45, 56, 51, (10, 22, 14, 140))
    # body blob
    ellipse(d, 8, 13, 56, 48, body_d)
    ellipse(d, 10, 12, 54, 45, body)
    ellipse(d, 14, 14, 46, 34, body_l)
    ellipse(d, 18, 15, 34, 24, body_xl)
    # dripping edges
    poly(d, [(14, 40), (18, 47), (22, 42)], body)
    poly(d, [(42, 41), (48, 48), (52, 40)], body)
    # eyes
    ellipse(d, 22, 27, 30, 36, (24, 32, 22, 255))
    ellipse(d, 35, 27, 43, 36, (24, 32, 22, 255))
    ellipse(d, 24, 29, 28, 33, (244, 236, 150, 255))
    ellipse(d, 37, 29, 41, 33, (244, 236, 150, 255))
    rect(d, 25, 30, 27, 32, INK)
    rect(d, 38, 30, 40, 32, INK)
    # mouth
    poly(d, [(28, 39), (32, 43), (36, 39)], (28, 40, 28, 255))
    # bubbles inside
    for (bx, by, br) in [(17, 31, 2), (50, 28, 3), (45, 39, 2), (26, 40, 2)]:
        ellipse(d, bx - br, by - br, bx + br, by + br, (170, 220, 160, 170))
    # dark mottling
    ellipse(d, 12, 35, 20, 42, (54, 104, 52, 255))
    ellipse(d, 48, 38, 54, 44, (52, 98, 50, 255))
    ellipse(d, 42, 26, 50, 33, (62, 116, 60, 255))
    rect(d, 24, 20, 28, 21, (168, 214, 126, 255))
    img = add_outline(img)
    return img


# ---------------------------------------------------------------- skeleton
def make_skeleton():
    w, h = 60, 72
    img = new(w, h)
    d = ImageDraw.Draw(img)
    bone = (214, 208, 186, 255)
    bone_d = (140, 134, 116, 255)
    bone_l = (246, 242, 226, 255)
    rust = (128, 84, 52, 255)
    rust_l = (176, 118, 70, 255)
    cloak = (70, 30, 62, 255)
    cloak_d = (44, 20, 44, 255)
    # tattered cloak
    poly(d, [(16, 25), (44, 25), (50, 62), (40, 57), (34, 66), (26, 58), (14, 64)], cloak_d)
    poly(d, [(19, 27), (41, 27), (45, 56), (38, 52), (33, 60), (26, 52), (17, 57)], cloak)
    # legs
    rect(d, 22, 48, 26, 64, bone_d)
    rect(d, 34, 48, 38, 64, bone_d)
    rect(d, 22, 49, 25, 62, bone)
    rect(d, 35, 49, 38, 62, bone)
    rect(d, 19, 64, 28, 67, bone)
    rect(d, 32, 64, 41, 67, bone)
    rect(d, 19, 67, 28, 69, bone_d)
    rect(d, 32, 67, 41, 69, bone_d)
    # pelvis + spine
    rect(d, 25, 43, 35, 49, bone)
    rect(d, 28, 30, 32, 44, bone_l)
    line(d, [(28, 34), (32, 34)], bone_d, 1)
    line(d, [(28, 38), (32, 38)], bone_d, 1)
    # ribcage
    for i, ry in enumerate((29, 33, 37, 40)):
        line(d, [(24, ry), (29, ry - 2), (31, ry - 2)], bone, 1)
        line(d, [(36, ry), (31, ry - 2), (29, ry - 2)], bone, 1)
        line(d, [(24, ry), (29, ry - 1)], bone_l, 1)
    rect(d, 20, 28, 24, 42, bone_d)
    rect(d, 36, 28, 40, 42, bone_d)
    rect(d, 20, 29, 23, 36, bone)
    rect(d, 37, 29, 40, 36, bone)
    # skull
    ellipse(d, 22, 7, 40, 27, bone_d)
    ellipse(d, 23, 8, 39, 25, bone)
    ellipse(d, 22, 6, 34, 16, bone_l)
    # eye sockets
    ellipse(d, 25, 14, 31, 20, INK)
    ellipse(d, 34, 14, 40, 20, INK)
    ellipse(d, 27, 16, 29, 18, (140, 235, 255, 255))
    ellipse(d, 36, 16, 38, 18, (140, 235, 255, 255))
    # nose + jaw
    poly(d, [(31, 20), (33, 20), (32, 23)], INK)
    rect(d, 26, 24, 37, 26, bone_d)
    for i in range(4):
        rect(d, 27 + i * 3, 25, 28 + i * 3, 27, INK)
    # sword (viewer right)
    rect(d, 46, 28, 49, 52, rust)
    rect(d, 47, 29, 48, 51, rust_l)
    poly(d, [(45, 28), (50, 28), (49, 24), (46, 24)], (90, 92, 104, 255))
    line(d, [(47, 24), (48, 16)], (170, 174, 190, 255), 2)
    rect(d, 44, 34, 51, 36, rust_l)
    rect(d, 46, 52, 49, 54, rust)
    # left arm
    rect(d, 14, 29, 19, 42, bone_d)
    rect(d, 15, 30, 18, 41, bone)
    # hand
    ellipse(d, 12, 41, 19, 47, bone)
    img = add_outline(img)
    return img


# ---------------------------------------------------------------- wraith
def make_wraith():
    w, h = 62, 78
    img = new(w, h)
    d = ImageDraw.Draw(img)
    robe_d = (34, 20, 62, 255)
    robe = (58, 34, 100, 255)
    robe_l = (92, 58, 148, 255)
    glow = (110, 238, 255, 255)
    # wispy tail
    poly(d, [(18, 40), (44, 40), (48, 66), (40, 60), (34, 74), (28, 62), (20, 70), (14, 58)], robe_d)
    poly(d, [(21, 42), (41, 42), (44, 62), (38, 56), (33, 68), (27, 58), (21, 64), (17, 56)], robe)
    # body robe
    poly(d, [(20, 22), (42, 22), (48, 48), (38, 44), (30, 56), (22, 44), (14, 48)], robe)
    poly(d, [(23, 24), (33, 24), (32, 44), (24, 42)], robe_l)
    line(d, [(30, 26), (30, 50)], robe_d, 1)
    # hood
    ellipse(d, 17, 6, 45, 38, robe_d)
    ellipse(d, 19, 8, 43, 36, robe)
    ellipse(d, 21, 10, 35, 26, robe_l)
    # hood opening
    ellipse(d, 23, 14, 40, 34, (8, 5, 16, 255))
    # eyes
    ellipse(d, 26, 21, 30, 26, glow)
    ellipse(d, 34, 21, 38, 26, glow)
    ellipse(d, 27, 22, 29, 24, (240, 255, 255, 255))
    ellipse(d, 35, 22, 37, 24, (240, 255, 255, 255))
    # arms / hands
    line(d, [(20, 34), (10, 44), (8, 52)], robe, 4)
    line(d, [(42, 34), (52, 44), (54, 52)], robe, 4)
    for hx in (6, 53):
        ellipse(d, hx, 50, hx + 6, 56, (176, 190, 208, 255))
        rect(d, hx + 1, 54, hx + 2, 59, (176, 190, 208, 255))
        rect(d, hx + 4, 54, hx + 5, 59, (176, 190, 208, 255))
    # magic orb
    ellipse(d, 24, 40, 38, 54, (36, 90, 130, 120))
    ellipse(d, 27, 43, 35, 51, (90, 210, 240, 190))
    ellipse(d, 29, 45, 33, 49, (230, 255, 255, 255))
    # rune sparks
    for (sx, sy) in [(14, 18), (48, 16), (50, 34), (10, 30)]:
        rect(d, sx, sy, sx + 1, sy + 1, glow)
    img = add_outline(img)
    return img


# ---------------------------------------------------------------- golem
def make_golem():
    w, h = 74, 78
    img = new(w, h)
    d = ImageDraw.Draw(img)
    stone_d = (54, 50, 64, 255)
    stone = (88, 84, 102, 255)
    stone_l = (126, 122, 144, 255)
    stone_xl = (164, 160, 182, 255)
    moss = (70, 96, 62, 255)
    rune = (206, 96, 240, 255)
    # legs
    rect(d, 24, 56, 34, 72, stone_d)
    rect(d, 40, 56, 50, 72, stone_d)
    rect(d, 25, 57, 33, 70, stone)
    rect(d, 41, 57, 49, 70, stone)
    rect(d, 22, 70, 35, 75, stone_d)
    rect(d, 39, 70, 52, 75, stone_d)
    # body
    poly(d, [(22, 24), (52, 24), (56, 58), (18, 58)], stone_d)
    poly(d, [(24, 26), (50, 26), (52, 56), (20, 56)], stone)
    poly(d, [(26, 27), (36, 27), (34, 55), (22, 55)], stone_l)
    # cracks
    line(d, [(44, 30), (40, 38), (44, 44), (40, 52)], stone_d, 1)
    line(d, [(30, 44), (34, 48), (30, 52)], stone_d, 1)
    # runes
    rect(d, 32, 34, 34, 44, rune)
    line(d, [(30, 36), (36, 36)], rune, 1)
    line(d, [(30, 42), (36, 42)], rune, 1)
    rect(d, 41, 46, 43, 50, (120, 60, 160, 255))
    # head
    rect(d, 30, 10, 48, 26, stone_d)
    rect(d, 31, 11, 47, 25, stone)
    rect(d, 32, 12, 41, 20, stone_l)
    rect(d, 34, 16, 39, 20, INK)
    rect(d, 35, 17, 38, 19, rune)
    rect(d, 43, 18, 46, 21, INK)
    rect(d, 44, 19, 45, 20, rune)
    line(d, [(32, 24), (46, 24)], stone_d, 1)
    # shoulders
    ellipse(d, 8, 20, 30, 40, stone_d)
    ellipse(d, 46, 20, 68, 40, stone_d)
    ellipse(d, 10, 22, 28, 38, stone)
    ellipse(d, 48, 22, 66, 38, stone)
    ellipse(d, 12, 23, 22, 31, stone_l)
    ellipse(d, 50, 23, 60, 31, stone_l)
    # arms + fists
    rect(d, 8, 34, 18, 52, stone_d)
    rect(d, 58, 34, 68, 52, stone_d)
    rect(d, 9, 35, 17, 50, stone)
    rect(d, 59, 35, 67, 50, stone)
    ellipse(d, 5, 48, 20, 64, stone_d)
    ellipse(d, 56, 48, 71, 64, stone_d)
    ellipse(d, 7, 50, 18, 62, stone)
    ellipse(d, 58, 50, 69, 62, stone)
    # moss
    ellipse(d, 22, 24, 34, 30, moss)
    ellipse(d, 14, 22, 24, 26, moss)
    ellipse(d, 44, 68, 52, 71, moss)
    # core
    ellipse(d, 34, 43, 44, 53, (60, 20, 80, 255))
    ellipse(d, 36, 45, 42, 51, rune)
    ellipse(d, 38, 47, 40, 49, (255, 230, 255, 255))
    img = add_outline(img)
    return img


def main():
    sprites = {
        "knight": make_knight(False),
        "boss": make_knight(True),
        "slime": make_slime(),
        "skeleton": make_skeleton(),
        "wraith": make_wraith(),
        "golem": make_golem(),
    }
    previews = []
    uri = {}
    for name, img in sprites.items():
        save(img, name)
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        uri[name] = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
        previews.append((name, img))

    # contact sheet
    pad = 12
    cw = sum(im.width for _, im in previews) + pad * (len(previews) + 1)
    ch = max(im.height for _, im in previews) + pad * 2 + 16
    sheet = Image.new("RGBA", (cw, ch), (17, 12, 27, 255))
    x = pad
    d = ImageDraw.Draw(sheet)
    for name, im in previews:
        sheet.alpha_composite(im, (x, pad))
        d.text((x, ch - 14), name, fill=(150, 140, 170, 255))
        x += im.width + pad
    sheet = sheet.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST)
    sheet.save(os.path.join(ASSETS, "preview_sheet.png"))

    os.makedirs(JS, exist_ok=True)
    with open(os.path.join(JS, "sprites.js"), "w", encoding="utf-8") as f:
        f.write("/* Auto-generated by tools/gen_art.py — pixel art sprites. */\n")
        f.write("window.SPRITES = {\n")
        for name, data in uri.items():
            f.write('  %s: "%s",\n' % (name, data))
        sizes = {name: im.size for name, im in previews}
        f.write("};\nwindow.SPRITE_SIZES = " + repr(sizes).replace("'", '"') + ";\n")
    print("sprites:", ", ".join(sprites))
    print("wrote", os.path.join(ASSETS, "preview_sheet.png"))


if __name__ == "__main__":
    main()
