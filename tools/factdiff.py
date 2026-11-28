"""사실 누락 검사: 원본 글(코드·SVG 제외)에 있던 영문 식별자·숫자가 새 글에서 사라졌는지 봄.
usage: python3 -I tools/factdiff.py <orig.html> <new.html>
문장부호만 달라진 토큰(예: 'activity_main.xml:')도 나오므로 결과는 사람이 확인."""
import re, sys, html, collections
def toks(t):
    t = re.sub(r'<pre.*?</pre>|<svg.*?</svg>', '', t, flags=re.S)
    t = re.sub(r'<figure.*?</figure>', lambda m: ' '.join(re.findall(r'<figcaption>.*?</figcaption>', m.group(0), flags=re.S)), t, flags=re.S)
    x = html.unescape(re.sub(r'<[^>]+>', ' ', t))
    return collections.Counter(re.findall(r'[A-Za-z_@?][A-Za-z0-9_.:/@?=-]{2,}|\d+(?:\.\d+)?', x))
a, b = (toks(open(f, encoding='utf-8').read()) for f in sys.argv[1:3])
lost = sorted(k for k in a if k not in b)
print('사라진 토큰 %d개:' % len(lost), lost)
