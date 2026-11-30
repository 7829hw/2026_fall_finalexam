"""워크플로우 작업 폴더의 진행 상태 JSON과 결과 보고서 (재개·보고용, LLM 없이 파일로 판단).
usage: python3 -I tools/wf_state.py <workdir> [--compact] [--figures-detail] [--report <out.md>]

작업 폴더 구조(docs/MANUAL.md 5-5)
  plan.json                     작업 계획
  units/<uid>/source.md         원자료 전처리(pdf_prep.py)
  units/<uid>/body.html quiz.html meta.json   본문·퀴즈 조각
  units/<uid>/draft.json        작성자 보고 {"status": "done", ...}
  units/<uid>/verify.json       내용 검증 {"status": "pass"|"issues", "fixed": [...], "unresolved": [...]}
  units/<uid>/figures/          그림 manifest·조각·자체 확인 기록(tools/check_figures.py, 매뉴얼 5-6)
출력: {"plan": bool, "units": {uid: {"draft", "verify", "verified", "figures": {...}}}, "figures_ready": bool, "ready": bool}
  verified = verify.json이 pass 또는 issues(검증 1회 완료). 예전 폴더의 fail/incomplete는 미완료
  units[uid].figures = {manifest, legacy, counts, ready, errors[], pending_requests, need_work[fid...], batches[[fid...]...], source_changed[]}
  ready = 모든 단위가 초안·검증 완료이고 그림이 모두 verified/omitted (조립 가능)
  --compact : 워크플로우용 짧은 한 줄 JSON
  --report  : 단위별 검증 결과(고친 것·남은 문제)·그림 상태를 마크다운으로 저장(보고서 생성에 LLM을 쓰지 않음)"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check_figures as CF
W = sys.argv[1]
DONE = ('pass', 'issues')
def j(p):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return None
out = {'workdir': os.path.abspath(W), 'plan': os.path.exists(os.path.join(W, 'plan.json')), 'units': {}}
plan = j(os.path.join(W, 'plan.json')) or {}
uids = [u['uid'] for u in plan.get('units', [])]
ud = os.path.join(W, 'units')
if os.path.isdir(ud) and not uids: uids = sorted(os.listdir(ud))
vrs = {}
for u in uids:
    d = os.path.join(ud, u)
    files = all(os.path.exists(os.path.join(d, f)) and os.path.getsize(os.path.join(d, f)) > 0 for f in ('body.html', 'quiz.html', 'meta.json'))
    dr, vr = j(os.path.join(d, 'draft.json')) or {}, j(os.path.join(d, 'verify.json')) or {}
    vrs[u] = vr
    fs = CF.unit_state(d) if os.path.isdir(d) else {'manifest': False, 'legacy': True, 'figures': {}, 'errors': [], 'pending_requests': 0, 'counts': {}, 'ready': True, 'batches': [], 'source_changed': []}
    fsum = {'manifest': fs['manifest'], 'legacy': fs['legacy'], 'counts': fs['counts'], 'ready': fs['ready'], 'errors': fs['errors'],
            'pending_requests': fs['pending_requests'], 'source_changed': fs.get('source_changed', []), 'batches': fs.get('batches', []),
            'need_work': [k for k, v in fs['figures'].items() if v['status'] not in ('verified', 'omitted')]}
    if '--figures-detail' in sys.argv: fsum['detail'] = fs
    out['units'][u] = {'prep': os.path.exists(os.path.join(d, 'source.md')), 'draft': bool(files and dr.get('status') == 'done'),
                       'verify': vr.get('status'), 'verified': vr.get('status') in DONE,
                       'fixed': len(vr.get('fixed', []) or []), 'unresolved': len(vr.get('unresolved', []) or []), 'figures': fsum}
out['figures_ready'] = all(x['figures']['ready'] for x in out['units'].values())
out['ready'] = bool(out['units']) and out['figures_ready'] and all(x['draft'] and x['verified'] for x in out['units'].values())

if '--report' in sys.argv:
    rp = sys.argv[sys.argv.index('--report') + 1]
    L = ['# 작업 보고: %s' % (plan.get('page_title') or plan.get('subject') or W), '',
         '- 작업 폴더: `%s`' % W, '- 조립 가능: %s' % ('예' if out['ready'] else '아니오'), '']
    left = [(u, x) for u, x in vrs.items() if x.get('unresolved')]
    L += ['## 남은 문제(검증자가 근거 부족으로 고치지 않은 것)', '']
    L += ['- %s: %s' % (u, it if isinstance(it, str) else json.dumps(it, ensure_ascii=False)) for u, x in left for it in x['unresolved']] or ['- 없음']
    L += ['', '## 단위별 결과', '', '| 단위 | 초안 | 검증 | 고친 것 | 남은 문제 | 그림 |', '|---|---|---|---|---|---|']
    for u, x in out['units'].items():
        f = x['figures']
        L.append('| %s | %s | %s | %d | %d | %s |' % (u, 'O' if x['draft'] else '-', x['verify'] or '-', x['fixed'], x['unresolved'],
                 ', '.join('%s %d' % kv for kv in f['counts'].items()) if f['manifest'] else '기존 방식'))
    L += ['', '## 고친 내용', '']
    for u, x in vrs.items():
        for it in x.get('fixed', []) or []:
            L.append('- %s: %s' % (u, it if isinstance(it, str) else ' — '.join(str(it.get(k, '')) for k in ('where', 'problem', 'fix') if it.get(k))))
    os.makedirs(os.path.dirname(os.path.abspath(rp)), exist_ok=True)
    open(rp, 'w', encoding='utf-8').write('\n'.join(L) + '\n')
    print('REPORT:', rp)
elif '--compact' in sys.argv:  # 워크플로우용 짧은 형식(에이전트가 옮겨 적는 크기를 줄임)
    print(json.dumps({'plan': out['plan'], 'ready': out['ready'], 'units': {u: {'prep': x['prep'], 'draft': x['draft'], 'verify': x['verify'],
           'figures': {k: x['figures'][k] for k in ('manifest', 'ready', 'errors', 'pending_requests', 'need_work', 'batches', 'source_changed')}} for u, x in out['units'].items()}},
           ensure_ascii=False, separators=(',', ':')))
else:
    print(json.dumps(out, ensure_ascii=False, indent=1))
