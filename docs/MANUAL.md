# 시험 정리 노트 제작 매뉴얼

이 저장소(`2026_fall_finalexam`)에는 과목별 시험 정리 노트(HTML)를 둡니다. 이 문서는 새 과목 노트를 만들거나 기존 노트를 고칠 때 어느 세션에서든 같은 결과가 나오도록 정리한 절차입니다. 데이터과학기초와 모바일앱프로그래밍1 노트를 만들면서 실제로 겪은 문제와 해결 방법을 반영했습니다.

- 문체·서술 기준: [`docs/voice_sheet.md`](voice_sheet.md) (반드시 함께 읽기)
- 보조 도구: [`tools/`](../tools)
- Claude Code: [`.claude/workflows/`](../.claude/workflows)의 저장된 워크플로우 사용법은 5장 참조
- OpenCode: [`AGENTS.md`](../AGENTS.md)에 따라 3장의 절차를 도구와 서브에이전트로 진행

---

## 1. 저장소와 자료

| 저장소 | 역할 |
|---|---|
| `7829hw/2026_fall_finalexam` (이 저장소) | 완성된 노트. `index.html`(과목 목록), `<과목>_finalexam.html`, `assets/common.css`·`common.js` |
| `7829hw/2026_fall_finalexam_data` | 원자료. `<과목>/강의자료/*.pdf`, `<과목>/실습자료/NN장/NN장 실습소스/…`, `<과목>/녹취록/`, `<과목>/기말고사_일정.md` |
| `7829hw/2026_fall_midterm` | 디자인·서술 구조·예시 구성 참고용 중간고사 노트. 특히 `mobileappprogramming_midterm.html` ch6~ch8. 문체는 voice sheet가 기준이며, 참고 저장소는 수정하지 않음 |

- 시험 범위·일정은 data 저장소의 `기말고사_일정.md`를 먼저 확인합니다. 없으면 "중간고사 이후 범위"로 잡고, 사용자에게 범위를 확인받습니다.
- 사용자가 첨부한 자료를 data 저장소에 넣을 때는 기존 폴더 구조를 그대로 따릅니다(예: `모바일앱프로그래밍/실습자료/12장/12장 실습소스/`).
  - 윈도우에서 만든 zip은 파일명이 CP949입니다. 파이썬 `zipfile`로 열고 `name.encode('cp437').decode('cp949')`로 이름을 복원합니다(`unzip -O cp949`는 이 환경에서 동작하지 않음).
  - 강의 PDF 이름은 기존 형식(`12 머티리얼 라이브러리.pdf`)에 맞춥니다. 제목은 `pdftotext -l 1`로 확인합니다.

## 2. 페이지 디자인 규칙

- 새 과목 페이지는 중간고사 노트의 페이지를 틀로 씁니다: `<head>`(테마 스크립트, Pretendard·JetBrains Mono, `assets/common.css`) → `header.bar`(집 버튼, 빈칸 모드, 정답 모두 펼치기, 테마) → `div.wrap` 안의 `nav.nav` 목차 + `main`(`.hero` → 장별 `section` → 예상 문제 → 헷갈리는 것 모음) → `assets/common.js`.
- `assets/`는 중간고사 저장소의 것을 그대로 복사해 씁니다(첫 줄 주석만 "기말고사"). 공통 CSS는 고치지 않고, 과목 전용 스타일은 페이지 `<style>`에 둡니다.
- 쓸 수 있는 요소
  - `.k`: 빈칸 모드에서 가려지는 시험 용어(1~4단어, 문장 전체 금지)
  - 상자: `.sum`(한 줄 요약), `.exam`(시험 포인트), `.trap`(헷갈림 주의), `.tip`, `.eg`(쉽게 말하면), `.ex`(예시로 이해하기). `.sum`·`.eg`·`.ex`·`.memo`는 공통 CSS에 없으므로 모바일 노트 `<style>`에서 복사
  - 퀴즈: `<details class="q"><summary>질문</summary><div class="a">정답</div></details>`
  - 표: `<div class="tbl"><table>…</table></div>`
- 색은 반드시 CSS 변수(`var(--green)` 등)로 지정해야 다크 모드가 됩니다. 인라인 hex 색은 색 블록 위의 `#fff` 글자만 허용합니다.
- `index.html`에 과목 카드(`li > a.subj`)를 추가합니다. 번호(`.n`)는 01, 02 … 순서.

### 그림
- 슬라이드의 의미 있는 이미지(폰 화면, 도식, 디렉터리 트리, 흐름도, 생명주기, 그래프)는 모두 **직접 재구성**합니다. HTML/CSS 폰 목업(`.phone` 등, 모바일 노트 `<style>` 참고)이나 인라인 SVG를 씁니다. `<img>`, 외부 URL, base64는 쓰지 않습니다. 장식용 로고는 생략해도 됩니다.
- 데이터 그래프는 원 데이터로 다시 계산해 SVG로 그립니다. 시뮬레이션 그림은 시드를 고정하고, 교재 수치와 다르면 캡션에 밝힙니다.
- 캡션: `<figcaption><b>그림 N-k</b> 설명</figcaption>`. 문체는 voice sheet의 캡션 기준을 따릅니다. 장 단위로 번호를 이어서 매기고, 여러 사람이 나눠 쓴 경우 합칠 때 번호를 다시 맞춥니다.
- 폰 목업은 300px 안에 들어가야 합니다(모바일 390px에서 가로 넘침 금지).
- 인라인 SVG 클래스 이름이 공통 CSS와 겹치지 않게 합니다. 실제로 SVG 막대에 `class="bar"`를 썼다가 상단바 `.bar` 스타일이 적용될 뻔했습니다. `.ln`도 공통 CSS가 `stroke-width`를 덮어씁니다.
- 워크플로우로 새로 만드는 그림은 본문과 따로 `units/<uid>/figures/<그림 ID>.html` 조각으로 만들고, 본문에는 `<!-- FIGURE: <그림 ID> -->` 자리만 둡니다(5-6). 조각 안 `id`와 그림 전용 CSS 클래스는 그림 ID로 시작해야 페이지 안에서 충돌하지 않습니다.

