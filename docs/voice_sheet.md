# Voice sheet – 기말고사 정리 노트 공통

모든 과목의 문체는 이 문서를 기준으로 한다. 중간고사 노트 ch6–ch8은 디자인, 서술 구조, 예시 구성만 참고한다.

## 블록별 문체
| 대상 | 문체 | 적용 방식 |
|---|---|---|
| 일반 `<p>`·`p.memo`, `.eg`, `.ex`, `.tip`, 그림·코드 안내, 페이지 이용 안내 등 설명형 문장 | 한다체 | `~한다`, `~된다`, `~이다`, `~있다`, `~줄어든다` 등 서술어에 맞는 종결형을 쓴다. |
| `<li>`, `<td>`·`<th>`, `<figcaption>`·`.cap`, `.sum`, `.exam`, `.trap`, 퀴즈 정답·해설(`.a`) | 개조식 | 명사형, `~함`, `~됨`, `~있음·없음`, `~필요`, `~가능`, `=`, `→`, `✔`, `✘`를 기본으로 한다. 완전한 설명 문장이 필요하면 한다체로 쓴다. |
| 제목·라벨 | 명사형 | 장·절 제목, 버튼 라벨, 그림 제목 등에는 문장형 어미를 붙이지 않는다. |
| 퀴즈 질문(`<summary>`) | 간결한 의문형 | `빈칸에 들어갈 말은?`, `이유는?`처럼 `?`로 끝낸다. |

- 해요체, 합니다체, 해체, 명령조는 쓰지 않는다. `~할 수 있다`, `~하면 된다`, `~해야 한다`처럼 가능성·조건·필요를 문장으로 설명한다.
- 어미와 함께 조사·어휘·문장 구조를 살핀다. `표본의 크기가 커지면 오차가 줄어든다.`처럼 쉽게 읽히는 표현을 쓴다. 필요한 이유를 짧게 설명하고 불필요한 논문투는 피한다.
- 일반 `<p>`가 목록·표·정리 상자·퀴즈 해설 안에 있으면 해당 정리 블록의 문체를 따른다. `p.memo`·`.eg`·`.ex`·`.tip`은 명시적인 설명 블록이며, 그 안에 목록이나 표가 있으면 목록·표에 개조식을 적용한다.
- `<p>` 안에서도 소제목이나 `규칙: A = B`, `예) …`, `목표: …`, `해결: …`, `만드는 법: …` 같은 짧은 라벨·규칙 표기는 그대로 둔다. 직접 인용문, 코드, 수식, 식별자, 기술 용어, UI 출력 문자열의 원래 표기도 보존한다.
- `tools/tonelint.py`는 어미 후보만 찾는다. 지적한 문장은 문맥을 읽어 판단하고, 도구가 잡지 못한 문장도 직접 확인한다.

## Rule D decisions
1. **Box opening**: `<strong>라벨</strong>` + one space + the point itself. No colon after the label, no lead-in like "참고로". `.eg`/`.ex` start straight with the content (no label added). `.sum` uses its existing `<b class="t">한 줄 요약</b>` label.
2. **Exclamation marks**: none in 개조식 boxes (`구분!` → `구분.`, `그대로!` → `그대로.`). 설명 문장도 보통 마침표로 끝낸다.
3. **Arrows / equals**:
   - `=` definition or equivalence ("R = 안드로이드 11 = API 30").
   - `→` result / next step / flow ("대문자 사용 → 리소스로 인식 안 됨").
   - `↔` pairing/contrast only in headings/tables already using it.
   - `≠` for "not the same".
   - yes/no marks: `✔` / `✘` (midterm). `O` / `X` → `✔` / `✘`.
