"""초안 조각을 한 페이지로 조립 (exam-build / exam-update 워크플로우의 조립 단계).
usage:
  python3 -I tools/assemble.py <workdir> <page.html>                 plan.json 전체로 새 페이지
  python3 -I tools/assemble.py <workdir> <preview.html> --only <uid>  한 단위만 미리보기(검증자 렌더 확인용, 커밋 금지 _preview_*.html)
  python3 -I tools/assemble.py <workdir> <page.html> --splice         기존 페이지에 plan.update 반영(새 장 끼우기 / 장 교체)
  공통 옵션: --template <page.html>  head(<style>)를 가져올 페이지 (기본 mobileappprogramming_finalexam.html)

<workdir>/plan.json 필요한 키 (docs/MANUAL.md 5장)
  subject, page_title, data_page, hero{d, line, scope, how?} (설명 문장은 docs/voice_sheet.md 참조)
  chapters[{id, num, title, nav, nav_small, fig_prefix, hero_dd, units[uid...]}]
  update{new_chapters[id...], replace_sections[id...], insert_before?}; chapters[].insert_before가 있으면 그 장 앞에   (--splice 때만)
<workdir>/units/<uid>/
  body.html   h3부터 시작하는 본문 조각 (section/h2/.sum 없이)
  quiz.html   details.q 들만 (h3 없이)
  meta.json   {"sum": "...", "traps": [["이거랑", "이거"], ...]}
  style.css   (선택) 이 단위에서 새로 쓴 그림용 CSS. 클래스 이름은 <uid>- 로 시작
처리
  - 같은 장의 여러 단위: 본문·퀴즈를 순서대로 잇고 .sum은 이어 붙임(통합 단계에서 2~3문장으로 다듬음)
  - 그림 번호: 장 안에서 '그림 <fig_prefix>-k'를 단위 순서대로 다시 매기고, 같은 단위 본문의 참조도 같은 표로 바꿈
  - meta 문자열: \\" 정리, 허용 인라인 태그 밖의 날것 '<'는 &lt; 로(매뉴얼 4장)
  - 퀴즈 조각에 섞여 들어온 h3는 지움(매뉴얼 4장)
그림 조각 (units/<uid>/figures/, tools/check_figures.py · 매뉴얼 5-6)
  - body.html의 <!-- FIGURE: <fid> --> 를 figures/<fid>.html 로 치환, figures/<fid>.css 를 페이지 <style>에 병합
  - 캡션·본문·퀴즈의 {{fig:<fid>}} 는 장 안 문서 순서대로 '그림 <fig_prefix>-k'로 번호를 매김(기존 인라인 그림과 섞여도 순서대로)
  - 조각 안 id가 '<fid>-'로 시작하지 않으면 접두를 붙이고 url(#…)/href="#…" 참조도 같이 바꿈. 조립 결과에 중복 id가 있으면 실패
  - 실패: 잘못된 그림 ID, 조각 없음, 검증 안 된 그림(자체 확인 통과 = verified/omitted가 아님), manifest 그림이 본문에 없음, 미해결 참조
  - 전체 조립·--splice는 단위마다 verify.json(status pass/issues, 내용 검증 1회 완료)이 있어야 함(--no-verify로 끔)
  - --only(미리보기)는 검증 전 그림도 허용: 조각이 있으면 넣고, 없으면 '그림 작성 중' 자리 표시. 마지막 줄에 FIG PENDING 개수
  - manifest가 없는 단위(기존 방식 초안)는 예전처럼 본문 안 그림을 그대로 씀"""
import json, os, re, sys, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I 실행에서도 같은 폴더의 check_figures 사용
import check_figures as CF

argv = sys.argv[1:]
def opt(name, has_val):
    if name not in argv: return None
    i = argv.index(name); v = argv[i + 1] if has_val else True
    del argv[i:i + (2 if has_val else 1)]; return v
tpl = opt('--template', True) or 'mobileappprogramming_finalexam.html'
only = opt('--only', True); splice = opt('--splice', False)
W, page = argv[0], argv[1]
plan = json.load(open(os.path.join(W, 'plan.json'), encoding='utf-8'))

INLINE_OK = re.compile(r'<(/?)(b|i|code|sub|sup|br|small|strong|em|span(?: class="k")?)\s*/?>')
def clean(s):
    s = s.replace('\\"', '"').replace('\\n', ' ')
    if '&lt;span' in s: s = html.unescape(s)
    out, i = [], 0
    for m in re.finditer(r'<[^>]*>?', s):
        out.append(s[i:m.start()]); tag = m.group(0)
        out.append(tag if INLINE_OK.fullmatch(tag) else tag.replace('<', '&lt;')); i = m.end()
    out.append(s[i:]); return ''.join(out)
