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

## 3. 작업 절차

### 3-1. 자료 파악
1. 강의 PDF의 절 구성과 쪽수를 확인합니다. 쪽마다 첫 `NN-N` 제목을 뽑으면 빠릅니다:
   `for i in $(seq 1 N); do pdftotext -f $i -l $i a.pdf - | grep -m1 -oE '^[0-9]{2}-[0-9] .*'; done`
2. 실습소스 폴더 구조를 확인합니다.
3. 중간고사 노트의 같은 과목 페이지(없으면 모바일 노트)를 읽어 디자인·서술 구조·예시 구성을 파악합니다. 문체는 voice sheet를 읽어 익힙니다.

### 3-2. 초안 (병렬 가능)
- 분량이 많으면 장(또는 장의 절 묶음) 단위로 나눠 여러 에이전트가 초안을 써도 됩니다. 한 단위는 PDF 30~40쪽 이내가 적당합니다.
- 각 작성자는 PDF를 20쪽씩 **이미지까지 보고** 쓰며, 결과는 `<section>` 안쪽 조각 파일 + 퀴즈 조각 파일 + 한 줄 요약/헷갈리는 것 표 행(구조화 출력)으로 냅니다.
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
| 오타, 문장 몇 개, 퀴즈 하나 같은 작은 수정 | 워크플로우 없이 직접(3-3의 분리·수정·병합 절차와 3-4 검증 도구 사용) |

### 5-2. 실행 방법
세션에서 Workflow 도구를 이름과 인자로 부릅니다(대화에서 "exam-audit 워크플로우를 이 인자로 실행해 줘"라고 요청하면 됨).
```
Workflow({ name: "exam-build", args: { subject: "회계와사회생활", scope: "5~10장",
  data_dir: "/home/user/2026_fall_finalexam_data/회계와사회생활", target_html: "accounting_finalexam.html" } })
Workflow({ name: "exam-update", args: { subject: "모바일앱프로그래밍", target_html: "mobileappprogramming_finalexam.html",
  update_note: "13장 추가", scope: "13장" } })
Workflow({ name: "exam-audit", args: { subject: "모바일앱프로그래밍", target_html: "mobileappprogramming_finalexam.html",
  sections: ["ch12"], fix: false } })
Workflow({ name: "exam-polish", args: { target_html: "datascience_finalexam.html" } })
```
- 시작 전에 원자료 저장소가 있어야 합니다(비공개라 세션에 붙여야 함: `add_repo 7829hw/2026_fall_finalexam_data` 후 클론). 중간고사 저장소는 공개라 에이전트가 없으면 클론합니다.
- 공통 인자: `subject`(data 저장소 폴더명), `target_html`(저장소 안 경로), `data_dir`(기본 `../2026_fall_finalexam_data/<subject>`), `workdir`(기본 `.work/<slug>`), `midterm_html`(기본: 과목별 중간고사 노트, 없으면 모바일).
- `exam-build`: `scope`, `title`, `max_pages`(기본 40), `max_rounds`(기본 3), `add_index_card`(기본 true), `update_voice_sheet`(기본 true), `dry_run`(계획만), `allow_uncertain_scope`(기본 false).
- `exam-update`: `update_note`(필수, 무엇을 바꾸는지), `tag`(작업 폴더 `.work/<slug>-<tag>`), `scope`, `dry_run`.
- `exam-audit`: `sections`(범위 제한), `fix`(기본 false), `max_rounds`, `dims`(기본 content·quiz·style·html).
- `exam-polish`: `focus_sections`, `polish_dir`, `note`(추가 지시), `update_voice_sheet`. 새 작업을 시작할 때는 기존 `skeleton.html`·`progress.json`이 없는 `polish_dir`를 사용합니다.
- 계획만 먼저 보려면 `exam-units`를 `dry_run:true`로 부르거나 `exam-build`/`exam-update`에 `dry_run:true`를 줍니다.