## 3. 작업 절차

### 3-1. 자료 파악
1. 강의 PDF의 절 구성과 쪽수를 확인합니다. 쪽마다 첫 `NN-N` 제목을 뽑으면 빠릅니다:
   `for i in $(seq 1 N); do pdftotext -f $i -l $i a.pdf - | grep -m1 -oE '^[0-9]{2}-[0-9] .*'; done`
2. 실습소스 폴더 구조를 확인합니다.
3. 중간고사 노트의 같은 과목 페이지(없으면 모바일 노트)를 읽어 디자인·서술 구조·예시 구성을 파악합니다. 문체는 voice sheet를 읽어 익힙니다.

### 3-2. 초안 (병렬 가능)
- 분량이 많으면 장(또는 장의 절 묶음) 단위로 나눠 여러 에이전트가 초안을 써도 됩니다. 한 단위는 PDF 30~40쪽 이내가 적당합니다.
- 각 작성자는 PDF를 20쪽씩 **이미지까지 보고** 쓰며, 결과는 `<section>` 안쪽 조각 파일 + 퀴즈 조각 파일 + 한 줄 요약/헷갈리는 것 표 행(구조화 출력)으로 냅니다.
- 그림이 많으면 본문 작성과 그림 재구성을 나눕니다. 본문 작성자는 그림 자리와 안내 문장만 쓰고, 그림은 그림 명세(쪽·필수 글자·수치·관계)를 보고 다른 에이전트가 따로 만들며, 또 다른 에이전트가 렌더 스크린숏과 원자료로 검증합니다(5-6).
- 작성 직후 **다른 에이전트가 슬라이드와 한 장씩 대조 검증**합니다: 빠진 내용, 잘못된 이름·숫자·API 레벨, 빠진 그림, 코드 오타, 퀴즈 정답, 다크 모드·390px 렌더. 검증자는 파일을 직접 고칩니다.
- 조각을 합치는 스크립트로 페이지를 만듭니다(목차, hero, 장별 `section`, 예상 문제, 헷갈리는 것 모음).

### 3-3. 통합 (반드시 한 에이전트)
여러 에이전트가 쓴 초안은 **말투와 서술 방식이 장마다 다릅니다.** 장별로 따로 고치게 하면 또 달라집니다. 그래서 통합은 반드시 **하나의 에이전트가 페이지 전체를 순서대로** 합니다. 다른 과목도 같은 에이전트(또는 같은 voice_sheet)로 맞추면 과목 간에도 한 사람이 쓴 것처럼 됩니다.

1. 새 작업은 원본을 작업 폴더의 `before.html`로 보존하고, 이전 작업과 겹치지 않는 폴더에서 페이지를 섹션 파일로 나눕니다. 같은 작업을 이어갈 때에만 진행 기록을 재사용합니다.
   `python3 -I tools/split_sections.py <page.html> <작업폴더>`
2. 통합 에이전트는 `docs/voice_sheet.md`를 먼저 읽습니다. 중간고사 노트 ch6~ch8은 디자인·서술 구조·예시 구성만 참고하고, 새로 합의한 과목별 기준이 있다면 voice sheet 부록에 정리합니다.
3. 두 단계로 진행합니다.
   - **말투**: voice sheet의 블록별 기준(설명형 한다체)을 따릅니다. 섹션 밖에 남은 안내 문장은 `skeleton.html`에서 확인합니다.
   - **서술 방식**: 모든 h3를 "무엇·왜" 문단으로 시작, 코드·그림 앞 안내 문장, 나열은 목록·표, 이유는 짧은 문단, `.ex` 비유, 절 끝 `.exam`/`.trap` 각 최대 1개, 절 크기 통일, 실습 형식, `.sum` 길이 통일.
4. 에이전트는 `python3 -I tools/view.py <작업폴더>/<unit>.html`로 읽고, 바꿀 부분만 고칩니다. 문체만 수정하는 작업에서는 서술 구조와 내용을 보존합니다.
5. 한 단위를 끝낼 때마다 가드를 돌리고 통과한 단위를 `progress.json`에 기록합니다.
   `python3 -I tools/guard.py <작업폴더> <unit>` → `GUARD: OK` 필수
6. 페이지 전체의 일관성을 읽어 확인하고 모든 가드가 통과한 후 합칩니다: `python3 -I tools/join_sections.py <작업폴더> <page.html>`

### 3-4. 검증
통합한 페이지의 최종 검증은 작성·통합에 참여하지 않은 검증자가 읽기 전용으로 수행합니다. 초안 단계의 원자료 대조 검증(3-2)과는 별개입니다. 메인 에이전트가 보고된 문제를 판정하고 확인된 부분을 수정한 뒤 다시 검증합니다.

- `tools/guard.py`: 코드·그림·공식·빈칸 용어·퀴즈 수가 그대로인지.
- `tools/factdiff.py <orig> <new>`: 원래 글의 영문 식별자·숫자가 사라졌는지. 결과는 직접 확인(문장부호만 바뀐 것도 나옴).
- `tools/tonelint.py <file>`: 블록별 종결 어미 후보 검사. 후보의 실제 위반 여부는 문맥으로 판단하고, 출력에 없는 부분도 직접 읽습니다.
- 각 장 앞부분(한 줄 요약 + 처음 두 소제목)을 장끼리 이어 읽고, 다른 사람이 쓴 것처럼 읽히는지 직접 판단합니다.
- `node tools/render_check.js <저장소 안 page.html 절대경로> <스크린숏 폴더>`: 콘솔 오류 0, 390px에서 scrollWidth 390, 다크 모드 스크린숏 확인. 페이지는 반드시 저장소 안에서 검사(`assets/` 경로).
- 그림이 많으면 그림마다 `figure.screenshot()`을 찍어 PIL로 모아(3열) 한 번에 훑어봅니다.

