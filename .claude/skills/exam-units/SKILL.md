---
name: exam-units
description: "시험 노트 공통 단계(한 에이전트가 순서대로): 조사·분할 → 단위마다 자료 전처리·그림 명세 → 본문·퀴즈 → 그림 재구성·자체 확인(stamp) → 내용·퀴즈·그림 자체 검증 1회. exam-build, exam-update, exam-figures가 이 절차를 읽어 따름. 직접 쓰기보다 그 스킬들의 참조 절차"
---

# exam-units: 단위 작성 공통 절차

`exam-build`·`exam-update`·`exam-figures`가 이 파일을 읽고 따른다. 시작 전에 `docs/MANUAL.md`와 `docs/voice_sheet.md`를 모두 읽는다. 그림 규칙은 같은 폴더의 [`figures.md`](figures.md)에 있다.

## 단일 에이전트 원칙
- Agent/Task 하위 에이전트와 Workflow 도구를 쓰지 않는다. 이 세션의 에이전트 하나가 단위를 **순서대로** 끝낸다.
- 한 단위의 단계를 끝낼 때마다 결과를 파일로 남긴다. 컨텍스트가 요약되거나 세션이 끊겨도 `python3 -I tools/wf_state.py <WD>`로 끝난 일을 확인하고 남은 일만 이어 한다.
- 같은 내용을 반복 검증하지 않는다. 단위마다 작성 뒤 자체 검증 1회가 전부다.
- 정형 작업(전처리, 상태 계산, 조립, 자동 검사, 보고서)은 `tools/`의 스크립트로 한다. 파이썬 도구는 `python3 -I tools/...`로 저장소 루트에서 실행한다.
- 저장소 전체를 탐색하지 않고 아래에 적힌 파일만 읽는다. 큰 HTML은 `tools/view.py`로 읽는다.

## 인자와 경로
| 인자 | 기본값 |
|---|---|
| `subject` | (필수) data 저장소의 과목 폴더명 |
| `target_html` | (필수) 저장소 안 대상 페이지 |
| `SLUG` | `target_html`에서 `_finalexam.html`(또는 `.html`)을 뺀 이름 |
| `WD`(작업 폴더) | build: `.work/<SLUG>`, update: `.work/<SLUG>-<tag 또는 update>` |
| `DATA`(원자료) | `../2026_fall_finalexam_data/<subject>` (없으면 즉시 멈추고 사용자에게 알림) |
| `MID`(중간고사 노트) | `../7829hw/2026_fall_midterm/<파일>`: 모바일앱프로그래밍→`mobileappprogramming_midterm.html`, 데이타베이스→`database_midterm.html`, 논리와비판적사고→`logic_midterm.html`, 대규모병렬컴퓨팅→`mpc_midterm.html`, 그 밖→모바일 |
| `max_pages` | 40 |
| 선택 | `scope`, `title`, `replan`, `redraft`, `rediscover`, `dry_run`(계획만), `fig_uids`(그림 단계 대상 단위) |

원자료 저장소는 비공개라 세션에 붙여야 한다(`add_repo 7829hw/2026_fall_finalexam_data` 후 클론). 중간고사 저장소는 공개라 없으면 클론한다.

## 0. 재개 확인
`python3 -I tools/wf_state.py <WD>`를 먼저 실행한다. 단위마다 `prep`(source.md), `draft`(draft.json done), `verify`(verify.json pass/issues), `figures`(manifest·그림 상태)가 나온다.
- 끝난 단계는 건너뛴다. `replan`이면 plan.json을, `redraft`면 초안과 검증을, `rediscover`면 그림 명세를 다시 만든다.
- manifest가 없는 예전 작업 폴더의 초안(본문 안에 그림을 직접 그린 것)은 `redraft` 없이 그대로 쓰고 그림 단계를 건너뛴다.
- 그림 상태는 항상 `check_figures.py state`가 파일과 해시로 다시 계산한다. 확인을 통과했고 명세·원자료 쪽·조각이 그대로인 그림은 재사용한다.