4. **English terms, first mention**: `한글(English)` – e.g. 퍼미션(permission), 코디네이터 레이아웃(CoordinatorLayout), 탭 레이아웃(TabLayout). For abbreviations: `ART(Android Runtime)`, `dp(density-independent pixels)`. Later mentions: whichever form the code uses.
5. **Examples**: `예)` (midterm style). Not `예:`, not `(예: …)`. In a parenthesis: `(예) …)` is avoided → put `예) …` as its own clause. 설명 문장에서는 `예를 들어 …`를 쓸 수 있다.
6. **Reader address**: 방법과 주의점은 `~하면 된다`, `~해야 한다`, `~하는 편이 안전하다`처럼 설명한다. 개조식에서는 `~필요`, `~하기`처럼 적는다.
7. **Multiple-choice answers**: circled number first – `④ – 이유` (not `4번.`).
8. **Quiz question forms** (no category prefix like "빈칸 채우기:", "사지선다:", "개념 서술:", "실행 결과 쓰기:"):
   - fill-in: statement in 개조식 with (①)(②)… then `빈칸에 들어갈 말은?`
   - code blank: `빈칸에 들어갈 말은?`
   - output: `출력 결과는?` / `Logcat 출력은?` / `~ 화면에 나오는 것은?`
   - choice: `~(으)로 틀린 것은?` / `~ 올바른 것은?`
   - explain: `~ 이유는?` / `~ 차이는?` / `~ 해결 방법은?`
   - options `<li>` inside quizzes are 개조식 (noun / ~함 / =).
9. **Quiz answers**: 정답을 먼저 쓰고 `. ` 뒤나 괄호 안에 개조식으로 해설한다. 완전한 설명 문장은 한다체로 쓴다.
10. **Cross-references**: "N장", "N-M절" as is.

## 서술 방식 (narration, second pass)
Structure reference: midterm ch6–ch8 (short concept-named h3, one idea per h3, figure/code right after a one-line pointer, `.ex` analogies roughly every 2–4 sections, `.trap` at the end of its section).

1. **h3 = one concept**, always titled `NN-N 주제` (NN-N = the slide sub-section). Short noun title; a `①②③` suffix only for a numbered series (리사이클러 뷰 만들기 ①②③, 뷰 페이저2 ①②). No "–" subtitles. Practice = `NN-N Do it! 실습: 제목` (09-4, 10-6, 11-7, 12-5).
   - Granularity: roughly 300–1,200 characters, 1–3 screens. Sections under ~200 chars are merged with a neighbour on the same topic (font + color, toast-like fragments, action + remote input, progress + style). Sections over ~1,300 chars or with more than ~5 code/figure blocks are split at a natural seam (값 리소스 / 스타일, 탭 버튼 / 이벤트 / 정렬 / 뷰 페이저 연동 …).
   - `h4` = sub-step inside one concept, at most ~3 per h3 (실습 excepted).
2. **Opener**: every h3 starts with a plain `<p>` of 1–3 한다체 sentences: what it is + why you need it. Never a list, table, code, figure, box or `p.memo` first.
3. **Body**:
   - Every code block / figure (or a code+result-figure pair) gets a one-sentence lead-in `<p>` that says what it shows. 예) `아래 코드는 알림을 만드는 예이다.`, `그림 9-x처럼 버튼을 누르면 색이 바뀐다.`
   - Enumerable facts (attributes, constants, options, steps, rules) → 개조식 `<ul>` or table.
   - Reasoning / cause-effect → short `<p>`, max ~3 sentences, ~150 characters; longer ones are split.
   - `p.memo` = side note (slide typo, 참고) only, placed after the thing it comments on.
4. **Boxes**:
   - `.ex` (예시로 이해하기) = analogy or concrete scenario/calculation, `<div class="ex"><p>…</p></div>`, about one per major concept, right after the opener or after the code it illustrates. No new facts.
   - `.eg` (쉽게 말하면) = one- or two-sentence plain paraphrase of the core idea (not an analogy). Analogy `.eg` boxes from pass 1 became `.ex`.
   - `.tip` = practical how-to aside, inside the body.
5. **Closing**: at most one `.exam` then at most one `.trap`, in that order, as the last elements of the section, only for a real testable point / confusable pair. A section with two candidate traps merges them into one box or moves one to the section it belongs to.
6. **Practice** (`Do it! 실습`): one h3, an opener `<p>` (목표), then `h4` `N단계 제목` (consecutive tiny steps may be grouped as `1~2단계`), each h4 starting with a lead-in `<p>`. `.exam` at the very end.
7. **한 줄 요약 (.sum)**: 2–3 개조식 sentences, about 120–170 characters, same shape in every chapter: ① what the chapter is about, ② the key mechanism, ③ the one thing to remember.

