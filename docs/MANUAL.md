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
- 그림이 많으면 본문 작성과 그림 재구성을 나눕니다. 본문 작성자는 그림 자리와 안내 문장만 쓰고, 그림은 그림 명세(쪽·필수 글자·수치·관계)를 보고 다른 에이전트가 따로 만들며 `check_figures.py stamp`(정적 검사 + 렌더 검사)로 스스로 확인합니다(5-6).
- 작성 직후 **다른 에이전트가 원자료와 한 번 대조 검증**합니다: 빠진 내용, 잘못된 개념·이름·숫자, 코드·실습, 퀴즈 정답, 그림의 의미. 검증자는 파일을 직접 고치고, 같은 내용을 다시 검증하는 단계는 두지 않습니다.
- 처음 작성할 때 voice sheet의 문체·서술 방식을 지킵니다. 페이지 전체 문체 통합(3-3)은 따로 요청이 있을 때만 합니다.
- 조각을 합치는 스크립트로 페이지를 만듭니다(목차, hero, 장별 `section`, 예상 문제, 헷갈리는 것 모음).

### 3-3. 통합 (요청이 있을 때, 반드시 한 에이전트)
기본 제작·업데이트에서는 하지 않습니다(작성 단계에서 voice sheet를 따름). 사용자가 전체 문체 통합을 요청하거나, 작은 문체 수정을 직접 할 때 이 절차를 씁니다. 여러 에이전트가 쓴 초안은 **말투와 서술 방식이 장마다 다릅니다.** 장별로 따로 고치게 하면 또 달라집니다. 그래서 통합은 반드시 **하나의 에이전트가 페이지 전체를 순서대로** 합니다. 다른 과목도 같은 에이전트(또는 같은 voice_sheet)로 맞추면 과목 간에도 한 사람이 쓴 것처럼 됩니다.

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

### 3-4. 검증 도구
조립·수정한 페이지는 `python3 -I tools/autocheck.py <page.html> [--before <원본>]` 하나로 아래 도구를 모두 돌립니다(`AUTOCHECK: OK` 필수). 자동 검사가 실패하면 그 오류만 고치고 다시 돌립니다. 내용 검증은 3-2의 단위별 1회가 기본이고, 정밀 검토는 요청이 있을 때만 `exam-audit`으로 합니다.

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

3장의 절차를 Claude Code의 Workflow 도구로 옮긴 것입니다. 스크립트는 `.claude/workflows/*.js`(`meta.name`이 이름)에 있습니다. OpenCode에서는 `AGENTS.md`와 3장의 절차를 따릅니다.

목표는 시험 대비에 충분히 정확하고 읽기 좋은 노트를 적은 비용으로 만드는 것입니다. 그래서 **같은 내용을 여러 에이전트가 반복 검증하지 않습니다.** 단위마다 원자료 대조 검증은 1회이고, 그림은 작성자가 도구로 스스로 확인하며, 정형 작업(전처리·상태 계산·조립·자동 검사·보고서)은 Python/Node 스크립트가 맡습니다.

### 5-1. 언제 쓰나
| 작업 | 방법 |
|---|---|
| 새 과목 노트 제작 | `exam-build` |
| 범위 추가(새 장), 새 자료 반영, 장 재작성 같은 큰 수정 | `exam-update` (바뀐 장만 작성·검증) |
| 본문은 두고 그림만 이어서 만들거나 고침(중단 후 재개, 원자료 변경) | `exam-figures` |
| 노트 전체 문체 통합 | `exam-polish` — **사용자가 명시적으로 요청할 때만** |
| 별도의 정밀 검토 | `exam-audit` — **사용자가 명시적으로 요청할 때만** (기본은 보고만, `fix:true`면 수정안 적용) |
| 오타, 문장 몇 개, 퀴즈 하나 같은 작은 수정 | 워크플로우 없이 직접(3-3의 분리·수정·병합과 `autocheck.py`) |

