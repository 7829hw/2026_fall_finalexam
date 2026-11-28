"""노트 페이지를 <section> 단위 파일로 나눔 (통합 작업용).
usage: python3 -I tools/split_sections.py <page.html> <workdir>
결과: <workdir>/<section id>.html, <workdir>/skeleton.html (섹션 자리에 <!--id--> 표시), <workdir>/orig/ (원본 사본, 가드 비교 기준)"""
import re, sys, os, shutil
page, W = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(W, 'orig'), exist_ok=True)
t = open(page, encoding='utf-8').read()
sk = t
ids = re.findall(r'<section id="([^"]+)">', t)
for i in ids:
    a = t.index('<section id="%s">' % i); b = t.index('</section>', a) + len('</section>')
    open(os.path.join(W, i + '.html'), 'w', encoding='utf-8').write(t[a:b])
    sk = sk.replace(t[a:b], '<!--%s-->' % i, 1)
open(os.path.join(W, 'skeleton.html'), 'w', encoding='utf-8').write(sk)
for f in os.listdir(W):
    if f.endswith('.html'):
        shutil.copy(os.path.join(W, f), os.path.join(W, 'orig', f))
print('sections:', ids)