---

## 부록: 데이터과학기초 페이지에서 다른 점
공통 문체와 서술 방식을 적용하며, 아래는 이 페이지에만 해당하는 구성이다.

### Unit mapping
- One `<section>` (h2 "14.5 …") = one mobile chapter. Order inside a section:
  `.lec` (if any) → `h2` → `p.sub` → `.sum` 한 줄 요약 → (`.tip` 먼저 짚고 가기, 14.5 only) → content h3s → "NN.N 확인 문제" h3 → quiz details.
- `.sum`: 2–3 개조식 sentences, ~120–200 characters, same shape as mobile: ① what the section is about ② the key formula/mechanism ③ the one thing to remember.
- **핵심 정리 box (decision):** the long opening `.exam 핵심 정리` is moved, not deleted. It becomes the closing `.exam` of the **last content h3** of the section (right before the 확인 문제 h3), label kept as `<strong>핵심 정리</strong>` so students can still find it, bullets rewritten in 개조식. If that h3 also has a `.trap`, order is `.exam` (핵심 정리) then `.trap`. No other `.exam` boxes are added, so each h3 still has at most one `.exam` and one `.trap`.
- Trap label: mobile uses `헷갈림 주의`; this page's `시험 함정` is renamed to `헷갈림 주의` everywhere (one label per box type on both pages).

### h3 titles (one rule)
- `NN.N 주제` on every h3, NN.N = the section number (mirrors mobile `NN-N 주제`). Short Korean noun title.
- English textbook term in parentheses only when it is a technical term the textbook uses (Square Root Law, Regression Effect, Residual, Heteroscedasticity, Least Squares, RMSE, Bootstrap, Prediction Interval …). Generic headings lose the English (Endnote, Example, Words of caution, Motivation).
- No leading "1. 2. 3." enumerators and no "?" titles. Quiz h3 = `NN.N 확인 문제`, opened by a one-line `<p>`.

### Figures and formulas
- Caption = `<b>그림 14.5-1</b>` + space + 개조식 description (no colon), number unchanged.
- Every figure, code block and `.formula` box gets a one-sentence lead-in `<p>` ("아래 공식은 …", "그림 15.2-3처럼 …").
- Quoted English textbook sentences and code/plot/formula contents stay untouched.

### Terms
- 한글(English) on first mention per section; keep the page's existing abbreviations (모SD, SD, r, n, CLT) after that.
- Parenthetical notes "(책에서는 …)" stay as asides inside the sentence or as `p.memo`.

## 부록: 회계와사회생활 페이지에서 다른 점

공통 문체와 서술 방식을 적용하며, 아래는 이 페이지에만 해당하는 구성이다.

- 코드·실습 없음. h3 = `NN-N 주제`(슬라이드 절 번호). 그림(SVG)·표·`.u02-fm` 공식 상자 앞에는 안내 문장 한 줄.
- 그림 캡션 = `<b>그림 N-M</b>` + 공백 + 개조식(`=`, `,`, `→`). " – " 부제식 표기는 쓰지 않음. 출처·교재 번호(교재 표 10-1, 강의자료 그림 5-1)는 캡션 끝 괄호.
- 슬라이드 그림 번호가 노트 그림 번호와 겹치면 "슬라이드 그림 N-M"으로 구분.
- `.ex` 안의 지어낸 숫자 예시는 끝에 "숫자는 이해를 돕기 위한 예시이다."를 붙여 슬라이드 수치와 구분.
- 강의자 호칭 = "교수님"(교수가 ✘). 수업 일화·강조는 `.ex`나 `.exam`에 "교수님이 …라고 강조함" 형태.
- 예시는 `(예: …)`·`(예) …)` 괄호 대신 `예) …`를 별도 목록 항목이나 문장 끝에 둠.
- 퀴즈 질문은 "?" 하나로 끝냄. 두 가지를 물을 때는 "(①)과 (②)는?"으로 한 문장에 합침. "~인가?/~하는가?" ✘. 정답 끝에는 마침표를 찍지 않음.

## 부록: 논리와 비판적 사고 페이지에서 다른 점

공통 문체와 서술 방식을 적용하며, 아래는 이 페이지에만 해당하는 구성이다.