def rd(p): return open(p, encoding='utf-8').read().strip() if os.path.exists(p) else ''

chapters = plan['chapters']
if only:
    chapters = [dict(c, units=[only]) for c in chapters if only in c['units']]
    if not chapters: sys.exit('ASSEMBLE: plan에 단위 %s 없음' % only)
if splice:
    up = plan.get('update', {}); want = set(up.get('new_chapters', [])) | set(up.get('replace_sections', []))
    chapters = [c for c in chapters if c['id'] in want]

ns_ids = CF.ns_ids

missing, built, css, figerr, pending, unverified = [], [], [], [], [], []
for ch in chapters:
    pre = ch.get('fig_prefix', ch['num'].lstrip('0'))
    bodies, qz, sums, traps, k = [], [], [], [], 0
    tokmap = {}
    for uid in ch['units']:
        d = os.path.join(W, 'units', uid)
        body, quiz = rd(os.path.join(d, 'body.html')), rd(os.path.join(d, 'quiz.html'))
        if not body: missing.append(uid + '/body.html')
        if not only and '--no-verify' not in sys.argv[1:] and (json.load(open(os.path.join(d, 'verify.json'), encoding='utf-8')) if os.path.exists(os.path.join(d, 'verify.json')) else {}).get('status') not in ('pass', 'issues'):
            unverified.append(uid)
        meta = json.load(open(os.path.join(d, 'meta.json'), encoding='utf-8')) if os.path.exists(os.path.join(d, 'meta.json')) else {}
        if rd(os.path.join(d, 'style.css')): css.append('/* %s */\n%s' % (uid, rd(os.path.join(d, 'style.css'))))
        # ---- 그림 조각 치환 ----
        st = CF.unit_state(d)
        if st['manifest']:
            figs = st['figures']
            for e in st['errors']:
                if only and '배치되지 않음' in e: pending.append('%s: %s' % (uid, e)); continue
                figerr.append('%s: %s' % (uid, e))
            if st['pending_requests']: (pending if only else figerr).append('%s: 반영 안 된 그림 요청 %d건(merge-requests 필요)' % (uid, st['pending_requests']))
            def put(m, d=d, figs=figs, uid=uid):
                fid = m.group(1); s = figs.get(fid)
                if not s: return m.group(0)  # unit_state가 이미 오류로 보고
                frag = rd(os.path.join(d, 'figures', fid + '.html'))
                if s['status'] not in ('verified',):
                    if not only:
                        figerr.append('%s: 그림 %s 상태 %s (자체 확인 통과 전에는 조립 불가)' % (uid, fid, s['status'])); return m.group(0)
                    pending.append('%s %s' % (fid, s['status']))
                    if not frag:
                        return '<figure class="fig" data-fig="%s" data-pending="1"><div class="cap">그림 작성 중: %s</div><figcaption><b>{{fig:%s}}</b> (작성 중)</figcaption></figure>' % (fid, fid, fid)
                fcss = rd(os.path.join(d, 'figures', fid + '.css'))
                if fcss: css.append('/* %s */\n%s' % (fid, fcss))
                return ns_ids(frag, fid)
            body = CF.PLACEHOLDER.sub(put, body)
        elif CF.PLACEHOLDER.search(body):
            figerr.append('%s: manifest.json 없이 그림 placeholder 사용' % uid)
        # ---- 그림 번호: 문서 순서대로 ({{fig:ID}} 와 기존 '그림 pre-n' 캡션 모두) ----
        mp = {}
        for m in re.finditer(r'<figcaption><b>(?:\{\{fig:([\w-]+)\}\}|그림 %s-(\d+))</b>' % re.escape(pre), body):
            if m.group(1):
                if m.group(1) not in tokmap: k += 1; tokmap[m.group(1)] = str(k)
            elif m.group(2) not in mp: k += 1; mp[m.group(2)] = str(k)
        if mp:
            body = re.sub(r'그림 %s-(\d+)(?!\d)' % re.escape(pre), lambda m: '\0%s\0' % mp.get(m.group(1), m.group(1)), body)
            body = re.sub(r'\0(\d+)\0', lambda m: '그림 %s-%s' % (pre, m.group(1)), body)
        bodies.append(body)
        qz.append(re.sub(r'<h3>.*?</h3>\s*', '', quiz, flags=re.S))
        if meta.get('sum'): sums.append(clean(meta['sum']))
        for row in meta.get('traps', []):
            if len(row) >= 2: traps.append((clean(row[0]), clean(row[1]), ch.get('trap_label', ch['nav'])))
    def tok(m):
        if m.group(1) in tokmap: return '그림 %s-%s' % (pre, tokmap[m.group(1)])
        figerr.append('%s: 그림 참조 {{fig:%s}}의 그림이 이 장 본문에 없음' % (ch['id'], m.group(1))); return m.group(0)
    bodies = [CF.TOKEN.sub(tok, x) for x in bodies]; qz = [CF.TOKEN.sub(tok, x) for x in qz]
    sec = '<!-- ============ %s ============ -->\n\n<section id="%s">\n<h2><span class="n">%s</span>%s</h2>\n' % (ch['id'].upper(), ch['id'], ch['num'], ch['title'])
    sec += '<div class="sum"><b class="t">한 줄 요약</b>%s</div>\n' % ' '.join(sums)
    sec += '\n\n'.join(bodies) + '\n</section>\n'
    qhtml = ('<h3>%s · %s</h3>\n%s' % (ch['nav'], ch['title'], '\n\n'.join(q for q in qz if q.strip()))) if any(q.strip() for q in qz) else ''
    built.append(dict(ch=ch, sec=sec, quiz=qhtml, traps=traps,
                      nav='    <li><a href="#%s">%s<small>%s</small></a></li>' % (ch['id'], ch['nav'], ch.get('nav_small', '')),
                      dl='    <dt>%s</dt><dd><a href="#%s">%s</a>%s</dd>' % (ch['nav'], ch['id'], ch['title'], (' · ' + ch['hero_dd']) if ch.get('hero_dd') else '')))