## 1. 조사·분할 → `<WD>/plan.json`
`plan.json`이 있고 `replan`이 아니면 그대로 쓰고 2로 간다. PDF를 이미지로 보지 않는다(다음 단계에서 단위별로 본다).
1. 범위: `<DATA>/기말고사_일정.md`. 사용자 범위가 있으면 따르되 다르면 둘 다 적는다. 녹취록에서 `시험|범위|안 나와`를 grep해 근거에 덧붙인다. **범위를 확정할 근거가 없으면 임의로 정하지 말고 사용자에게 묻는다(AskUserQuestion).**
2. 범위 안 PDF마다 `python3 -I tools/pdf_outline.py <pdf>`로 쪽수·절 구성을 확인한다.
3. 분할: 한 단위 = PDF `max_pages`쪽 이하(30~40쪽 권장), 한 장에만 속함, 긴 장은 절 경계에서 나눔. `uid` = u01, u02 …, `pages` = "시작-끝", `page_count` = 정확한 쪽 수. `practice` = 관련 실습 폴더·파일 경로, `transcripts` = 관련 녹취록(날짜·내용 grep으로 대응). 관련 없으면 빈 배열.
4. `plan.json` 형식:
   - `subject`, `page_title`(`title` 또는 subject), `data_page`(SLUG), `scope_text`, `scope_evidence`
   - `hero`: `{d, line, scope}` (설명 문장은 voice sheet의 한다체)
   - `chapters[]`: `{id: "ch07", num: "07", title: 강의자료 장 제목, nav: "7장", nav_small: 2~5자, fig_prefix: "7", hero_dd: 한 줄, units: [uid…]}`
   - `units[]`: `{uid, chapter_id, title, kind: "new"|"replace", pdf, pages, page_count, subsections[], practice[], transcripts[], existing_section?, notes?}`
   - update만: 대상 페이지의 section id·h2를 grep해 없는 장 = `kind "new"`(`update.new_chapters`), 고칠 장 = `kind "replace"`, `existing_section`, `update.replace_sections`. `update.insert_before`(기본 `"quiz"`). 바꿀 필요 없는 장은 넣지 않는다. `python3 -I tools/split_sections.py <target_html> <WD>/existing`(이미 있으면 둔다). build는 모든 단위 `kind "new"`.
5. 스스로 검사: 모든 단위가 `max_pages` 이하, `pdf`가 있음, 장의 `units`가 모두 `units[]`에 있고 장에 속하지 않은 단위가 없음. 틀리면 한 번 다시 나눈다.
6. 계획을 한 줄로 보고한다(`N장 / M단위 (u01:35쪽, …)`). **`dry_run`이면 여기서 멈추고 plan.json을 보여 준다.**

## 2~5. 단위마다 순서대로
u01부터 하나씩 2→3→4→5를 끝내고 다음 단위로 간다. 한 단위를 끝내기 전에 다음 단위를 시작하지 않는다.

원자료 읽기 공통: 글은 `<WD>/units/<uid>/source.md`(쪽별 글 `## p.N`, [시각] 표시 쪽, 녹취록 강조, 실습 파일 목록)로 읽는다. PDF를 Read(pages 지정, 한 번에 20쪽 이하)로 이미지로 보는 것은 [시각] 표시 쪽, 그림이 있는 쪽, 글이 깨졌거나 표·코드 배치가 의심되는 쪽만이고 같은 쪽을 두 번 보지 않는다. 출처는 PDF 쪽 번호(p.N)로 적는다.

