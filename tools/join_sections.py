"""split_sections.py로 나눈 파일을 다시 한 페이지로 합침.
usage: python3 -I tools/join_sections.py <workdir> <page.html>"""
import re, sys, os
W, page = sys.argv[1], sys.argv[2]
r = open(os.path.join(W, 'skeleton.html'), encoding='utf-8').read()
for i in re.findall(r'<!--([\w-]+)-->', r):
    p = os.path.join(W, i + '.html')
    if os.path.exists(p):
        r = r.replace('<!--%s-->' % i, open(p, encoding='utf-8').read(), 1)
left = [i for i in re.findall(r'<!--([\w-]+)-->', r) if os.path.exists(os.path.join(W, i + '.html'))]
assert not left, left
open(page, 'w', encoding='utf-8').write(r)
print('written', page, len(r))
