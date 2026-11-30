# 2026 2학기 기말고사 정리 노트

이 저장소는 과목별 시험 정리 노트(HTML)를 담는다. 작업 전에 [`docs/MANUAL.md`](docs/MANUAL.md)와 [`docs/voice_sheet.md`](docs/voice_sheet.md)를 모두 읽는다. 문체(설명형 한다체 및 블록별 기준)는 `voice_sheet.md`를 따른다. 저장소 구조와 도구 사용법은 매뉴얼을 참조한다.

## Claude Code 실행 방식
- Claude Code에서는 신규 제작, 대규모 수정, 전체 검증, 전체 문체 통일에 `.claude/workflows/`의 `exam-build`, `exam-update`, `exam-audit`, `exam-polish`를 사용한다. `exam-units`는 build/update의 공통 단계이며 그림 파이프라인(명세 → 재구성 → 독립 검증 → 수리·승격)을 안에 포함한다. 그림만 이어서 만들 때는 `exam-figures`를 최상위에서 실행한다. 인자, 실행 예는 매뉴얼 5장을 참조한다.
- Workflow API는 `workflow()` 중첩을 1단계만 허용한다. `exam-units`·`exam-polish`·`exam-audit` 안에서 `workflow()`를 부르지 않고, `exam-figures`를 build/update/units에서 부르지 않는다(매뉴얼 5-3).
- 모델 배분(매뉴얼 5-3, 5-6, 5-7): 정형 작업·도구 실행·그림 재구성과 그림 검증·형식 검증·단순 퀴즈 검증·문체 규칙·HTML/UI 검증·게이트·조립·보고는 Haiku, 원자료 대조와 내용 정확성 검증은 Sonnet, 본문·예상 문제 작성·문체 통합·복합 퀴즈 검증·복합 오류 판정·최종 수정은 Opus. Haiku 단계는 정해진 조건(의미·데이터 오류, 반복 실패, 판단 불가, 고난도 사전 지정, escalate)에서만 Opus로 승격한다.
- 본문 작성자는 SVG를 직접 쓰지 않고 `<!-- FIGURE: <그림 ID> -->` 자리와 `{{fig:<그림 ID>}}` 참조만 쓴다. 검증되지 않은 그림은 조립되지 않는다(매뉴얼 5-6).
- 이름으로 찾을 수 없으면 `Workflow({scriptPath: ".claude/workflows/<name>.js", args})`로 실행한다.
- 도구를 바꾸면 `python3 -m pytest -q tools/tests`와 `node tools/tests/wf_sim.js`를 실행한다(매뉴얼 5-9).
- 작은 수정에는 매뉴얼 3-3~3-4의 분리·수정·검증 절차를 직접 적용한다. 문체 통합은 한 에이전트가 페이지 전체를 순서대로 맡는다.

OpenCode의 실행 방식은 [`AGENTS.md`](AGENTS.md)를 참조한다. 커밋·푸시는 사용자가 요청할 때만 한다.
