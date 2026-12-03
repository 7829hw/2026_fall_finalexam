"""그림 재구성 도구 (exam-units 워크플로우의 그림 단계, docs/MANUAL.md 5-6).
usage:
  python3 -I tools/check_figures.py validate <unitdir> [--refresh]    manifest.json 검증·정규화 → MANIFEST: OK. 쪽 해시는 처음 또는 --refresh(그림 명세를 다시 확인함)일 때만 기록
  python3 -I tools/check_figures.py merge-requests <unitdir>          figures/requests/*.json(본문 작성자의 new/fix/omit 요청)을 manifest에 반영
  python3 -I tools/check_figures.py state <workdir|unitdir> [--write] [--uid u01] [--json | --compact]
                                                                      그림별 상태와 작업 묶음(batches). --compact: 워크플로우용 짧은 형식
  python3 -I tools/check_figures.py stamp <unitdir> <fid> [--model m] [--note 글] [--no-render]
                                                                      자체 확인 기록: 정적 검사(check)와 렌더 검사(fig_render.js)를 직접 실행하고
                                                                      결과·해시를 <fid>.build.json에 찍음. 둘 다 통과해야 verified
  python3 -I tools/check_figures.py extract <unitdir> <fid>           method=reuse 그림을 기존 섹션에서 조각으로 옮김(번호→{{fig:ID}}, id 접두)
  python3 -I tools/check_figures.py check <unitdir> [fid ...]         그림 조각 정적 검사 → FIGCHECK: OK / N errors
  python3 -I tools/check_figures.py check --page <page.html>          조립된 페이지 검사(미해결 placeholder, 그림 ID 중복, 깨진 SVG 참조)

파일 (units/<uid>/figures/)
  manifest.json        {"uid", "chapter_id", "figures": [spec...]}  — 그림 명세. 본문 작성자와 그림 작성자가 함께 참조
  <fid>.html           <figure class="fig" data-fig="<fid>"> … <figcaption><b>{{fig:<fid>}}</b> 설명</figcaption></figure>
  <fid>.css            (선택) 이 그림 전용 CSS. 클래스 이름은 <fid>- 로 시작
  <fid>.build.json     자체 확인 기록 {ok, errors, render, spec_hash, page_hash, frag_hash, attempts, history[]}
  requests/<who>.json  {"requests": [{kind: new|fix|omit, ...}]}  → merge-requests 후 requests/done/ 로 이동
  progress.json        state --write 결과(사람·재개용 요약, 판단은 항상 다시 계산)
상태: omitted / todo(조각 없음) / stale(명세·원자료 쪽·조각이 기록 뒤 바뀜, 또는 기록 없음) / failed(자체 확인 실패) / verified
  (예전 작업 폴더의 <fid>.verify.json이 pass이고 해시가 지금과 같으면 verified로 읽음)"""
import hashlib, html, json, os, re, subprocess, sys, xml.etree.ElementTree as ET

ID_RE = re.compile(r'^[a-z][a-z0-9]*-u\d{2,3}-fig\d{2,3}[a-z]?$')  # 01~ 명세, 51~ 본문 작성자 요청, 8x~ 검증자 추가
TYPES = ['flowchart', 'architecture', 'class-diagram', 'directory-tree', 'lifecycle', 'state-diagram', 'mobile-screen',
         'ui-component', 'math', 'stat-graph', 'table', 'financial-statement', 'code-output', 'other']
METHODS = ['svg', 'html-mockup', 'html-table', 'python-svg', 'python-graph', 'reuse']
DIFF = ['low', 'mid', 'high']
WEIGHT = {'low': 1, 'mid': 2, 'high': 4}
BATCH_CAP, BATCH_MAX = 6, 6          # 한 그림 작성자 묶음: 난이도 가중치 합 6, 최대 6개
REQUIRED = ['id', 'page', 'locator', 'type', 'title', 'purpose', 'method', 'difficulty']
SPEC_KEYS = ['id', 'pdf', 'page', 'locator', 'type', 'title', 'purpose', 'must_text', 'must_numbers', 'elements', 'relations',
             'arrows', 'axes', 'legend', 'data', 'method', 'difficulty', 'reuse_from', 'feedback', 'placement']


def jload(p, default=None):
    try:
        with open(p, encoding='utf-8') as f: return json.load(f)
    except Exception: return default


def jsave(p, obj):
    os.makedirs(os.path.dirname(p) or '.', exist_ok=True)
    tmp = p + '.tmp%d' % os.getpid()
    with open(tmp, 'w', encoding='utf-8') as f: json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, p)


