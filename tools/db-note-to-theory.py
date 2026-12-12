"""Turns a LearnCruve Database-Engineering-Daily note into content/theory/tr/DNN.md.

    python tools/db-note-to-theory.py <path-to-gun-NN-*.md> DNN

- drops the header (title, plan links) up to the first '---' and the closing 'Sıradaki' line
- '<!-- flow: id -->' markers become <div data-flow="id"></div> (animations from assets/flows/flows-DNN.js)
- the "animations are in the playground" pointer line becomes a sentence about the animations on the page
"""
import re, sys, pathlib

src, day = pathlib.Path(sys.argv[1]), sys.argv[2]
text = src.read_text(encoding='utf8')
body = text.split('\n---\n', 1)[1].lstrip('\n')
body = re.sub(r'\n---\n+\*\*Sıradaki:\*\*.*\s*$', '\n', body, flags=re.S)
body = body.replace('Bu notta', 'Bu bölümde').replace('## 📚 Kaynaklar', '## Kaynaklar')
body = re.sub(r'<!-- flow: ([\w-]+) -->', r'<div data-flow="\1"></div>', body)
body = re.sub(r'^Her konunun animasyonlu şeması playground\'da:.*$',
              'Her konunun içinde, sorunu ve çözümünü adım adım oynatan bir animasyon var: önce hatalı hal, sonra doğru hal. **Adım** düğmesiyle kendi hızında ilerleyebilirsin.',
              body, flags=re.M)
out = pathlib.Path(__file__).resolve().parent.parent / 'content' / 'theory' / 'tr' / f'{day}.md'
out.write_text(body, encoding='utf8', newline='\n')
print(f'{out.name}: {len(body.splitlines())} lines, flows: {re.findall(r"data-flow=\"([\w-]+)\"", body)}')