if missing: sys.exit('ASSEMBLE: 조각 없음 %s' % missing)
if unverified: sys.exit('ASSEMBLE: 내용 검증(verify.json pass/issues)이 끝나지 않은 단위 %s' % unverified)
if figerr: sys.exit('ASSEMBLE: 그림 오류\n  - ' + '\n  - '.join(figerr))
def dup_ids(s):
    ids = re.findall(r'\sid="([^"]+)"', s); return sorted({i for i in ids if ids.count(i) > 1})
def figtail():
    return (' | FIG PENDING %d: %s' % (len(pending), ', '.join(pending[:12]))) if pending else ''
TR = lambda rows: '\n'.join('<tr><td>%s</td><td>%s</td><td>%s</td></tr>' % t for t in rows)
def add_css(head):
    if not css: return head
    i = head.rindex('</style>'); return head[:i] + '\n/* ---- 워크플로우 단위별 그림 CSS ---- */\n' + '\n'.join(css) + '\n' + head[i:]

if splice:
    P = open(page, encoding='utf-8').read(); n0 = len(P)
    head_end = P.index('</head>'); P = add_css(P[:head_end]) + P[head_end:]
    for b in built:
        cid = b['ch']['id']
        m = re.search(r'(<!-- =+ %s =+ -->\s*)?<section id="%s">.*?</section>\n?' % (re.escape(cid.upper()), re.escape(cid)), P, flags=re.S)
        if m:  # replace existing chapter section; quiz/traps/nav stay (통합·검증 단계에서 맞춤)
            P = P[:m.start()] + b['sec'] + P[m.end():]
            if b['quiz']:
                qm = re.search(r'<section id="quiz">.*?</section>', P, flags=re.S)
                if qm:
                    q = qm.group(0); hm = re.search(r'<h3>%s · .*?(?=<h3>|</section>)' % re.escape(b['ch']['nav']), q, flags=re.S)
                    q = (q[:hm.start()] + b['quiz'] + '\n\n' + q[hm.end():]) if hm else q.replace('</section>', b['quiz'] + '\n</section>')
                    P = P[:qm.start()] + q + P[qm.end():]
            continue
        before = b['ch'].get('insert_before') or plan.get('update', {}).get('insert_before', 'quiz')
        anchor = re.search(r'(<!-- =+[^>]*=+ -->\s*)?<section id="%s">' % re.escape(before), P)
        if not anchor: sys.exit('ASSEMBLE: 끼울 위치 section#%s 없음' % before)
        # 기준 장의 목차 이름(예: "14장") — dl·예상 문제도 그 장 앞에 끼움
        am = re.search(r'<li><a href="#%s">([^<]+)<' % re.escape(before), P); anav = am.group(1).strip() if am else None
        P = P[:anchor.start()] + b['sec'] + '\n' + P[anchor.start():]
        P = P.replace('    <li><a href="#%s">' % before, b['nav'] + '\n    <li><a href="#%s">' % before, 1)
        if anav and '    <dt>%s</dt>' % anav in P: P = P.replace('    <dt>%s</dt>' % anav, b['dl'] + '\n    <dt>%s</dt>' % anav, 1)
        elif '<dt>공부법</dt>' in P: P = P.replace('    <dt>공부법</dt>', b['dl'] + '\n    <dt>공부법</dt>', 1)
        if b['quiz'] and '<section id="quiz">' in P:
            qs = P.index('<section id="quiz">'); qe = P.index('</section>', qs)
            hm = re.compile(r'<h3>%s · ' % re.escape(anav)).search(P, qs, qe) if anav else None
            if hm: P = P[:hm.start()] + b['quiz'] + '\n\n' + P[hm.start():]
            else: P = P[:qe] + '\n' + b['quiz'] + '\n' + P[qe:]
        if b['traps'] and '<section id="traps">' in P:
            ts = P.index('<section id="traps">'); te = P.index('</table>', ts)
            P = P[:te] + TR(b['traps']) + '\n' + P[te:]
    if dup_ids(P): sys.exit('ASSEMBLE: 중복 id %s (그림 조각 id 충돌 — 기존 페이지는 바꾸지 않음)' % dup_ids(P)[:10])
    open(page, 'w', encoding='utf-8').write(P)
    print('ASSEMBLE: OK (splice)', page, n0, '->', len(P), 'chapters=%s' % [b['ch']['id'] for b in built] + figtail()); sys.exit(0)