- `tools/lint_page.py <page.html>`: 디자인 규칙 정적 검사(태그 짝, 중복 id, 깨진 `#`링크, `<img>`·외부 그림, 인라인 hex 색, SVG 클래스 충돌, 예상 문제 h3 중복, 표 셀의 날것 태그). `LINT: OK` 필수, WARN은 직접 확인.
- `node tools/ui_check.js <page 절대경로> <폴더> [--figs]`: 빈칸 모드·정답 펼치기·목차 이동·SVG 크기·390px 넘침 요소·다크 모드를 실제로 눌러 봄. `UI: OK` 필수. `--figs`는 그림마다 모바일 다크 스크린숏.

### 3-5. 커밋
- 작업 브랜치 지정이 없으면 사용자 요청에 따라 `main`에 커밋·푸시합니다.
- 커밋 메시지는 한국어로 무엇을 바꿨는지 적습니다.
- 작업 중 생긴 미리보기 파일(`_preview_*.html`)이나 스크린숏은 커밋하지 않습니다.

## 4. 겪은 문제와 주의점
- 같은 파일을 여러 에이전트가 동시에 고치지 않게 단위를 나눕니다.
- 퀴즈 조각에 작성자가 자기 장 제목(h3)을 넣어 예상 문제 섹션에 제목이 두 번 나온 적이 있습니다. 합친 뒤 `grep '<h3>'`로 확인합니다.
- 요약·표 셀에 `<uses-permission>` 같은 태그 이름이 날것으로 들어가면 HTML이 깨집니다. `&lt;`로 바꿉니다.
- 구조화 출력 문자열에 `\"`나 `&lt;span`처럼 이스케이프가 섞여 올 수 있으니 합치기 전에 정리합니다.
- 슬라이드 오타(예: `onDestory`, `nonight`)는 올바른 이름으로 쓰고, 필요하면 `p.memo`로 짧게 밝힙니다. 슬라이드와 실습소스가 다르면 둘 다 싣고 어느 쪽인지 밝힙니다.
- 셸에서 `rm -rf $VAR/*` 꼴은 안전 검사에 막힙니다. 덮어쓰기로 충분하면 삭제하지 말고, 꼭 지워야 하면 절대 경로를 씁니다.
- 사용량 한도로 에이전트가 멈추면 새로 띄우지 말고 같은 에이전트에 이어서 하라고 메시지를 보냅니다(말투 유지). 워크플로우 안에서는 메시지를 보낼 수 없으므로, 통합 에이전트가 `voice_notes.md`·`progress.json`을 남기고 다음 에이전트가 그것을 읽고 **순차로** 이어 합니다(동시에 두 명이 고치지 않음).

## 5. Claude Code 워크플로우 (Dynamic Workflow)

3장의 절차를 Claude Code의 Workflow 도구로 옮긴 것입니다. 스크립트는 `.claude/workflows/*.js`(`meta.name`이 이름)에 있습니다. OpenCode에서는 이 실행 방식 대신 `AGENTS.md`와 3장의 절차를 따릅니다. 품질 기준은 두 환경 모두 3장·voice sheet와 같습니다.

### 5-1. 언제 쓰나
| 작업 | 방법 |
|---|---|
| 새 과목 노트 제작 | `exam-build` |
| 범위 추가(새 장), 새 자료 반영, 장 재작성 같은 큰 수정 | `exam-update` |
| 기존 노트 전체 검증 | `exam-audit` (기본은 보고만, `fix:true`면 수정까지) |
| 노트 전체 문체·서술 방식 통일 | `exam-polish` (단독으로 실행한 뒤에도 3-4의 독립 검증과 렌더·UI 검사를 마침) |
| 본문은 두고 그림만 이어서 만들거나 고침(중단 후 재개, 원자료 변경, 그림 요청 추가) | `exam-figures` |
| 오타, 문장 몇 개, 퀴즈 하나 같은 작은 수정 | 워크플로우 없이 직접(3-3의 분리·수정·병합 절차와 3-4 검증 도구 사용) |