def sha(b):
    return hashlib.sha256(b if isinstance(b, bytes) else b.encode('utf-8')).hexdigest()[:16]


def figdir(ud): return os.path.join(ud, 'figures')


def pint(x):
    try: return int(x)
    except Exception: return 0


def read(p):
    return open(p, encoding='utf-8').read() if os.path.exists(p) else ''


# ---------- hashes ----------
def spec_hash(f):
    return sha(json.dumps({k: f.get(k) for k in SPEC_KEYS}, ensure_ascii=False, sort_keys=True))


def frag_hash(ud, fid):
    fd = figdir(ud)
    return sha(read(os.path.join(fd, fid + '.html')) + '\n/*css*/\n' + read(os.path.join(fd, fid + '.css')) + '\n#py\n' + read(os.path.join(fd, 'src', fid + '.py')))


def page_hash(ud, pdf, page):
    """원자료 쪽의 글자 + 저해상도 렌더 해시. 같은 PDF·쪽이면 캐시 사용(크기·수정 시각이 키)."""
    if not pdf or not os.path.exists(pdf): return 'missing'
    try: page = int(page)
    except Exception: return 'bad-page'
    st = os.stat(pdf); key = '%s|%d|%d|%d' % (os.path.abspath(pdf), st.st_size, int(st.st_mtime), page)
    cp = os.path.join(figdir(ud), '.pagehash.json'); cache = jload(cp, {}) or {}
    if key in cache: return cache[key]
    info = subprocess.run(['pdfinfo', pdf], capture_output=True, text=True).stdout
    mm = re.search(r'Pages:\s+(\d+)', info)
    if not mm or not (1 <= page <= int(mm.group(1))): return 'bad-page'
    txt = subprocess.run(['pdftotext', '-layout', '-f', str(page), '-l', str(page), pdf, '-'], capture_output=True).stdout
    img = subprocess.run(['pdftoppm', '-r', '24', '-gray', '-f', str(page), '-l', str(page), '-png', pdf], capture_output=True).stdout
    h = sha(txt + b'|' + img)
    cache[key] = h
    try: jsave(cp, cache)
    except Exception: pass
    return h


def manifest(ud):
    return jload(os.path.join(figdir(ud), 'manifest.json'))


# ---------- validate ----------
def validate(ud, refresh=False):
    mp = os.path.join(figdir(ud), 'manifest.json'); m = jload(mp)
    errs = []
    if m is None: return ['manifest.json 없음 또는 JSON 오류: %s' % mp]
    uid = m.get('uid') or os.path.basename(os.path.normpath(ud))
    m['uid'] = uid
    figs = m.get('figures')
    if not isinstance(figs, list): return ['figures 배열 없음']
    seen = set()
    for f in figs:
        fid = f.get('id', '?')
        for k in REQUIRED:
            if f.get(k) in (None, ''): errs.append('%s: 필수 항목 %s 없음' % (fid, k))
        if not ID_RE.match(str(fid)): errs.append('%s: ID 형식은 <chapter_id>-<uid>-figNN (예: ch12-u03-fig01)' % fid)
        elif '-%s-' % uid not in fid: errs.append('%s: ID에 단위 %s가 들어가야 함' % (fid, uid))
        if fid in seen: errs.append('%s: ID 중복' % fid)
        seen.add(fid)
        if f.get('type') not in TYPES: errs.append('%s: type은 %s 중 하나' % (fid, '/'.join(TYPES)))
        if f.get('method') not in METHODS: errs.append('%s: method는 %s 중 하나' % (fid, '/'.join(METHODS)))
        if f.get('difficulty') not in DIFF: errs.append('%s: difficulty는 low/mid/high' % fid)
        if f.get('method') == 'reuse' and not f.get('reuse_from'): errs.append('%s: method=reuse면 reuse_from 필요' % fid)
        f.setdefault('pdf', m.get('pdf', ''))
        for k in ('must_text', 'must_numbers', 'elements', 'relations', 'legend', 'feedback'):
            f.setdefault(k, [])
        f.setdefault('placement', 'placed')
        f.setdefault('requested_by', 'discovery')
        if f.get('pdf'):
            h = page_hash(ud, f['pdf'], f.get('page'))
            if h in ('missing', 'bad-page'): errs.append('%s: 원자료 %s %s쪽을 찾을 수 없음' % (fid, f['pdf'], f.get('page')))
            # 기록된 쪽 해시는 명세를 다시 확인할 때(--refresh, 그림 탐색 단계)만 갱신 → 그 전까지 source_changed가 남음
            elif refresh or not f.get('page_hash'): f['page_hash'] = h
        else:
            errs.append('%s: 원자료 pdf 경로 없음' % fid)
    if not errs:
        jsave(mp, m)
    return errs


