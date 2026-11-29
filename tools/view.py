"""읽기용 보기: 코드(<pre>), SVG, 그림 본문을 접어서 고칠 수 있는 글만 보여 줌.
usage: python3 -I tools/view.py <workdir>/<unit>.html
보이는 글은 실제 파일과 바이트 단위로 같으므로, 여기서 복사한 문자열을 그대로 Edit에 쓸 수 있음."""
import re, sys
t = open(sys.argv[1], encoding='utf-8').read()
n = {'pre': 0, 'svg': 0, 'fig': 0}
def pre(m):
    n['pre'] += 1; return '[[CODE #%d, %d lines - 수정 금지]]' % (n['pre'], m.group(0).count('\n') + 1)
def svg(m):
    n['svg'] += 1; return '[[SVG #%d - 수정 금지]]' % n['svg']
def fig(m):
    n['fig'] += 1
    cap = re.search(r'<figcaption\b[^>]*>.*?</figcaption>', m.group(0), flags=re.S)
    return '[[FIGURE #%d 본문 - 수정 금지]]\n%s' % (n['fig'], cap.group(0) if cap else '')
t = re.sub(r'<pre.*?</pre>', pre, t, flags=re.S)
t = re.sub(r'<svg.*?</svg>', svg, t, flags=re.S)
t = re.sub(r'<figure.*?</figure>', fig, t, flags=re.S)
print(t)