### 5-3. 단계와 모델
| 단계 | 워크플로우 | 모델 | 병렬 | 하는 일 |
|---|---|---|---|---|
| 1 조사·분할 | exam-units | Haiku | — | 범위 확인(`기말고사_일정.md`·사용자 지정·녹취록), `pdf_outline.py`로 쪽·절 파악, 40쪽 이하 단위로 나눠 `plan.json` |
| 2 초안 | exam-units | Sonnet | 단위마다 1명 | PDF를 이미지까지 보고, 실습·녹취록 종합. `units/<uid>/`에만 씀 |
| 3 대조 검증 | exam-units | Sonnet | 단위마다 1명(작성자와 다름) | 쪽 단위 대조, 근거 확인 후 그 단위 파일만 수정. 통과 못 하면 다른 검증자가 2차 |
| 게이트 | exam-units | Haiku | — | `wf_state.py`로 **파일 상태**를 보고 모든 단위 `verify=pass`일 때만 다음 단계 |
| 조립 | exam-build / exam-update | Haiku | — | `assemble.py`(새 페이지) / `assemble.py --splice`(기존 페이지에 끼우기) |
| 4 통합 | exam-polish | **Opus 1명** | 없음 | split → view → Edit → 섹션마다 `GUARD: OK` → `progress.json`. join은 검사 단계가 모든 guard OK일 때만 |
| 5 독립 검증 | exam-audit | Sonnet | 내용·퀴즈는 단위마다, 문체·HTML 각 1명 | 읽기 전용. 결과는 `audit/round<N>/<dim>.json` |
| 6 수정·재검증 | exam-audit | Opus 1명 | 없음 | 확인된 문제만 수정, 충돌은 원자료로 판정, 바뀐 섹션만 재검증. 최대 3회 |
| 보고 | exam-audit | Haiku | — | 보고서 마크다운을 반환값 `report_markdown`으로 돌려줌 → 메인 세션이 `report_path`(`audit/report.md`)에 저장 |

### 5-4. 실패 처리와 재개
- 범위를 확정할 근거가 없으면 `needs_scope`로 멈추고 질문을 돌려줍니다(임의로 정하지 않음).
- 단위가 40쪽을 넘거나 장·단위 대응이 틀리면 계획을 한 번 다시 만들게 하고, 그래도 틀리면 멈춥니다.
- 초안 에이전트가 실패하거나 null이면 한 번 다시 시도합니다. 검증이 `fail`/`incomplete`면 다른 검증자가 2차 검증합니다. 그래도 남으면 게이트에서 멈추고 단위별 미해결·미확인 항목을 돌려줍니다.
- 검증자가 두 번 다 결과를 못 내면 "검증되지 않음"으로 보고서에 남깁니다(성공으로 치지 않음).
- 결과 `status`: `ok`(남은 문제·미확인 없음) / `unverified_items`(문제는 없지만 원자료로 확인 못 한 항목 있음 — 성공으로 치지 않고 보고서 맨 위에) / `issues`(남은 문제, 검증 못 한 범위, 원자료와 대응 못 한 섹션) / `needs_scope` / `stopped`(어느 단계에서 왜 멈췄는지 `stage`·`reason`).
- 하위 에이전트는 보고서용 `.md` 파일을 직접 쓸 수 없습니다(하네스 정책: 결과는 텍스트로 돌려줘야 함). 그래서 보고서는 반환값으로 받고 메인 세션이 저장합니다. `plan.json`·`verify.json`·`audit/round*/…json` 같은 작업 데이터와 노트 HTML은 에이전트가 직접 씁니다.
- 재개: 같은 인자로 다시 실행하면 `plan.json`과 `units/*/draft.json·verify.json`, `polish/progress.json`을 보고 끝난 일은 건너뜁니다. 같은 세션이면 `resumeFromRunId`로도 이어집니다. 처음부터 다시 나누려면 `replan:true`, 초안을 다시 쓰려면 `redraft:true`.
- 통합이 시작된 뒤(`polish/skeleton.html` 있음)에는 조립을 다시 하지 않습니다(통합 결과 보호).

### 5-5. 작업 폴더 (`.work/`, 커밋하지 않음)
```
.work/<slug>/
  plan.json                      1단계 계획 (chapters, units, update)
  units/<uid>/body.html quiz.html meta.json [style.css] draft.json verify.json
  shots/                         단위 미리보기 렌더 결과
  existing/                      (update) 기존 페이지를 나눈 것
  polish/  skeleton.html orig/ <section>.html before.html joined.html progress.json voice_notes.md profile_before.txt
  audit/   units.json head.html round<N>/{view/, <dim>-<aid>.json, shots/, ui/} report.md(메인 세션이 저장)
  fix/     round<N>/ round<N>.before.html round<N>.json
```
- 단위 미리보기는 저장소 루트의 `_preview_<slug>_<uid>.html`(assets 경로 때문). `.gitignore`에 있습니다.
- 보조 도구: `tools/assemble.py`(조립·미리보기·끼우기), `tools/pdf_outline.py`(쪽별 절 제목), `tools/wf_state.py`(진행 상태 JSON), `tools/lint_page.py`, `tools/ui_check.js`.