# ---------- requests ----------
def merge_requests(ud):
    rd = os.path.join(figdir(ud), 'requests'); m = manifest(ud)
    out = []
    if not os.path.isdir(rd): return ['요청 없음']
    if m is None: return ['ERROR manifest.json 없음']
    byid = {f['id']: f for f in m['figures']}
    os.makedirs(os.path.join(rd, 'done'), exist_ok=True)
    for name in sorted(os.listdir(rd)):
        p = os.path.join(rd, name)
        if not name.endswith('.json') or not os.path.isfile(p): continue
        r = jload(p)
        if r is None: out.append('ERROR %s: JSON 오류' % name); continue
        who = name[:-5]
        for q in r.get('requests', []):
            k = q.get('kind')
            if k == 'new':
                s = dict(q.get('spec') or {})
                fid = s.get('id')
                if not fid or fid in byid: out.append('ERROR new %s: ID 없음 또는 중복(다른 번호 사용) — 반영 안 함' % fid); continue
                s.setdefault('requested_by', who); s.setdefault('placement', 'placed'); s.setdefault('pdf', m.get('pdf', ''))
                bad = spec_errors(ud, m['uid'], s)
                if bad: out.append('ERROR new %s: 명세 오류 — 반영 안 함: %s' % (fid, '; '.join(bad))); continue
                m['figures'].append(s); byid[fid] = s; out.append('new %s (%s)' % (fid, who))
            elif k == 'fix':
                f = byid.get(q.get('id'))
                if not f: out.append('ERROR fix %s: manifest에 없음' % q.get('id')); continue
                f.setdefault('feedback', []).append({'from': who, 'problem': q.get('problem', ''), 'evidence': q.get('evidence', ''),
                                                     'semantic': bool(q.get('semantic'))})
                if q.get('patch'):  # 명세 보정(예: must_text 추가)
                    for kk, vv in q['patch'].items():
                        if kk in SPEC_KEYS and kk != 'id': f[kk] = vv
                out.append('fix %s (%s)%s' % (f['id'], who, ' semantic' if q.get('semantic') else ''))
            elif k == 'omit':
                f = byid.get(q.get('id'))
                if not f: out.append('ERROR omit %s: manifest에 없음' % q.get('id')); continue
                f['placement'] = 'omitted'; f['omit_reason'] = q.get('reason', '')
                out.append('omit %s (%s): %s' % (f['id'], who, q.get('reason', '')))
            elif k == 'restore':
                f = byid.get(q.get('id'))
                if f: f['placement'] = 'placed'; out.append('restore %s' % f['id'])
            else:
                out.append('ERROR 알 수 없는 요청 %s' % k)
        n = 1
        while os.path.exists(os.path.join(rd, 'done', '%s.%d.json' % (who, n))): n += 1
        os.replace(p, os.path.join(rd, 'done', '%s.%d.json' % (who, n)))
    jsave(os.path.join(figdir(ud), 'manifest.json'), m)
    errs = validate(ud)
    return out + ['ERROR ' + e for e in errs]


def spec_errors(ud, uid, f):
    """새 그림 요청 하나의 명세 검사(잘못된 요청이 manifest 전체를 망가뜨리지 않게 반영 전에 거름)."""
    fid, e = f.get('id', '?'), []
    for k in REQUIRED:
        if f.get(k) in (None, ''): e.append('필수 항목 %s 없음' % k)
    if not ID_RE.match(str(fid)) or '-%s-' % uid not in str(fid): e.append('ID 형식(<chapter_id>-%s-figNN)' % uid)
    if f.get('type') not in TYPES: e.append('type')
    if f.get('method') not in METHODS: e.append('method')
    if f.get('difficulty') not in DIFF: e.append('difficulty')
    if page_hash(ud, f.get('pdf'), f.get('page')) in ('missing', 'bad-page'): e.append('원자료 쪽 %s %s' % (f.get('pdf'), f.get('page')))
    return e


