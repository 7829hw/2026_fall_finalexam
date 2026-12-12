# 2026년 2학기 기말고사 정리 노트

`index.html`은 과목 목록, `*_finalexam.html`은 과목별 학습자료, `assets/`는 공통 디자인·동작, `tools/`는 제작·검증 도구이다. 원자료는 `7829hw/2026_fall_finalexam_data`에 있다. `7829hw/2026_fall_midterm`은 디자인, 서술 구조, 예시 구성만 참고하며, 그 저장소는 수정하지 않는다.

## 작업 기준

- 작업 전에 [`docs/MANUAL.md`](docs/MANUAL.md)와 [`docs/voice_sheet.md`](docs/voice_sheet.md)를 모두 읽는다. 문체의 기준은 voice sheet 하나이다. 설명 문장은 한다체, 목록·표·캡션·요약/시험/함정 상자·퀴즈 해설은 개조식이 기본이다. 정리 블록의 완전한 설명 문장도 한다체로 쓴다. 제목과 라벨은 명사형, 퀴즈 질문은 간결한 의문형을 유지한다. 블록의 중첩, 금지 어미, 예외는 voice sheet를 따른다.
- 문체만 바꿀 때는 학습 내용과 정보량, 수치·공식·식별자, 예제와 퀴즈의 의미, 직접 인용, 코드·실행 결과, 그림·SVG·표 구조, HTML·CSS·JS, 섹션 ID와 링크를 보존한다. HTML 전체에 정규표현식으로 어미를 일괄 치환하지 않는다.
- 기존 페이지는 원본을 보존하고 새 `.work/` 폴더에 `split_sections.py`로 분리한다. `view.py`로 읽어 섹션별로 수정하고 곧바로 `guard.py`의 첫 줄 `GUARD: OK`를 확인해 진행 상태를 기록한다. 섹션 밖 설명은 `skeleton.html`에서 확인한다. 전체 문체를 다시 읽고 가드가 모두 통과한 후 `join_sections.py`로 합친다(매뉴얼 3-3).
- 매뉴얼 3-4에 따라 `autocheck.py`(lint·그림·tonelint·render·UI, `--before`면 factdiff)를 실행하고 전후 차이를 확인한다. 문체 검사 후보는 문맥으로 판정한다. 폴더, 스크린숏, 미리보기는 매뉴얼에 지정된 작업 경로를 사용한다.

## 작업 방식 (Claude Code·OpenCode 공통)

- 작업은 `.claude/skills/`의 스킬 절차로 한다. 신규 제작은 `exam-build`, 큰 수정(새 장·새 자료·장 재작성)은 `exam-update`, 그림만 이어서 만들 때는 `exam-figures`를 쓴다(인자·실행 예는 매뉴얼 5장). `exam-units`는 이 셋이 읽어 따르는 공통 단계 절차이고, 그림 규칙은 `exam-units/figures.md`에 있다.
  - Claude Code는 `/exam-build`처럼 스킬로 부른다. OpenCode는 `.claude/skills/<이름>/SKILL.md`를 읽어 그대로 따른다.
- 하위 에이전트(서브에이전트·Agent/Task)와 Workflow 도구를 쓰지 않는다. 한 에이전트가 처음부터 끝까지 단위(장 또는 절 묶음)를 하나씩 끝내고 다음 단위로 간다.
- 기본 흐름(매뉴얼 5-3): 조사·분할 → 단위마다 자료 전처리·그림 명세 → 본문·퀴즈 → 그림 재구성·자체 확인 → 내용·퀴즈·그림 자체 검증 1회 → 조립·자동 검사.
- 같은 내용을 반복 검증하지 않는다. 단위마다 작성 뒤 원자료와 한 번 대조해 직접 고친다.
- `exam-polish`(전체 문체 통합)와 `exam-audit`(정밀 검토)는 사용자가 명시적으로 요청할 때만 한다. build/update는 이들을 하지 않는다.
- 본문에는 SVG를 직접 쓰지 않고 `<!-- FIGURE: <그림 ID> -->` 자리와 `{{fig:<그림 ID>}}` 참조만 쓴다. 그림은 그림 명세(`figures/manifest.json`)대로 따로 조각을 만들고, `tools/check_figures.py stamp`(정적 검사 + 렌더 검사)를 통과하지 않은 그림은 `tools/assemble.py`가 조립하지 않는다(매뉴얼 5-6). 본문 안에 그림을 직접 그리는 기존 방식도 그대로 쓸 수 있다.
- 정형 작업(전처리, 상태 계산, 조립, 자동 검사, 보고서)은 `tools/`의 Python·Node 스크립트로 한다. 단계마다 결과를 작업 폴더에 파일로 남기고, 끊겼으면 `tools/wf_state.py`로 상태를 확인해 남은 일만 이어 한다(매뉴얼 5-4).
- 조립·수정 뒤에는 `tools/autocheck.py`를 돌리고 실패한 항목만 고친다.
- 오타·문장 몇 개 같은 작은 수정은 스킬 없이 매뉴얼 3-3의 분리·수정·병합 절차와 `tools/autocheck.py`로 직접 한다.
- 도구나 스킬 절차를 바꾸면 `python3 -m pytest -q tools/tests`를 실행한다(매뉴얼 5-8).
- 커밋·푸시는 사용자가 요청할 때만 한다.