### 5-2. 실행 방법
세션에서 Workflow 도구를 이름과 인자로 부릅니다(대화에서 "exam-audit 워크플로우를 이 인자로 실행해 줘"라고 요청하면 됨). 이번 세션에 새로 만든 스크립트는 이름으로 찾을 수 없으므로 `Workflow({scriptPath: ".claude/workflows/<name>.js", args})`로 부릅니다.
```
Workflow({ name: "exam-build", args: { subject: "회계와사회생활", scope: "5~10장",
  data_dir: "/home/user/2026_fall_finalexam_data/회계와사회생활", target_html: "accounting_finalexam.html" } })
Workflow({ name: "exam-update", args: { subject: "모바일앱프로그래밍", target_html: "mobileappprogramming_finalexam.html",
  update_note: "13장 추가", scope: "13장" } })
Workflow({ name: "exam-audit", args: { subject: "모바일앱프로그래밍", target_html: "mobileappprogramming_finalexam.html",
  sections: ["ch12"], fix: false } })
Workflow({ name: "exam-polish", args: { target_html: "datascience_finalexam.html" } })
Workflow({ name: "exam-figures", args: { subject: "모바일앱프로그래밍", target_html: "mobileappprogramming_finalexam.html",
  workdir: ".work/mobileappprogramming-update", fig_uids: ["u02"] } })
```
- 시작 전에 원자료 저장소가 있어야 합니다(비공개라 세션에 붙여야 함: `add_repo 7829hw/2026_fall_finalexam_data` 후 클론). 중간고사 저장소는 공개라 에이전트가 없으면 클론합니다.
- 공통 인자: `subject`(data 저장소 폴더명), `target_html`(저장소 안 경로), `data_dir`(기본 `../2026_fall_finalexam_data/<subject>`), `workdir`(기본 `.work/<slug>`), `midterm_html`(기본: 과목별 중간고사 노트, 없으면 모바일).
- `exam-build`: `scope`, `title`, `max_pages`(기본 40), `max_rounds`(기본 3), `add_index_card`(기본 true), `update_voice_sheet`(기본 true), `dry_run`(계획만), `allow_uncertain_scope`(기본 false), `replan`, `redraft`.
- `exam-update`: `update_note`(필수, 무엇을 바꾸는지), `tag`(작업 폴더 `.work/<slug>-<tag>`), `scope`, `dry_run`, `replan`, `redraft`.
- 그림 인자(`exam-build`·`exam-update`·`exam-units`·`exam-figures` 공통, 기존 인자와 이름이 겹치지 않음): `fig_max_attempts`(그림 하나의 작성·수리 시도 상한, 기본 4), `fig_max_iters`(그림 상태 기계 반복 상한, 기본 6), `rediscover`(그림 명세를 다시 만듦, 기본 false), `fig_uids`(그림 단계를 돌릴 단위 제한, `exam-figures`용).
- `exam-units`의 `stage`: `"all"`(기본) / `"figures"`(그림만, `exam-figures`가 씀).
- `exam-audit`: `sections`(범위 제한), `fix`(기본 false), `max_rounds`, `dims`(기본 content·quiz·style·html), `style_model`·`html_model`(기본 `haiku`. 처음부터 다른 모델로 돌릴 때만 지정. `opus`면 승격 단계가 없고, `sonnet`이면 escalate 항목은 여전히 Opus로 승격).
- 내부·고급 인자: `slug`(작업 폴더 이름), `audit_dir`(검증 폴더), `midterm_dir`(중간고사 저장소 경로), `repo`(하위 워크플로우를 경로로 찾을 때 저장소 루트), `mode`(`exam-units`의 build/update — exam-update가 정함).
- `exam-polish`: `focus_sections`, `polish_dir`, `note`(추가 지시), `update_voice_sheet`. 새 작업을 시작할 때는 기존 `skeleton.html`·`progress.json`이 없는 `polish_dir`를 사용합니다.
- 계획만 먼저 보려면 `exam-units`를 `dry_run:true`로 부르거나 `exam-build`/`exam-update`에 `dry_run:true`를 줍니다.

### 5-3. 호출 구조와 단계·모델
Workflow API는 하위 워크플로우 호출(`workflow()`)을 **1단계만** 허용합니다(자식 안의 `workflow()`는 오류). 그래서 그림 파이프라인은 별도 하위 워크플로우가 아니라 `exam-units.js` 안에서 `agent()`·`parallel()`·`pipeline()`으로 직접 실행합니다.
```
exam-build / exam-update ──workflow()──▶ exam-units   (그림 파이프라인 포함, 안에서 workflow() 호출 없음)
                         ──workflow()──▶ exam-polish
                         ──workflow()──▶ exam-audit
exam-figures(최상위 진입점) ──workflow()──▶ exam-units {stage:"figures"}
```
- `exam-build`·`exam-update`·`exam-figures`는 하위 워크플로우를 **디스크의 스크립트 경로로 먼저** 부르고, 경로를 읽지 못할 때만 이름으로 부릅니다. 이름으로 부르면 세션 시작 때 등록된 옛 버전이 실행될 수 있기 때문입니다(실제 점검에서 세션 중 수정한 `exam-units` 대신 등록된 옛 버전이 Sonnet 초안을 시작한 일이 있음). 기본 경로는 작업 디렉터리 기준 `./.claude/workflows/<name>.js`이고 `repo` 인자로 바꿀 수 있습니다.

`exam-figures`는 그림만 다시 돌릴 때 사용자가 최상위에서 부르는 얇은 진입점입니다. `exam-build`·`exam-update`·`exam-units`에서 부르면 2단계 중첩이 되므로 부르지 않습니다.

단위마다 다음 순서로 진행하고, 단위끼리는 서로 기다리지 않습니다(`pipeline`).
```
Scout(Haiku) → 그림 탐색·명세 Discover(Haiku)
   → [ 본문·퀴즈 초안 Draft(Opus) ∥ 그림 재구성 Figures(Haiku × 묶음) → 독립 검증(Haiku) → 수리/승격 ]
   → 본문 작성자의 그림 요청 반영 → 그림 마무리
   → 원자료 대조 검증 Verify(Sonnet) → (그림 요청이 나오면) 그림 수리·재검증
→ Gate(Haiku): 모든 단위 verify=pass, 모든 그림 verified, FIGCHECK: OK
→ 조립 Assemble(Haiku, assemble.py가 그림 placeholder 치환) → 통합 Polish(Opus 1명) → 독립 검증 Audit → 수정 Fix
```

