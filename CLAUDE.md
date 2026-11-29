# 2026 2학기 기말고사 정리 노트

이 저장소는 과목별 시험 정리 노트(HTML)를 담는다. 작업 전에 [`docs/MANUAL.md`](docs/MANUAL.md)와 [`docs/voice_sheet.md`](docs/voice_sheet.md)를 모두 읽는다. 문체(설명형 한다체 및 블록별 기준)는 `voice_sheet.md`를 따른다. 저장소 구조와 도구 사용법은 매뉴얼을 참조한다.

## Claude Code 실행 방식
- Claude Code에서는 신규 제작, 대규모 수정, 전체 검증, 전체 문체 통일에 `.claude/workflows/`의 `exam-build`, `exam-update`, `exam-audit`, `exam-polish`를 사용한다. `exam-units`는 build/update의 공통 단계이다. 인자, Claude Code 모델 배분, 실행 예는 매뉴얼 5장을 참조한다.
- 이름으로 찾을 수 없으면 `Workflow({scriptPath: ".claude/workflows/<name>.js", args})`로 실행한다.
- 작은 수정에는 매뉴얼 3-3~3-4의 분리·수정·검증 절차를 직접 적용한다. 문체 통합은 한 에이전트가 페이지 전체를 순서대로 맡는다.

OpenCode의 실행 방식은 [`AGENTS.md`](AGENTS.md)를 참조한다. 커밋·푸시는 사용자가 요청할 때만 한다.
