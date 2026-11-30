"""워크플로우 실행 기록에서 모델별·역할별 실제 토큰 수와 비용 추정을 뽑음(전후 비교용, 매뉴얼 5-8).
usage: python3 -I tools/wf_cost.py <워크플로우 transcript 폴더> [--price haiku=0.10/0.50,sonnet=2/10,opus=4/20] [--json]
  transcript 폴더 = Workflow 결과의 "Transcript dir"(agent-*.jsonl, agent-*.meta.json이 있는 곳)
  토큰: 에이전트 대화 기록의 usage를 메시지 id별로 한 번만 셈(input, cache 쓰기, cache 읽기, output)
  비용: 입력 단가 × (input + 1.25 × cache 쓰기 + 0.1 × cache 읽기) + 출력 단가 × output  ($/1M 토큰, 기본값은 Claude Haiku 5.5 / Sonnet 5.5 / Opus 5.5
        공식 가격 — 실제 서빙 모델은 출력의 served_models로 확인하고, 다르면 --price로 바꿈). 할인·요금제는 반영하지 않은 추정치"""
import collections, glob, json, os, sys

a = sys.argv[1:]
D = a[0]
price = {'haiku': (0.10, 0.50), 'sonnet': (2.0, 10.0), 'opus': (4.0, 20.0)}
if '--price' in a:
    for kv in a[a.index('--price') + 1].split(','):
        k, v = kv.split('='); i, o = v.split('/'); price[k] = (float(i), float(o))
rows = collections.defaultdict(lambda: {'agents': 0, 'input': 0, 'cache_write': 0, 'cache_read': 0, 'output': 0})
served = collections.Counter()
for m in sorted(glob.glob(os.path.join(D, 'agent-*.meta.json'))):
    meta = json.load(open(m, encoding='utf-8')); aid = os.path.basename(m)[len('agent-'):-len('.meta.json')]
    seen = {}
    p = os.path.join(D, 'agent-%s.jsonl' % aid)
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            try: d = json.loads(line)
            except Exception: continue
            msg = d.get('message')
            if isinstance(msg, dict) and msg.get('usage') and msg.get('id'): seen[msg['id']] = (msg['usage'], msg.get('model'))
    role = ':'.join(str(meta.get('description', '?')).split(':')[:2])
    r = rows[(meta.get('model') or '?', role)]; r['agents'] += 1
    for u, mm in seen.values():
        r['input'] += u.get('input_tokens', 0); r['cache_write'] += u.get('cache_creation_input_tokens', 0)
        r['cache_read'] += u.get('cache_read_input_tokens', 0); r['output'] += u.get('output_tokens', 0); served[mm] += 1
tot = collections.defaultdict(lambda: collections.Counter())
out = []
for (mdl, role), r in sorted(rows.items()):
    pi, po = price.get(mdl, (0, 0))
    cost = (pi * (r['input'] + 1.25 * r['cache_write'] + 0.1 * r['cache_read']) + po * r['output']) / 1e6
    out.append(dict(model=mdl, role=role, **r, cost=round(cost, 4)))
    t = tot[mdl]; t['agents'] += r['agents']; t['cost'] += cost
    for k in ('input', 'cache_write', 'cache_read', 'output'): t[k] += r[k]
summary = {m: {k: (round(v, 4) if k == 'cost' else v) for k, v in t.items()} for m, t in tot.items()}
if '--json' in a:
    print(json.dumps({'rows': out, 'by_model': summary, 'served_models': dict(served), 'price_per_mtok': price}, ensure_ascii=False, indent=1))
else:
    print('%-7s %-14s %4s %9s %10s %12s %9s %8s' % ('model', 'role', 'n', 'input', 'cache_wr', 'cache_rd', 'output', '$est'))
    for r in out:
        print('%-7s %-14s %4d %9d %10d %12d %9d %8.2f' % (r['model'], r['role'][:14], r['agents'], r['input'], r['cache_write'], r['cache_read'], r['output'], r['cost']))
    print('by model:', json.dumps(summary, ensure_ascii=False))
    print('served models:', dict(served))
    print('TOTAL $%.2f (추정, 가격표: %s)' % (sum(t['cost'] for t in tot.values()), price))