| 작업 | 워크플로우 | 모델 | 병렬 | 하는 일 |
|---|---|---|---|---|
| 시험 범위 조사·강의자료 분할 | exam-units | Haiku | — | `기말고사_일정.md`·사용자 지정·녹취록, `pdf_outline.py`, 40쪽 이하 단위로 `plan.json` |
| 그림 식별·명세 | exam-units | Haiku | 단위마다 1명 | PDF를 이미지까지 보고 학습용 그림을 찾아 `figures/manifest.json` |
| 본문·예상 문제 초안 | exam-units | **Opus** | 단위마다 1명, 그림과 동시 | 개념 설명·서술 구조·실습 분석·시험 포인트·퀴즈·헷갈림 비교·그림 설명 문장·그림 위치. SVG 작성 금지 |
| SVG·HTML/CSS 목업·표·그래프 재구성 | exam-units | Haiku (+Python) | 그림 묶음마다 1명 | 묶음은 같은 단위 안에서 난이도 가중치 6 이하·최대 6개 |
| 그림 렌더링 검증 | exam-units | Haiku(작성자와 다른 에이전트) | 묶음마다 | `check_figures.py check` + `fig_render.js` 스크린숏을 직접 봄 |
| 그림 상태 읽기·요청 병합 | exam-units | Haiku | 단위·반복마다 | `check_figures.py merge-requests`·`state` 실행만(판단은 스크립트) |
| 그림 레이아웃 수리 | exam-units | Haiku | 묶음마다 | 시각·형식 문제만 |
| 그림 승격(5-6) | exam-units | Opus | 최대 3개씩 | 의미·데이터 오류 수리, 반복 실패 재작성, 판단 불가 검증, 고난도 사전 상위 검토 |
| 원자료 대조 검증 | exam-units | Sonnet | 단위마다 1명(작성자와 다름) | 쪽 단위 대조, 본문·퀴즈는 직접 수정, 그림 문제는 그림 요청으로 넘김. 통과 못 하면 2차 |
| 검증 게이트 | exam-units | Haiku | — | `wf_state.py`·`check_figures.py`로 **파일 상태**를 보고 판정 |
| HTML 조립·섹션 분리 | exam-build / exam-update | Haiku | — | `assemble.py`(새 페이지) / `--splice`(기존 페이지), `lint_page.py`, `check_figures.py check --page` |
| 전체 문체 통합 | exam-polish | **Opus 1명** | 없음 | split → view → Edit → 섹션마다 `GUARD: OK` → `progress.json` |
| 정적 검사·병합 | exam-polish | Haiku | — | guard 전부 OK일 때만 join, tonelint·factdiff·lint |
| 검증 단위 대응·스냅숏 | exam-audit | Haiku | — | 섹션 ↔ 원자료, 퀴즈 묶음 ↔ 단위, `split_sections.py`·`quiz_items.py` |
| 퀴즈 분류 | exam-audit | Haiku | 40문제마다 | 규칙 1차 등급이 opus가 아닌 문제만 유형·필요 추론으로 판정 |
| 내용 정확성 검증 | exam-audit | Sonnet | 검증 단위마다 | 원자료 대조, Haiku가 만든 그림의 의미적 일치 포함 |
| 단순 퀴즈 검증 | exam-audit | Haiku | 묶음(25문제)마다 | 판단이 어려우면 `escalate` → Opus |
| 복합 퀴즈 검증 | exam-audit | Opus | 묶음(12문제)마다 | 계산은 Python, 코드는 실행으로 확인 |
| 문체 규칙 검증 | exam-audit | Haiku | 1명 | `tonelint.py`·voice sheet 규칙. 정성 판단은 `escalate` → Opus |
| HTML/UI 검증 | exam-audit | Haiku | 1명 | `lint_page.py`·`render_check.js`·`ui_check.js`·`guard.py`·`factdiff.py`·`check_figures.py --page`. 어려운 판단은 `escalate` → Opus |
| 복합 오류 판정·최종 수정 | exam-audit | Opus 1명 | 없음 | 확인된 문제만 수정, 그림 레이아웃만의 문제는 먼저 Haiku 그림 수정자가 고치고 Opus가 검토·병합 |
| 최종 보고서·인덱스 카드 | exam-audit / exam-build | Haiku | — | 보고서는 반환값 `report_markdown` → 메인 세션이 `report_path`에 저장 |

### 5-4. 실패 처리와 재개
- 범위를 확정할 근거가 없으면 `needs_scope`로 멈추고 질문을 돌려줍니다(임의로 정하지 않음).
- 단위가 40쪽을 넘거나 장·단위 대응이 틀리면 계획을 한 번 다시 만들게 하고, 그래도 틀리면 멈춥니다.
- 그림 명세(`MANIFEST: OK`)를 못 만들면 한 번 다시 시도하고, 그래도 안 되면 그 단위는 실패로 남습니다.
- 초안 에이전트가 실패하거나 null이면 한 번 다시 시도합니다. 검증이 `fail`/`incomplete`면 다른 검증자가 2차 검증합니다. 그래도 남으면 게이트에서 멈추고 단위별 미해결·미확인 항목을 돌려줍니다.
- 그림을 한 번의 실행에서 `fig_max_attempts`번 작성·수리해도 검증을 통과하지 못하거나 상태가 더 바뀌지 않으면 실패로 남고, 게이트가 `stage:"figures"`로 멈춥니다. **검증되지 않은 그림은 조립되지 않습니다**(`assemble.py`가 거부).
- 검증자가 두 번 다 결과를 못 내면 "검증되지 않음"으로 보고서에 남깁니다(성공으로 치지 않음). 퀴즈는 `quiz_checked`에 빠진 문제를 상위 모델로 다시 맡기고, 그래도 빠지면 `coverage_gaps`에 남깁니다.
- 결과 `status`: `ok`(남은 문제·미확인 없음) / `unverified_items`(문제는 없지만 원자료로 확인 못 한 항목 있음 — 성공으로 치지 않고 보고서 맨 위에) / `issues`(남은 문제, 검증 못 한 범위, 원자료와 대응 못 한 섹션) / `needs_scope` / `stopped`(어느 단계에서 왜 멈췄는지 `stage`·`reason`).
- 하위 에이전트는 보고서용 `.md` 파일을 직접 쓸 수 없습니다(하네스 정책: 결과는 텍스트로 돌려줘야 함). 그래서 보고서는 반환값으로 받고 메인 세션이 저장합니다. `plan.json`·`verify.json`·`figures/*.json`·`audit/round*/…json` 같은 작업 데이터와 노트 HTML은 에이전트가 직접 씁니다.
- 재개: 같은 인자로 다시 실행하면 `plan.json`, `units/*/draft.json·verify.json`, `units/*/figures/`의 기록, `polish/progress.json`을 보고 끝난 일은 건너뜁니다. 같은 세션이면 `resumeFromRunId`로도 이어집니다. 처음부터 다시 나누려면 `replan:true`, 초안을 다시 쓰려면 `redraft:true`, 그림 명세를 다시 만들려면 `rediscover:true`, 그림만 이어서 하려면 `exam-figures`.
  - 그림은 상태를 항상 파일에서 다시 계산합니다. 검증을 통과했고 명세·원자료 쪽·조각이 그대로인 그림은 재사용하고, 실패·미검증·바뀐 그림만 다시 만듭니다.
  - 원자료 PDF가 바뀌면 그 그림이 있는 **쪽**의 해시(글자 + 저해상도 렌더)가 달라진 그림만 `stale`·`source_changed`가 되고, 그림 탐색이 명세를 다시 확인(`validate --refresh`)할 때까지 표시가 남습니다. 다른 쪽만 바뀐 경우 그림은 그대로 재사용됩니다.
  - 시도 수는 명세·원자료 쪽이 같은 동안만 누적되고(검증자 지적이나 원자료 변경으로 명세가 바뀌면 0부터), 시도 상한은 실행마다 새로 셉니다. 그래서 실패로 멈춘 그림도 `exam-figures`를 다시 실행하면 다시 시도합니다.
  - 초안을 재사용했는데 명세에 본문에 배치되지 않은 그림이 생기면(재개·`rediscover`·원자료 변경) Opus가 자리만 넣고 그 단위는 원자료 대조를 다시 받습니다.
  - manifest가 없는 예전 작업 폴더의 초안(본문 안에 그림을 직접 그린 것)은 `redraft` 없이 그대로 쓰고 그림 단계를 건너뜁니다(하위 호환).