### 5-2. 실행 방법
세션에서 Workflow 도구를 이름과 인자로 부릅니다. 이번 세션에 새로 만든 스크립트는 이름으로 찾을 수 없으므로 `Workflow({scriptPath: ".claude/workflows/<name>.js", args})`로 부릅니다.
```
Workflow({ name: "exam-build", args: { subject: "회계와사회생활", scope: "5~10장",
  data_dir: "/home/user/2026_fall_finalexam_data/회계와사회생활", target_html: "accounting_finalexam.html" } })
Workflow({ name: "exam-update", args: { subject: "모바일앱프로그래밍", target_html: "mobileappprogramming_finalexam.html",
  update_note: "13장 추가", scope: "13장" } })
Workflow({ name: "exam-figures", args: { subject: "모바일앱프로그래밍", target_html: "mobileappprogramming_finalexam.html",
  workdir: ".work/mobileappprogramming-update", fig_uids: ["u02"] } })
Workflow({ name: "exam-polish", args: { target_html: "datascience_finalexam.html" } })          // 요청이 있을 때만
Workflow({ name: "exam-audit", args: { subject: "모바일앱프로그래밍", target_html: "mobileappprogramming_finalexam.html",
  sections: ["ch12"], fix: false } })                                                       // 요청이 있을 때만
```
- 시작 전에 원자료 저장소가 있어야 합니다(비공개라 세션에 붙여야 함: `add_repo 7829hw/2026_fall_finalexam_data` 후 클론). 중간고사 저장소는 공개라 없으면 클론합니다.
- 공통 인자: `subject`(data 저장소 폴더명), `target_html`(저장소 안 경로), `data_dir`(기본 `../2026_fall_finalexam_data/<subject>`), `workdir`(기본 `.work/<slug>`), `midterm_html`.
- `exam-build`: `scope`, `title`, `max_pages`(기본 40), `add_index_card`(기본 true), `dry_run`(계획만), `allow_uncertain_scope`(기본 false), `replan`, `redraft`, `rediscover`(그림 명세를 다시 만듦).
- `exam-update`: `update_note`(필수), `tag`(작업 폴더 `.work/<slug>-<tag>`), `scope`, `dry_run`, `replan`, `redraft`, `rediscover`.
- `exam-figures`: `fig_uids`(단위 제한), `rediscover`.
- `exam-polish`: `focus_sections`, `polish_dir`, `note`, `update_voice_sheet`. `exam-audit`: `sections`, `fix`, `audit_dir`.
- 내부 인자: `slug`, `midterm_dir`, `repo`(하위 워크플로우를 경로로 찾을 때 저장소 루트), `mode`(`exam-units`의 build/update), `stage`(`exam-units`의 `"all"`/`"figures"`).

### 5-3. 호출 구조와 단계·모델
Workflow API는 하위 워크플로우 호출(`workflow()`)을 **1단계만** 허용합니다. 그래서 그림 단계는 `exam-units.js` 안에서 `agent()`·`parallel()`·`pipeline()`으로 직접 실행하고, `exam-units`·`exam-polish`·`exam-audit` 안에서는 `workflow()`를 부르지 않습니다.
```
exam-build / exam-update ──workflow()──▶ exam-units   (polish·audit는 부르지 않음)
exam-figures(최상위 진입점) ──workflow()──▶ exam-units {stage:"figures"}
exam-polish, exam-audit: 최상위에서만 단독 실행
```
하위 워크플로우는 **디스크의 스크립트 경로로 먼저** 부르고, 경로를 읽지 못할 때만 이름으로 부릅니다(이름으로 부르면 세션 시작 때 등록된 옛 버전이 실행될 수 있음).

