"""통합(말투·서술 방식) 작업의 가드 + 절별 프로필.
usage: python3 -I tools/guard.py <workdir> <unit>     (<workdir>/orig/<unit>.html 과 비교)
GUARD (반드시 OK): 코드 <pre>, 그림 본문(figcaption 제외), .formula 상자 내용이 원본과 같고 순서도 같음 /
  .k(빈칸 용어) 목록이 같음(위치 이동은 허용) / 퀴즈 <details class="q"> 개수 같음 / 태그 짝이 맞음.
PROFILE: h3마다 시작 요소, 문단·목록·코드·그림·상자 수, 가장 긴 문단 길이 → 장끼리 서술 방식 비교용."""
import re, sys, os, collections
from html.parser import HTMLParser
W, u = sys.argv[1], sys.argv[2]
new = open(os.path.join(W, u + '.html'), encoding='utf-8').read()
old = open(os.path.join(W, 'orig', u + '.html'), encoding='utf-8').read()
errs = []
def same(name, f):
    a, b = f(old), f(new)
    if a != b: errs.append('%s 변경됨 (%d -> %d)' % (name, len(a), len(b)))
same('코드 <pre>', lambda t: re.findall(r'<pre.*?</pre>', t, flags=re.S))
same('그림 본문', lambda t: [re.sub(r'<figcaption\b[^>]*>.*?</figcaption>', '', f, flags=re.S) for f in re.findall(r'<figure.*?</figure>', t, flags=re.S)])
same('.formula', lambda t: re.findall(r'<div class="formula">(.*?)</div>', t, flags=re.S))
K = lambda t: collections.Counter(re.findall(r'<span class="k">(.*?)</span>', t, flags=re.S))
if K(new) != K(old): errs.append('.k 빠짐 %s / 추가 %s' % (dict(K(old) - K(new)), dict(K(new) - K(old))))
if new.count('class="q"') != old.count('class="q"'): errs.append('퀴즈 개수 변경')
VOID = {'br', 'hr', 'img', 'meta', 'link', 'input', 'wbr', 'source', 'col', 'area', 'base', 'embed', 'param', 'track'}
class B(HTMLParser):
    def __init__(s): super().__init__(); s.st = []; s.bad = []
    def handle_starttag(s, t, a):
        if t not in VOID: s.st.append(t)
    def handle_startendtag(s, t, a): pass
    def handle_endtag(s, t):
        if t in VOID: return
        if s.st and s.st[-1] == t: s.st.pop()
        else: s.bad.append((t, s.getpos()))
b = B(); b.feed(re.sub(r'<svg.*?</svg>', '', new, flags=re.S))
if b.bad or b.st: errs.append('태그 짝 안 맞음 %s open=%s' % (b.bad[:5], b.st[-5:]))
print('GUARD:', 'OK' if not errs else '\n  - ' + '\n  - '.join(errs))
t = re.sub(r'<pre.*?</pre>', '<PRE>', new, flags=re.S); t = re.sub(r'<figure.*?</figure>', '<FIG>', t, flags=re.S)
secs = re.split(r'<h3>', t)[1:]; opens = collections.Counter(); rows = []
for s in secs:
    title, body = s.split('</h3>', 1)
    m = re.match(r'\s*<(\w+)(?: class="([\w ]+)")?', body)
    op = (m.group(1) + ('.' + m.group(2) if m.group(2) else '')) if m else '?'
    opens[op] += 1; c = lambda p: len(re.findall(p, body))
    pl = [len(re.sub(r'<[^>]+>', '', p)) for p in re.findall(r'<p>(.*?)</p>', body, flags=re.S)]
    rows.append('  %-40s open=%-9s p=%d li=%d code=%d fig=%d ex=%d exam=%d trap=%d maxP=%d chars=%d' % (
        re.sub(r'<[^>]+>', '', title)[:40], op, len(pl), c(r'<li[ >]'), c('<PRE>'), c('<FIG>'),
        c('class="ex"'), c('class="exam"'), c('class="trap"'), max(pl or [0]), len(re.sub(r'<[^>]+>', '', body))))
print('PROFILE: h3=%d openers=%s' % (len(secs), dict(opens)))
print('\n'.join(rows))
