---
name: exam-audit
description: "(선택) 기존 노트 정밀 검토(한 에이전트가 순서대로): 검증 단위마다 내용·퀴즈·그림을 원자료와 한 번에 대조. 기본은 보고만, fix면 스냅숏 섹션을 직접 고친 뒤 guard → join → 자동 검사 → 보고서. 사용자가 별도의 정밀 검토를 명시적으로 요청할 때만. exam-build/exam-update는 이 절차를 쓰지 않음"
---

# exam-audit: 정밀 검토

**사용자가 명시적으로 요청할 때만** 쓴다. 이 세션의 에이전트 하나가 검증 단위를 순서대로 검토한다. 라운드 반복·재검토는 없다.

## 인자
- 필수: `target_html`, `subject`
- 선택: `data_dir`(기본 `../2026_fall_finalexam_data/<subject>`), `workdir`(기본 `.work/<SLUG>`), `audit_dir`(기본 `<workdir>/audit`, 아래 `AW`), `sections`(검토할 섹션 id 제한), `fix`(기본 false = 보고만)

## 1. 대응 만들기·자료 준비
1. `AW/units.json`이 있고 `cmp -s <target_html> AW/page.html`이 성공하면 재개다. `units.json`을 그대로 쓰고 `AW/<aid>.json`이 있는 단위는 건너뛴다.
2. 없으면 `mkdir -p AW` → `cp <target_html> AW/page.html` → `python3 -I tools/split_sections.py AW/page.html AW/view`(검토할 스냅숏).
3. 검증 단위: `<workdir>/plan.json`이 있으면 그 units로(aid=uid, sections=[chapter_id]). 없으면 내용 섹션마다 h2·h3 번호와 `python3 -I tools/pdf_outline.py <pdf>`로 원자료 PDF·쪽 범위를 찾는다. 한 단위 40쪽 이하, 큰 섹션은 `h3_range`로 나눈다. aid = a01, a02 …
   `practice` = 관련 실습 경로, `quiz_group` = `#quiz` 섹션에서 이 단위 장의 h3 제목(없으면 빈 문자열). 대응시킬 수 없는 내용 섹션은 `unmapped`(quiz·traps 같은 모음 섹션은 넣지 않음). `sections`가 있으면 그와 겹치는 단위만.
4. 단위마다 `python3 -I tools/pdf_prep.py AW/src/<aid> "<pdf>" <pages> [--practice <경로>…]`.
5. `AW/units.json` = `{"units": [{aid, sections, h3_range?, quiz_group?, pdf, pages, page_count, practice}], "unmapped": []}`.

## 2. 단위마다 검토(순서대로)
- 원자료: 글은 `AW/src/<aid>/source.md`, [시각] 쪽과 그림이 있는 쪽만 Read(pages 지정)로 이미지 확인. 실습 파일을 열어 대조.
- 대상: `AW/view/<섹션>.html`(h3 범위가 있으면 그 범위), 예상 문제는 `AW/view/quiz.html`의 `quiz_group` 묶음, `AW/view/traps.html`의 이 장 행. `python3 -I tools/view.py`로 읽는다.
- 확인(실질적인 학습 내용만, 문체·HTML 형식은 자동 검사가 따로 봄): 주요 강의 내용 누락, 잘못된 개념, 수치·공식·식별자·계산, 코드·실습 내용, 예상 문제 정답(정답이 하나인지, 계산·코드 결과는 python 등으로 직접 확인), 그림의 의미(구성·연결·화살표·수치를 원자료 그림과 비교).
- finding마다 `evidence`에 근거(p.N, 파일:줄). 확인하지 못한 것은 `unverified`. 사소한 표현 차이는 올리지 않는다.
- `fix`가 아니면 파일을 고치지 않는다. `fix`면 근거를 확인한 것만 `AW/view/<섹션>.html`을 Edit으로 작게 고치고 그 finding에 `fixed: true`.
- `AW/<aid>.json` = `{"aid", "findings": [{section, where, severity: "error"|"warn", problem, evidence, fixed?}], "unverified": [], "quiz_checked": N}`. 단위 하나를 끝낼 때마다 저장한다.

## 3. 검사·병합
1. `fix`로 고친 섹션이 있으면:
   - 고친 섹션마다 `python3 -I tools/guard.py AW/view <섹션 id>` → 그림·코드·.k·퀴즈 수 차이가 수정 때문인지 확인하고, 의도하지 않은 차이는 되돌린다.
   - `cmp -s <target_html> AW/page.html`이 성공(그 사이 페이지가 안 바뀜)하고 태그 짝 오류가 없을 때만 `python3 -I tools/join_sections.py AW/view <target_html>`.
2. `python3 -I tools/autocheck.py <target_html> --out AW/shots`(병합했으면 `--before AW/page.html`) → 마지막 줄 확인.

## 4. 보고서 `AW/report.md`
```
# 정밀 검토 보고: <target_html>

- 검증 단위 N개, 검토 완료 M개, 모드: 보고만|수정
- 자동 검사: <AUTOCHECK 줄>

## 남은 문제
- [error|warn] <aid> <section> <where>: <problem> (근거: <evidence>)   ← fixed가 아닌 것, 없으면 "- 없음"

## 확인하지 못한 항목
- <aid>: <unverified> / <aid>: 검토하지 못함 / <section>: 원자료와 대응 못 함   ← 없으면 "- 없음"

## 고친 문제   (fix일 때만)
- [error|warn] <aid> <section> <where>: <problem> (근거: <evidence>)
```
사용자에게 상태를 보고한다: 남은 error·검토 못 한 단위·대응 못 한 섹션·자동 검사 실패가 있으면 `issues`, unverified만 있으면 `unverified_items`, 아니면 `ok`. 커밋·푸시는 사용자가 요청할 때만.