단위마다 다음 순서로 진행하고, 단위끼리는 서로 기다리지 않습니다(`pipeline`).
```
Scout(Haiku): 범위·자료 조사, 40쪽 이하 단위 분할, 단위별 실습·녹취록 대응 → plan.json
  단위마다 ─▶ Prep(Haiku): pdf_prep.py로 쪽 글 추출(source.md) → [시각] 쪽만 이미지로 보고 그림 명세(manifest.json)
          ─▶ [ 본문·퀴즈 Draft(Opus) ∥ 그림 재구성 Figures(Haiku × 묶음, stamp로 자체 확인) ]
          ─▶ (본문 작성자의 그림 요청이나 실패한 그림이 있을 때만) 그림 마무리 Haiku 1회 → 그래도 실패한 그림만 Sonnet 1회
          ─▶ 내용·퀴즈·그림 검증과 수정 Verify(Sonnet, 1회)
→ Finish(Haiku 1명, 스크립트 실행): assemble.py → autocheck.py → 실패한 항목만 고쳐 다시 검사(최대 2회) → index 카드 → wf_state.py --report
```

| 작업 | 모델 | 병렬 | 하는 일 |
|---|---|---|---|
| 자료 조사·작업 분할 | Haiku | — | `기말고사_일정.md`·사용자 범위·녹취록, `pdf_outline.py`(글만), `plan.json` |
| 자료 전처리·그림 명세 | Haiku | 단위마다 1명 | `pdf_prep.py` → `source.md`, [시각] 쪽만 이미지 확인, `manifest.json` |
| 본문·퀴즈·해설 작성 | **Opus** | 단위마다 1명, 그림과 동시 | 강의자료 전 쪽 반영, 예제·시험 포인트·헷갈림·예상 문제, voice sheet 문체, 그림 자리 배치. SVG 작성 금지 |
| 그림 재구성·자체 확인 | Haiku | 그림 묶음마다 1명 | SVG·HTML/CSS·표·Python 그래프. `stamp`가 정적 검사·렌더 검사를 실행, 실패하면 직접 고침 |
| 어려운 그림 수리 | Sonnet | 단위마다 최대 1회 | Haiku가 끝내 통과시키지 못한 그림만 |
| 내용·퀴즈 통합 검증과 수정 | Sonnet | 단위마다 1명(작성자와 다름) | 누락·개념·수치·코드·퀴즈 정답·그림 의미. 직접 고치고 근거가 불확실한 것만 `unresolved` |
| 조립·자동 검사·인덱스·보고서 | Haiku 1명이 스크립트 실행 | — | `assemble.py`, `autocheck.py`, `wf_state.py --report` |
| (선택) 전체 문체 통합 | Opus 1명 + Haiku 검사 | 없음 | `exam-polish` |
| (선택) 정밀 검토 | Haiku(대응) + Sonnet(단위마다 1명) + Haiku(적용·검사) | 단위마다 | `exam-audit`. 보고서는 스크립트가 만듦 |

- Opus는 기본 워크플로우에서 **본문·퀴즈 작성에만** 씁니다. 검증·그림 검토·문체 판정·최종 수정을 이유로 Opus를 부르지 않고, 자동 승격도 없습니다.
- 그림마다 독립 검증 에이전트를 만들지 않습니다. 그림의 의미는 단위 검증자(Sonnet)가 원자료와 함께 한 번 봅니다.

