"""작업 단위 조각의 자동 검사를 한 번에 실행 (본문 작성·자체 검증 단계에서 쓰는 명령 하나, 매뉴얼 5-3).
usage: python3 -I tools/unit_check.py <workdir> <uid> [--figures] [--ui]
  body.html·quiz.html lint(--fragment) / tonelint 후보 수(문맥 판단용, 오류 아님) / 그림 placeholder·명세 오류 /
  --figures: 그림이 모두 verified인지와 그림 조각 정적 검사(본문 작성 중에는 빼고, 검증 단계에서 씀)
  미리보기 조립(assemble.py --only, 작성 중 그림은 자리 표시) / --ui: ui_check.js(390px·다크·빈칸·정답 펼치기)
마지막 줄: UNITCHECK: OK  또는  UNITCHECK: N errors"""
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check_figures as CF

a = sys.argv[1:]
W, uid = a[0], a[1]
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
ud = os.path.join(W, 'units', uid)
E = []
def run(cmd, timeout=300):
    try: r = subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT, timeout=timeout)
    except Exception as e: return 1, 'ERROR 실행 못 함: %s' % e
    return r.returncode, (r.stdout + r.stderr).strip()
def last(s): return (s.splitlines() or ['?'])[-1]

for f in ('body.html', 'quiz.html'):
    p = os.path.join(ud, f)
    if not os.path.exists(p): E.append('%s 없음' % f); print('ERROR %s 없음' % f); continue
    rc, out = run([sys.executable, '-I', os.path.join(HERE, 'lint_page.py'), p, '--fragment'])
    print('%s lint: %s' % (f, last(out)))
    if rc: E.append('%s lint' % f); print('\n'.join(l for l in out.splitlines() if l.startswith('ERROR')))
    rc, out = run([sys.executable, '-I', os.path.join(HERE, 'tonelint.py'), p])
    lines = out.splitlines()
    print('%s tone: %s (후보 — 문맥으로 판단)' % (f, last(out)))
    for l in lines[:-1][:12]: print('  ' + l)
st = CF.unit_state(ud)
if st['manifest']:
    for e in st['errors']: E.append(e); print('ERROR 그림 배치:', e)
    counts = st['counts']
    print('그림: %s%s' % (counts, ' / 반영 안 된 요청 %d' % st['pending_requests'] if st['pending_requests'] else ''))
    if '--figures' in a:
        bad = {k: v['status'] for k, v in st['figures'].items() if v['status'] not in ('verified', 'omitted')}
        if bad: E.append('검증 안 된 그림 %s' % bad); print('ERROR 검증 안 된 그림:', bad)
        rc, out = run([sys.executable, '-I', os.path.join(HERE, 'check_figures.py'), 'check', ud])
        print('figcheck:', last(out))
        if rc: E.append('figcheck'); print('\n'.join(l for l in out.splitlines() if l.startswith('ERROR'))[:2000])
slug = os.path.basename(os.path.normpath(W))
pv = '_preview_%s_%s.html' % (slug, uid)
rc, out = run([sys.executable, '-I', os.path.join(HERE, 'assemble.py'), W, pv, '--only', uid])
print('preview:', ' | '.join(l for l in out.splitlines() if 'ASSEMBLE' in l or 'FIG PENDING' in l or l.startswith('ERROR'))[:600])
if rc: E.append('assemble --only')
elif '--ui' in a:
    rc, out = run(['node', os.path.join(HERE, 'ui_check.js'), os.path.join(ROOT, pv), os.path.join(W, 'shots', uid)])
    print('ui:', last(out), '(스크린숏 %s)' % os.path.join(W, 'shots', uid))
    if rc: E.append('ui'); print('\n'.join(l for l in out.splitlines() if 'FAIL' in l)[:1500])
print('UNITCHECK: OK' if not E else 'UNITCHECK: %d errors' % len(E))
sys.exit(1 if E else 0)
