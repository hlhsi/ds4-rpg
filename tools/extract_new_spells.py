import zipfile
import os
import re
from lxml import etree

src = r'C:\Users\zmy\Desktop\rpg.docx'
out = r'G:\ds4-rpg\assets\new_spells'
os.makedirs(out, exist_ok=True)

z = zipfile.ZipFile(src)
rels_root = etree.fromstring(z.read('word/_rels/document.xml.rels'))
rels = {}
for rel in rels_root:
    rels[rel.get('Id')] = rel.get('Target')

doc = etree.fromstring(z.read('word/document.xml'))
ns = {
    'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
}
idx = 0
for p in doc.xpath('//w:body/w:p', namespaces=ns):
    texts = p.xpath('.//w:t/text()', namespaces=ns)
    text = ''.join(texts).strip()
    blips = p.xpath('.//a:blip', namespaces=ns)
    if text:
        print('P:', text)
    for blip in blips:
        rid = blip.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed')
        target = rels.get(rid)
        if not target:
            continue
        idx += 1
        data = z.read('word/' + target)
        path = os.path.join(out, f'{idx:02d}.png')
        with open(path, 'wb') as f:
            f.write(data)
        print('  IMG', idx, target, path, len(data))
print('total', idx)