### 2. 전처리·그림 명세
`source.md`와 `figures/manifest.json`이 있고 원자료가 바뀌지 않았으며(`state`의 `source_changed` 없음) `rediscover`가 아니면 건너뛴다.
1. `python3 -I tools/pdf_prep.py <WD>/units/<uid> "<pdf>" <pages> [--transcripts "<f>" …] [--practice "<d>" …]` → 마지막 줄 `PREP: OK`.
2. `source.md`를 읽고 [시각] 쪽만 이미지로 본다.
3. 학습에 필요한 시각 자료(순서도, 아키텍처, 클래스 다이어그램, 디렉터리 트리, 생명주기, 상태 전이, 앱 화면, UI 구성, 수학 도식, 통계 그래프, 표·재무제표 양식, 실행 결과 화면)마다 manifest 항목을 쓴다. 장식·로고·표지는 뺀다.
   - `figures/manifest.json` = `{"uid", "chapter_id", "pdf", "figures": […]}`
   - 항목: `id`=`<chapter_id>-<uid>-figNN`(01부터 쪽 순서), `page`(정수), `locator`, `type`(flowchart|architecture|class-diagram|directory-tree|lifecycle|state-diagram|mobile-screen|ui-component|math|stat-graph|table|financial-statement|code-output|other), `title`, `purpose`, `must_text`, `must_numbers`, `elements`, `relations`(`[{from,to,label}]`), `arrows`, `axes`, `legend`, `data`(원자료 수치 그대로), `method`(화면 html-mockup, 표 html-table, 데이터 그래프 python-graph, 도식 svg, 그 밖 python-svg·reuse), `difficulty`(low|mid|high)
   - 기존 manifest가 있으면 원자료에 그대로 있는 그림은 같은 id·명세를 유지하고 바뀐 쪽만 고친다. 사라진 그림은 `placement: "omitted"`, `omit_reason`.
   - `kind "replace"` 단위: 기존 섹션 `<WD>/existing/<existing_section>.html`에 같은 그림이 있으면 `method: "reuse"`, `reuse_from: "<WD>/existing/<섹션>.html#<그 섹션 안 n번째 figure>"`.
4. `python3 -I tools/check_figures.py validate <WD>/units/<uid> --refresh` → `MANIFEST: OK`가 될 때까지 고친다.

### 3. 본문·퀴즈
`draft.json`이 done이고 `redraft`가 아니면 건너뛴다.
- 먼저 `docs/voice_sheet.md` 전체, `docs/MANUAL.md` 2장(디자인)·4장(주의점)·5-6 "본문의 자리 표시"를 확인한다. 디자인·서술 구조는 `MID`의 비슷한 장(h3 2~3개)이나 `target_html`(있으면)을 참고한다. 문체·서술 방식은 이 단계에서 voice sheet에 맞춰 끝낸다(나중에 전체 문체 통합을 하지 않는다).
- 시작할 때 `rm -f <WD>/units/<uid>/draft.json <WD>/units/<uid>/verify.json`.
- `kind "replace"`: 기존 내용 `<WD>/existing/<existing_section>.html`을 view.py로 읽고, 원자료와 맞는 설명·코드는 살리고 빠지거나 틀린 것을 고친다.
- 내용: 강의자료의 모든 쪽을 빠짐없이 반영(요약해서 빼지 않음), 개념 설명, 예제, 실습 분석(실습 파일을 열어 코드·파일명·식별자 확인, 슬라이드와 다르면 둘 다 싣고 밝힘), 시험 포인트(`.exam`, 교수 강조 반영), 헷갈리는 개념(`.trap`), 그림을 설명하는 문장.
- 그림: 본문에 그리지 않는다. manifest의 그림마다 알맞은 자리에 안내 문장 `<p>`와 그 줄만 단독으로 `<!-- FIGURE: <id> -->`를 넣고, 본문·퀴즈에서 가리킬 때는 `{{fig:<id>}}`를 쓴다. `<svg>`·`<figure>`·폰 목업·그림 CSS를 본문에 쓰지 않는다(코드 `<pre>`와 일반 표 `<div class="tbl">`는 쓴다). 쓰다가 필요 없는 그림·빠진 그림·명세 오류를 찾으면 manifest를 직접 고치고(새 그림 id는 `<chapter_id>-<uid>-fig51`부터, 필요 없는 그림은 `placement: "omitted"`) `validate --refresh`를 다시 돌린다.
- 형식: h3 = "NN-N 주제"(슬라이드 절 번호 기준). 시험 용어 `<span class="k">`(1~4단어). 새 CSS가 꼭 필요하면 `<WD>/units/<uid>/style.css`(클래스는 `<uid>-`로 시작).
- 산출물(`<WD>/units/<uid>/`):
  - `body.html`: 첫 h3부터, section·h2·.sum 없이
  - `quiz.html`: `<details class="q"><summary>질문?</summary><div class="a">정답</div></details>` 8~15개, h3 없이, voice sheet 8~9번 형식. 계산·코드 결과 문제는 python 등으로 직접 계산·실행해 정답 확인
  - `meta.json`: `{"sum": "개조식 2~3문장 120~170자", "traps": [["이거랑","이거"], …]}`, 태그 이름은 `&lt;`
  - `draft.json`: `{"status": "done", "uid", "h3", "quizzes", "check", "open_questions": []}`
