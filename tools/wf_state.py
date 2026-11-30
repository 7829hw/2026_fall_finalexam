"""워크플로우 작업 폴더의 진행 상태를 JSON으로 출력 (재개용).
usage: python3 -I tools/wf_state.py <workdir>

작업 폴더 구조(docs/MANUAL.md 5장)
  plan.json                     Phase 1 작업 계획
  units/<uid>/body.html quiz.html meta.json   Phase 2 초안 조각
  units/<uid>/draft.json        작성자 보고 {"status": "done", ...}
  units/<uid>/verify.json       검증자 보고 {"status": "pass"|"fail"|"incomplete", "unverified": [...], ...}
  polish/                       Phase 4 split_sections 작업 폴더, polish/progress.json {"done": [...], "complete": bool}
  audit/round<N>/*.json         Phase 5 검증 결과, fix/round<N>.json Phase 6 수정 기록
  units/<uid>/figures/          그림 manifest·조각·검증 기록(tools/check_figures.py, 매뉴얼 5-6)
출력: {"plan": bool, "units": {uid: {"draft": bool, "verify": status|null, "figures": {...}}}, "figures_ready": bool, "polish": {...}, "audit_rounds": [...]}
  units[uid].figures = {manifest, legacy, counts{status: n}, ready, errors[], pending_requests, need_work[fid...], tiers{opus:[...]}}
  figures_ready = 모든 단위의 그림이 verified/omitted이고 placeholder 오류·미반영 요청이 없음(manifest 없는 기존 방식 단위는 통과)
  --figures-detail  : 그림별 상태 전체(check_figures.py state와 같은 내용)를 같이 출력
  --compact         : 워크플로우용 짧은 한 줄 JSON(draft·verify·그림 ready/errors/need_work/source_changed만)"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check_figures as CF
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
    fs = CF.unit_state(d) if os.path.isdir(d) else {'manifest': False, 'legacy': True, 'figures': {}, 'errors': [], 'pending_requests': 0, 'counts': {}, 'ready': True, 'batches': [], 'source_changed': []}
    fsum = {'manifest': fs['manifest'], 'legacy': fs['legacy'], 'counts': fs['counts'], 'ready': fs['ready'], 'errors': fs['errors'],
            'pending_requests': fs['pending_requests'], 'source_changed': fs.get('source_changed', []), 'need_work': [k for k, v in fs['figures'].items() if v['status'] not in ('verified', 'omitted')],
            'tiers': {'opus': [k for k, v in fs['figures'].items() if v['tier'] == 'opus']}}
    if '--figures-detail' in sys.argv: fsum['detail'] = fs
    out['units'][u] = {'draft': bool(files and dr.get('status') == 'done'), 'verify': vr.get('status'),
                       'unverified': len(vr.get('unverified', []) or []), 'unresolved': len(vr.get('unresolved', []) or []),
                       'figures': fsum}
out['figures_ready'] = all(x['figures']['ready'] for x in out['units'].values())
pg = j(os.path.join(W, 'polish', 'progress.json'))
out['polish'] = pg or {'done': [], 'complete': False}
ad = os.path.join(W, 'audit')
out['audit_rounds'] = sorted(os.listdir(ad)) if os.path.isdir(ad) else []
fd = os.path.join(W, 'fix')
out['fix_rounds'] = sorted(os.listdir(fd)) if os.path.isdir(fd) else []
if '--compact' in sys.argv:  # 워크플로우용 짧은 형식(에이전트가 옮겨 적는 크기를 줄임)
    out = {'plan': out['plan'], 'figures_ready': out['figures_ready'], 'units': {u: {'draft': x['draft'], 'verify': x['verify'],
           'figures': {k: x['figures'][k] for k in ('manifest', 'legacy', 'ready', 'errors', 'need_work', 'source_changed')}} for u, x in out['units'].items()},
           'polish': out['polish']}
    print(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
else:
    print(json.dumps(out, ensure_ascii=False, indent=1))