# ---------- static fragment check ----------
_COMMON = None
def common_classes():
    global _COMMON
    if _COMMON is None:
        here = os.path.dirname(os.path.abspath(__file__))
        css = read(os.path.join(here, '..', 'assets', 'common.css'))
        _COMMON = set()
        for sel in re.findall(r'([^{}]+)\{', re.sub(r'/\*.*?\*/|url\([^)]*\)', '', css, flags=re.S)):
            if not sel.strip().startswith('svg '): _COMMON.update(re.findall(r'\.([a-zA-Z][\w-]*)', sel))
        _COMMON.discard('ln')
    return _COMMON


NAMED_OK = {'url', 'var', 'none', 'currentcolor', 'transparent', 'inherit', '#fff', '#ffffff', 'white'}


def norm_text(s):
    s = html.unescape(re.sub(r'<[^>]+>', ' ', s))
    return re.sub(r'\s+', '', s).lower()


def check_fragment(ud, f):
    """조각 하나의 정적 검사. (errors, warns)"""
    fid = f['id']; fd = figdir(ud)
    t = read(os.path.join(fd, fid + '.html')); css = read(os.path.join(fd, fid + '.css'))
    E, W = [], []
    if not t.strip(): return ['%s: 조각 파일 없음' % fid], []
    figs = re.findall(r'<figure\b', t)
    if len(figs) != 1 or not t.strip().startswith('<figure'): E.append('%s: 조각은 <figure> 하나여야 함' % fid)
    if not re.search(r'<figure\b[^>]*\bdata-fig="%s"' % re.escape(fid), t): E.append('%s: <figure data-fig="%s"> 없음' % (fid, fid))
    caps = re.findall(r'<figcaption>(.*?)</figcaption>', t, flags=re.S)
    if len(caps) != 1 or not re.match(r'<b>\{\{fig:%s\}\}</b> \S' % re.escape(fid), caps[0] if caps else ''):
        E.append('%s: 캡션은 <figcaption><b>{{fig:%s}}</b> 설명</figcaption> 하나' % (fid, fid))
    if re.search(r'그림 \d+-\d+', t): W.append('%s: 조각 안에 고정 그림 번호(그림 N-k) — {{fig:ID}} 사용' % fid)
    for m in re.finditer(r'<img\b|<image\b|data:[a-z]+/|https?://(?!www\.w3\.org)|<foreignObject\b|<script\b|<iframe\b', t, flags=re.I):
        E.append('%s: 금지 요소(래스터·외부·스크립트): %s' % (fid, t[m.start():m.start() + 40].replace('\n', ' ')))
    if re.search(r'url\(\s*["\']?(?!#)', t + css): E.append('%s: url(...) 외부 참조 금지(url(#id)만 허용)' % fid)
    # 색: CSS 변수만(흰 글자 #fff 허용)
    for m in re.finditer(r'(?:fill|stroke|stop-color|color|background(?:-color)?)\s*[:=]\s*"?\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|[a-zA-Z]+)\b', t + '\n' + css):
        v = m.group(1).lower()
        if v.startswith('var') or v in NAMED_OK: continue
        if v.startswith('rgba(0,0,0') or v.startswith('rgba(0, 0, 0'): continue  # 반투명 그림자(공통 CSS와 같은 방식)
        E.append('%s: 색은 var(--…)로 지정(다크 모드): %s' % (fid, m.group(0)[:50]))
    # SVG: XML 문법, id 접두, 참조
    ids = re.findall(r'\sid="([^"]+)"', t)
    for i in ids:
        if not i.startswith(fid + '-'): E.append('%s: id="%s" — id는 "%s-"로 시작(페이지 안 충돌 방지)' % (fid, i, fid))
    if len(ids) != len(set(ids)): E.append('%s: 조각 안 id 중복' % fid)
    for ref in re.findall(r'url\(#([^)\s"\']+)\)|href="#([^"]+)"', t):
        r = ref[0] or ref[1]
        if r not in ids: E.append('%s: 깨진 참조 #%s' % (fid, r))
    for k, svg in enumerate(re.findall(r'<svg\b.*?</svg>', t, flags=re.S)):
        x = re.sub(r'&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)\w+;', '&#160;', svg)
        try: ET.fromstring(x)
        except ET.ParseError as e: E.append('%s: SVG #%d 문법 오류 %s' % (fid, k + 1, e))
        if 'viewBox' not in svg.split('>', 1)[0]: E.append('%s: SVG #%d viewBox 없음(모바일 축소 불가)' % (fid, k + 1))
        for cl in re.findall(r'class="([^"]+)"', svg[4:]):
            for c in cl.split():
                if c in common_classes(): E.append('%s: SVG class "%s"가 공통 CSS와 겹침' % (fid, c))
    # 그림 전용 CSS: 선택자는 fid- 접두
    for sel in re.findall(r'([^{}]+)\{', re.sub(r'/\*.*?\*/', '', css, flags=re.S)):
        if sel.strip().startswith('@'): continue
        for c in re.findall(r'\.([a-zA-Z][\w-]*)', sel):
            if not c.startswith(fid + '-'): E.append('%s: CSS 클래스 .%s는 "%s-"로 시작' % (fid, c, fid))
    # 폰 목업 너비
    for w in re.findall(r'(?:max-)?width\s*:\s*(\d+)px', t + css):
        if int(w) > 300 and ('phone' in t): W.append('%s: 폭 %spx — 폰 목업은 300px 이하' % (fid, w))
    # 문체: 그림 안 설명·캡션에 합니다체·해요체(voice sheet 위반 후보, 코드·SVG 코드 제외)
    plain = html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<pre.*?</pre>|<code>.*?</code>', ' ', t, flags=re.S)))
    for m in re.finditer(r'[가-힣]*(습니다|합니다|됩니다|입니다|세요|해요|이에요|예요)(?=[\s.!?,)]|$)', plain):
        W.append('%s: 문체 후보 "%s" (voice sheet: 캡션·그림 안 설명은 개조식, 설명 문장은 한다체)' % (fid, m.group(0)))
    # 필수 텍스트·수치 누락 후보(검증자가 판정)
    body = norm_text(t)
    for s in list(f.get('must_text') or []) + [str(x) for x in (f.get('must_numbers') or [])]:
        if s and norm_text(str(s)) not in body: W.append('%s: 필수 항목 누락 후보 "%s"' % (fid, s))
    return E, W


