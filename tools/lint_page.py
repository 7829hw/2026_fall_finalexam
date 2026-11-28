"""페이지 정적 검사: 매뉴얼 2장(디자인)·4장(겪은 문제)의 규칙 중 다른 도구가 보지 않는 것.
usage: python3 -I tools/lint_page.py <page.html | 섹션 조각.html> [--fragment]
ERROR(반드시 0): 태그 짝, 중복 id, 목차·hero·본문 #링크 대상 없음, <img>/외부 URL/base64 그림,
  인라인 hex 색(#fff 제외), SVG 안 class가 공통 CSS 클래스와 겹침, 예상 문제 h3 중복,
  details.q 안에 summary/div.a 없음, 표 셀·요약에 날것 '<태그' 텍스트
WARN(사람이 확인): 퀴즈 질문이 '?'로 끝나지 않음, .k가 4단어 초과, 캡션 형식·번호 순서,
  figure 캡션 없음, h3 제목 형식(숫자로 시작하지 않음)
결과 마지막 줄: LINT: OK  또는  LINT: N errors"""
import re, sys, os, collections
from html.parser import HTMLParser

path = sys.argv[1]; frag = '--fragment' in sys.argv
t = open(path, encoding='utf-8').read()
here = os.path.dirname(os.path.abspath(__file__))
css = open(os.path.join(here, '..', 'assets', 'common.css'), encoding='utf-8').read()
COMMON, SVGOK = set(), set()
for sel in re.findall(r'([^{}]+)\{', re.sub(r'/\*.*?\*/|url\([^)]*\)', '', css, flags=re.S)):
    for one in sel.split(','):
        cls = set(re.findall(r'\.([a-zA-Z][\w-]*)', one))
        (SVGOK if one.strip().startswith('svg ') else COMMON).update(cls)
COMMON -= SVGOK; COMMON.discard('ln')  # .ln = 공통 SVG 선 클래스(의도된 것). stroke-width를 덮어쓰는 점만 주의
E, Wn = [], []

VOID = {'br', 'hr', 'img', 'meta', 'link', 'input', 'wbr', 'source', 'col', 'area', 'base', 'embed', 'param', 'track'}
class B(HTMLParser):
    def __init__(s): super().__init__(); s.st = []; s.bad = []
    def handle_starttag(s, tg, a):
        if tg not in VOID: s.st.append((tg, s.getpos()))
    def handle_startendtag(s, tg, a): pass
    def handle_endtag(s, tg):
        if tg in VOID: return
        if s.st and s.st[-1][0] == tg: s.st.pop()
        else: s.bad.append((tg, s.getpos()))
b = B(); b.feed(re.sub(r'<svg.*?</svg>', '', t, flags=re.S))
if b.bad or b.st: E.append('태그 짝 안 맞음: 닫힘오류 %s / 안 닫힘 %s' % (b.bad[:5], b.st[-5:]))

ids = re.findall(r'\sid="([^"]+)"', t)
dup = [i for i, c in collections.Counter(ids).items() if c > 1]
if dup: E.append('중복 id %s' % dup)
if not frag:
    for h in sorted(set(re.findall(r'href="#([^"]+)"', t))):
        if h not in ids: E.append('#링크 대상 없음: #%s' % h)
    nav = re.search(r'<nav class="nav".*?</nav>', t, flags=re.S)
    if not nav: E.append('nav.nav 없음')
    for need in ('<header class="bar">', 'id="blankBtn"', 'id="answersBtn"', 'id="themeBtn"', 'assets/common.js', 'assets/common.css'):
        if need not in t: E.append('틀 요소 없음: %s' % need)

for m in re.finditer(r'<img\b|data:image|src="https?:|url\((?!#)', re.sub(r'<head>.*?</head>', '', t, flags=re.S)):
    E.append('외부/이미지 그림 금지: %s' % t[m.start():m.start() + 60].replace('\n', ' '))
for m in re.finditer(r'style="([^"]*)"', t):
    for hx in re.findall(r'#[0-9a-fA-F]{3,8}\b', m.group(1)):
        if hx.lower() not in ('#fff', '#ffffff'): E.append('인라인 hex 색 %s (CSS 변수 사용): %s' % (hx, m.group(1)[:60]))
