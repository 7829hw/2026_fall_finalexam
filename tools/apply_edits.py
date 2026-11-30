"""여러 검증자가 같은 파일(예: 예상 문제 섹션)에 낸 수정을 순서대로 적용 (exam-audit fix 모드, 동시 편집 방지).
usage: python3 -I tools/apply_edits.py <file.html> <edits.json> [<edits.json> ...]
  edits.json = {"edits": [{"old": "파일에 정확히 한 번 있는 문자열", "new": "바꿀 문자열", "why": "근거"}]}
  old가 0번 또는 2번 이상 나오면 그 수정은 건너뛰고 SKIP으로 보고(파일을 망가뜨리지 않음)
마지막 줄: EDITS: <적용> applied, <건너뜀> skipped"""
import json, sys

path, files = sys.argv[1], sys.argv[2:]
t = open(path, encoding='utf-8').read()
ok = skip = 0
for f in files:
    try: edits = json.load(open(f, encoding='utf-8')).get('edits', [])
    except Exception as e: print('SKIP %s: JSON 오류 %s' % (f, e)); skip += 1; continue
    for e in edits:
        n = t.count(e.get('old', '')) if e.get('old') else 0
        if n != 1: print('SKIP %s: old가 %d번 나옴: %s' % (f, n, (e.get('old') or '')[:80])); skip += 1; continue
        t = t.replace(e['old'], e.get('new', ''), 1); ok += 1
open(path, 'w', encoding='utf-8').write(t)
print('EDITS: %d applied, %d skipped' % (ok, skip))
