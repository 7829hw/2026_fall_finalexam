"""새 정형 도구 테스트: pdf_prep.py / unit_check.py / autocheck.py / apply_edits.py / wf_state.py --report / wf_cost.py."""
import json, shutil, sys, tempfile, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_figures import ROOT, TOOLS, Fixture, make_pdf, py  # noqa: E402


@unittest.skipUnless(shutil.which('pdftotext') and shutil.which('pdfimages'), 'poppler 필요')
class PrepTests(unittest.TestCase):
    def setUp(self):
        self.d = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def test_pages_text_visual_marks_transcripts_and_reuse(self):
        pdf = self.d / 'a.pdf'
        make_pdf(pdf, ['\n'.join('Intro text line %d' % i for i in range(12)), 'x', '\n'.join('Body text line %d' % i for i in range(12))])
        tr = self.d / 't.txt'; tr.write_text('잡담\n이건 시험에 꼭 나온다\n끝\n', encoding='utf-8')
        ud = self.d / 'u01'
        r = py(TOOLS / 'pdf_prep.py', ud, pdf, '1-3', '--transcripts', tr)
        self.assertIn('PREP: OK (3쪽, 시각 1쪽: 2)', r.stdout, r.stdout + r.stderr)
        t = (ud / 'source.md').read_text(encoding='utf-8')
        self.assertIn('## p.1\n', t); self.assertIn('## p.2 [시각: 글 적음]', t); self.assertIn('## p.3\n', t)
        self.assertIn('t.txt:2', t); self.assertIn('시험에 꼭', t)
        self.assertIn('재사용', py(TOOLS / 'pdf_prep.py', ud, pdf, '1-3', '--transcripts', tr).stdout)   # 같은 입력이면 다시 만들지 않음
        self.assertNotIn('재사용', py(TOOLS / 'pdf_prep.py', ud, pdf, '1-2', '--transcripts', tr).stdout)


class EditTests(unittest.TestCase):
    def test_apply_edits_sequential_and_safe(self):
        d = Path(tempfile.mkdtemp())
        try:
            f = d / 'quiz.html'; f.write_text('<p>정답 A</p><p>정답 B</p><p>같음</p><p>같음</p>', encoding='utf-8')
            (d / 'e1.json').write_text(json.dumps({'edits': [{'old': '정답 A', 'new': '정답 A2'}, {'old': '같음', 'new': 'x'}]}), encoding='utf-8')
            (d / 'e2.json').write_text(json.dumps({'edits': [{'old': '정답 B', 'new': '정답 B2'}, {'old': '없는 글', 'new': 'y'}]}), encoding='utf-8')
            r = py(TOOLS / 'apply_edits.py', f, d / 'e1.json', d / 'e2.json')
            self.assertIn('EDITS: 2 applied, 2 skipped', r.stdout)
            self.assertEqual(f.read_text(encoding='utf-8'), '<p>정답 A2</p><p>정답 B2</p><p>같음</p><p>같음</p>')
        finally:
            shutil.rmtree(d, ignore_errors=True)