- 통합이 시작된 뒤(`polish/skeleton.html` 있음)에는 조립을 다시 하지 않습니다(통합 결과 보호).

### 5-5. 작업 폴더 (`.work/`, 커밋하지 않음)
```
.work/<slug>/
  plan.json                      1단계 계획 (chapters, units, update)
  units/<uid>/body.html quiz.html meta.json [style.css] draft.json verify.json
  units/<uid>/figures/           그림(5-6)
    manifest.json                그림 명세(본문 작성자·그림 작성자·검증자가 함께 참조)
    <fid>.html [<fid>.css] [src/<fid>.py]     그림 조각(+그림 전용 CSS, Python 생성 스크립트)
    <fid>.build.json             작성 기록: 해시, attempts, history(모델·메모), escalated
    <fid>.verify.json            독립 검증: status, checks, issues[{kind}], must_checked, 해시
    <fid>.review.json            고난도 그림 상위(Opus) 검토
    requests/<who>.json → requests/done/   그림 요청(draft, verify-r1 …)
    progress.json                상태 요약(사람·재개용, 판단은 매번 다시 계산)
  shots/  shots/fig/<uid>/       단위 미리보기·그림 렌더 스크린숏
  existing/                      (update) 기존 페이지를 나눈 것
  polish/  skeleton.html orig/ <section>.html before.html joined.html progress.json voice_notes.md profile_before.txt
  audit/   units.json head.html round<N>/{view/, quiz_items.json, <dim>-<aid>.json, shots/, ui/} report.md(메인 세션이 저장)
  fix/     round<N>/ round<N>.before.html round<N>.json round<N>.figfix.json round<N>-ui/ round<N>-figui/
  before_update.html spliced.flag   (update) 끼우기 전 백업, 끼우기 완료 표시
  units/<uid>/figures/.pagehash.json   원자료 쪽 해시 캐시(크기·수정 시각이 키)
```
- 단위 미리보기는 저장소 루트의 `_preview_<slug>_<uid>.html`, 그림 미리보기는 `_preview_fig_<작업폴더>_<uid>.html`(assets 경로 때문). `.gitignore`에 있습니다.
- 보조 도구: `tools/assemble.py`(조립·미리보기·끼우기·그림 치환), `tools/check_figures.py`(그림 명세·상태·해시·정적 검사), `tools/fig_render.js`(그림 렌더 검사·스크린숏), `tools/quiz_items.py`(퀴즈 ID·1차 등급), `tools/pdf_outline.py`(쪽별 절 제목), `tools/wf_state.py`(진행 상태 JSON), `tools/lint_page.py`, `tools/ui_check.js`.

### 5-6. 그림 재구성 파이프라인
**명세(manifest)** — 단위마다 Haiku가 PDF를 이미지까지 보고 `figures/manifest.json`을 씁니다. 그림마다 `id`(`<장 id>-<uid>-figNN`, 예 `ch12-u03-fig01`), `pdf`·`page`·`locator`(쪽 안 위치), `type`(flowchart, architecture, class-diagram, directory-tree, lifecycle, state-diagram, mobile-screen, ui-component, math, stat-graph, table, financial-statement, code-output, other), `title`, `purpose`, `must_text`, `must_numbers`, `elements`, `relations`, `arrows`, `axes`, `legend`, `data`, `method`(svg / html-mockup / html-table / python-svg / python-graph / reuse), `difficulty`(low·mid·high), `exam_critical`, `computed`, `placement`, `requested_by`를 적습니다. `check_figures.py validate`가 형식·ID·쪽을 검사하고 쪽 해시를 기록합니다. 장식용 그림·로고는 제외합니다.