def run_lint(ud, fid):
    here = os.path.dirname(os.path.abspath(__file__))
    p = os.path.join(figdir(ud), fid + '.html')
    if not os.path.exists(p): return 'LINT: 조각 없음'
    r = subprocess.run([sys.executable, '-I', os.path.join(here, 'lint_page.py'), p, '--fragment'], capture_output=True, text=True)
    return (r.stdout.strip().splitlines() or ['LINT: ?'])[-1] + ('' if r.returncode == 0 else ' | ' + ' / '.join(l for l in r.stdout.splitlines() if l.startswith('ERROR'))[:300])


def ns_ids(frag, fid):
    """조각 안 id를 '<fid>-' 접두로 맞추고 url(#…)/href="#…" 참조도 같이 바꿈(이미 접두가 있으면 그대로)."""
    ren = {i: (i if i.startswith(fid + '-') else '%s-%s' % (fid, i)) for i in re.findall(r'\sid="([^"]+)"', frag)}
    if all(k == v for k, v in ren.items()): return frag
    frag = re.sub(r'(\sid=")([^"]+)(")', lambda m: m.group(1) + ren.get(m.group(2), m.group(2)) + m.group(3), frag)
    frag = re.sub(r'url\(#([^)\s"\']+)\)', lambda m: 'url(#%s)' % ren.get(m.group(1), m.group(1)), frag)
    return re.sub(r'((?:xlink:)?href=")#([^"]+)"', lambda m: '%s#%s"' % (m.group(1), ren.get(m.group(2), m.group(2))), frag)


def extract(ud, fid):
    """method=reuse: reuse_from '<기존 섹션 파일>#<n>'(n번째 figure, 1부터)의 그림을 조각 형식으로 옮김(검증은 따로 받아야 함)."""
    m = manifest(ud) or {}
    f = next((x for x in m.get('figures', []) if x['id'] == fid), None)
    if not f or not f.get('reuse_from'): return 'EXTRACT: %s에 reuse_from 없음' % fid
    src, _, n = f['reuse_from'].partition('#')
    figs = re.findall(r'<figure\b.*?</figure>', read(src), flags=re.S)
    try: g = figs[int(n) - 1]
    except Exception: return 'EXTRACT: %s 에서 %s번째 figure를 찾을 수 없음(%d개)' % (src, n, len(figs))
    if 'data-fig=' not in g.split('>', 1)[0]: g = g.replace('<figure', '<figure data-fig="%s"' % fid, 1)
    g = re.sub(r'<figcaption><b>그림 [\w.]+-\d+</b>', '<figcaption><b>{{fig:%s}}</b>' % fid, g, count=1)
    g = ns_ids(g, fid)
    with open(os.path.join(figdir(ud), fid + '.html'), 'w', encoding='utf-8') as fo: fo.write(g + '\n')
    return 'EXTRACT: OK %s <- %s#%s' % (fid, src, n)


