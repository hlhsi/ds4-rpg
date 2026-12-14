from PIL import Image
import os

mapping = {
    3: 'corrupted_slime', 4: 'skeleton_swordsman', 5: 'skeleton_assassin',
    6: 'mad_sorcerer', 7: 'magma_golem', 8: 'ghoul', 9: 'wailing_wraith',
    10: 'gargoyle', 11: 'skeleton_king', 12: 'frost_wisp', 13: 'dungeon_warden',
}
out = r'G:\ds4-rpg\assets\monsters'
os.makedirs(out, exist_ok=True)
for i, name in mapping.items():
    path = os.path.join(r'G:\ds4-rpg\assets\new_monsters', 'image%d.png' % i)
    im = Image.open(path).convert('RGBA')
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if r > 236 and g > 236 and b > 236 and max(r, g, b) - min(r, g, b) < 20:
                px[x, y] = (r, g, b, 0)
    bbox = im.getbbox()
    im = im.crop(bbox)
    side = max(im.size)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    canvas.thumbnail((320, 320), Image.LANCZOS)
    canvas.save(os.path.join(out, name + '.png'))
    print(name, canvas.size)
