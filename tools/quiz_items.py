"""예상 문제 목록과 검증 식별자·1차 난이도 등급 (exam-audit 퀴즈 검증 배정용, 매뉴얼 5-7).
usage: python3 -I tools/quiz_items.py <page.html | split 폴더> [--sections id,id] [--json | --compact] [--out items.json]
  모든 <details class="q">에 안정 ID를 매김: q-<섹션>-<그 섹션 안 순번 3자리>-<질문·정답 해시 6자리>
  (섹션·순번이 같아도 내용이 바뀌면 해시가 달라지므로 바뀐 문제는 새로 검증됨)
  group = 문제 바로 앞 h3(예: '7장 · 리소스'), 섹션 안 퀴즈면 그 섹션 id
1차 등급(rule_tier): 문제의 유형·필요한 추론으로 정함. 원래 정답의 신뢰도나 모델의 자신감은 쓰지 않음.
  opus   = (HARD) 계산·수식(숫자 연산, 확률·통계, 회계 분개·재무제표), 코드 실행 결과 추론, 논증 타당성, 복수 정답('모두 고르면'),
           개념 비교·이유·절차 서술
  unsure = (SOFT) '옳지 않은/해당하지 않는 것' 객관식, 그림·표 해석, 긴 정답 해설, '~하면?' 조건 추론, 또는 규칙으로 판단 불가
  haiku  = 용어 정의, 단순 빈칸, 원자료에 그대로 있는 사실 확인, 단순 객관식(맞는 것 하나)
  최종 등급(exam-audit): rule opus → opus / rule unsure → 분류 에이전트 판정(애매하면 opus) / rule haiku → 분류 에이전트가 opus로 올릴 수 있음
출력: 항목별 {qid, section, group, idx, question, answer, features[], rule_tier, reasons[]} 와 개수. 마지막 줄 QUIZ: N items"""
import hashlib, html, json, os, re, sys

a = sys.argv[1:]
src = a[0]
secs = a[a.index('--sections') + 1].split(',') if '--sections' in a else None
if os.path.isdir(src):
    pages = [(f[:-5], open(os.path.join(src, f), encoding='utf-8').read()) for f in sorted(os.listdir(src))
             if f.endswith('.html') and f != 'skeleton.html']
else:
    t = open(src, encoding='utf-8').read()
    pages = [(m.group(1), m.group(0)) for m in re.finditer(r'<section id="([^"]+)">.*?</section>', t, flags=re.S)]

txt = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
CALC = re.compile(r'계산|합계|평균|분산|표준편차|확률|기댓값|신뢰구간|p[- ]?값|z[- ]?값|t[- ]?값|회귀|상관|비율|%|이자|감가상각|분개|예측|구하|기울기|절편|적합값|잔차|MSE|RMSE|시뮬레이션|부트스트랩|표본|분포|가설|검정|차변|대변|재무상태표|손익계산서|현금흐름|잔액|금액|원가|이익|자본|부채|자산총')
CODE = re.compile(r'출력|값은\?|보이는|울리는|Logcat|실행 결과|화면에 나오는|무엇이 출력|결과는\?')
LOGIC = re.compile(r'타당|건전|논증|전제|결론|오류의 종류|오류는\?|반례|필요조건|충분조건|진리표|함축|부정은|대우|역은|이는\?')
MULTI = re.compile(r'모두 고르|모두 골|있는 대로|옳은 것을 모두|틀린 것을 모두|복수')
NEG = re.compile(r'해당하지 않는|아닌|틀린 것|옳지 않은|아닌 것|적절하지 않은|잘못된 것|거리가 먼')
WHY = re.compile(r'절차는\?|과정은\?|이유는\?|차이는\?|비교|해결 방법은\?|왜|어떻게 되는가|어떻게 달라|설명하면\?')
FIG = re.compile(r'<figure|<svg|<table|그림 \d+-\d+|표에서|그래프')
SIMPLE = re.compile(r'빈칸에 들어갈 말은\?|무엇이라고 하는가\?|라고 하는 것은\?|용어는\?|이름은\?|뜻은\?|약자|정의는\?|부르는')

