"""학습자료의 종결 어미 후보 검사. 기준: docs/voice_sheet.md.

사용법: python3 -I tools/tonelint.py <file.html>
휴리스틱이므로 출력과 누락 여부는 문맥을 읽어 판단한다.
"""

import re
import sys
from html.parser import HTMLParser
from pathlib import Path


PROSE_CLASSES = {'eg', 'ex', 'tip'}
TERSE_CLASSES = {'sum', 'exam', 'trap', 'cap', 'a'}
TERSE_TAGS = {'li', 'td', 'th', 'figcaption', 'summary'}
INLINE = {'a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'del', 'dfn', 'em', 'i', 'ins',
          'mark', 's', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var'}
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
        'meta', 'param', 'source', 'track', 'wbr'}
SKIP_TAGS = {'head', 'script', 'style', 'template', 'pre',
             'nav', 'button', 'title', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'dt'}
LITERAL_TAGS = {'blockquote', 'code', 'kbd', 'label', 'math', 'output', 'q', 'samp', 'svg'}
LITERAL_CLASSES = {'formula', 'u02-fm'}
LITERAL = '\ufffc'
QUOTE = re.compile(r'“[^”]*”|‘[^’]*’|「[^」]*」|『[^』]*』|«[^»]*»|'
                   r'"[^"]*"|(?<![A-Za-z0-9])\'[^\'\n]+\'(?![A-Za-z0-9])')
SENTENCE_BREAK = re.compile(r'(?<=[.!?。！？])\s+|(?<=[.!?。！？])(?=[가-힣])')

# A final 요 can also be part of a noun (e.g. 필요, 유효수요).
YO_NOUN = re.compile(r'(?:필요|중요|주요|개요|수요|소요|민요|동요|강요|권요|대중가요)$')
FORMAL = re.compile(r'([가-힣])니[다까]$')
COMMAND = re.compile(r'(?:하라|해라|되라|으라|아라|어라|여라|러라|려라|워라|쳐라|켜라|가라|오라|보라|'
                     r'시오|십시오|해\s*보자|[다라]고\s+하자|가정하자|말자|살펴보자|알아보자|보도록)$')
CASUAL = re.compile(
    r'(?:거야|이야|잖아|거든|구나|더라|으냐|느냐|이니|느니|'
    r'해|돼|했어|됐어|있어|없어|않아|같아|맞아|몰라|아니야|아냐|그래|'
    r'줘|봐|켜|꺼|써|눌러|불러|달라|흘러|올라|내려|빠져|바뀌어|'
    r'넣어|읽어|열어|닫아|받아|남아|붙어|붙여|지워|찍어|늘어|줄어|들어|가져|'
    r'커|작아|많아|적어|높아|낮아|'
    r'보여|나와|나가|들어가|[었았였]어|[어아]야지|[하했겠있없맞]지|[이되있없]네|'
    r'[갈할볼줄둘낼]게)$'
)
CASUAL_EXCEPTIONS = {
    '해', '이야', '북극해', '공해', '오해', '피해', '이해', '연해', '재해', '지중해',
    '분해', '심해', '손해', '저해', '상해', '침해', '링커', '스피커', '마커', '위해',
    '통해', '관해', '대해', '인해',
}
CASUAL_STANDALONE = {'돼', '줘', '봐'}
OUTLINE = re.compile(
    r'(?:함|됨|임|짐|줌|냄|둠|옮김|바뀜|키움|나옴|늘어남|줄어듦|나타남|'
    r'있음|없음|않음|씀|앎|맞음|같음|닮음|[가-힣]+하기)$'
)
OUTLINE_NOUNS = {'포함', '분류함', '녹음', '모임', '움직임', '게임', '타임', '책임', '프레임',
                 '다짐', '짐'}
LABEL_PREFIX = re.compile(r'^(?:예\s*[):：]|[\w· /]+[:：](?![/]))')
PREDICATE_CUE = re.compile(r'(?:[가-힣]+[을를이가은는]|[가-힣]+[게고])\s')


def block_mode(tag, classes, parent):
    if parent == 'skip' or tag in SKIP_TAGS:
        return 'skip'
    if tag == 'figure':
        return 'figure'
    if tag == 'figcaption' or 'cap' in classes:
        return 'outline'
    if classes & PROSE_CLASSES or (tag == 'p' and 'memo' in classes):
        return 'outline' if tag in TERSE_TAGS else 'prose'
    if parent == 'figure':
        return parent
    if tag in TERSE_TAGS or classes & TERSE_CLASSES:
        return 'outline'
    return parent


