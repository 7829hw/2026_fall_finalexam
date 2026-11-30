"""조립된 페이지의 자동 검사를 한 번에 실행 (exam-build·exam-update·exam-audit·exam-polish의 마지막 단계, 매뉴얼 3-4).
usage: python3 -I tools/autocheck.py <page.html> [--out <스크린숏 폴더>] [--before <원본.html>] [--no-browser]
  lint_page.py / check_figures.py check --page / tonelint 후보 수(오류 아님) /
  render_check.js(콘솔 오류, 390px 가로 넘침) / ui_check.js(빈칸·정답 펼치기·목차·SVG 크기·다크) /
  --before: factdiff(사라진 영문 식별자·숫자, 의도된 것인지 사람이 확인)
출력은 도구마다 요약 줄과 오류 줄만. 마지막 줄: AUTOCHECK: OK  또는  AUTOCHECK: N errors"""
import os, re, subprocess, sys

a = sys.argv[1:]
page = a[0]
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
out = a[a.index('--out') + 1] if '--out' in a else os.path.join(ROOT, '.work', 'autocheck', os.path.basename(page).rsplit('.', 1)[0])
before = a[a.index('--before') + 1] if '--before' in a else None
E = []
def run(cmd, timeout=600):
    try: r = subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT, timeout=timeout)
    except Exception as e: return 1, 'ERROR 실행 못 함: %s' % e
    return r.returncode, (r.stdout + r.stderr).strip()
def last(s): return (s.splitlines() or ['?'])[-1]
def errs(s, pat='ERROR|FAIL'): return [l for l in s.splitlines() if re.search(pat, l)][:30]
PY = [sys.executable, '-I']

rc, o = run(PY + [os.path.join(HERE, 'lint_page.py'), page]); print('lint:', last(o))
if rc: E.append('lint'); print('\n'.join(errs(o)))
rc, o = run(PY + [os.path.join(HERE, 'check_figures.py'), 'check', '--page', page]); print('figcheck:', last(o))
if rc: E.append('figcheck'); print('\n'.join(errs(o)))
rc, o = run(PY + [os.path.join(HERE, 'tonelint.py'), page]); print('tone:', last(o), '(후보 — 문맥으로 판단, 오류 아님)')
if before:
    rc, o = run(PY + [os.path.join(HERE, 'factdiff.py'), before, page]); print('factdiff:', o[:1500])
if '--no-browser' not in a:
    os.makedirs(out, exist_ok=True)
    absp = os.path.abspath(page)
    rc, o = run(['node', os.path.join(HERE, 'render_check.js'), absp, out])
    bad = [l for l in o.splitlines() if 'scrollWidth' in l and ('no errors' not in l or not re.search(r'scrollWidth (\d+) \(viewport \1\)', l))]
    print('render:', 'OK' if not rc and not bad else 'FAIL', '(스크린숏 %s)' % out)
    if rc or bad: E.append('render'); print('\n'.join(bad or o.splitlines()[-5:]))
    rc, o = run(['node', os.path.join(HERE, 'ui_check.js'), absp, os.path.join(out, 'ui')]); print('ui:', last(o))
    if rc: E.append('ui'); print('\n'.join(errs(o, 'FAIL')))
print('AUTOCHECK: OK' if not E else 'AUTOCHECK: %d errors (%s)' % (len(E), ', '.join(E)))
sys.exit(1 if E else 0)
