"""작업 단위 원자료 전처리: PDF 쪽 글을 한 번만 추출해 재사용하고, 이미지로 봐야 할 쪽만 표시 (매뉴얼 5-5, 5-6).
usage: python3 -I tools/pdf_prep.py <unitdir> <a.pdf> <시작-끝> [--transcripts f ...] [--practice d ...]
결과: <unitdir>/source.md
  - 쪽마다 "## p.N" + pdftotext -layout 글(쪽 번호 = PDF 쪽 번호, 출처 표기에 그대로 씀)
  - [시각] 표시 쪽: 이미지가 있거나, 글이 거의 없거나(그림·스캔), 짧은 라벨 줄이 많거나(도식), 수식 기호가 많은 쪽 → Read로 이미지 확인
  - 녹취록에서 교수가 강조한 줄("시험", "중요", "꼭", "나온", "외우", "범위")과 앞뒤 한 줄(파일:줄)
  - 실습자료 파일 목록
마지막 줄: PREP: OK (N쪽, 시각 M쪽: 3,7,…)  — 이미 source.md가 있고 PDF가 그대로면 다시 만들지 않음(재사용)"""
import json, os, re, subprocess, sys

a = sys.argv[1:]
if len(a) < 3: print(__doc__); sys.exit(2)
ud, pdf, rng = a[0], a[1], a[2]
def opt_list(name):
    if name not in a: return []
    i = a.index(name) + 1; out = []
    while i < len(a) and not a[i].startswith('--'): out.append(a[i]); i += 1
    return out
trans, prac = opt_list('--transcripts'), opt_list('--practice')
lo, _, hi = rng.partition('-'); lo = int(lo); hi = int(hi or lo)
os.makedirs(ud, exist_ok=True)
outp, metap = os.path.join(ud, 'source.md'), os.path.join(ud, 'source.json')
st = os.stat(pdf)
key = '%s|%d|%d|%s|%s|%s' % (os.path.abspath(pdf), st.st_size, int(st.st_mtime), rng, ','.join(trans), ','.join(prac))
try: old = json.load(open(metap, encoding='utf-8'))
except Exception: old = {}
if old.get('key') == key and os.path.exists(outp) and '--force' not in a:
    print('PREP: OK (재사용, %d쪽, 시각 %d쪽: %s)' % (old['pages'], len(old['visual']), ','.join(map(str, old['visual'])))); sys.exit(0)

FORMULA = re.compile(r'[∑∫√≤≥≠±×÷∂∞≈πσμλΣΔ^]|\b[a-z]\s*=\s*[-\d(]')
def images_per_page():
    r = subprocess.run(['pdfimages', '-list', '-f', str(lo), '-l', str(hi), pdf], capture_output=True, text=True).stdout
    cnt = {}
    for line in r.splitlines()[2:]:
        p = line.split()
        if len(p) > 4 and p[0].isdigit() and int(p[3]) >= 80 and int(p[4]) >= 80: cnt[int(p[0])] = cnt.get(int(p[0]), 0) + 1
    return cnt
imgs = images_per_page()
parts, visual = [], []
for n in range(lo, hi + 1):
    t = subprocess.run(['pdftotext', '-layout', '-f', str(n), '-l', str(n), pdf, '-'], capture_output=True, text=True).stdout
    lines = [l.rstrip() for l in t.splitlines() if l.strip()]
    chars = len(''.join(l.strip() for l in lines))
    short = sum(1 for l in lines if len(l.strip()) <= 12)
    why = []
    if imgs.get(n): why.append('이미지 %d' % imgs[n])
    if chars < 150: why.append('글 적음')
    if len(lines) >= 6 and short / len(lines) > 0.5: why.append('라벨 많음')
    if len(FORMULA.findall(t)) >= 4: why.append('수식')
    if why: visual.append(n)
    parts.append('## p.%d%s\n%s\n' % (n, ' [시각: %s]' % ', '.join(why) if why else '', re.sub(r' {3,}', '   ', '\n'.join(lines))))
head = ['# 원자료: %s %s쪽' % (pdf, rng),
        '이미지로 확인할 쪽(그림·표·수식·스캔 추정): %s' % (', '.join(map(str, visual)) or '없음'),
        '나머지 쪽은 아래 글로 읽음. 글이 깨졌거나 표·코드 배치가 의심되는 쪽만 이미지로 다시 봄.', '']
tail = []
if trans:
    KEY = re.compile(r'시험|중요|꼭|나온|나와|외우|외워|범위')
    hits = []
    for f in trans:
        try: L = open(f, encoding='utf-8', errors='replace').read().splitlines()
        except Exception as e: hits.append('- %s: 읽지 못함(%s)' % (f, e)); continue
        for i, l in enumerate(L):
            if KEY.search(l): hits.append('- %s:%d  %s' % (os.path.basename(f), i + 1, ' / '.join(x.strip() for x in L[max(0, i - 1):i + 2] if x.strip())[:300]))
    tail += ['## 녹취록 강조 (%d곳)' % len(hits)] + hits[:80] + ([''] if len(hits) <= 80 else ['- … %d곳 더(파일에서 grep)' % (len(hits) - 80), ''])
if prac:
    tail.append('## 실습자료 파일')
    for d in prac:
        if os.path.isdir(d):
            for root, _, fs in os.walk(d):
                for f in sorted(fs):
                    if not re.search(r'\.(png|jpg|jpeg|gif|webp|jar|class|bin|so|zip)$', f, re.I): tail.append('- ' + os.path.join(root, f))
        else: tail.append('- ' + d)
open(outp, 'w', encoding='utf-8').write('\n'.join(head) + '\n' + '\n'.join(parts) + '\n'.join(tail) + '\n')
json.dump({'key': key, 'pages': hi - lo + 1, 'visual': visual}, open(metap, 'w', encoding='utf-8'))
print('PREP: OK (%d쪽, 시각 %d쪽: %s)' % (hi - lo + 1, len(visual), ','.join(map(str, visual))))
