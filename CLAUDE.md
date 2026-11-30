# 2026 2학기 기말고사 정리 노트

이 저장소는 과목별 시험 정리 노트(HTML)를 담는다. 작업 전에 [`docs/MANUAL.md`](docs/MANUAL.md)와 [`docs/voice_sheet.md`](docs/voice_sheet.md)를 모두 읽는다. 문체(설명형 한다체 및 블록별 기준)는 `voice_sheet.md`를 따른다. 저장소 구조와 도구 사용법은 매뉴얼을 참조한다.

## Claude Code 실행 방식
- 신규 제작은 `exam-build`, 큰 수정(새 장·새 자료·장 재작성)은 `exam-update`, 그림만 이어서 만들 때는 `exam-figures`를 쓴다(`.claude/workflows/`, 인자·실행 예는 매뉴얼 5장). `exam-units`는 build/update의 공통 단계다.
- 기본 흐름(매뉴얼 5-3): 조사·분할(Haiku) → 단위별 자료 전처리·그림 명세(Haiku) → 본문·퀴즈(Opus) ∥ 그림 재구성·자체 확인(Haiku, 끝내 실패한 그림만 Sonnet) → 단위별 내용·퀴즈·그림 검증과 수정 1회(Sonnet) → 조립·자동 검사(스크립트를 Haiku가 실행).
- `exam-polish`(전체 문체 통합)와 `exam-audit`(정밀 검토)는 사용자가 명시적으로 요청할 때만 최상위에서 실행한다. build/update는 이들을 부르지 않는다.
- 같은 내용을 여러 에이전트가 반복 검증하지 않는다. 그림마다 독립 검증 에이전트를 만들지 않고, Opus 자동 승격·반복 감사 라운드를 두지 않는다. Opus는 본문·퀴즈 작성에만 쓴다.
- Workflow API는 `workflow()` 중첩을 1단계만 허용한다. `exam-units`·`exam-polish`·`exam-audit` 안에서 `workflow()`를 부르지 않고, `exam-figures`를 build/update/units에서 부르지 않는다(매뉴얼 5-3).
- 본문 작성자는 SVG를 직접 쓰지 않고 `<!-- FIGURE: <그림 ID> -->` 자리와 `{{fig:<그림 ID>}}` 참조만 쓴다. 자체 확인(`check_figures.py stamp`)을 통과하지 않은 그림은 조립되지 않는다(매뉴얼 5-6).
- 정형 작업(전처리, 상태 계산, 조립, 자동 검사, 보고서, 사용량 집계)은 `tools/`의 Python·Node 스크립트로 한다. 에이전트가 끝나지 않았으면 같은 인자로 다시 실행해 미완료 작업만 이어 한다(매뉴얼 5-4).
- 이름으로 찾을 수 없으면 `Workflow({scriptPath: ".claude/workflows/<name>.js", args})`로 실행한다.
- 도구나 워크플로우를 바꾸면 `python3 -m pytest -q tools/tests`와 `node tools/tests/wf_sim.js`를 실행한다(매뉴얼 5-9).
- 오타·문장 몇 개 같은 작은 수정은 워크플로우 없이 매뉴얼 3-3의 분리·수정·병합 절차와 `tools/autocheck.py`로 직접 한다.

OpenCode의 실행 방식은 [`AGENTS.md`](AGENTS.md)를 참조한다. 커밋·푸시는 사용자가 요청할 때만 한다.