@unittest.skipUnless(shutil.which('pdftotext') and shutil.which('pdftoppm'), 'poppler 필요')
class WorkdirToolTests(unittest.TestCase):
    def setUp(self):
        self.f = Fixture()

    def tearDown(self):
        self.f.close()
        for p in ROOT.glob('_preview_wd_*.html'): p.unlink()

    def _unit(self):
        fid = 'ch12-u01-fig01'
        self.f.manifest([self.f.spec(fid)]); py(TOOLS / 'check_figures.py', 'validate', self.f.u1)
        (self.f.u1 / 'body.html').write_text('<h3>12-1 시작</h3>\n<p>안내 문장이다.</p>\n<!-- FIGURE: %s -->\n' % fid, encoding='utf-8')
        return fid

    def test_unit_check_draft_vs_verify(self):
        fid = self._unit()
        r = py(TOOLS / 'unit_check.py', self.f.W, 'u01')                     # 본문 작성 중: 그림 미완성은 오류 아님
        self.assertIn('UNITCHECK: OK', r.stdout, r.stdout + r.stderr); self.assertIn('FIG PENDING', r.stdout)
        r = py(TOOLS / 'unit_check.py', self.f.W, 'u01', '--figures')         # 검증 단계: 그림이 verified여야 함
        self.assertIn('검증 안 된 그림', r.stdout); self.assertNotEqual(r.returncode, 0)
        self.f.frag(fid); self.f.build(fid)
        r = py(TOOLS / 'unit_check.py', self.f.W, 'u01', '--figures')
        self.assertIn('UNITCHECK: OK', r.stdout, r.stdout)
        (self.f.u1 / 'quiz.html').write_text('<details class="q"><summary>a?</summary></details>', encoding='utf-8')
        self.assertIn('UNITCHECK: 1 errors', py(TOOLS / 'unit_check.py', self.f.W, 'u01').stdout)

    def test_report_from_files(self):
        fid = self._unit(); self.f.frag(fid); self.f.build(fid)
        (self.f.u2 / 'verify.json').write_text(json.dumps({'status': 'issues', 'fixed': [{'where': '12-3', 'problem': '숫자', 'fix': '3→4'}], 'unresolved': ['p.7 표 해석 불확실']}, ensure_ascii=False), encoding='utf-8')
        rp = self.f.tmp / 'report.md'
        self.assertIn('REPORT:', py(TOOLS / 'wf_state.py', self.f.W, '--report', rp).stdout)
        t = rp.read_text(encoding='utf-8')
        self.assertIn('조립 가능: 예', t); self.assertIn('u02: p.7 표 해석 불확실', t); self.assertIn('u02: 12-3 — 숫자 — 3→4', t)

    def test_autocheck_static(self):
        fid = self._unit(); self.f.frag(fid); self.f.build(fid)
        page = self.f.tmp / 'page.html'
        self.assertIn('ASSEMBLE: OK', py(TOOLS / 'assemble.py', self.f.W, page).stdout)
        r = py(TOOLS / 'autocheck.py', page, '--no-browser', '--before', page)
        self.assertIn('AUTOCHECK: OK', r.stdout, r.stdout); self.assertIn('사라진 토큰 0개', r.stdout)
        page.write_text(page.read_text(encoding='utf-8').replace('</section>', '', 1), encoding='utf-8')
        r = py(TOOLS / 'autocheck.py', page, '--no-browser')
        self.assertIn('AUTOCHECK: 1 errors (lint)', r.stdout, r.stdout)


class CostTests(unittest.TestCase):
    def test_cost_dedup_failed_roles_and_versions(self):
        d = Path(tempfile.mkdtemp())
        try:
            def agent(aid, label, model, msgs, sub=''):
                p = d / sub; p.mkdir(exist_ok=True)
                (p / ('agent-%s.meta.json' % aid)).write_text(json.dumps({'description': label, 'model': model}), encoding='utf-8')
                (p / ('agent-%s.jsonl' % aid)).write_text('\n'.join(json.dumps({'message': m}) for m in msgs), encoding='utf-8')
            u = lambda i, o, cr=0, cw=0: {'input_tokens': i, 'output_tokens': o, 'cache_read_input_tokens': cr, 'cache_creation_input_tokens': cw}
            m1 = {'id': 'm1', 'model': 'claude-opus-5-5', 'usage': u(1000, 100, 10000, 0)}
            agent('a', 'draft:u01', 'opus', [m1, m1, {'id': 'm2', 'model': 'claude-opus-5-5', 'usage': u(0, 50)}])   # 같은 메시지 중복 기록
            agent('b', 'verify:u01', 'sonnet', [{'id': 'm3', 'model': 'claude-sonnet-5-5', 'usage': u(2000, 200)}])
            agent('c', 'fig:build:u01:1', 'haiku', [])                                                                # 결과 없음(실패)
            agent('a', 'draft:u01', 'opus', [m1], sub='child')                                                        # 하위 폴더의 같은 에이전트
            r = py(TOOLS / 'wf_cost.py', d, '--json')
            j = json.loads(r.stdout)
            t = j['total']
            self.assertEqual((t['agents'], t['failed'], t['calls']), (3, 1, 3))
            self.assertEqual((t['input'], t['cache_read'], t['output']), (3000, 10000, 350))
            exp = (4 * (1000 + 0.1 * 10000) + 20 * 150 + 2 * 2000 + 10 * 200) / 1e6
            self.assertAlmostEqual(t['cost'], round(exp, 4), places=4)
            roles = {(x['model'], x['key']) for x in j['rows']}
            self.assertIn(('opus', 'draft'), roles); self.assertIn(('haiku', 'fig:build'), roles)
            self.assertEqual(j['served_models'], {'opus-5-5': 2, 'sonnet-5-5': 1})
            ju = json.loads(py(TOOLS / 'wf_cost.py', d, '--json', '--by', 'unit').stdout)
            self.assertEqual({x['key'] for x in ju['rows']}, {'u01'})
        finally:
            shutil.rmtree(d, ignore_errors=True)


if __name__ == '__main__':
    unittest.main()