- 점검: `python3 -I tools/unit_check.py <WD> <uid> --ui` → `UNITCHECK: OK`가 될 때까지 고친다(tone 후보는 문맥으로 판단, 그림을 아직 안 만들었으므로 FIG PENDING은 정상).

### 4. 그림 재구성·자체 확인
`python3 -I tools/check_figures.py state <WD>/units/<uid> --json`으로 `todo`·`stale`·`failed`인 그림만 만든다(errors·feedback이 있으면 그 문제부터 고친다). 규칙과 stamp 절차는 [`figures.md`](figures.md).
- 그림마다: manifest 항목 → 원자료 그 쪽을 이미지로 봄(같은 쪽 그림은 한 번에) → 기존 노트의 그림 스타일(`target_html`이 있으면 그 figure, 없으면 `mobileappprogramming_finalexam.html`)에 맞춰 조각 작성 → stamp.
- 한 그림에 stamp를 4번 넘게 하지 않는다. 그래도 실패하면 failed로 두고 다음 그림으로 간다(5의 검증에서 한 번 더 보고, 남으면 보고서와 사용자 보고에 적는다).

### 5. 자체 검증 1회 → `verify.json`
작성자 입장을 내려놓고 원자료와 대조한다. `draft.json`은 다시 읽지 않는다. 이 단위의 유일한 검증 단계이며 다시 검증하지 않는다. `verify.json`이 pass/issues이고 초안을 다시 쓰지 않았으며 배치되지 않은 그림이 없으면 건너뛴다.
- 확인(실질적인 학습 내용의 정확성만, 사소한 표현 차이는 문제로 치지 않음)
  - 주요 강의 내용 누락: source.md의 쪽을 차례로 보며 본문에 대응되는지
  - 잘못된 개념·설명, 수치·공식·식별자·계산, 코드·실습 내용(실습 파일을 열어 대조)
  - 예상 문제와 정답: 원자료로 맞는지, 정답이 하나인지, 계산·코드 결과는 python 등으로 직접 확인
  - 그림의 의미: 각 그림 조각을 원자료 그 쪽 이미지와 비교(구성 요소·연결·화살표 방향·수치·축). 고쳤으면 `python3 -I tools/check_figures.py stamp <WD>/units/<uid> <id> --note "<무엇을>"`가 `STAMP: OK`가 되게 함
  - 본문에 배치되지 않은 그림이 unit_check에 나오면 알맞은 자리에 안내 문장과 `<!-- FIGURE: <id> -->`를 넣거나, 필요 없으면 manifest에서 omitted로 바꾸고 `validate`
- 고치는 법: 근거(p.N 또는 파일:줄)를 확인한 것만 Edit으로 작게 고친다. 근거가 불확실하면 고치지 말고 `unresolved`에 한 줄로 적는다.
- 점검: `python3 -I tools/unit_check.py <WD> <uid> --figures --ui` → `UNITCHECK: OK`가 될 때까지 그 오류만 고친다.
- `<WD>/units/<uid>/verify.json` = `{"status": "pass"|"issues", "uid", "fixed": [{"where": "h3·퀴즈·그림 id", "problem", "fix"}], "unresolved": [], "figures_fixed": [], "check": "<unit_check 마지막 줄>"}`. unresolved가 비었으면 pass, 남았으면 issues.
- 한 줄 보고: `u01: 검증 pass — 고침 N, 남은 문제 M, 그림 수정 K`.

## 끝 조건
모든 단위가 draft done, verify pass/issues, 그림 verified/omitted면 `python3 -I tools/wf_state.py <WD>`의 `ready`가 true다. 그렇지 않으면 조립하지 말고 미완료 단위·그림을 사용자에게 알린다(같은 스킬을 다시 실행하면 남은 일만 이어 한다).
