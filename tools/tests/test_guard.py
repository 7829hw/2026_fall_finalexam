import subprocess
import sys
from pathlib import Path

GUARD = Path(__file__).resolve().parents[1] / 'guard.py'


def run_guard(tmp_path, html):
    (tmp_path / 'orig').mkdir()
    (tmp_path / 'orig' / 'u.html').write_text(html, encoding='utf-8')
    (tmp_path / 'u.html').write_text(html, encoding='utf-8')
    return subprocess.run([sys.executable, '-I', str(GUARD), str(tmp_path), 'u'],
                          capture_output=True, text=True).stdout


def test_void_col_in_colgroup_is_balanced(tmp_path):
    html = ('<h3>01-1 표</h3><p>표이다.</p><div class="tbl"><table>'
            '<colgroup><col class="a"><col class="b"></colgroup>'
            '<tbody><tr><td>1</td><td>2</td></tr></tbody></table></div>')
    assert 'GUARD: OK' in run_guard(tmp_path, html)


def test_unbalanced_tag_still_fails(tmp_path):
    html = '<h3>01-1 표</h3><p>문단<div>열림</p>'
    assert 'GUARD: OK' not in run_guard(tmp_path, html)
