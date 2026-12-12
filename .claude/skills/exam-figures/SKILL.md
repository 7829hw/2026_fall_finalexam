---
name: exam-figures
description: "그림만 다시(한 에이전트가 순서대로): 본문은 그대로 두고, 바뀌었거나 실패·미확인인 그림만 재구성하고 stamp(정적 검사+렌더 검사)로 자체 확인. 확인된 그림은 재사용. 중단 후 재개, 원자료 변경, 그림 추가·수정 요청이 있을 때"
---

# exam-figures: 그림만 이어서 만들기·고치기

하위 에이전트나 Workflow 없이 이 세션의 에이전트 하나가 진행한다. 본문(body.html·quiz.html)은 그림 자리 배치 외에는 고치지 않는다.

## 인자
- 필수: `subject`, `target_html` (작업 폴더의 `plan.json`을 씀)
- 선택: `workdir`(기본 `.work/<SLUG>`; update 작업이면 `.work/<SLUG>-update` 등), `data_dir`, `fig_uids`(대상 단위 제한), `rediscover`(그림 명세 다시 작성)

## 절차
1. [`.claude/skills/exam-units/SKILL.md`](../exam-units/SKILL.md)의 원칙·경로와 [`figures.md`](../exam-units/figures.md)를 읽는다. `<WD>/plan.json`이 없으면 멈추고 알린다.
2. `python3 -I tools/wf_state.py <WD>`로 단위별 그림 상태를 본다. 대상 단위 = `fig_uids`가 있으면 그것, 없으면 plan의 모든 단위. manifest가 없는 예전 방식 단위(본문 안 그림)는 건너뛴다.
3. 대상 단위마다 순서대로:
   - manifest가 없거나, `source_changed`가 있거나, `rediscover`면 exam-units 2단계(전처리·그림 명세)를 한다. 바뀐 그림만 명세를 고치고 나머지는 같은 id·명세를 유지한다.
   - `figures/requests/`에 `.json`이 남아 있으면 `python3 -I tools/check_figures.py merge-requests <WD>/units/<uid>`로 반영한다.
   - `python3 -I tools/check_figures.py state <WD>/units/<uid> --json`에서 `todo`·`stale`·`failed`인 그림만 exam-units 4단계대로 만들고 stamp한다(그림당 stamp 최대 4회).
   - 본문에 배치되지 않은 그림이 있으면 알맞은 자리에 안내 문장과 `<!-- FIGURE: <id> -->`를 넣는다(새 그림·바뀐 그림의 의미는 원자료와 한 번 비교).
   - `python3 -I tools/unit_check.py <WD> <uid> --figures` → `UNITCHECK: OK`인지.
4. 사용자에게 보고: 단위별로 다시 만든 그림, 재사용한 그림 수, 끝내 실패한 그림과 오류. 페이지에 반영하려면 `exam-build`(조립) 또는 `exam-update`(끼우기)의 조립·자동 검사 단계를 이어서 한다.
