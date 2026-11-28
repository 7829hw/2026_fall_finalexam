# Voice sheet – 모바일앱프로그래밍1 기말 노트 (ch09–ch12)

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
