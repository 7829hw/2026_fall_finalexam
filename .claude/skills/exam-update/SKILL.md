---
name: exam-update
description: "기존 시험 노트 업데이트(한 에이전트가 순서대로): 바뀐/새 장만 전처리·그림 명세 → 본문·퀴즈 → 그림(확인된 기존 그림 재사용) → 바뀐 단위만 자체 검증 1회 → 기존 페이지에 끼우기·자동 검사·보고서. 범위 추가(새 장), 새 자료 반영, 특정 장 재작성 같은 큰 수정. 오타·문장 몇 개 같은 작은 수정에는 쓰지 않음(매뉴얼 3-3으로 직접 고침)"
---

# exam-update: 기존 노트 업데이트

하위 에이전트나 Workflow 없이 이 세션의 에이전트 하나가 진행한다. 바뀌지 않은 장은 다시 읽거나 검증하지 않는다. 전체 문체 통합·전체 감사는 하지 않는다.

## 인자
- 필수: `subject`, `target_html`, `update_note`(예 "13장 추가")
- 선택: `scope`, `tag`(작업 폴더 `.work/<SLUG>-<tag>`, 기본 `update`), `data_dir`, `workdir`, `midterm_html`, `dry_run`, `replan`, `redraft`, `rediscover`
- 필수 인자가 없으면 사용자에게 묻는다.

## 절차
1. `docs/MANUAL.md`, `docs/voice_sheet.md`를 읽는다(이미 읽었으면 생략).
2. **단위 작성**: [`.claude/skills/exam-units/SKILL.md`](../exam-units/SKILL.md)를 읽고 0~5단계를 따른다(mode update). 1단계에서 `update_note`를 기준으로 바꿀 장만 계획에 넣는다(없으면 대상 페이지와 원자료를 비교해 빠진 장을 찾는다). `plan.update`에 바꿀 장(`new_chapters`·`replace_sections`)이 하나도 없으면 멈추고 알린다. 끝 조건을 만족하지 않으면 끼우지 말고 보고한다.
3. **백업**: `<WD>/before_update.html`이 없으면 `cp <target_html> <WD>/before_update.html`(이미 있으면 그대로 둔다 — 다시 끼울 때는 항상 이 백업에서 시작).
4. **끼우기**: `cp <WD>/before_update.html <target_html>` → `python3 -I tools/assemble.py <WD> <target_html> --splice` → 첫 줄이 `ASSEMBLE: OK`가 아니면 `cp <WD>/before_update.html <target_html>`로 되돌리고 원인을 해당 단위에서 해결한 뒤 다시 한다. 해결할 수 없으면 되돌린 상태로 멈추고 보고한다.
5. **자동 검사**: `python3 -I tools/autocheck.py <target_html> --out <WD>/shots/page --before <WD>/before_update.html` → 마지막 줄 `AUTOCHECK: OK`인지. factdiff의 사라진 토큰이 바뀐 장 밖에서 나왔으면 오류로 본다.
   - 오류가 있으면 그 오류만 고친다: 원인이 있는 단위 조각(`<WD>/units/<uid>/…`, 그림이면 `figures/<fid>.html` 후 `python3 -I tools/check_figures.py stamp <WD>/units/<uid> <fid>`)을 Edit으로 작게 고치고 4~5를 다시 실행한다. 최대 2회. 바뀐 장 밖은 고치지 않는다.
6. **보고서**: `python3 -I tools/wf_state.py <WD> --report <WD>/report.md`.
7. **사용자에게 보고**: 상태(`ok` / `issues` / `autocheck_failed` / 멈춤과 이유), 바뀐 장, 단위별 검증 결과, 자동 검사 마지막 줄, 보고서 경로. 커밋·푸시는 사용자가 요청할 때만.