# ---------- state ----------
PLACEHOLDER = re.compile(r'<!--\s*FIGURE:\s*([\w-]+)\s*-->')
TOKEN = re.compile(r'\{\{fig:([\w-]+)\}\}')


def unit_state(ud):
    m = manifest(ud)
    uid = os.path.basename(os.path.normpath(ud))
    body = read(os.path.join(ud, 'body.html')); quiz = read(os.path.join(ud, 'quiz.html'))
    drafted = (jload(os.path.join(ud, 'draft.json'), {}) or {}).get('status') == 'done'
    ph = PLACEHOLDER.findall(body)
    toks = set(TOKEN.findall(body + quiz))
    if m is None:
        return {'uid': uid, 'manifest': False, 'legacy': True, 'figures': {}, 'errors': (['본문에 그림 placeholder가 있는데 manifest.json 없음'] if ph else []),
                'pending_requests': 0, 'counts': {}, 'batches': [], 'source_changed': [], 'ready': not ph}
    figs = m.get('figures', [])
    byid = {f['id']: f for f in figs}
    rd = os.path.join(figdir(ud), 'requests')
    pend = [n for n in (os.listdir(rd) if os.path.isdir(rd) else []) if n.endswith('.json')]
    errors = []
    for i in ph:
        if i not in byid: errors.append('placeholder %s가 manifest에 없음(잘못된 ID)' % i)
        elif byid[i].get('placement') == 'omitted': errors.append('placeholder %s는 omitted로 표시된 그림' % i)
    for i in toks:
        if i not in byid: errors.append('그림 참조 {{fig:%s}}가 manifest에 없음' % i)
    dup = sorted({i for i in ph if ph.count(i) > 1})
    if dup: errors.append('placeholder 중복 %s' % dup)
    out, src_changed = {}, []
    for f in figs:
        fid = f['id']; fd = figdir(ud)
        b = jload(os.path.join(fd, fid + '.build.json'), {}) or {}
        sh, phh = spec_hash(f), page_hash(ud, f.get('pdf'), f.get('page'))  # 항상 현재 원자료로 다시 계산(캐시 키 = 크기·수정 시각)
        if f.get('page_hash') and f['page_hash'] != phh: src_changed.append(fid)
        exists = os.path.exists(os.path.join(fd, fid + '.html'))
        fh = frag_hash(ud, fid) if exists else None
        cur = lambda r: bool(r) and r.get('spec_hash') == sh and r.get('page_hash') == phh and r.get('frag_hash') == fh
        if f.get('placement') == 'omitted': st = 'omitted'
        elif not exists: st = 'todo'
        elif 'ok' in b: st = ('verified' if b['ok'] else 'failed') if cur(b) else 'stale'
        else:  # 예전 작업 폴더: 독립 검증 기록이 지금 조각과 맞으면 그대로 재사용
            v = jload(os.path.join(fd, fid + '.verify.json'))
            st = 'verified' if cur(v) and v.get('status') == 'pass' else 'stale'
        out[fid] = {'status': st, 'difficulty': f.get('difficulty'), 'type': f.get('type'), 'method': f.get('method'),
                    'placement': f.get('placement'), 'placed': fid in ph,
                    'attempts': b.get('attempts', 0) if b.get('basis', sh + phh) == sh + phh else 0, 'attempts_total': b.get('attempts_total', b.get('attempts', 0)),
                    'errors': (b.get('errors') or [])[:8] if st == 'failed' else [], 'feedback': [x.get('problem', '') for x in f.get('feedback', []) or []][-3:],
                    'requested_by': f.get('requested_by'), 'page': f.get('page'), 'pdf': f.get('pdf')}
    if drafted:
        for fid, s in out.items():
            if s['placement'] != 'omitted' and not s['placed']:
                errors.append('manifest 그림 %s가 본문에 배치되지 않음(배치하거나 omit 요청 필요)' % fid)
    counts = {}
    for s in out.values(): counts[s['status']] = counts.get(s['status'], 0) + 1
    # 작성 묶음: todo/stale/failed 그림을 가중치 기준으로 묶음(같은 단위·같은 PDF, 쪽 순서)
    need = sorted([f for f in figs if out[f['id']]['status'] in ('todo', 'stale', 'failed')], key=lambda f: (str(f.get('pdf')), pint(f.get('page'))))
    batches, cur_b, w = [], [], 0
    for f in need:
        wt = WEIGHT.get(f.get('difficulty'), 2)
        if cur_b and (w + wt > BATCH_CAP or len(cur_b) >= BATCH_MAX): batches.append(cur_b); cur_b, w = [], 0
        cur_b.append(f['id']); w += wt
    if cur_b: batches.append(cur_b)
    done = all(s['status'] in ('verified', 'omitted') for s in out.values())
    return {'uid': uid, 'manifest': True, 'legacy': False, 'figures': out, 'errors': errors, 'pending_requests': len(pend),
            'counts': counts, 'batches': batches, 'source_changed': src_changed, 'ready': done and not errors and not pend}