**본문의 자리 표시** — 본문 작성자(Opus)는 그림 자리에 한 줄만 씁니다. 본문·퀴즈에서 그림을 가리킬 때는 `{{fig:<id>}}`를 씁니다.
```html
<p>액티비티의 생명주기는 다음과 같다.</p>
<!-- FIGURE: ch12-u03-fig03 -->
<p>{{fig:ch12-u03-fig03}}처럼 onCreate 다음에 onStart가 호출된다.</p>
```
조각은 `<figure class="fig" data-fig="<id>"> … <figcaption><b>{{fig:<id>}}</b> 설명</figcaption></figure>` 하나입니다. `assemble.py`가 자리 표시를 조각으로 바꾸고, 장 안 문서 순서대로 `그림 N-k` 번호를 매겨(예전 방식 인라인 그림과 섞여도 순서대로) 캡션·본문·퀴즈 참조를 모두 바꾸며, `<fid>.css`를 페이지 `<style>`에 넣습니다. 조각 안 `id`가 `<fid>-`로 시작하지 않으면 접두를 붙이고 참조도 같이 바꾸며, 그래도 페이지에 중복 `id`가 있으면 실패합니다. 잘못된 그림 ID, 없는 조각, 검증 안 된 그림, 본문에 배치되지 않은 manifest 그림, 반영 안 된 그림 요청, 미해결 `{{fig:}}` 참조가 있으면 실패합니다(`--only` 미리보기만 예외: 작성 중 그림은 자리 표시로 넣고 `FIG PENDING`을 출력).

**그림 요청** — 본문 작성자와 원자료 검증자는 그림 파일을 고치지 않고 `figures/requests/<who>.json`에 요청을 씁니다: `new`(새 그림 명세, 본문에 자리 표시도 넣음), `omit`(불필요한 그림, 이유), `fix`(문제·근거·`semantic` 여부·명세 보정 `patch`). `check_figures.py merge-requests`가 순서대로 반영하고 `requests/done/`으로 옮깁니다. 요청이 남아 있거나 새 그림이 검증되기 전에는 게이트·조립을 통과하지 못합니다. 본문 작성 중에는 요청을 병합하지 않으므로(작성자가 파일을 쓰는 중일 수 있음) 동시 편집이 없습니다.

**상태** — `check_figures.py state`가 파일과 해시로 매번 다시 계산합니다: `todo`(조각 없음) → `stale`(명세·원자료 쪽이 바뀌었거나 작성 기록 없이 조각이 바뀜) → `built`(검증 기록 없음) → `failed`/`unsure`/`needs_review`/`review_failed` → `verified`(또는 `omitted`). 검증 기록은 명세·원자료 쪽·조각 해시가 지금과 같을 때만 유효하므로 오래된 검증이 재사용되지 않습니다. `stamp`는 작성 기록과 조각이 어긋나거나, `pass`인데 `checks`에 false가 있거나 `must_checked`에 빠진 항목이 있으면 검증 기록을 거부합니다. 조각 해시에는 `.html`·`.css`·`src/<fid>.py`가 모두 들어갑니다. 잘못된 새 그림 요청(ID·쪽·필수 항목 오류)은 manifest에 반영하지 않고 오류로 보고합니다.

**병렬·묶음** — 서로 다른 그림 묶음을 동시에 처리합니다. 묶음은 같은 단위(같은 강의자료) 안에서 난이도 가중치(low 1, mid 2, high 4)를 합쳐 6 이하, 최대 6개입니다. 단순한 그림은 한 에이전트가 여러 개, 복잡한 그림은 작은 묶음으로 맡습니다. 같은 그림을 두 에이전트가 동시에 맡지 않으며, 작성·수리가 끝난 묶음은 곧바로(`pipeline`) 다른 Haiku 에이전트가 검증합니다. 실제 동시 실행 수는 런타임 한도(워크플로우당 최대 16, CPU 수에 따라 더 적음) 안에서 줄을 섭니다.

**검증** — 작성자와 다른 Haiku가 원자료 쪽 이미지, 조각, `check_figures.py check`(SVG XML 문법·viewBox, id 접두·깨진 참조, CSS 변수 색, `<img>`·`<image>`·외부 URL·base64 금지, 캡션 형식, 그림 CSS 접두, `lint_page.py --fragment`, 필수 텍스트·수치 누락 후보, 합니다체·해요체 문체 후보)와 `fig_render.js`(390px 밝게·어둡게, 1280px 밝게 스크린숏, 페이지 가로 넘침, SVG 글자 잘림·겹침, HTML 글자 잘림, 다크 모드 대비)를 확인합니다. 의미 일치, 필수 텍스트·수치, 구성 요소, 연결 관계·화살표 방향, 축·범례·데이터, 문법, 잘림·겹침, 390px, 라이트·다크 가독성, 디자인 일관성을 항목별로 `verify.json`에 적고, 판단할 수 없으면 `unsure`로 둡니다(추측 통과 금지).

**모델 승격 조건**
| 상황 | 다음 작업 |
|---|---|
| 첫 작성 | Haiku |
| 검증 실패가 레이아웃·형식 문제만(layout, overflow, clip, overlap, contrast, syntax, style, caption)이고 지금까지 시도 3회 미만 | Haiku 수리 |
| 구성 요소·글자 누락(missing, text)이 있고 의미 문제는 없으며 시도 2회 미만 | Haiku 수리 |
| 의미·데이터 문제(semantic, data, relation, arrow, axis) | Opus 수리 |
| 반복 실패: 레이아웃 문제라도 시도 3회 이상 실패, 또는 이미 2회 이상 작성한 그림을 다시 작성(stale)해야 함 | Opus 재작성·수리 |
| 원자료 검증자가 의미 오류로 지적한 그림의 재작성 | Opus, 이후 상위 검토 대상 |
| 검증자가 원자료와의 일치를 판단하지 못함(`unsure`) | Opus 독립 검증 |
| **사전 지정**: difficulty high, `exam_critical`이면서 difficulty mid 이상, math·stat-graph·financial-statement(low 제외), `computed` | Haiku 검증 통과 뒤 Opus 상위 검토(`review.json`) 필수. 상위 검토는 5개씩 묶음 |
| 시도 수가 `fig_max_attempts`에 도달했는데 통과 못 함 | 실패로 남김(게이트 중단) |

Opus가 고친 그림도 다른 Haiku 에이전트가 다시 렌더·형식 검증합니다.

