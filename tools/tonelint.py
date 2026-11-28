"""말투 검사(휴리스틱): 문장 끝 어미만 봄. 놓치는 것도, 잘못 잡는 것도 있으니 보조 도구로만 사용.
usage: python3 -I tools/tonelint.py <file.html>
  설명형(해요체): <p>, .eg, .ex, .tip            → 한다체(~다.)·개조식 동사(~함. ~됨.) 잡음
  정리형(개조식): li, td/th, figcaption, .cap, .sum, .exam, .trap, 퀴즈 summary/.a
                                                  → 해요체(~요.)·한다체(~다.) 잡음
  알려진 오탐: '필요/불필요'로 끝나는 개조식 줄(끝 글자 '요'), 화면 문자열 인용('안녕하세요')."""
import re, sys
from html.parser import HTMLParser
PROSE = {'eg', 'ex', 'tip'}; TERSE = {'sum', 'exam', 'trap', 'cap', 'a'}; TERSE_TAGS = {'li', 'td', 'th', 'figcaption', 'summary'}
INLINE = {'span', 'b', 'code', 'i', 'sub', 'sup', 'strong', 'a', 'small', 'u', 'em', 'br'}
class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.st = []; s.buf = []; s.out = []; s.cur = None
    def mode(s):
        for tag, cls in reversed(s.st):
            if tag == 'figure': return None
            if tag in TERSE_TAGS or cls & TERSE: return 'TERSE'
            if tag == 'p' or cls & PROSE: return 'PROSE'
        return None
    def flush(s):
        x = ''.join(s.buf).strip(); s.buf = []
        if x and s.cur: s.out.append((s.cur, x))
    def handle_starttag(s, tag, a):
        cls = set((dict(a).get('class') or '').split())
        if tag in INLINE:
            if tag != 'br': s.st.append((tag, cls))
            return
        s.flush(); s.st.append((tag, cls)); s.cur = s.mode()
    def handle_endtag(s, tag):
        if tag not in INLINE: s.flush()
        for i in range(len(s.st) - 1, -1, -1):
            if s.st[i][0] == tag: del s.st[i:]; break
        if tag not in INLINE: s.cur = s.mode()
    def handle_data(s, d): s.buf.append(d)
t = open(sys.argv[1], encoding='utf-8').read()
t = re.sub(r'<pre.*?</pre>|<svg.*?</svg>', ' ', t, flags=re.S)
p = P(); p.feed(t); p.flush()
YO = re.compile(r'(요|세요|죠)[.!]?$')
DA = re.compile(r'(한다|된다|있다|없다|이다|았다|었다|였다|진다|는다|입니다|합니다)[.!]?$')
GAE = re.compile(r'(함|됨|음|임|짐|줌|씀|냄|둠)[.!]?$')
n = 0
for mode, x in p.out:
    for sent in re.split(r'(?<=[.!?])\s+|\n+', x):
        s = sent.strip().rstrip(')').strip()
        if len(s) < 6 or not re.search(r'[가-힣]', s): continue
        if (mode == 'PROSE' and (DA.search(s) or GAE.search(s))) or (mode == 'TERSE' and (YO.search(s) or DA.search(s))):
            n += 1; print('  [%s] %s' % ('설명형→해요체' if mode == 'PROSE' else '정리형→개조식', s[-110:]))
print('TONE: %d건' % n)