def render(ud, fid):
    """fig_render.js로 390px 밝게·어둡게, 1280px 밝게 렌더 검사. (ok, 요약 줄, 스크린숏 폴더)"""
    here = os.path.dirname(os.path.abspath(__file__))
    uid = os.path.basename(os.path.normpath(ud))
    out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(ud))), 'shots', 'fig', uid)
    try:
        r = subprocess.run(['node', os.path.join(here, 'fig_render.js'), ud, out, fid], capture_output=True, text=True, timeout=180)
    except Exception as e:
        return None, 'FIGRENDER: 실행 못 함(%s)' % e, out
    lines = [l for l in r.stdout.splitlines() if l.strip()]
    bad = [l for l in lines if 'FAIL' in l][:6]
    return r.returncode == 0, ' / '.join(bad + lines[-1:]) if lines else (r.stderr.strip()[-300:] or 'FIGRENDER: 출력 없음'), out


def stamp(ud, f, model='', note='', render=True):
    """자체 확인 기록. 정적 검사 + 렌더 검사를 직접 실행해 결과를 찍음(작성자의 보고를 믿지 않음)."""
    fid = f['id']; fd = figdir(ud)
    if not os.path.exists(os.path.join(fd, fid + '.html')): return False, 'STAMP: 조각 없음'
    E, W = check_fragment(ud, f)
    if not E:
        l = run_lint(ud, fid)
        if not l.startswith('LINT: OK'): E.append('%s: %s' % (fid, l))
    rline, shots = 'skipped', None
    if render and not E:
        rok, rline, shots = render_fn(ud, fid)
        if rok is False: E.append('렌더: ' + rline)
    hs = {'spec_hash': spec_hash(f), 'page_hash': page_hash(ud, f.get('pdf'), f.get('page')), 'frag_hash': frag_hash(ud, fid)}
    p = os.path.join(fd, fid + '.build.json'); b = jload(p, {}) or {}
    basis = hs['spec_hash'] + hs['page_hash']
    if b.get('basis') != basis: b['basis'] = basis; b['attempts'] = 0  # 명세·원자료가 바뀌면 시도 수를 새로 셈
    b.update(hs); b['ok'] = not E; b['errors'] = E; b['warns'] = W[:10]; b['render'] = rline
    b['attempts'] = b.get('attempts', 0) + 1; b['attempts_total'] = b.get('attempts_total', 0) + 1
    b.setdefault('history', []).append({'model': model, 'note': note, 'attempt': b['attempts'], 'ok': not E})
    jsave(p, b)
    head = 'STAMP: OK %s' % fid if not E else 'STAMP: FAIL %s' % fid
    tail = ('\nERROR ' + '\nERROR '.join(E)) if E else ''
    tail += ('\nWARN  ' + '\nWARN  '.join(W)) if W else ''
    tail += ('\n스크린숏: %s/%s-{m-light,m-dark,d-light}.png' % (shots, fid)) if shots else ''
    return not E, head + ' (render: %s)' % rline + tail


render_fn = render