### 5-4. 실패 처리와 재개
- 범위를 확정할 근거가 없으면 `needs_scope`로 멈추고 질문을 돌려줍니다. 단위가 40쪽을 넘거나 장·단위 대응이 틀리면 계획을 한 번만 다시 만듭니다.
- **자동 재시도는 없습니다.** 에이전트가 결과 없이 끝나면(사용자 건너뜀·API 오류·사용량 한도) 그 단위는 미완료로 남고, 결과 없는 에이전트가 연속 2번 나오면 새 에이전트를 더 띄우지 않고 멈춥니다. 같은 인자로 다시 실행하면 파일 기록을 보고 **미완료 작업만** 합니다.
- 검증은 1회입니다. 검증자가 고치지 못한 문제(`unresolved`)는 단위 상태를 `issues`로 남기고 조립은 진행하며, 결과 `status: "issues"`와 보고서(`report.md`)의 "남은 문제"에 적습니다.
- 그림은 Haiku → (필요하면) Sonnet 1회 뒤에도 실패하면 `stage:"figures"`로 멈춥니다. **자체 확인을 통과하지 않은 그림은 조립되지 않습니다**(`assemble.py`가 거부). `exam-figures`로 이어서 고칩니다.
- 자동 검사가 실패하면 Finish 에이전트가 그 오류만 단위 조각에서 고치고 다시 조립·검사합니다(최대 2회). 이를 이유로 내용을 다시 검증하지 않습니다. 그래도 남으면 `status: "autocheck_failed"`.
- 결과 `status`: `ok` / `issues`(검증이 남긴 문제 있음) / `autocheck_failed` / `needs_scope` / `stopped`(`stage`·`reason`).
- 재개 기준(파일): `plan.json`, `units/<uid>/source.md`(전처리), `draft.json`(초안), `verify.json`(`pass`/`issues` = 검증 완료), `figures/<fid>.build.json`(그림 자체 확인). 처음부터 다시 나누려면 `replan:true`, 초안을 다시 쓰려면 `redraft:true`(검증도 다시 받음), 그림 명세를 다시 만들려면 `rediscover:true`.
  - 그림은 상태를 항상 파일과 해시로 다시 계산합니다. 확인을 통과했고 명세·원자료 쪽·조각이 그대로인 그림은 재사용하고, 실패·미확인·바뀐 그림만 다시 만듭니다.
  - 원자료 PDF가 바뀌면 그 그림이 있는 **쪽**의 해시(글자 + 저해상도 렌더)가 달라진 그림만 `stale`·`source_changed`가 됩니다.
  - 재사용한 초안에 배치되지 않은 그림이 생기면(재개·`rediscover`) 단위 검증자가 자리를 넣고 그 단위만 검증을 다시 받습니다.
  - manifest가 없는 예전 작업 폴더의 초안(본문 안에 그림을 직접 그린 것)은 `redraft` 없이 그대로 씁니다. 예전 폴더의 `<fid>.verify.json`(pass, 해시 일치)도 그림 확인으로 인정합니다.

### 5-5. 작업 폴더 (`.work/`, 커밋하지 않음)
```
.work/<slug>/
  plan.json                      계획 (chapters, units, update)
  units/<uid>/source.md source.json   원자료 전처리(쪽별 글, [시각] 쪽, 녹취록 강조, 실습 파일 목록)
  units/<uid>/body.html quiz.html meta.json [style.css] draft.json verify.json
  units/<uid>/figures/
    manifest.json                그림 명세
    <fid>.html [<fid>.css] [src/<fid>.py]   그림 조각
    <fid>.build.json             자체 확인 기록: ok, errors, render, 해시, attempts, history
    requests/<who>.json → requests/done/   본문 작성자·검증자의 그림 요청
    .pagehash.json               원자료 쪽 해시 캐시
  shots/  shots/fig/<uid>/       단위 미리보기·그림 렌더 스크린숏
  existing/                      (update) 기존 페이지를 나눈 것
  before_update.html             (update) 끼우기 전 백업(다시 끼울 때 항상 여기서 시작)
  report.md                      결과 보고서(wf_state.py --report)
  polish/  audit/                (선택 워크플로우) 통합·정밀 검토 작업 폴더
```
- 단위 미리보기는 저장소 루트의 `_preview_<slug>_<uid>.html`, 그림 미리보기는 `_preview_fig_*.html`(assets 경로 때문). `.gitignore`에 있습니다.
- 보조 도구: `pdf_prep.py`(원자료 전처리), `unit_check.py`(단위 조각 검사 한 번에), `autocheck.py`(페이지 자동 검사 한 번에), `assemble.py`(조립·미리보기·끼우기·그림 치환), `check_figures.py`(그림 명세·상태·해시·정적 검사·stamp), `fig_render.js`(그림 렌더 검사), `apply_edits.py`(여러 수정안을 순서대로 적용), `wf_state.py`(진행 상태·보고서), `wf_cost.py`(사용량), `pdf_outline.py`, `lint_page.py`, `ui_check.js`, `render_check.js`, `tonelint.py`, `guard.py`, `factdiff.py`.