class TextBlocks(HTMLParser):
    """모드가 바뀌거나 블록이 끝날 때만 끊어 인라인 요소 앞뒤의 글을 잇는다."""

    def __init__(self):
        super().__init__()
        self.stack = []
        self.buffer = []
        self.blocks = []
        self.line = 0

    @property
    def mode(self):
        return self.stack[-1][1] if self.stack else 'prose'

    def flush(self):
        text = ''.join(self.buffer).strip()
        if text and self.mode in {'prose', 'outline'}:
            self.blocks.append((self.mode, self.line, text))
        self.buffer.clear()

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        classes = set((attributes.get('class') or '').split())
        literal_block = tag == 'blockquote' or bool(classes & LITERAL_CLASSES)
        hidden = 'hidden' in attributes
        if self.mode == 'literal' or hidden or tag in LITERAL_TAGS or literal_block:
            if not hidden and self.mode in {'prose', 'outline'}:
                if literal_block:
                    self.flush()
                else:
                    self.handle_data(LITERAL)
            if tag not in VOID:
                self.stack.append((tag, 'literal', False))
            return
        mode = block_mode(tag, classes, self.mode)
        boundary = (tag not in INLINE and tag != 'wbr') or mode != self.mode
        if boundary:
            self.flush()
        if tag not in VOID:
            self.stack.append((tag, mode, boundary))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index][0] == tag:
                if any(frame[2] for frame in self.stack[index:]):
                    self.flush()
                del self.stack[index:]
                break

    def handle_data(self, text):
        if self.mode not in {'prose', 'outline'}:
            return
        if not self.buffer:
            trimmed = text.lstrip()
            if not trimmed:
                return
            self.line = self.getpos()[0] + text.count('\n') - trimmed.count('\n')
            text = trimmed
        self.buffer.append(text)


def kind_of_ending(text, mode):
    ending = text.rstrip(' .!?。！？)]}…').strip()
    word = ending.split()[-1] if ending else ''
    if not re.search(r'[가-힣]$', word):
        return None

    formal = FORMAL.search(word)
    if formal and (ord(formal[1]) - ord('가')) % 28 == 17:  # 받침 ㅂ
        return '합니다체'
    if word.endswith(('죠', '아뇨')) or (
        word.endswith('요') and word not in {'가요', '요'} and not YO_NOUN.search(word)
    ) or (word == '가요' and PREDICATE_CUE.search(ending)):
        return '해요체'
    if COMMAND.search(ending) and not word.endswith(('따라', '나라', '달라')):
        return '명령조'
    if CASUAL.search(word) and word not in CASUAL_EXCEPTIONS:
        if len(word) > 1 or len(ending) > len(word) or word in CASUAL_STANDALONE:
            return '해체'
    if mode == 'prose' and not LABEL_PREFIX.match(ending):
        if OUTLINE.search(word) and word not in OUTLINE_NOUNS and (
            not word.endswith('하기') or PREDICATE_CUE.search(ending)
        ):
            return '설명형에 개조식'
        if word in {'필요', '불필요', '가능', '불가'} and PREDICATE_CUE.search(ending):
            return '설명형에 개조식'
    return None


def lint(text):
    """(줄 번호, 검토 사유, 후보 문장) 목록을 반환한다."""
    parser = TextBlocks()
    parser.feed(text)
    parser.close()
    parser.flush()
    findings = []
    for mode, line, block in parser.blocks:
        # 길이와 줄바꿈을 유지해 뒤따르는 후보의 위치도 표시한다.
        masked = QUOTE.sub(lambda match: LITERAL + re.sub(r'[^\n]', ' ', match[0][1:]), block)
        start = 0
        boundaries = [match.span() for match in SENTENCE_BREAK.finditer(masked)]
        for end, next_start in [*boundaries, (len(masked), len(masked))]:
            candidate = ' '.join(masked[start:end].split())
            # 문장 끝에 붙은 괄호 주석 앞의 어미도 검사한다.
            main_clause = re.sub(r'\s*\([^()]+\)[ .!?。！？]*$', '', candidate)
            reason = kind_of_ending(main_clause, mode) or kind_of_ending(candidate, mode)
            if reason:
                sentence = ' '.join(block[start:end].split())
                findings.append((line + block.count('\n', 0, start), reason, sentence))
            start = next_start
    return findings


def main():
    if len(sys.argv) != 2:
        sys.exit('사용법: python3 -I tools/tonelint.py <file.html>')
    findings = lint(Path(sys.argv[1]).read_text(encoding='utf-8'))
    for line, reason, sentence in findings:
        print(f'  {line}: [{reason}] {sentence[-110:]}')
    print(f'TONE: {len(findings)}건')


if __name__ == '__main__':
    main()