HARD = ('calc', 'code', 'logic', 'multi', 'explain/compare')            # 계산·코드 추론·논증·복수 정답·개념 비교/이유 → opus
SOFT = ('code-blank', 'negative-choice', 'figure/table', 'long-answer', 'conditional')  # 분류 에이전트가 판정, 애매하면 opus
items = []
for sid, s in pages:
    if secs and sid not in secs and not any(sid == x for x in secs): continue
    group = sid; idx = 0
    for m in re.finditer(r'<h3[^>]*>(.*?)</h3>|<details class="q">(.*?)</details>', s, flags=re.S):
        if m.group(1) is not None: group = txt(m.group(1)); continue
        idx += 1; body = m.group(2)
        qm = re.search(r'<summary>(.*?)</summary>', body, flags=re.S); am = re.search(r'<div class="a">(.*)</div>', body, flags=re.S)
        q_raw, a_raw = (qm.group(1) if qm else ''), (am.group(1) if am else '')
        q, ans = txt(q_raw), txt(a_raw)
        h = hashlib.sha256((q + '|' + ans).encode('utf-8')).hexdigest()[:6]
        feats, why = [], []
        both = q_raw + ' ' + a_raw
        q_plain = txt(re.sub(r'<pre.*?</pre>|<code>.*?</code>|<ol class="opt">.*?</ol>', ' ', q_raw, flags=re.S))
        nums = re.findall(r'\d+(?:\.\d+)?', q_plain)
        asks_value = re.search(r'값은\?|얼마|몇|계산|구하|합은|금액|비율은|확률은|은\?$', q_plain)
        if CALC.search(q_plain) or (asks_value and (len(nums) >= 2 or re.search(r'\d\s*[+\-×*/÷]\s*\d', q_plain))): feats.append('calc')
        has_code = bool(re.search(r'<pre|<code', q_raw))
        if has_code and CODE.search(q_raw): feats.append('code')
        elif has_code: feats.append('code-blank')
        if LOGIC.search(q): feats.append('logic')
        if MULTI.search(q): feats.append('multi')
        if NEG.search(q): feats.append('negative-choice')
        if WHY.search(q): feats.append('explain/compare')
        if re.search(r'하면\?|되면\?', q): feats.append('conditional')
        if FIG.search(q_raw): feats.append('figure/table')
        if len(ans) > 160: feats.append('long-answer')
        if '<ol class="opt">' in q_raw or re.search(r'[①②③④⑤]', q): feats.append('choice')
        if SIMPLE.search(q): feats.append('simple-form')
        hard = [f for f in feats if f in HARD]; soft = [f for f in feats if f in SOFT]
        if hard: tier, why = 'opus', hard
        elif soft: tier, why = 'unsure', soft
        elif 'simple-form' in feats or ('choice' in feats and len(ans) <= 80): tier, why = 'haiku', [f for f in feats] or ['simple']
        else: tier, why = 'unsure', ['규칙으로 판단 불가']
        items.append({'qid': 'q-%s-%03d-%s' % (sid, idx, h), 'section': sid, 'group': group, 'idx': idx,
                      'question': q[:300], 'answer': ans[:400], 'features': feats, 'rule_tier': tier, 'reasons': why})

dup = {i['qid'] for i in items if [x['qid'] for x in items].count(i['qid']) > 1}
if '--out' in a:  # 전체 목록은 파일로(분류·검증 에이전트가 읽음)
    with open(a[a.index('--out') + 1], 'w', encoding='utf-8') as fo: json.dump({'items': items, 'duplicates': sorted(dup)}, fo, ensure_ascii=False, indent=1)
if '--compact' in a:  # 워크플로우 배정용 짧은 목록: [qid, section, group, rule_tier, features]
    print(json.dumps([[i['qid'], i['section'], i['group'], i['rule_tier'], i['features']] for i in items], ensure_ascii=False))
elif '--json' in a:
    print(json.dumps({'items': items, 'duplicates': sorted(dup)}, ensure_ascii=False))
else:
    for i in items: print('%-28s %-6s %-30s %s' % (i['qid'], i['rule_tier'], ','.join(i['features'])[:30], i['question'][:60]))
cnt = {k: sum(1 for i in items if i['rule_tier'] == k) for k in ('haiku', 'opus', 'unsure')}
print('QUIZ: %d items %s%s' % (len(items), json.dumps(cnt), (' DUPLICATE IDS %s' % sorted(dup)) if dup else ''), file=sys.stderr if ('--json' in a or '--compact' in a) else sys.stdout)
