# Voice sheet – 기말고사 정리 노트 공통 (모바일앱프로그래밍1 · 데이터과학기초)

Calibrated on midterm ch6–ch8. One author, one voice.

## Register by container
| Container | Register | Endings |
|---|---|---|
| `<p>` (incl. `p.memo`), `.eg`, `.ex`, `.tip` | 해요체 | ~해요 / ~돼요 / ~예요·이에요 / ~있어요 / ~없어요. Short, explains *why*. |
| `<li>`, `<td>/<th>`, `<figcaption>`, `.cap`, `.sum`, `.exam`, `.trap`, `div.a`, traps.html | 개조식 | noun / ~함 / ~됨 / ~있음·없음 / ~필요 / ~가능, or `=`, `→`, `✔`, `✘` |
| quiz `<summary>` | short question | always ends in `?` |

- Pure label/rule lines stay as-is in prose too: `규칙: A = B`, `예) …`, `목표: …`, `해결: …`, `만드는 법: …`.
- No 한다체 (~한다/~이다/~된다) anywhere. No ~합니다/~줍니다. No imperative ~하세요/~하시오/~답하라/~쓰시오/~채우시오.
- "~죠" → "~어요" (one ending family).

## Rule D decisions
1. **Box opening**: `<strong>라벨</strong>` + one space + the point itself. No colon after the label, no lead-in like "참고로". `.eg`/`.ex` start straight with the content (no label added).
2. **Exclamation marks**: none in 개조식 boxes (`구분!` → `구분.`, `그대로!` → `그대로.`). In 해요체 prose, avoid too; end with a normal period.
3. **Arrows / equals**:
   - `=` definition or equivalence ("R = 안드로이드 11 = API 30").
   - `→` result / next step / flow ("대문자 사용 → 리소스로 인식 안 됨").
   - `↔` pairing/contrast only in headings/tables already using it.
   - `≠` for "not the same".
   - yes/no marks: `✔` / `✘` (midterm). `O` / `X` → `✔` / `✘`.
4. **English terms, first mention**: `한글(English)` – e.g. 퍼미션(permission), 코디네이터 레이아웃(CoordinatorLayout), 탭 레이아웃(TabLayout). For abbreviations: `ART(Android Runtime)`, `dp(density-independent pixels)`. Later mentions: whichever form the code uses.
5. **Examples**: `예)` (midterm style). Not `예:`, not `(예: …)`. In a parenthesis: `(예) …)` is avoided → put `예) …` as its own clause. In 해요체 prose sentences, "예를 들어 …" is fine.
6. **Reader address**: no 합니다체, no commands. Advice in prose = "~하면 돼요", "~해야 해요", "~하는 게 안전해요". In 개조식 = "~필요", "~하기".
7. **Multiple-choice answers**: circled number first – `④ – 이유` (not `4번.`).
8. **Quiz question forms** (no category prefix like "빈칸 채우기:", "사지선다:", "개념 서술:", "실행 결과 쓰기:"):
   - fill-in: statement in 개조식 with (①)(②)… then `빈칸에 들어갈 말은?`
   - code blank: `빈칸에 들어갈 말은?`
   - output: `출력 결과는?` / `Logcat 출력은?` / `~ 화면에 나오는 것은?`
   - choice: `~(으)로 틀린 것은?` / `~ 올바른 것은?`
   - explain: `~ 이유는?` / `~ 차이는?` / `~ 해결 방법은?`
   - options `<li>` inside quizzes are 개조식 (noun / ~함 / =).
9. **Quiz answers**: answer first, then explanation in 개조식 after `. ` or in parentheses. No 해요체.
10. **Cross-references**: "N장", "N-M절" as is.

## 서술 방식 (narration, second pass)
Calibrated again on midterm ch6–ch8: short concept-named h3, one idea per h3, figure/code shown right after a one-line pointer, `.ex` analogies roughly every 2–4 sections, `.trap` at the end of the section it belongs to.

1. **h3 = one concept**, always titled `NN-N 주제` (NN-N = the slide sub-section). Short noun title; a `①②③` suffix only for a numbered series (리사이클러 뷰 만들기 ①②③, 뷰 페이저2 ①②). No "–" subtitles. Practice = `NN-N Do it! 실습: 제목` (09-4, 10-6, 11-7, 12-5).
   - Granularity: roughly 300–1,200 characters, 1–3 screens. Sections under ~200 chars are merged with a neighbour on the same topic (font + color, toast-like fragments, action + remote input, progress + style). Sections over ~1,300 chars or with more than ~5 code/figure blocks are split at a natural seam (값 리소스 / 스타일, 탭 버튼 / 이벤트 / 정렬 / 뷰 페이저 연동 …).
   - `h4` = sub-step inside one concept, at most ~3 per h3 (실습 excepted).
2. **Opener**: every h3 starts with a plain `<p>` of 1–3 해요체 sentences: what it is + why you need it. Never a list, table, code, figure, box or `p.memo` first.
3. **Body**:
   - Every code block / figure (or a code+result-figure pair) gets a one-sentence lead-in `<p>` that says what to look at ("아래 코드에서 … 부분을 보세요" is NOT used; style = "아래 코드는 …예요 / 그림 9-x처럼 …돼요").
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


Everything in voice_sheet_mobile.md applies (해요체 prose / 개조식 summaries / "?" quiz questions / 서술 방식 template). This file lists only the mapping for this page.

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

본문 규칙(해요체 설명 / 개조식 정리 / "?" 퀴즈 질문 / 서술 방식 틀)은 그대로 적용하고, 이 페이지에서 정한 것만 적음.

- 코드·실습 없음. h3 = `NN-N 주제`(슬라이드 절 번호). 그림(SVG)·표·`.u02-fm` 공식 상자 앞에는 안내 문장 한 줄.
- 그림 캡션 = `<b>그림 N-M</b>` + 공백 + 개조식(`=`, `,`, `→`). " – " 부제식 표기는 쓰지 않음. 출처·교재 번호(교재 표 10-1, 강의자료 그림 5-1)는 캡션 끝 괄호.
- 슬라이드 그림 번호가 노트 그림 번호와 겹치면 "슬라이드 그림 N-M"으로 구분.
- `.ex` 안의 지어낸 숫자 예시는 끝에 "숫자는 이해를 돕는 예시예요."를 붙여 슬라이드 수치와 구분.
- 강의자 호칭 = "교수님"(교수가 ✘). 수업 일화·강조는 `.ex`나 `.exam`에 "교수님이 …라고 강조함" 형태.
- 예시는 `(예: …)`·`(예) …)` 괄호 대신 `예) …`를 별도 목록 항목이나 문장 끝에 둠.
- 퀴즈 질문은 "?" 하나로 끝냄. 두 가지를 물을 때는 "(①)과 (②)는?"으로 한 문장에 합침. "~인가?/~하는가?" ✘. 정답 끝에는 마침표를 찍지 않음.