### 5-6. 그림 재구성
**명세(manifest)** — 전처리 단계의 Haiku가 [시각] 쪽 이미지를 보고 `figures/manifest.json`을 씁니다. 그림마다 `id`(`<장 id>-<uid>-figNN`, 예 `ch12-u03-fig01`), `pdf`·`page`·`locator`, `type`(flowchart, architecture, class-diagram, directory-tree, lifecycle, state-diagram, mobile-screen, ui-component, math, stat-graph, table, financial-statement, code-output, other), `title`, `purpose`, `must_text`, `must_numbers`, `elements`, `relations`, `arrows`, `axes`, `legend`, `data`, `method`(svg / html-mockup / html-table / python-svg / python-graph / reuse), `difficulty`(low·mid·high, 작업 묶음 크기에만 씀)를 적습니다. `check_figures.py validate`가 형식·ID·쪽을 검사하고 쪽 해시를 기록합니다.

**본문의 자리 표시** — 본문 작성자(Opus)는 그림 자리에 한 줄만 씁니다. 본문·퀴즈에서 그림을 가리킬 때는 `{{fig:<id>}}`를 씁니다.
```html
<p>액티비티의 생명주기는 다음과 같다.</p>
<!-- FIGURE: ch12-u03-fig03 -->
<p>{{fig:ch12-u03-fig03}}처럼 onCreate 다음에 onStart가 호출된다.</p>
```
조각은 `<figure class="fig" data-fig="<id>"> … <figcaption><b>{{fig:<id>}}</b> 설명</figcaption></figure>` 하나입니다. `assemble.py`가 자리 표시를 조각으로 바꾸고, 장 안 문서 순서대로 `그림 N-k` 번호를 매기며(예전 방식 인라인 그림과 섞여도 순서대로), `<fid>.css`를 페이지 `<style>`에 넣습니다. 조각 안 `id`가 `<fid>-`로 시작하지 않으면 접두를 붙이고, 그래도 페이지에 중복 `id`가 있으면 실패합니다. 잘못된 그림 ID, 없는 조각, 확인되지 않은 그림, 배치되지 않은 manifest 그림, 반영 안 된 그림 요청, 미해결 `{{fig:}}` 참조, 내용 검증이 끝나지 않은 단위가 있으면 실패합니다(`--only` 미리보기만 예외).

**그림 요청** — 본문 작성자는 그림 파일을 고치지 않고 `figures/requests/draft.json`에 `new`/`omit`/`fix`를 씁니다. 본문이 끝난 뒤 그림 마무리 단계가 `check_figures.py merge-requests`로 반영하므로 동시 편집이 없습니다.

**자체 확인(stamp)** — `check_figures.py stamp <단위폴더> <fid> --model <모델>`이 정적 검사(SVG XML 문법·viewBox, id 접두·깨진 참조, CSS 변수 색, `<img>`·외부 URL·base64 금지, 캡션 형식, 그림 CSS 접두, `lint_page.py --fragment`)와 렌더 검사(`fig_render.js`: 390px 밝게·어둡게, 1280px, 가로 넘침, 글자 잘림, 다크 모드 대비)를 **직접 실행**해 결과와 해시를 `<fid>.build.json`에 기록합니다. 작성자의 보고가 아니라 이 기록이 상태를 정합니다. 작성자는 출력된 스크린숏을 한 번 보고 원자료와 의미·배치가 같은지 확인합니다. 필수 글자·수치 누락 후보는 WARN으로 보여 줍니다.