def main():
    a = sys.argv[1:]
    if not a: print(__doc__); sys.exit(2)
    cmd = a[0]
    if cmd == 'validate':
        errs = validate(a[1], refresh='--refresh' in a)
        for e in errs: print('ERROR', e)
        m = manifest(a[1]) or {}
        print('MANIFEST: OK (%d figures)' % len(m.get('figures', [])) if not errs else 'MANIFEST: %d errors' % len(errs))
        sys.exit(1 if errs else 0)
    if cmd == 'extract':
        r = extract(a[1], a[2]); print(r); sys.exit(0 if r.startswith('EXTRACT: OK') else 1)
    if cmd == 'merge-requests':
        out = merge_requests(a[1])
        for l in out: print(l)
        bad = [l for l in out if l.startswith('ERROR')]
        print('MERGE: OK' if not bad else 'MERGE: %d errors' % len(bad)); sys.exit(1 if bad else 0)
    if cmd == 'state':
        W = a[1]; only = a[a.index('--uid') + 1] if '--uid' in a else None
        if os.path.exists(os.path.join(W, 'figures')) or os.path.exists(os.path.join(W, 'body.html')):
            res = {os.path.basename(os.path.normpath(W)): unit_state(W)}
        else:
            ud = os.path.join(W, 'units'); res = {}
            for u in sorted(os.listdir(ud)) if os.path.isdir(ud) else []:
                if only and u != only: continue
                res[u] = unit_state(os.path.join(ud, u))
        if '--write' in a:
            for u, s in res.items():
                base = W if len(res) == 1 and os.path.basename(os.path.normpath(W)) == u else os.path.join(W, 'units', u)
                if s['manifest']: jsave(os.path.join(base, 'figures', 'progress.json'), s)
        if '--compact' in a:  # 워크플로우가 에이전트를 거쳐 받는 짧은 형식: fid → [status, difficulty, attempts]
            res = {u: {'manifest': s['manifest'], 'ready': s['ready'], 'errors': s['errors'], 'pending_requests': s['pending_requests'],
                       'batches': s['batches'], 'figures': {k: [v['status'], v['difficulty'], v['attempts']] for k, v in s['figures'].items()}}
                   for u, s in res.items()}
            print(json.dumps(res, ensure_ascii=False, separators=(',', ':'))); sys.exit(0)
        print(json.dumps(res, ensure_ascii=False, indent=None if '--json' in a else 1)); sys.exit(0)
    if cmd == 'stamp':
        ud, fid = a[1], a[2]
        model = a[a.index('--model') + 1] if '--model' in a else ''
        note = a[a.index('--note') + 1] if '--note' in a else ''
        m = manifest(ud) or {}
        f = next((x for x in m.get('figures', []) if x['id'] == fid), None)
        if not f: print('STAMP: manifest에 %s 없음' % fid); sys.exit(1)
        ok, msg = stamp(ud, f, model, note, render='--no-render' not in a)
        print(msg); sys.exit(0 if ok else 1)
    if cmd == 'check':
        if a[1] == '--page':
            t = read(a[2]); E = []
            for m in PLACEHOLDER.finditer(t): E.append('미해결 placeholder %s' % m.group(1))
            for m in TOKEN.finditer(t): E.append('미해결 그림 참조 {{fig:%s}}' % m.group(1))
            # <figure> 요소만 센다(페이지 <style>의 figure[data-fig="…"] 선택자는 그림이 아님)
            df = re.findall(r'<figure\b[^>]*\sdata-fig="([^"]+)"', t)
            for i in sorted({x for x in df if df.count(x) > 1}): E.append('그림 ID 중복 %s' % i)
            ids = set(re.findall(r'\sid="([^"]+)"', t))
            for r in set(re.findall(r'url\(#([^)\s"\']+)\)', t)):
                if r not in ids: E.append('깨진 SVG 참조 url(#%s)' % r)
            for e in E: print('ERROR', e)
            print('FIGCHECK: OK (figures %d)' % len(df) if not E else 'FIGCHECK: %d errors' % len(E)); sys.exit(1 if E else 0)
        ud = a[1]; want = a[2:]
        m = manifest(ud)
        if m is None: print('ERROR manifest.json 없음'); print('FIGCHECK: 1 errors'); sys.exit(1)
        E, W = [], []
        st = unit_state(ud)
        if not want: E += st['errors']  # 단위 전체 검사일 때만 placeholder·배치 오류 포함
        for f in m['figures']:
            if want and f['id'] not in want: continue
            if f.get('placement') == 'omitted': continue
            e, w = check_fragment(ud, f); E += e; W += w
            if not e and os.path.exists(os.path.join(figdir(ud), f['id'] + '.html')):
                l = run_lint(ud, f['id'])
                if not l.startswith('LINT: OK'): E.append('%s: %s' % (f['id'], l))
        for e in E: print('ERROR', e)
        for w in W: print('WARN ', w)
        print('FIGCHECK: OK (warn %d)' % len(W) if not E else 'FIGCHECK: %d errors (warn %d)' % (len(E), len(W)))
        sys.exit(1 if E else 0)
    print(__doc__); sys.exit(2)


if __name__ == '__main__':
    main()
