"""워크플로우 실행 기록에서 실제 토큰과 추정 비용을 역할별·단위별로 집계 (LLM 없이, 매뉴얼 5-8).
usage: python3 -I tools/wf_cost.py <transcript 폴더> [--price haiku=0.10/0.50,sonnet=2/10,opus=4/20] [--by role|unit|model] [--json]
  transcript 폴더 = Workflow 결과의 "Transcript dir". 하위 폴더(하위 워크플로우)까지 agent-*.jsonl / agent-*.meta.json을 찾음(같은 에이전트 id는 한 번만)
  모델 호출 수 = 응답 메시지 id 수(스트리밍 조각·재기록 중복 제거), 에이전트 수 = 실행된 subagent 수
  토큰: input / cache_write(cache_creation) / cache_read / output 을 메시지 id별로 한 번만 셈
  가격: 메시지마다 실제 서빙 모델(message.model)로 매김 — claude-<family>-<major>-<minor> → 아래 PRICES, 없으면 family 기본값($/1M 입력/출력)
        비용 = 입력 단가 × (input + 1.25 × cache_write + 0.1 × cache_read) + 출력 단가 × output. 할인·요금제는 반영하지 않은 추정치
  실패: 응답 메시지가 하나도 없거나 출력 토큰이 0인 에이전트(사용자 건너뜀·API 오류·사용량 한도)를 failed로 따로 셈
  역할 = 라벨(description)의 첫 토막(scout, prep, draft, fig, verify, finish …), 단위 = 라벨 안의 u01/a01"""
import collections, glob, json, os, re, sys

a = sys.argv[1:]
if not a: print(__doc__); sys.exit(2)
D = a[0]
FAMILY = {'haiku': (0.10, 0.50), 'sonnet': (2.0, 10.0), 'opus': (4.0, 20.0), 'fable': (4.0, 20.0)}
PRICES = {('haiku', '5-5'): (0.10, 0.50), ('sonnet', '5-5'): (2.0, 10.0), ('opus', '5-5'): (4.0, 20.0)}
if '--price' in a:
    for kv in a[a.index('--price') + 1].split(','):
        k, v = kv.split('='); i, o = v.split('/'); FAMILY[k] = (float(i), float(o))
        for key in [x for x in PRICES if x[0] == k]: PRICES[key] = (float(i), float(o))
BY = a[a.index('--by') + 1] if '--by' in a else 'role'

def model_key(m):
    m = (m or '').lower()
    mm = re.search(r'(haiku|sonnet|opus|fable)-(\d+)(?:-(\d+))?', m)
    if not mm: return (next((f for f in FAMILY if f in m), '?'), '')
    return (mm.group(1), '%s-%s' % (mm.group(2), mm.group(3) or '0'))
def price(m):
    k = model_key(m)
    return PRICES.get(k) or FAMILY.get(k[0], (0.0, 0.0)), k

metas = {}
for m in sorted(glob.glob(os.path.join(D, '**', 'agent-*.meta.json'), recursive=True)):
    aid = os.path.basename(m)[len('agent-'):-len('.meta.json')]
    metas.setdefault(aid, m)   # 같은 에이전트가 여러 폴더에 있으면 한 번만
Z = lambda: {'agents': 0, 'failed': 0, 'calls': 0, 'input': 0, 'cache_write': 0, 'cache_read': 0, 'output': 0, 'cost': 0.0}
rows = collections.defaultdict(Z); tot = Z(); served = collections.Counter(); unknown = set()
for aid, m in metas.items():
    try: meta = json.load(open(m, encoding='utf-8'))
    except Exception: meta = {}
    label = str(meta.get('description') or meta.get('label') or '?')
    role = label.split(':')[0].split('#')[0]
    if role == 'fig' and ':' in label: role = 'fig:' + label.split(':')[1]
    unit = (re.search(r'\b([ua]\d{2,3})\b', label) or [None, '-'])[1]
    seen = {}
    p = os.path.join(os.path.dirname(m), 'agent-%s.jsonl' % aid)
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            try: d = json.loads(line)
            except Exception: continue
            msg = d.get('message')
            if isinstance(msg, dict) and msg.get('usage') and msg.get('id'): seen[msg['id']] = (msg['usage'], msg.get('model') or meta.get('model'))
    fam = model_key(next(iter(seen.values()))[1] if seen else meta.get('model'))[0]
    key = {'role': (fam, role), 'unit': (fam, unit), 'model': (fam, '-')}[BY]
    r = rows[key]; r['agents'] += 1; tot['agents'] += 1
    out_tok = sum(u.get('output_tokens', 0) for u, _ in seen.values())
    if not seen or not out_tok: r['failed'] += 1; tot['failed'] += 1
    for u, mm in seen.values():
        (pi, po), k = price(mm)
        if k not in PRICES: unknown.add(mm)
        served['%s-%s' % k if k[1] else k[0]] += 1
        x = {'input': u.get('input_tokens', 0), 'cache_write': u.get('cache_creation_input_tokens', 0),
             'cache_read': u.get('cache_read_input_tokens', 0), 'output': u.get('output_tokens', 0)}
        c = (pi * (x['input'] + 1.25 * x['cache_write'] + 0.1 * x['cache_read']) + po * x['output']) / 1e6
        for t in (r, tot):
            t['calls'] += 1; t['cost'] += c
            for kk, v in x.items(): t[kk] += v
out = [dict(model=k[0], key=k[1], **{kk: (round(v, 4) if kk == 'cost' else v) for kk, v in r.items()}) for k, r in sorted(rows.items(), key=lambda kv: -kv[1]['cost'])]
if '--json' in a:
    print(json.dumps({'by': BY, 'rows': out, 'total': {k: (round(v, 4) if k == 'cost' else v) for k, v in tot.items()}, 'served_models': dict(served),
                      'unpriced_models': sorted(x for x in unknown if x), 'price_per_mtok': {'%s-%s' % k: v for k, v in PRICES.items()}}, ensure_ascii=False, indent=1))
else:
    print('%-7s %-16s %4s %4s %6s %9s %10s %12s %9s %8s' % ('model', BY, 'n', 'fail', 'calls', 'input', 'cache_wr', 'cache_rd', 'output', '$est'))
    for r in out:
        print('%-7s %-16s %4d %4d %6d %9d %10d %12d %9d %8.2f' % (r['model'], r['key'][:16], r['agents'], r['failed'], r['calls'], r['input'], r['cache_write'], r['cache_read'], r['output'], r['cost']))
    print('served models:', dict(served))
    if unknown: print('가격표에 없는 버전(family 기본값으로 계산):', sorted(x for x in unknown if x))
    print('TOTAL agents %d (failed %d), calls %d, $%.2f (추정)' % (tot['agents'], tot['failed'], tot['calls'], tot['cost']))