### 5-7. 최종 검증의 모델 배정
- **Content Auditor(Sonnet)**: 기존 원자료 대조 범위를 그대로 유지하고, Haiku가 재구성한 그림의 의미적 일치를 추가로 확인합니다(`data-fig`로 manifest의 원자료 쪽을 찾음).
- **Quiz Auditor**: `quiz_items.py`가 모든 `details.q`에 안정 ID(`q-<섹션>-<순번>-<질문·정답 해시>`)를 붙이고 규칙으로 1차 등급을 매깁니다. 내용이 바뀐 문제는 해시가 바뀌어 다시 분류·검증됩니다.
  - 규칙 `opus`: 계산(수학·통계·회계 분개·재무제표), 코드 실행 결과, 논증 타당성, 복수 정답, 개념 비교·이유·절차.
  - 규칙 `unsure`: '틀린/해당하지 않는 것' 객관식, 코드 빈칸, 그림·표 해석, 긴 해설, '~하면?' 조건 추론, 규칙으로 판단 불가.
  - 규칙 `haiku`: 정형 질문(`빈칸에 들어갈 말은?`, 용어·이름·정의·약자를 묻는 질문), 해설이 짧은 단순 객관식. 그 밖의 단순 사실 질문은 규칙만으로 판단하지 않고 `unsure`로 두어 분류 에이전트가 판정.
  - Haiku 분류 에이전트가 `haiku`·`unsure` 문제를 문제 유형과 필요한 추론만으로 다시 판정합니다(원래 정답의 신뢰도나 자신감은 기준이 아님). 최종 등급은 규칙 `opus`면 Opus, 그 외에는 분류가 `haiku`일 때만 Haiku이고 `opus`·`unsure`·결과 없음은 Opus입니다.
  - 검증자는 맡은 qid마다 `quiz_checked`를 돌려줍니다. 빠진 qid와 Haiku가 `escalate`한 qid는 Opus가 독립 검증하고, 끝까지 결과가 없으면 `coverage_gaps`(성공 아님)에 남습니다.
- **Style Auditor(Haiku)**: `tonelint.py`와 voice sheet의 규칙(한다체, 제목·라벨, 캡션, `.exam`·`.trap`·`.sum`, 퀴즈 서술, PROFILE 장별 구조)을 검사합니다. 장별 설명 깊이 같은 정성 판단은 `escalate`로 올리면 Opus가 독립 판정하고, 문체 통합 자체는 exam-polish의 단일 Opus가 맡습니다.
- **HTML Auditor(Haiku)**: 기존 도구 전부와 `check_figures.py check --page`를 실행하고 스크린숏을 직접 봅니다. 복잡한 시각 오류나 내용 손실 판단은 `escalate` → Opus.
- **Fixer**: 그림의 배치·잘림·색 문제만인 finding(`figure_layout_only`)은 Haiku 그림 수정자가 먼저 섹션 파일에서 고치고(병합 안 함), 이어서 단일 Opus 수정자가 그 변경을 검토하고 나머지 finding을 판정·수정한 뒤 병합합니다. 두 에이전트는 순서대로 실행되어 같은 파일을 동시에 고치지 않습니다.

### 5-8. 비용 최적화 원칙과 측정
- 가격 차이는 Haiku↔Sonnet이 Sonnet↔Opus보다 큽니다. 그래서 정형 작업(조사·분할·도구 실행·그림 재구성·형식 검증·게이트·조립·보고)은 Haiku, 원자료 대조는 Sonnet, 글쓰기·복잡한 추론·판정·통합은 Opus에 둡니다.
- 반복되는 판단(상태·해시·묶음·승격 등급·퀴즈 ID·1차 등급)은 Python 도구가 정하고 에이전트는 실행·확인만 합니다.
- 그림 하나마다 에이전트를 띄우지 않고 같은 단위의 그림을 묶어 문맥을 한 번만 읽힙니다.
- 승격은 사전 조건(난이도·유형·시험 영향)과 사후 조건(의미 오류·반복 실패·판단 불가)으로만 일어납니다.
- `python3 -I tools/wf_cost.py <Transcript dir>`: 워크플로우 실행 기록에서 모델별·역할별 실제 토큰(입력·캐시 쓰기·캐시 읽기·출력)과 실제 서빙 모델을 뽑고, 공식 가격(기본 Haiku 5.5 $0.10/$0.50, Sonnet 5.5 $2/$10, Opus 5.5 $4/$20 per 1M)으로 비용을 추정합니다. 전후 비교는 같은 원자료 단위를 두 워크플로우로 돌린 뒤 이 도구로 비교합니다.
- 워크플로우 반환값의 `metrics`는 모델별·역할별 **호출 수**와 그림 작성·재작성·승격·상위 검토 수입니다. 토큰과 비용은 스크립트 안에서 알 수 없으므로 `/workflows` 화면이나 사용량 화면에서 확인합니다(임의로 추정해 적지 않음). 바꾸기 전후 비교는 같은 원자료의 대표 단위 하나로 `exam-units`(또는 `exam-figures`)를 돌려 호출 수·재작성 수·승격 수와 검증 결과(누락·오류 수)를 함께 봅니다.

### 5-9. 도구 테스트
- `python3 -m pytest -q tools/tests`: tonelint, 그림 도구(명세 검증, 요청 병합, 상태·해시·원자료 변경 감지, 정적 검사, placeholder 치환·번호·ID 충돌·누락/미검증 실패, `--only`·`--splice`, 예전 `assemble.py`와 같은 결과), quiz_items, 기존 페이지 검사.
- `node tools/tests/wf_sim.js`: 가짜 `agent()`로 워크플로우 스크립트를 그대로 실행해 1단계 중첩, 모델 배정, 승격, 본문∥그림 동시 실행, 같은 그림 동시 편집 없음, 게이트 중단, 재개, 퀴즈 배정을 확인합니다. 실제 Workflow 런타임 실행을 대신하지는 않습니다.