for m in re.finditer(r'<svg.*?</svg>', re.sub(r'<header class="bar">.*?</header>', '', t, flags=re.S), flags=re.S):
    for cl in re.findall(r'class="([^"]+)"', m.group(0)[4:]):
        for c in cl.split():
            if c in COMMON: E.append('SVG class "%s"가 공통 CSS와 겹침' % c)
    for hx in re.findall(r'(?:fill|stroke)="(#[0-9a-fA-F]{3,8})"', m.group(0)):
        if hx.lower() not in ('#fff', '#ffffff'): E.append('SVG 속성 hex 색 %s (var(--…) 사용)' % hx)

q = re.search(r'<section id="quiz">.*?</section>', t, flags=re.S)
if q:
    hs = re.findall(r'<h3>(.*?)</h3>', q.group(0))
    d = [h for h, c in collections.Counter(hs).items() if c > 1]
    if d: E.append('예상 문제 h3 중복 %s' % d)
for m in re.finditer(r'<details class="q">(.*?)</details>', t, flags=re.S):
    body = m.group(1)
    if '<summary>' not in body or 'class="a"' not in body: E.append('퀴즈 구조 불완전: %s' % re.sub(r'<[^>]+>', '', body)[:50])
    s = re.search(r'<summary>(.*?)</summary>', body, flags=re.S)
    if s:
        txt = re.sub(r'<pre.*?</pre>|<ol class="opt">.*?</ol>|<ul.*?</ul>|<div.*?</div>|<figure.*?</figure>', '', s.group(1), flags=re.S)
        txt = re.sub(r'<[^>]+>', '', txt).strip()
        if not txt.endswith('?'): Wn.append('퀴즈 질문이 ?로 안 끝남: …%s' % txt[-50:])
for m in re.finditer(r'<(td|th|div class="sum")[^>]*>(.*?)</(td|th|div)>', t, flags=re.S):
    raw = re.sub(r'<[^>]+>', '', m.group(2))
    if re.search(r'<[a-zA-Z]', raw): E.append('셀/요약에 날것 태그 텍스트: %s' % raw[:60])
for k in re.findall(r'<span class="k">(.*?)</span>', t, flags=re.S):
    w = re.sub(r'<[^>]+>', '', k).split()
    if len(w) > 4: Wn.append('.k가 %d단어: %s' % (len(w), ' '.join(w)[:50]))

for sec in re.finditer(r'<section id="([^"]+)">(.*?)</section>', t, flags=re.S):
    caps = re.findall(r'<figcaption>(.*?)</figcaption>', sec.group(2), flags=re.S)
    nums = []
    for c in caps:
        mm = re.match(r'<b>그림 ([\w.]+)-(\d+)</b> \S', c)
        if not mm: Wn.append('[%s] 캡션 형식(<b>그림 N-k</b> 설명): %s' % (sec.group(1), re.sub(r'<[^>]+>', '', c)[:40])); continue
        nums.append(int(mm.group(2)))
    if nums and nums != list(range(nums[0], nums[0] + len(nums))): Wn.append('[%s] 그림 번호가 연속이 아님 %s' % (sec.group(1), nums))
    nf = len(re.findall(r'<figure', sec.group(2)))
    if nf != len(caps): Wn.append('[%s] figure %d개 중 캡션 %d개' % (sec.group(1), nf, len(caps)))
    if sec.group(1) not in ('quiz', 'traps', 'sheet'):
        for h in re.findall(r'<h3>(.*?)</h3>', sec.group(2)):
            if not re.match(r'\s*\d', re.sub(r'<[^>]+>', '', h)): Wn.append('[%s] h3가 번호로 시작하지 않음: %s' % (sec.group(1), h[:40]))

for e in E: print('ERROR', e)
for w in Wn: print('WARN ', w)
print('LINT: OK (warn %d)' % len(Wn) if not E else 'LINT: %d errors (warn %d)' % (len(E), len(Wn)))
sys.exit(1 if E else 0)
