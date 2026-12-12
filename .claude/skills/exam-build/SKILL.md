---
name: exam-build
description: "새 과목 시험 정리 노트 제작(한 에이전트가 순서대로): 조사·분할 → 단위마다 전처리·그림 명세 → 본문·퀴즈 → 그림 재구성·자체 확인 → 자체 검증 1회 → 조립·자동 검사·인덱스 카드·보고서. 새 과목 노트를 처음 만들 때. 인자 subject, target_html, scope 등. 계획만 보려면 dry_run"
---

# exam-build: 새 과목 노트 제작

하위 에이전트나 Workflow 없이 이 세션의 에이전트 하나가 처음부터 끝까지 진행한다. 문체 통합(`exam-polish`)과 정밀 검토(`exam-audit`)는 하지 않는다(사용자가 따로 요청할 때만).

## 인자
- 필수: `subject`(data 저장소 과목 폴더명), `target_html`(예 `accounting_finalexam.html`)
- 선택: `scope`(예 "5~10장"), `title`, `data_dir`, `workdir`(기본 `.work/<SLUG>`), `midterm_html`, `max_pages`(40), `add_index_card`(기본 true), `dry_run`, `replan`, `redraft`, `rediscover`
- 필수 인자가 없으면 사용자에게 묻는다.

## 절차
1. `docs/MANUAL.md`, `docs/voice_sheet.md`를 읽는다(이미 읽었으면 생략).
2. **단위 작성**: [`.claude/skills/exam-units/SKILL.md`](../exam-units/SKILL.md)를 읽고 0~5단계를 그대로 따른다(mode build, 모든 단위 `kind "new"`). `dry_run`이면 1단계 뒤 계획을 보여 주고 끝낸다. 끝 조건(`wf_state.py`의 `ready`)을 만족하지 않으면 조립하지 말고 미완료 내역을 보고한다.
3. **조립**: `python3 -I tools/assemble.py <WD> <target_html>` → 첫 줄이 `ASSEMBLE: OK`가 아니면(미검증 단위·그림 등) 그 원인을 해당 단위에서 해결한 뒤 다시 조립한다. 해결할 수 없으면 멈추고 보고한다.
4. **자동 검사**: `python3 -I tools/autocheck.py <target_html> --out <WD>/shots/page` → 마지막 줄 `AUTOCHECK: OK`인지.
   - 오류가 있으면 그 오류만 고친다: 원인이 있는 단위 조각(`<WD>/units/<uid>/body.html`·`quiz.html`·`meta.json`, 그림이면 `figures/<fid>.html` 후 `python3 -I tools/check_figures.py stamp <WD>/units/<uid> <fid>`)을 Edit으로 작게 고치고 3~4를 다시 실행한다. 최대 2회. 조립된 페이지를 직접 고치지 않는다(다시 조립하면 사라짐). 이를 이유로 내용을 다시 검증하지 않는다.
5. **인덱스 카드**(`add_index_card`가 false가 아니면): `index.html`에 `href="<target_html>"` 카드가 없으면 기존 카드(`li > a.subj`)와 같은 구조로 맨 뒤에 추가한다. 번호(`.n`)는 마지막 다음 두 자리, 제목 `plan.page_title`, 소개 `plan.hero.d`, 칩은 `[hero.scope, 장별 nav_small…]` 앞 5개. `python3 -I tools/lint_page.py index.html --fragment`로 확인.
6. **보고서**: `python3 -I tools/wf_state.py <WD> --report <WD>/report.md`.
7. **사용자에게 보고**: 상태(`ok` / `issues`: 검증이 남긴 unresolved 있음 / `autocheck_failed` / 멈춤과 이유), 대상 페이지, 단위별 검증 결과(고친 수·남은 문제), 자동 검사 마지막 줄, 보고서 경로. 커밋·푸시는 사용자가 요청할 때만.
