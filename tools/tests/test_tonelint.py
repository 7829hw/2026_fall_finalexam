import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tonelint import lint


class ToneLintTests(unittest.TestCase):
    def reasons(self, html):
        return [reason for _, reason, _ in lint(html)]

    def test_natural_plain_style_and_labels(self):
        html = """
        <main>
          <p>실행할 수 있다. 다음과 같이 작성하면 된다. 이 기능을 사용해야 한다.</p>
          <p class="memo">숫자는 이해를 돕기 위한 예시이다.</p>
          <div class="eg">표본의 크기가 커지면 오차가 줄어든다.</div>
          <div class="ex"><p>아래 코드는 데이터를 저장한다.</p></div>
          <div class="tip">이 방법은 효율적이다.</div>
          <p>실습: 리소스 파일로 알림 만들기</p>
          <p>규칙: A = B</p>
          <h3>09-2 알림 만들기</h3><button>정답 모두 펼치기</button>
        </main>
        """
        self.assertEqual([], lint(html))

    def test_flag_non_plain_prose_and_outlines(self):
        html = """
        <p>실행할 수 있어요. 결과가 나오죠. 다음과 같이 저장하면 돼.</p>
        <p class="memo">데이터를 저장합니다. 로그가 보입니까?</p>
        <div class="tip">파일을 열어. 오차가 줄어들어. 표본을 계산함.</div>
        <div class="eg">이 기능을 사용해야 해요(선택 사항).</div>
        <div class="ex">버튼을 눌러라.</div>
        <p>파일을 따로 저장하기.</p>
        <p>이 값은 자료형 변환이 필요.</p>
        <div>여기서 오류가 발생해요</div>
        """
        self.assertEqual(
            ['해요체', '해요체', '해체', '합니다체', '합니다체',
             '해체', '해체', '설명형에 개조식', '해요체', '명령조',
             '설명형에 개조식', '설명형에 개조식', '해요체'],
            self.reasons(html),
        )

    def test_nested_outline_keeps_its_mode(self):
        html = """
        <ul><li><p>파일을 저장함. 입력이 필요.</p></li></ul>
        <table><tr><th>수요</th><td><p>변환 가능. 필요하면 바꾼다.</p></td></tr></table>
        <div class="exam"><div><p>반례가 존재함. 답은 달라질 수 있다.</p></div></div>
        <figure><figcaption><p>원래 크기로 표시함</p></figcaption></figure>
        <details class="q"><summary>공식이 성립하는지?</summary>
          <div class="a"><p>② – 먼저 판정함. 예외가 있다.</p></div>
        </details>
        """
        self.assertEqual([], lint(html))

    def test_flag_register_in_nested_outline_and_prose_boxes(self):
        html = """
        <li><p>정답이 <span>나와</span>요.</p>
          <div class="ex"><p>버튼을 선택함.</p><ul><li>선택 뒤 이동함</li></ul></div>
        </li>
        <td>그림을 <b>봅니다</b>.</td>
        <div class="tip"><div class="sum"><p>입력하면 바뀜.</p></div></div>
        <div class="trap"><p class="memo">교재에 오타가 있음.</p></div>
        <figure><span class="cap">값을 확인해.</span>
          <figcaption><b>그림 1-2</b> 값이 보여요.</figcaption></figure>
        <div class="a"><p>예외가 <em>있</em>어.</p></div>
        <p>오류가 나요<br/>창은 닫힌다.<br>같은 값이죠.</p>
        """
        self.assertEqual(
            ['해요체', '설명형에 개조식', '합니다체', '설명형에 개조식', '해체',
             '해요체', '해체', '해요체', '해요체'],
            self.reasons(html),
        )

    def test_quotes_code_formula_and_output_are_protected(self):
        html = """
        <p>표시 문구는 “지금 열까요? 네, 맞아요.”이다. &quot;먼저 읽으세요&quot;는 직접 인용이다.</p>
        <p><q>이 식을 먼저 써요.</q> <samp>안녕하세요</samp>
           <code>안녕하세요()</code>를 실행한다. 명령 <kbd>입력해</kbd>를 사용한다.</p>
        <p>강의자료의 ‘이렇게 합니다.’를 인용한다.</p>
        <blockquote><p>남은 줄은 작성하세요.</p></blockquote>
        <p>식에서 <math><mi>필요해요</mi></math>는 표본의 크기이다.</p>
        <div class="formula">X̄ = 9.5</div>
        <pre>println("안녕하세요.")</pre>
        <figure><svg><text>값을 골라요</text></svg><div>나와요</div>
          <figcaption>실행 결과: 유효수요, 알림</figcaption>
        </figure>
        <p>형식: foo.bar / `x_y`</p>
        """
        self.assertEqual([], lint(html))

    def test_real_endings_next_to_protected_text_are_checked(self):
        html = """
        <p>“안녕하세요”가 <code>show()</code>에서 출력돼요.</p>
        <p><samp>확인하세요</samp>라는 문구가 나옵니다.</p>
        <p>범위는 9.5~10.4이다. 결과가 <span>나와</span>요.</p>
        <p>다음 줄에서
           정답이 보여요.</p>
        """
        self.assertEqual(['해요체', '합니다체', '해요체', '해요체'], self.reasons(html))

    def test_reports_line_and_text(self):
        self.assertEqual(
            [(2, '해요체', '이 값은 <보기>예요.')],
            lint('<div>\n<p>이 값은 &lt;보기&gt;<b>예요</b>.</p>\n</div>'),
        )
        self.assertEqual([(3, '해요체', '결과가 나와요.')],
                         lint('<p>\n<strong>\n결과가 나와요.</strong></p>'))

    def test_inline_markup_hidden_elements_labels_and_output(self):
        html = """
        <p>표본을 계산함<mark>으로써</mark> 값을 구한다.</p>
        <p>표본을 계산함<span hidden>숨긴 메모</span>으로써 값을 구한다.</p>
        <p>“<mark>봐요.</mark>”라고 쓴다.</p>
        <label>기기를 초기화하기</label>
        <p><output>안녕하세요.</output>는 실행 결과이다.</p>
        <figure><figcaption>학습자를 위해</figcaption></figure>
        """
        self.assertEqual([], lint(html))
        self.assertEqual(['해요체'], self.reasons('<p>하지 마<mark>요</mark>.</p>'))

    def test_short_casual_endings_and_commands(self):
        html = """
        <p>실행해. 아래 그래프를 보라. 다음 절에서 설명할게.</p>
        <p>먼저 입력했다고 하자.</p>
        <figure><div class="tip">값을 바꿔요.</div><figcaption>그림 1</figcaption></figure>
        <p>표본이 많아. 두 값의 크기가 달라.</p>
        """
        self.assertEqual(['해체', '명령조', '해체', '명령조', '해요체', '해체', '해체'],
                         self.reasons(html))

    def test_block_quote_does_not_hide_previous_sentence(self):
        html = '<div>이 부분을 인용해요<blockquote>이대로 쓰세요.</blockquote></div>'
        self.assertEqual(['해요체'], self.reasons(html))


if __name__ == '__main__':
    unittest.main()
