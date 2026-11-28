"""PDF 쪽수와 쪽마다 제목 후보를 뽑음 (Phase 1 작업 분할용, 매뉴얼 3-1).
usage: python3 -I tools/pdf_outline.py <a.pdf> [<b.pdf> ...]
쪽마다: 'NN-N 제목' 꼴(모바일 교재) 또는 'N.N'/'제N장' 꼴 줄을 먼저, 없으면 첫 글줄을 보여 줌.
글이 거의 없는 쪽(그림·스캔)은 [그림/스캔?]으로 표시 → 작성자가 Read로 이미지를 직접 봐야 함."""
import re, subprocess, sys
PAT = re.compile(r'^\s*(\d{2}-\d+\s+\S.*|\d+\.\d+(\.\d+)?\s+\S.*|제\s*\d+\s*[장절]\s*.*|Chapter\s+\d+.*|\d+\s*[장절]\s+\S.*)$')
for f in sys.argv[1:]:
    info = subprocess.run(['pdfinfo', f], capture_output=True, text=True).stdout
    n = int(re.search(r'Pages:\s+(\d+)', info).group(1))
    print('## %s  (%d쪽)' % (f, n))
    for i in range(1, n + 1):
        t = subprocess.run(['pdftotext', '-layout', '-f', str(i), '-l', str(i), f, '-'], capture_output=True, text=True).stdout
        lines = [l.strip() for l in t.splitlines() if l.strip()]
        head = next((l for l in lines if PAT.match(l)), lines[0] if lines else '')
        flag = ' [그림/스캔?]' if len(''.join(lines)) < 40 else ''
        print('%3d  %s%s' % (i, re.sub(r'\s{2,}', ' ', head)[:90], flag))
