"""워크플로우 작업 폴더의 진행 상태를 JSON으로 출력 (재개용).
usage: python3 -I tools/wf_state.py <workdir>

작업 폴더 구조(docs/MANUAL.md 5장)
  plan.json                     Phase 1 작업 계획
  units/<uid>/body.html quiz.html meta.json   Phase 2 초안 조각
  units/<uid>/draft.json        작성자 보고 {"status": "done", ...}
  units/<uid>/verify.json       검증자 보고 {"status": "pass"|"fail"|"incomplete", "unverified": [...], ...}
  polish/                       Phase 4 split_sections 작업 폴더, polish/progress.json {"done": [...], "complete": bool}
  audit/round<N>/*.json         Phase 5 검증 결과, fix/round<N>.json Phase 6 수정 기록
출력: {"plan": bool, "units": {uid: {"draft": bool, "verify": status|null}}, "polish": {...}, "audit_rounds": [...]}"""
import json, os, sys
W = sys.argv[1]
def j(p):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return None
out = {'workdir': os.path.abspath(W), 'plan': os.path.exists(os.path.join(W, 'plan.json')), 'units': {}}
plan = j(os.path.join(W, 'plan.json')) or {}
uids = [u['uid'] for u in plan.get('units', [])]
ud = os.path.join(W, 'units')
if os.path.isdir(ud): uids += [u for u in sorted(os.listdir(ud)) if u not in uids]
for u in uids:
    d = os.path.join(ud, u)
    files = all(os.path.exists(os.path.join(d, f)) and os.path.getsize(os.path.join(d, f)) > 0 for f in ('body.html', 'quiz.html', 'meta.json'))
    dr, vr = j(os.path.join(d, 'draft.json')) or {}, j(os.path.join(d, 'verify.json')) or {}
    out['units'][u] = {'draft': bool(files and dr.get('status') == 'done'), 'verify': vr.get('status'),
                       'unverified': len(vr.get('unverified', []) or []), 'unresolved': len(vr.get('unresolved', []) or [])}
pg = j(os.path.join(W, 'polish', 'progress.json'))
out['polish'] = pg or {'done': [], 'complete': False}
ad = os.path.join(W, 'audit')
out['audit_rounds'] = sorted(os.listdir(ad)) if os.path.isdir(ad) else []
fd = os.path.join(W, 'fix')
out['fix_rounds'] = sorted(os.listdir(fd)) if os.path.isdir(fd) else []
print(json.dumps(out, ensure_ascii=False, indent=1))
