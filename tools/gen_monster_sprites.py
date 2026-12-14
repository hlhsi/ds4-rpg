import base64
import json
import os

from PIL import Image

names = [
    'corrupted_slime', 'skeleton_swordsman', 'skeleton_assassin',
    'mad_sorcerer', 'magma_golem', 'ghoul', 'wailing_wraith',
    'gargoyle', 'skeleton_king', 'frost_wisp', 'dungeon_warden',
]
lines = [
    '/* Auto-generated monster art from 怪物加入.docx (background removed). */',
    '(function () {',
    '  const art = {',
]
sizes = {}
for name in names:
    path = os.path.join(r'G:\ds4-rpg\assets\monsters', name + '.png')
    encoded = base64.b64encode(open(path, 'rb').read()).decode('ascii')
    lines.append('    %s: "data:image/png;base64,%s",' % (name, encoded))
    sizes[name] = list(Image.open(path).size)
lines += [
    '  };',
    '  Object.assign(window.SPRITES, art);',
    '  window.SPRITE_SIZES = Object.assign(window.SPRITE_SIZES || {}, %s);' % json.dumps(sizes),
    '})();',
    '',
]
with open(r'G:\ds4-rpg\js\monster_sprites.js', 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(lines))
print(os.path.getsize(r'G:\ds4-rpg\js\monster_sprites.js'))
