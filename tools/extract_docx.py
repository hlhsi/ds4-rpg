import docx
import sys

src = r'C:\Users\zmy\Desktop\像素魔刃：回响.docx'
out = r'G:\ds4-rpg\gdd_extracted.md'

d = docx.Document(src)
lines = []

# Walk body in document order
from docx.oxml.ns import qn

body = d.element.body
for child in body.iterchildren():
    if child.tag == qn('w:p'):
        from docx.text.paragraph import Paragraph
        p = Paragraph(child, d)
        text = p.text
        if text.strip():
            style = p.style.name if p.style is not None else ''
            prefix = ''
            if style.startswith('Heading'):
                lvl = style.replace('Heading', '').strip()
                try:
                    prefix = '#' * int(lvl) + ' '
                except ValueError:
                    prefix = '## '
            elif style == 'Title':
                prefix = '# '
            lines.append(prefix + text)
    elif child.tag == qn('w:tbl'):
        from docx.table import Table
        t = Table(child, d)
        lines.append('')
        lines.append('| ' + ' | '.join(c.text.replace('\n', ' ') for c in t.rows[0].cells) + ' |')
        lines.append('|' + '---|' * len(t.rows[0].cells))
        for row in t.rows[1:]:
            lines.append('| ' + ' | '.join(c.text.replace('\n', ' ') for c in row.cells) + ' |')
        lines.append('')

with open(out, 'w', encoding='utf-8') as f:
    f.write('\n'.join(lines))
print('written', out, len(lines), 'blocks')
