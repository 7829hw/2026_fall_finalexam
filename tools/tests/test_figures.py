"""그림 파이프라인 도구 테스트: check_figures.py / assemble.py(그림 placeholder) / wf_state.py / quiz_items.py.
실행: python3 -m pytest -q tools/tests   (또는 python3 -m unittest discover tools/tests)
fig_render.js 테스트는 Playwright·Chromium이 있을 때만 실행."""
import json, os, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT / 'tools'
sys.path.insert(0, str(TOOLS))
import check_figures as CF  # noqa: E402


def make_pdf(path, pages):
    """pdftotext·pdftoppm이 읽을 수 있는 최소 PDF(쪽마다 한 줄 글자)."""
    objs = ['<< /Type /Catalog /Pages 2 0 R >>', None, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for text in pages:
        stream = 'BT /F1 24 Tf 72 720 Td (%s) Tj ET' % text
        objs.append('<< /Length %d >>\nstream\n%s\nendstream' % (len(stream), stream))
        objs.append('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents %d 0 R /Resources << /Font << /F1 3 0 R >> >> >>' % (len(objs)))
        kids.append(len(objs))
    objs[1] = '<< /Type /Pages /Kids [%s] /Count %d >>' % (' '.join('%d 0 R' % k for k in kids), len(kids))
    out, offs = b'%PDF-1.4\n', []
    for i, o in enumerate(objs, 1):
        offs.append(len(out)); out += ('%d 0 obj\n%s\nendobj\n' % (i, o)).encode('latin-1')
    x = len(out)
    out += ('xref\n0 %d\n0000000000 65535 f \n' % (len(objs) + 1)).encode() + b''.join(('%010d 00000 n \n' % o).encode() for o in offs)
    out += ('trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(objs) + 1, x)).encode()
    Path(path).write_bytes(out)


def py(*a, cwd=ROOT):
    return subprocess.run([sys.executable, '-I', *map(str, a)], capture_output=True, text=True, cwd=cwd)


GOOD_SVG = '''<figure class="fig" data-fig="{fid}">
<svg viewBox="0 0 200 60" style="max-width:200px" role="img" aria-label="흐름">
<defs><marker id="{fid}-ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10z" fill="var(--muted)"/></marker></defs>
<rect x="5" y="15" width="60" height="30" fill="var(--surface)" stroke="var(--ink)"/><text x="35" y="35" text-anchor="middle" fill="var(--ink)" font-size="12">onCreate</text>
<line x1="65" y1="30" x2="130" y2="30" stroke="var(--muted)" marker-end="url(#{fid}-ar)"/>
<rect x="130" y="15" width="60" height="30" fill="var(--surface)" stroke="var(--ink)"/><text x="160" y="35" text-anchor="middle" fill="var(--ink)" font-size="12">onStart</text>
</svg>
<figcaption><b>{{{{fig:{fid}}}}}</b> 액티비티 시작 순서 = onCreate → onStart</figcaption>
</figure>
'''


class Fixture:
    """임시 작업 폴더: plan.json + 단위 u01(ch12) / u02(ch12) + 원자료 PDF."""
    def __init__(self):
        self.tmp = Path(tempfile.mkdtemp(prefix='figtest-', dir=str(ROOT / '.work') if (ROOT / '.work').exists() else None))
        self.W = self.tmp / 'wd'
        self.pdf = self.tmp / 'lec.pdf'
        make_pdf(self.pdf, ['Lifecycle page one', 'Second page diagram', 'Third page'])
        (self.W / 'units' / 'u01' / 'figures').mkdir(parents=True)
        (self.W / 'units' / 'u02').mkdir(parents=True)
        plan = {'subject': '테스트', 'page_title': '테스트', 'data_page': 'test',
                'hero': {'d': '범위', 'line': '형식', 'scope': '12장'},
                'chapters': [{'id': 'ch12', 'num': '12', 'title': '생명주기', 'nav': '12장', 'nav_small': '생명', 'fig_prefix': '12', 'units': ['u01', 'u02']}],
                'units': [{'uid': 'u01'}, {'uid': 'u02'}],
                'update': {'new_chapters': ['ch12'], 'replace_sections': [], 'insert_before': 'quiz'}}
        (self.W / 'plan.json').write_text(json.dumps(plan, ensure_ascii=False), encoding='utf-8')
        self.u1 = self.W / 'units' / 'u01'
        self.u2 = self.W / 'units' / 'u02'
        for u in (self.u1, self.u2):
            (u / 'quiz.html').write_text('<details class="q"><summary>순서는?</summary><div class="a">onCreate → onStart</div></details>', encoding='utf-8')
            (u / 'meta.json').write_text(json.dumps({'sum': '요약', 'traps': [['a', 'b']]}, ensure_ascii=False), encoding='utf-8')
            (u / 'draft.json').write_text('{"status": "done"}', encoding='utf-8')
        # u02 = 기존 방식(본문 안 인라인 그림, manifest 없음)
        (self.u2 / 'body.html').write_text('<h3>12-3 기존</h3>\n<p>그림 12-1처럼 된다.</p>\n<figure class="fig"><div class="box">old</div><figcaption><b>그림 12-1</b> 기존 그림</figcaption></figure>\n', encoding='utf-8')

    def manifest(self, figs):
        m = {'uid': 'u01', 'chapter_id': 'ch12', 'pdf': str(self.pdf), 'figures': figs}
        (self.u1 / 'figures' / 'manifest.json').write_text(json.dumps(m, ensure_ascii=False), encoding='utf-8')

    def spec(self, fid, page=1, **kw):
        s = {'id': fid, 'pdf': str(self.pdf), 'page': page, 'locator': '가운데 도식', 'type': 'lifecycle', 'title': '시작 순서',
             'purpose': '콜백 순서', 'must_text': ['onCreate', 'onStart'], 'must_numbers': [], 'method': 'svg', 'difficulty': 'low'}
        s.update(kw); return s

    def frag(self, fid, html=None, css=None):
        (self.u1 / 'figures' / (fid + '.html')).write_text(html if html is not None else GOOD_SVG.format(fid=fid), encoding='utf-8')
        if css is not None: (self.u1 / 'figures' / (fid + '.css')).write_text(css, encoding='utf-8')

    def verify(self, fid, status='pass', kind='verify', issues=None):
        name = fid + ('.verify.json' if kind == 'verify' else '.review.json')
        (self.u1 / 'figures' / name).write_text(json.dumps({'status': status, 'issues': issues or [], 'checks': {'semantic': status == 'pass'}}), encoding='utf-8')
        return py(TOOLS / 'check_figures.py', 'stamp', self.u1, fid, kind, '--model', 'opus' if kind == 'review' else 'haiku')

    def build(self, fid, model='haiku'):
        return py(TOOLS / 'check_figures.py', 'stamp', self.u1, fid, 'build', '--model', model, '--note', 't')

    def state(self):
        return CF.unit_state(str(self.u1))

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)


@unittest.skipUnless(shutil.which('pdftotext') and shutil.which('pdftoppm'), 'poppler 필요')
class FigureToolTests(unittest.TestCase):
    def setUp(self):
        self.f = Fixture()

    def tearDown(self):
        self.f.close()
        for p in ROOT.glob('_preview_*figtest*.html'): p.unlink()

    # ---- manifest ----
    def test_validate_ok_and_page_hash(self):
        self.f.manifest([self.f.spec('ch12-u01-fig01')])
        r = py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.assertIn('MANIFEST: OK', r.stdout, r.stdout)
        m = json.loads((self.f.u1 / 'figures' / 'manifest.json').read_text(encoding='utf-8'))
        self.assertTrue(m['figures'][0]['page_hash'] not in ('missing', 'bad-page'))
        self.assertEqual(m['figures'][0]['placement'], 'placed')

    def test_validate_rejects_bad_ids_and_duplicates(self):
        self.f.manifest([self.f.spec('fig1'), self.f.spec('ch12-u01-fig01'), self.f.spec('ch12-u01-fig01'), self.f.spec('ch12-u09-fig02'),
                         self.f.spec('ch12-u01-fig03', method='paint', page=99)])
        r = py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.assertNotEqual(r.returncode, 0)
        for s in ('fig1: ID 형식', 'ID 중복', '단위 u01', 'method는', '찾을 수 없음'):
            self.assertIn(s, r.stdout)

    # ---- state machine / hashes ----
    def test_state_transitions_and_reuse(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid)]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'todo')
        self.f.frag(fid)
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'stale')          # 조각은 있지만 작성 기록 없음
        self.assertIn('STAMP: OK', self.f.build(fid).stdout)
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'built')
        self.assertIn('STAMP: OK', self.f.verify(fid, 'pass').stdout)
        s = self.f.state()
        self.assertEqual(s['figures'][fid]['status'], 'verified'); self.assertTrue(s['ready'] is False or s['ready'] is True)
        # 조각이 검증 뒤 바뀌면 다시 검증 필요(오래된 검증 기록 재사용 금지)
        self.f.frag(fid, GOOD_SVG.format(fid=fid).replace('onStart</text>', 'onStart </text>'))
        r = self.f.verify(fid, 'pass')
        self.assertIn('작성 기록 뒤에 바뀜', r.stdout)                                   # 작성자가 stamp하지 않은 변경은 검증 stamp 거부
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'stale')
        self.f.build(fid); self.assertEqual(self.f.state()['figures'][fid]['status'], 'built')
        self.f.verify(fid, 'pass'); self.assertEqual(self.f.state()['figures'][fid]['status'], 'verified')
        self.assertEqual(self.f.state()['figures'][fid]['attempts'], 2)

    def test_source_change_detected(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid)]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(fid); self.f.build(fid); self.f.verify(fid)
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'verified')
        os.utime(self.f.pdf, (1, 1))  # 같은 내용·다른 시각 → 해시는 같아야 함(재사용)
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'verified')
        make_pdf(self.f.pdf, ['Lifecycle page CHANGED', 'Second page diagram', 'Third page'])
        s = self.f.state()
        self.assertEqual(s['figures'][fid]['status'], 'stale'); self.assertEqual(s['source_changed'], [fid])

    def test_other_page_change_keeps_figure(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid, page=1)]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(fid); self.f.build(fid); self.f.verify(fid)
        make_pdf(self.f.pdf, ['Lifecycle page one', 'Second page EDITED', 'Third page'])   # 다른 쪽만 바뀜
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'verified')

    def test_tier_and_review(self):
        hard = 'ch12-u01-fig02'
        self.f.manifest([self.f.spec('ch12-u01-fig01'), self.f.spec(hard, type='stat-graph', difficulty='mid', computed=True)])
        py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        s = self.f.state()['figures']
        self.assertEqual(s['ch12-u01-fig01']['tier'], 'haiku'); self.assertEqual(s[hard]['tier'], 'opus')
        self.assertEqual(CF.tier({'exam_critical': True, 'difficulty': 'low', 'type': 'mobile-screen'})[0], 'haiku')   # 단순 그림은 사전 상위 검토 안 함
        self.assertEqual(CF.tier({'exam_critical': True, 'difficulty': 'mid', 'type': 'mobile-screen'})[0], 'opus')
        self.f.frag(hard); self.f.build(hard); self.f.verify(hard, 'pass')
        self.assertEqual(self.f.state()['figures'][hard]['status'], 'needs_review')   # Haiku 통과만으로 성공 아님
        self.f.verify(hard, 'fail', kind='review', issues=[{'kind': 'data', 'detail': '평균 틀림'}])
        st = self.f.state()['figures'][hard]
        self.assertEqual(st['status'], 'review_failed'); self.assertTrue(st['semantic_issue'])
        self.f.verify(hard, 'pass', kind='review')
        self.assertEqual(self.f.state()['figures'][hard]['status'], 'verified')

    def test_failed_issue_classification(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid)]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(fid); self.f.build(fid); self.f.verify(fid, 'fail', issues=[{'kind': 'overflow', 'detail': 'x'}])
        s = self.f.state()['figures'][fid]
        self.assertEqual(s['status'], 'failed'); self.assertTrue(s['layout_only']); self.assertFalse(s['semantic_issue'])
        self.f.verify(fid, 'fail', issues=[{'kind': 'arrow', 'detail': '방향 반대'}])
        s = self.f.state()['figures'][fid]
        self.assertFalse(s['layout_only']); self.assertTrue(s['semantic_issue'])
        self.f.verify(fid, 'unsure'); self.assertEqual(self.f.state()['figures'][fid]['status'], 'unsure')

    def test_merge_requests(self):
        self.f.manifest([self.f.spec('ch12-u01-fig01'), self.f.spec('ch12-u01-fig02')]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        rq = self.f.u1 / 'figures' / 'requests'; rq.mkdir()
        (rq / 'draft.json').write_text(json.dumps({'requests': [
            {'kind': 'new', 'spec': self.f.spec('ch12-u01-fig51', page=2)},
            {'kind': 'omit', 'id': 'ch12-u01-fig02', 'reason': '장식'},
            {'kind': 'fix', 'id': 'ch12-u01-fig01', 'problem': '화살표', 'evidence': 'p1', 'semantic': True, 'patch': {'must_text': ['onCreate', 'onStart', 'onResume']}},
            {'kind': 'new', 'spec': self.f.spec('ch12-u01-fig01')}]}), encoding='utf-8')
        self.assertEqual(self.f.state()['pending_requests'], 1)
        r = py(TOOLS / 'check_figures.py', 'merge-requests', self.f.u1)
        self.assertIn('ID 없음 또는 중복', r.stdout); self.assertNotEqual(r.returncode, 0)
        s = self.f.state()
        self.assertEqual(s['pending_requests'], 0)
        self.assertIn('ch12-u01-fig51', s['figures'])
        self.assertEqual(s['figures']['ch12-u01-fig02']['status'], 'omitted')
        self.assertTrue(s['figures']['ch12-u01-fig01']['feedback_semantic']); self.assertEqual(s['figures']['ch12-u01-fig01']['tier'], 'opus')
        self.assertTrue((rq / 'done' / 'draft.1.json').exists())

    def test_fix_request_invalidates_verified_figure(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid)]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(fid); self.f.build(fid); self.f.verify(fid)
        rq = self.f.u1 / 'figures' / 'requests'; rq.mkdir()
        (rq / 'verify-r1.json').write_text(json.dumps({'requests': [{'kind': 'fix', 'id': fid, 'problem': '순서 반대', 'semantic': True}]}), encoding='utf-8')
        py(TOOLS / 'check_figures.py', 'merge-requests', self.f.u1)
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'stale')

    # ---- 독립 리뷰에서 나온 회귀 테스트 ----
    def test_bad_request_does_not_poison_manifest(self):
        self.f.manifest([self.f.spec('ch12-u01-fig01')]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        rq = self.f.u1 / 'figures' / 'requests'; rq.mkdir()
        (rq / 'verify-r1.json').write_text(json.dumps({'requests': [
            {'kind': 'new', 'spec': self.f.spec('ch12-u01-fig811', page='3-4')},     # 쪽 표기 오류
            {'kind': 'new', 'spec': self.f.spec('ch12-u01-fig812', page=2)}]}), encoding='utf-8')   # 검증자 번호대(3자리) 허용
        r = py(TOOLS / 'check_figures.py', 'merge-requests', self.f.u1)
        self.assertIn('ch12-u01-fig811: 명세 오류', r.stdout)
        s = self.f.state()                                     # 예외 없이 계산됨
        self.assertNotIn('ch12-u01-fig811', s['figures']); self.assertIn('ch12-u01-fig812', s['figures'])
        self.assertEqual(json.loads(py(TOOLS / 'wf_state.py', self.f.W).stdout)['units']['u01']['figures']['manifest'], True)

    def test_stamp_rejects_pass_with_false_checks(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid)]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(fid); self.f.build(fid)
        vp = self.f.u1 / 'figures' / (fid + '.verify.json')
        vp.write_text(json.dumps({'status': 'pass', 'checks': {'semantic': True, 'dark': False}}), encoding='utf-8')
        self.assertIn('pass인데 false 항목', py(TOOLS / 'check_figures.py', 'stamp', self.f.u1, fid, 'verify').stdout)
        vp.write_text(json.dumps({'status': 'pass', 'checks': {'semantic': True}, 'must_checked': [{'item': 'onStart', 'found': False}]}), encoding='utf-8')
        self.assertIn('누락', py(TOOLS / 'check_figures.py', 'stamp', self.f.u1, fid, 'verify').stdout)
        vp.write_text(json.dumps({'status': 'pass', 'checks': {}}), encoding='utf-8')
        self.assertIn('checks가 필요', py(TOOLS / 'check_figures.py', 'stamp', self.f.u1, fid, 'verify').stdout)
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'built')

    def test_attempts_reset_when_spec_changes(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid)]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(fid)
        for _ in range(3): self.f.build(fid)
        self.assertEqual(self.f.state()['figures'][fid]['attempts'], 3)
        rq = self.f.u1 / 'figures' / 'requests'; rq.mkdir()
        (rq / 'verify-r1.json').write_text(json.dumps({'requests': [{'kind': 'fix', 'id': fid, 'problem': 'x', 'semantic': True}]}), encoding='utf-8')
        py(TOOLS / 'check_figures.py', 'merge-requests', self.f.u1)
        s = self.f.state()['figures'][fid]
        self.assertEqual((s['status'], s['attempts'], s['attempts_total']), ('stale', 0, 3))
        self.f.build(fid); self.assertEqual(self.f.state()['figures'][fid]['attempts'], 1)

    def test_source_changed_persists_until_refresh(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid)]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        make_pdf(self.f.pdf, ['Lifecycle page CHANGED', 'Second page diagram', 'Third page'])
        py(TOOLS / 'check_figures.py', 'validate', self.f.u1)                 # 요청 병합 등에서 부르는 검증은 표시를 지우지 않음
        self.assertEqual(self.f.state()['source_changed'], [fid])
        py(TOOLS / 'check_figures.py', 'validate', self.f.u1, '--refresh')    # 그림 탐색이 명세를 다시 확인
        self.assertEqual(self.f.state()['source_changed'], [])

    def test_python_source_in_fragment_hash(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid, method='python-graph')]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(fid); (self.f.u1 / 'figures' / 'src').mkdir(); (self.f.u1 / 'figures' / 'src' / (fid + '.py')).write_text('print(1)')
        self.f.build(fid); self.f.verify(fid)
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'verified')
        (self.f.u1 / 'figures' / 'src' / (fid + '.py')).write_text('print(2)')
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'stale')

    def test_compact_state_formats(self):
        ids = ['ch12-u01-fig%02d' % i for i in range(1, 21)]
        self.f.manifest([self.f.spec(i) for i in ids]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(ids[0]); self.f.build(ids[0]); self.f.verify(ids[0], 'fail', issues=[{'kind': 'overflow'}])
        full = py(TOOLS / 'check_figures.py', 'state', self.f.u1, '--json').stdout
        comp = py(TOOLS / 'check_figures.py', 'state', self.f.u1, '--compact').stdout
        self.assertLess(len(comp) * 4, len(full))                                  # 에이전트가 옮겨 적는 크기를 크게 줄임
        c = json.loads(comp)['u01']
        self.assertEqual(c['figures'][ids[0]], ['failed', 'haiku', 'low', 1, 'LM']); self.assertEqual(c['figures'][ids[1]][0], 'todo')
        w = json.loads(py(TOOLS / 'wf_state.py', self.f.W, '--compact').stdout)
        self.assertEqual(set(w['units']['u01']['figures']), {'manifest', 'legacy', 'ready', 'errors', 'need_work', 'source_changed'})
        self.assertIn('draft', w['units']['u01']); self.assertIn('figures_ready', w)

    # ---- static checks ----
    def test_fragment_static_checks(self):
        ids = ['ch12-u01-fig0%d' % i for i in range(1, 8)]
        self.f.manifest([self.f.spec(i) for i in ids]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(ids[0])                                                     # 정상
        self.f.frag(ids[1], '<figure class="fig" data-fig="%s"><img src="a.png"><figcaption><b>{{fig:%s}}</b> 사진</figcaption></figure>' % (ids[1], ids[1]))
        self.f.frag(ids[2], GOOD_SVG.format(fid=ids[2]).replace('var(--ink)"/>', '#123456"/>', 1))
        self.f.frag(ids[3], GOOD_SVG.format(fid=ids[3]).replace('id="%s-ar"' % ids[3], 'id="ar"'))
        self.f.frag(ids[4], GOOD_SVG.format(fid=ids[4]).replace('</text>', '</txt>', 1))
        self.f.frag(ids[5], GOOD_SVG.format(fid=ids[5]).replace('{{fig:%s}}' % ids[5], '그림 12-1'))
        self.f.frag(ids[6], GOOD_SVG.format(fid=ids[6]).replace('<rect', '<image href="data:image/png;base64,AAA"/><rect', 1), css='.box{color:var(--ink)}')
        r = py(TOOLS / 'check_figures.py', 'check', self.f.u1)
        o = r.stdout
        self.assertNotIn('%s:' % ids[0], o.replace('WARN', ''))
        self.assertIn('%s: 금지 요소' % ids[1], o)
        self.assertIn('%s: 색은 var' % ids[2], o)
        self.assertIn('%s: id="ar"' % ids[3], o); self.assertIn('%s: 깨진 참조' % ids[3], o)
        self.assertIn('%s: SVG #1 문법 오류' % ids[4], o)
        self.assertIn('%s: 캡션은' % ids[5], o)
        self.assertIn('%s: 금지 요소' % ids[6], o); self.assertIn('%s: CSS 클래스 .box' % ids[6], o)
        self.assertIn('FIGCHECK: ', o); self.assertNotEqual(r.returncode, 0)
        ok = py(TOOLS / 'check_figures.py', 'check', self.f.u1, ids[0])
        self.assertIn('FIGCHECK: OK', ok.stdout, ok.stdout)

    def test_must_text_candidate_warning(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid, must_text=['onCreate', 'onDestroy'], must_numbers=[42])]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(fid)
        o = py(TOOLS / 'check_figures.py', 'check', self.f.u1, fid).stdout
        self.assertIn('누락 후보 "onDestroy"', o); self.assertIn('누락 후보 "42"', o); self.assertNotIn('"onCreate"', o)

    # ---- assemble ----
    def _ready(self, figs, place=None, body_extra=''):
        self.f.manifest([self.f.spec(i) for i in figs]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        for i in figs:
            self.f.frag(i); self.f.build(i); self.f.verify(i)
        place = figs if place is None else place
        body = '<h3>12-1 시작</h3>\n<p>{{fig:%s}}처럼 시작한다.</p>\n' % place[0] + ''.join('<p>안내 문장이다.</p>\n<!-- FIGURE: %s -->\n' % i for i in place) + body_extra
        (self.f.u1 / 'body.html').write_text(body, encoding='utf-8')
        (self.f.u1 / 'quiz.html').write_text('<details class="q"><summary>{{fig:%s}}의 첫 콜백은?</summary><div class="a">onCreate</div></details>' % place[0], encoding='utf-8')

    def test_assemble_placeholders_numbering_and_legacy_mix(self):
        self._ready(['ch12-u01-fig01', 'ch12-u01-fig02'], place=['ch12-u01-fig02', 'ch12-u01-fig01'])
        out = self.f.tmp / 'page.html'
        r = py(TOOLS / 'assemble.py', self.f.W, out)
        self.assertIn('ASSEMBLE: OK', r.stdout, r.stdout + r.stderr)
        t = out.read_text(encoding='utf-8')
        # 문서 순서: u01 fig02 → 12-1, fig01 → 12-2, u02 기존 그림 12-1 → 12-3 (본문 참조 포함)
        self.assertIn('data-fig="ch12-u01-fig02"', t)
        i2, i1 = t.index('data-fig="ch12-u01-fig02"'), t.index('data-fig="ch12-u01-fig01"')
        self.assertLess(i2, i1)
        self.assertIn('<b>그림 12-1</b> 액티비티', t); self.assertIn('<b>그림 12-2</b> 액티비티', t)
        self.assertIn('<b>그림 12-3</b> 기존 그림', t); self.assertIn('그림 12-3처럼 된다', t)
        self.assertIn('<p>그림 12-1처럼 시작한다.</p>', t)
        self.assertIn('<summary>그림 12-1의 첫 콜백은?</summary>', t)                      # 퀴즈 참조도 번호로
        self.assertNotIn('{{fig:', t); self.assertNotIn('<!-- FIGURE', t)
        self.assertIn('FIGCHECK: OK', py(TOOLS / 'check_figures.py', 'check', '--page', out).stdout)
        lint = py(TOOLS / 'lint_page.py', out)
        self.assertIn('LINT: OK', lint.stdout, lint.stdout)

    def test_assemble_fails_on_missing_wrong_unverified_unplaced(self):
        self._ready(['ch12-u01-fig01'])
        out = self.f.tmp / 'page.html'
        body = (self.f.u1 / 'body.html').read_text(encoding='utf-8')
        (self.f.u1 / 'body.html').write_text(body + '<!-- FIGURE: ch12-u01-fig99 -->\n', encoding='utf-8')
        r = py(TOOLS / 'assemble.py', self.f.W, out); self.assertIn('manifest에 없음(잘못된 ID)', r.stderr); self.assertFalse(out.exists())
        (self.f.u1 / 'body.html').write_text(body, encoding='utf-8')
        (self.f.u1 / 'figures' / 'ch12-u01-fig01.verify.json').unlink()
        r = py(TOOLS / 'assemble.py', self.f.W, out); self.assertIn('상태 built', r.stderr)
        self.f.verify('ch12-u01-fig01')
        (self.f.u1 / 'figures' / 'ch12-u01-fig01.html').unlink()
        r = py(TOOLS / 'assemble.py', self.f.W, out); self.assertIn('상태 todo', r.stderr)
        self.f.frag('ch12-u01-fig01'); self.f.build('ch12-u01-fig01'); self.f.verify('ch12-u01-fig01')
        (self.f.u1 / 'body.html').write_text('<h3>12-1 시작</h3><p>본문이다.</p>', encoding='utf-8')
        (self.f.u1 / 'quiz.html').write_text('', encoding='utf-8')
        r = py(TOOLS / 'assemble.py', self.f.W, out); self.assertIn('배치되지 않음', r.stderr)
        (self.f.u1 / 'body.html').write_text('<h3>12-1 시작</h3><p>{{fig:ch12-u01-fig01}}은 없다.</p>', encoding='utf-8')
        # omit 요청을 반영하면 통과
        rq = self.f.u1 / 'figures' / 'requests'; rq.mkdir(exist_ok=True)
        (rq / 'draft.json').write_text(json.dumps({'requests': [{'kind': 'omit', 'id': 'ch12-u01-fig01', 'reason': '불필요'}]}), encoding='utf-8')
        r = py(TOOLS / 'assemble.py', self.f.W, out); self.assertIn('반영 안 된 그림 요청', r.stderr)
        py(TOOLS / 'check_figures.py', 'merge-requests', self.f.u1)
        r = py(TOOLS / 'assemble.py', self.f.W, out); self.assertIn('이 장 본문에 없음', r.stderr)   # 생략한 그림을 가리키는 참조
        (self.f.u1 / 'body.html').write_text('<h3>12-1 시작</h3><p>본문이다.</p>', encoding='utf-8')
        r = py(TOOLS / 'assemble.py', self.f.W, out); self.assertIn('ASSEMBLE: OK', r.stdout, r.stderr)

    def test_assemble_only_preview_is_lenient(self):
        self.f.manifest([self.f.spec('ch12-u01-fig01'), self.f.spec('ch12-u01-fig02')]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag('ch12-u01-fig01')   # 작성 중(기록 없음), fig02는 조각 없음
        (self.f.u1 / 'body.html').write_text('<h3>12-1 a</h3><p>안내다.</p>\n<!-- FIGURE: ch12-u01-fig01 -->\n<!-- FIGURE: ch12-u01-fig02 -->\n', encoding='utf-8')
        prev = ROOT / '_preview_figtest_u01.html'
        r = py(TOOLS / 'assemble.py', self.f.W, prev, '--only', 'u01')
        self.assertIn('ASSEMBLE: OK', r.stdout, r.stderr); self.assertIn('FIG PENDING', r.stdout)
        t = prev.read_text(encoding='utf-8')
        self.assertIn('data-pending="1"', t); self.assertIn('<b>그림 12-2</b> (작성 중)', t)
        r = py(TOOLS / 'assemble.py', self.f.W, self.f.tmp / 'p.html'); self.assertNotEqual(r.returncode, 0)  # 최종 조립은 거부

    def test_assemble_namespaces_ids_and_rejects_duplicates(self):
        a, b = 'ch12-u01-fig01', 'ch12-u01-fig02'
        self._ready([a, b])
        for fid in (a, b):  # 접두 없는 같은 id를 쓴 두 조각 → 조립 때 접두를 붙여 충돌 해소
            self.f.frag(fid, GOOD_SVG.format(fid=fid).replace('%s-ar' % fid, 'ar')); self.f.build(fid); self.f.verify(fid)
        out = self.f.tmp / 'page.html'
        r = py(TOOLS / 'assemble.py', self.f.W, out)
        self.assertIn('ASSEMBLE: OK', r.stdout, r.stderr)
        t = out.read_text(encoding='utf-8')
        self.assertIn('id="%s-ar"' % a, t); self.assertIn('url(#%s-ar)' % b, t)
        # 기존 본문에 이미 같은 id가 있으면 실패(페이지는 쓰지 않음)
        (self.f.u2 / 'body.html').write_text((self.f.u2 / 'body.html').read_text(encoding='utf-8') + '<p id="%s-ar">x</p>' % a, encoding='utf-8')
        out.unlink()
        r = py(TOOLS / 'assemble.py', self.f.W, out); self.assertIn('중복 id', r.stderr); self.assertFalse(out.exists())

    def test_assemble_merges_figure_css(self):
        fid = 'ch12-u01-fig01'
        self._ready([fid])
        self.f.frag(fid, GOOD_SVG.format(fid=fid).replace('<svg', '<div class="%s-wrap"></div><svg' % fid), css='.%s-wrap{border:1px solid var(--line)}' % fid)
        self.f.build(fid); self.f.verify(fid)
        out = self.f.tmp / 'page.html'
        self.assertIn('ASSEMBLE: OK', py(TOOLS / 'assemble.py', self.f.W, out).stdout)
        t = out.read_text(encoding='utf-8')
        self.assertLess(t.index('.%s-wrap{' % fid), t.index('</style>'))

    def test_splice_into_existing_page(self):
        self._ready(['ch12-u01-fig01'])
        page = self.f.tmp / 'existing.html'
        r = py(TOOLS / 'assemble.py', self.f.W, page)
        t = page.read_text(encoding='utf-8')
        # ch12 없는 기존 페이지에 끼우기
        base = t[:t.index('<!-- ============ CH12')] + t[t.index('<section id="quiz">'):]
        base = base.replace('    <li><a href="#ch12">12장<small>생명</small></a></li>\n', '')
        base = base.replace(base[base.index('<h3>12장 · '):base.index('</section>', base.index('<section id="quiz">'))], '')
        page.write_text(base, encoding='utf-8')
        r = py(TOOLS / 'assemble.py', self.f.W, page, '--splice')
        self.assertIn('ASSEMBLE: OK (splice)', r.stdout, r.stderr)
        t2 = page.read_text(encoding='utf-8')
        self.assertIn('data-fig="ch12-u01-fig01"', t2); self.assertIn('<b>그림 12-1</b>', t2)
        self.assertIn('FIGCHECK: OK', py(TOOLS / 'check_figures.py', 'check', '--page', page).stdout)

    def test_legacy_workdir_output_identical_to_previous_assemble(self):
        """manifest 없는 기존 작업 폴더는 이전 assemble.py와 바이트 단위로 같은 결과(하위 호환)."""
        old = subprocess.run(['git', 'show', 'HEAD:tools/assemble.py'], capture_output=True, text=True, cwd=ROOT)
        if old.returncode != 0 or 'check_figures' in old.stdout: self.skipTest('비교할 이전 assemble.py 없음')
        oldp = self.f.tmp / 'assemble_old.py'; oldp.write_text(old.stdout, encoding='utf-8')
        (self.f.u1 / 'figures' ).rmdir()
        (self.f.u1 / 'body.html').write_text('<h3>12-1 시작</h3>\n<p>그림 12-2를 본다.</p>\n<figure class="fig"><div class="box">a</div><figcaption><b>그림 12-2</b> 첫 그림</figcaption></figure>\n', encoding='utf-8')
        a, b = self.f.tmp / 'old.html', self.f.tmp / 'new.html'
        ra = subprocess.run([sys.executable, '-I', str(oldp), str(self.f.W), str(a)], capture_output=True, text=True, cwd=ROOT)
        rb = py(TOOLS / 'assemble.py', self.f.W, b)
        self.assertEqual(ra.returncode, 0, ra.stderr); self.assertEqual(rb.returncode, 0, rb.stderr)
        self.assertEqual(a.read_text(encoding='utf-8'), b.read_text(encoding='utf-8'))
        for extra in (['--only', 'u02'],):
            pa, pb = ROOT / '_preview_figtest_old.html', ROOT / '_preview_figtest_new.html'
            subprocess.run([sys.executable, '-I', str(oldp), str(self.f.W), str(pa), *extra], capture_output=True, cwd=ROOT)
            py(TOOLS / 'assemble.py', self.f.W, pb, *extra)
            self.assertEqual(pa.read_text(encoding='utf-8'), pb.read_text(encoding='utf-8'))

    # ---- wf_state ----
    def test_wf_state_figures_gate(self):
        self._ready(['ch12-u01-fig01'])
        st = json.loads(py(TOOLS / 'wf_state.py', self.f.W).stdout)
        self.assertTrue(st['units']['u01']['figures']['ready']); self.assertTrue(st['units']['u02']['figures']['legacy'])
        self.assertTrue(st['figures_ready'])
        (self.f.u1 / 'figures' / 'ch12-u01-fig01.verify.json').unlink()
        st = json.loads(py(TOOLS / 'wf_state.py', self.f.W).stdout)
        self.assertFalse(st['figures_ready']); self.assertEqual(st['units']['u01']['figures']['need_work'], ['ch12-u01-fig01'])
        st2 = json.loads(py(TOOLS / 'check_figures.py', 'state', self.f.W, '--write', '--json').stdout)
        self.assertEqual(st2['u01']['figures']['ch12-u01-fig01']['status'], 'built')
        self.assertTrue((self.f.u1 / 'figures' / 'progress.json').exists())

    def test_extract_reuse(self):
        ex = self.f.W / 'existing'; ex.mkdir()
        (ex / 'ch12.html').write_text('<section id="ch12"><figure class="fig"><svg viewBox="0 0 10 10"><defs><marker id="m1"/></defs><line marker-end="url(#m1)" stroke="var(--ink)"/></svg><figcaption><b>그림 12-4</b> 옛 그림</figcaption></figure></section>', encoding='utf-8')
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid, method='reuse', reuse_from=str(ex / 'ch12.html') + '#1', must_text=[])]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        r = py(TOOLS / 'check_figures.py', 'extract', self.f.u1, fid); self.assertIn('EXTRACT: OK', r.stdout, r.stdout)
        t = (self.f.u1 / 'figures' / (fid + '.html')).read_text(encoding='utf-8')
        self.assertIn('data-fig="%s"' % fid, t); self.assertIn('<b>{{fig:%s}}</b> 옛 그림' % fid, t); self.assertIn('url(#%s-m1)' % fid, t)
        self.assertEqual(self.f.state()['figures'][fid]['status'], 'stale')   # 재사용해도 검증은 다시

    @unittest.skipUnless(shutil.which('node'), 'node 필요')
    def test_fig_render(self):
        a, b = 'ch12-u01-fig01', 'ch12-u01-fig02'
        self.f.manifest([self.f.spec(a), self.f.spec(b)]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        self.f.frag(a)
        self.f.frag(b, '<figure class="fig" data-fig="%s"><div style="width:900px;border:1px solid var(--line)">아주 넓은 그림</div><svg viewBox="0 0 50 20" style="max-width:50px"><text x="30" y="15" fill="var(--ink)">잘리는긴글자입니다</text></svg><figcaption><b>{{fig:%s}}</b> 넓음</figcaption></figure>' % (b, b))
        out = self.f.tmp / 'shots'
        r = subprocess.run(['node', str(TOOLS / 'fig_render.js'), str(self.f.u1), str(out)], capture_output=True, text=True, cwd=ROOT, timeout=180)
        if 'Executable doesn' in r.stderr or 'browserType.launch' in r.stderr: self.skipTest('Chromium 없음')
        self.assertIn('OK   %s' % a, r.stdout, r.stdout + r.stderr)
        self.assertIn('FAIL %s' % b, r.stdout); self.assertIn('viewBox 밖으로 잘림', r.stdout)
        self.assertTrue((out / ('%s-m-dark.png' % a)).exists())
        self.assertIn('FIGRENDER: ', r.stdout); self.assertNotEqual(r.returncode, 0)
        for p in ROOT.glob('_preview_fig_wd_u01.html'): p.unlink()


class QuizItemTests(unittest.TestCase):
    def run_q(self, html, *a):
        d = Path(tempfile.mkdtemp()); p = d / 'p.html'; p.write_text(html, encoding='utf-8')
        r = py(TOOLS / 'quiz_items.py', p, '--json', *a)
        shutil.rmtree(d); return json.loads(r.stdout)['items']

    def test_ids_stable_and_tiers(self):
        h = '''<section id="quiz"><h3>7장 · 리소스</h3>
<details class="q"><summary>리소스 폴더 이름 규칙에서 빈칸에 들어갈 말은?</summary><div class="a">소문자</div></details>
<details class="q"><summary>표본 평균이 50, 표준편차가 10, n=25일 때 표준오차는?</summary><div class="a">2</div></details>
<details class="q"><summary>출력 결과는?<pre>print(1+1)</pre></summary><div class="a">2</div></details>
<details class="q"><summary>다음 논증이 타당한 이유는?</summary><div class="a">전제가 참이면 결론도 참</div></details>
<details class="q"><summary>틀린 것은? <ol class="opt"><li>a</li><li>b</li></ol></summary><div class="a">② – b</div></details>
<details class="q"><summary>정답이 여러 개일 수 있는 것을 모두 고르면?</summary><div class="a">①③</div></details>
</section><section id="ch1"><h3>01-1 기초</h3><details class="q"><summary>차변과 대변의 금액은?</summary><div class="a">100원</div></details></section>'''
        it = self.run_q(h)
        self.assertEqual(len(it), 7)
        self.assertEqual(len({i['qid'] for i in it}), 7)
        self.assertEqual([i['rule_tier'] for i in it], ['haiku', 'opus', 'opus', 'opus', 'unsure', 'opus', 'opus'])
        self.assertEqual(it[0]['group'], '7장 · 리소스'); self.assertEqual(it[6]['section'], 'ch1')
        self.assertEqual([i['qid'] for i in self.run_q(h)], [i['qid'] for i in it])          # 같은 입력 = 같은 ID
        it2 = self.run_q(h.replace('<div class="a">2</div></details>\n<details class="q"><summary>출력', '<div class="a">3</div></details>\n<details class="q"><summary>출력'))
        self.assertNotEqual(it2[1]['qid'], it[1]['qid']); self.assertEqual(it2[0]['qid'], it[0]['qid'])  # 내용이 바뀐 문제만 새 ID

    def test_existing_pages_have_unique_ids(self):
        for f in ('mobileappprogramming_finalexam.html', 'datascience_finalexam.html', 'accounting_finalexam.html'):
            r = py(TOOLS / 'quiz_items.py', ROOT / f, '--json')
            d = json.loads(r.stdout)
            self.assertEqual(d['duplicates'], [], f)
            self.assertEqual(len(d['items']), (ROOT / f).read_text(encoding='utf-8').count('<details class="q">'), f)


class ExistingPagesTests(unittest.TestCase):
    """기존 완성 페이지는 그림 placeholder가 없고 새 검사 도구를 통과해야 함(마이그레이션 불필요)."""
    def test_figcheck_page_on_existing(self):
        for f in ('mobileappprogramming_finalexam.html', 'datascience_finalexam.html', 'accounting_finalexam.html'):
            r = py(TOOLS / 'check_figures.py', 'check', '--page', ROOT / f)
            self.assertIn('FIGCHECK: OK', r.stdout, f + r.stdout)


if __name__ == '__main__':
    unittest.main()