T = open(tpl, encoding='utf-8').read()
head = re.sub(r'<title>.*?</title>', '<title>%s 기말고사 총정리</title>' % plan['subject'], add_css(T[:T.index('<body')]), count=1)
bar = T[T.index('<header class="bar">'):T.index('</header>') + len('</header>')]
bar = re.sub(r'<h1>.*?<span class="post">', '<h1>%s<span class="post">' % plan.get('page_title', plan['subject']), bar, count=1, flags=re.S)
hero = plan['hero']
how = hero.get('how', '시험의 빈칸 문제에 나올 만한 용어를 형광펜으로 표시했다. 위의 <b>빈칸 모드</b>를 켜면 표시한 용어가 모두 가려지고, 가려진 칸을 누르면 정답이 보인다. 그림은 강의자료 슬라이드의 화면과 도식을 직접 다시 그린 것이다.')
traps = [t for b in built for t in b['traps']]
out = [head, '<body data-page="%s">\n' % (plan['data_page'] + ('-preview-' + only if only else '')), bar,
       '\n\n<div class="wrap">\n<nav class="nav" aria-label="목차">\n  <ol>\n', '\n'.join(b['nav'] for b in built),
       '\n    <li><a href="#quiz">예상 문제</a></li>\n    <li><a href="#traps">헷갈리는 것 모음</a></li>\n  </ol>\n</nav>\n\n<main>\n',
       '<div class="hero">\n  <p class="d">%s</p>\n  <p>%s</p>\n  <dl>\n    <dt>범위</dt><dd>%s</dd>\n%s\n' % (hero['d'], hero['line'], hero['scope'], '\n'.join(b['dl'] for b in built)),
       '    <dt>공부법</dt><dd>① 각 장의 “한 줄 요약” → ② 그림과 예시로 이해 → ③ 형광펜 단어 외우기 → ④ 빈칸 모드로 셀프 테스트 → ⑤ 예상 문제</dd>\n  </dl>\n',
       '  <p class="how">%s</p>\n</div>\n\n' % how, '\n'.join(b['sec'] for b in built),
        '\n<section id="quiz">\n<h2><span class="n">Q</span>예상 문제</h2>\n<p class="sub">질문을 누르면 정답이 나온다.</p>\n',
       '<div class="qbar"><button class="toggle" type="button" id="openAll">답 모두 펼치기</button><button class="toggle" type="button" id="closeAll">답 모두 접기</button></div>\n',
       '\n\n'.join(b['quiz'] for b in built if b['quiz']),
       '\n</section>\n\n<section id="traps">\n<h2><span class="n">!</span>헷갈리는 것 모음</h2>\n<p class="sub">시험 직전 5분용</p>\n<div class="tbl"><table>\n<tr><th>이거랑</th><th>이거</th><th>장</th></tr>\n',
       TR(traps), '\n</table></div>\n</section>\n<footer>\n<p><a href="index.html">← 과목 목록으로 돌아가기</a></p>\n</footer>\n</main>\n\n</div>\n\n<script src="assets/common.js"></script>\n</body>\n</html>\n']
r = ''.join(out)
if dup_ids(r): sys.exit('ASSEMBLE: 중복 id %s (그림 조각 id 충돌)' % dup_ids(r)[:10])
open(page, 'w', encoding='utf-8').write(r)
print('ASSEMBLE: OK', page, len(r), 'chapters=%d quiz=%d traps=%d figures=%d' % (len(built), r.count('class="q"'), len(traps), r.count('data-fig="')) + figtail())