**상태** — `check_figures.py state`가 파일과 해시로 매번 다시 계산합니다: `todo`(조각 없음) / `stale`(명세·원자료 쪽·조각이 기록 뒤 바뀜) / `failed`(자체 확인 실패) / `verified` / `omitted`. 조각 해시에는 `.html`·`.css`·`src/<fid>.py`가 모두 들어갑니다. `todo`·`stale`·`failed` 그림은 난이도 가중치(low 1, mid 2, high 4) 합 6 이하, 최대 6개 묶음(`batches`)으로 나뉘어 Haiku 한 명이 한 묶음을 맡습니다.

**모델** — 첫 작성과 요청 반영은 Haiku, Haiku가 끝내 통과시키지 못한 그림만 Sonnet이 한 번 고칩니다. 그림의 의미 오류는 단위 검증자(Sonnet)가 원자료와 비교해 직접 고치고 다시 stamp합니다.

### 5-7. 선택 워크플로우
- **exam-polish**: Prepare(Haiku, `split_sections.py`) → Integrate(Opus 1명이 섹션 순서대로 말투·서술 방식, 섹션마다 `GUARD: OK`, 덜 끝났으면 한 번만 이어 함) → Check(Haiku: 모든 guard → join → `autocheck.py --before`).
- **exam-audit**: Map(Haiku: 섹션 ↔ 원자료 대응, 스냅숏 분리, 단위별 `pdf_prep.py`) → Audit(단위마다 Sonnet 1명이 내용·퀴즈·그림을 한 번에, 읽기 전용) → Check(Haiku: `fix:true`면 수정안을 `apply_edits.py`로 순서대로 적용 → guard → join, 그리고 `autocheck.py`). 문체·HTML 형식은 자동 검사가 맡고, 보고서(`report_markdown`)는 스크립트가 만듭니다. 퀴즈 분류·상위 모델 승격·반복 라운드는 없습니다.

### 5-8. 사용량 측정
- `python3 -I tools/wf_cost.py <Transcript dir> [--by role|unit|model] [--json]`: 워크플로우 실행 기록(하위 워크플로우 폴더 포함)에서 에이전트 수, 실제 모델 호출 수(메시지 id 기준 중복 제거), 결과 없는 에이전트 수, 입력·캐시 쓰기·캐시 읽기·출력 토큰과 추정 비용을 역할별·단위별로 보여 줍니다. 비용은 메시지마다 실제 서빙 모델(`claude-<family>-<버전>`)의 가격으로 매기고, 가격표에 없는 버전은 표시합니다(기본 Haiku 5.5 $0.10/$0.50, Sonnet 5.5 $2/$10, Opus 5.5 $4/$20 per 1M, `--price`로 바꿈). LLM을 쓰지 않습니다.
- 워크플로우 반환값의 `metrics`는 모델별·역할별 **호출 수**입니다. 토큰·비용은 위 도구나 사용량 화면에서 확인합니다.
- 전후 비교는 같은 원자료 단위 하나를 두 워크플로우로 돌린 뒤 이 도구로 비교합니다.

### 5-9. 도구 테스트
- `python3 -m pytest -q tools/tests`: tonelint, guard, 그림 도구(명세 검증, 요청 병합, 상태·해시·원자료 변경 감지, stamp의 정적·렌더 검사, 예전 검증 기록 재사용, placeholder 치환·번호·ID 충돌·미확인·미검증 단위 거부, `--only`·`--splice`), `pdf_prep.py`, `unit_check.py`, `autocheck.py`, `apply_edits.py`, `wf_state.py --report`, `wf_cost.py`.
- `node tools/tests/wf_sim.js`: 가짜 `agent()`로 워크플로우 스크립트를 그대로 실행해 1단계 중첩, build가 polish·audit을 부르지 않음, 모델 배분(Opus는 본문만), 그림 독립 검증 없음, 본문∥그림 동시 실행과 요청 반영 순서, 그림 재사용, 재개(미완료만), 부분 업데이트, 자동 검사 실패 처리, 연속 실패 시 중단을 확인합니다. 실제 Workflow 런타임 실행을 대신하지는 않습니다.