- 코드 블록(`<pre>`)은 프로그램 코드가 아니라 논증 원문·기호화·판서 형식(H → O, ∴ …)을 담음. 수정 금지, 앞에 안내 문장 한 줄.
- h3 = `NN-N 주제`(강의자료 절 번호). 강의 회차 첫머리의 앞 장 연습(4장 앞 `03-33 …`, 7장 앞 `06-7 …`)은 원자료 순서대로 그 장에 두고 번호도 앞 장 번호를 유지함. 여는 문장은 "[N] … 장으로 넘어가기 전에 … 확인한다/복습하며 시작한다" 꼴.
- 기호 보존: 진리값 `T`/`F`, 벤 다이어그램의 `x`·`X`(존재 표시), 가설연역법의 `O`(관찰), 원자료 표의 `O`/`X`·`○`/`×`(먹음/안 먹음), 원자료 그림 표기(`함축 ×`)를 직접 가리킬 때는 그대로 둠. 그 밖의 판정 표시는 `✔`/`✘`, 부분 충족은 `△`.
- 그림 캡션 = `<b>그림 N-M</b>` + 공백 + `주제 = 설명`(→로 판정 흐름). `주제: 설명` 꼴은 쓰지 않음. 조사는 숫자 읽기에 맞춤(그림 3-6을, 3-35는, 3-36은).
- 인용된 논증 예문 안의 해체·합니다체("~거야", "~겠습니까?")는 직접 인용이므로 보존. 5장은 강의자료의 예시 논증 원문을 `.ex`에 담으며 h4(결합/합류 등)마다 하나까지 둠.
- 강의자 호칭 = "교수님". 판서·강의 화면·녹취록·강의자료 쪽수 출처 표기는 본문이나 `p.memo`에 그대로 둠.
- `.sum` = 3문장 개조식, 약 150~220자(3장처럼 범위가 넓은 장은 220자 안팎까지).
- 퀴즈 선택지 = `질문?` 뒤 `<ol class="opt">`(번호 자동, 선택지 앞에 ①② 붙이지 않음). 정답은 `③ – 해설`. `선택지: … 질문?`처럼 선택지를 질문 앞에 쓰지 않음.
- 예시는 `(예) …)` 괄호 대신 `. 예) …`로 목록 항목이나 문장 끝에 둠.

## 부록: 대규모병렬컴퓨팅 페이지에서 다른 점

공통 문체를 적용하며, 아래는 이 페이지에만 해당하는 구성이다.

- 장 = 주차(9~14주차), h3 = `NN-N 주제`(NN-N = 주차-강의 회차). 장 첫 h3는 "N주차 첫 강의는 …를 다룬다" 또는 핵심 용어 정의로 시작함.
- 영어 용어는 코드·슬라이드 표기(warp, stride, shared memory, kernel 등)를 그대로 쓰고, 처음 나올 때만 `한글(English)` 또는 `English(한글)`로 병기함. 슬라이드 영어 원문 목록(`CAUTION: any memory allocation …`, `meaning → …`)은 직접 인용으로 보존.
- 그림 번호 뒤 조사는 숫자 읽기에 맞춤: 끝자리 0·1·3·6·7·8 → 과/을/은/이(9-6과, 9-17은, 11-10은), 2·4·5·9 → 와/를/는/가(9-12와, 10-25는, 13-9는).
- 그림 캡션 = `<b>그림 N-M</b>` + 공백 + `제목 = 설명`. `제목: 설명`, `제목. 설명`, `제목 · 설명` 꼴의 첫 구분은 ` = `로 맞춤. 수식으로 시작하는 캡션은 `z = αAx + βy → 설명`처럼 `→`로 이음. 여러 줄(<br>) 캡션의 줄 라벨(`왼쪽 도식:`, `CUDA 1G:`)과 축 라벨(`x: 방식`)은 그대로 둠.
- 실행 시간 비교는 장비 이름 "CUDA 장비(서버)·ROCm 장비(서버)"와 원자료 수치(msec, 소수점 그대로)를 유지함.
- 퀴즈 질문은 `?` 하나로 끝냄. 두 가지를 물을 때는 "A와 B는?"으로 합침. "몇 배 빠른가?" 대신 "속도 향상 배수는?".
