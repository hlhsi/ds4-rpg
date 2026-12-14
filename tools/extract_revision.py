import docx
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph
from docx.table import Table

src = r'C:\Users\zmy\Desktop\rpg.docx'
out = r'G:\ds4-rpg\rpg_revision.md'
d = docx.Document(src)
lines = []
for child in d.element.body.iterchildren():
    if child.tag == qn('w:p'):
        p = Paragraph(child, d)
        if p.text.strip():
            style = p.style.name if p.style is not None else ''
            prefix = ''
            if style.startswith('Heading'):
                try:
                    prefix = '#' * int(style.replace('Heading', '').strip()) + ' '
                except ValueError:
                    prefix = '## '
            lines.append(prefix + p.text)
    elif child.tag == qn('w:tbl'):
        t = Table(child, d)
        lines.append('')
        for row in t.rows:
            lines.append('| ' + ' | '.join(c.text.replace('\n', ' ') for c in row.cells) + ' |')
        lines.append('')
with open(out, 'w', encoding='utf-8') as f:
    f.write('\n'.join(lines))
print('written', out, len(lines))
