---
name: exam-polish
description: "(선택) 기존 시험 노트의 말투·서술 방식을 한 에이전트가 처음부터 끝까지 통일. split → view/Edit → 섹션마다 GUARD: OK → join → 자동 검사. 사용자가 노트 전체의 문체 통합을 명시적으로 요청할 때만. exam-build/exam-update는 이 절차를 쓰지 않음"
---

# exam-polish: 노트 전체 문체 통합

**사용자가 명시적으로 요청할 때만** 쓴다. 이 세션의 에이전트 하나가 페이지 전체를 섹션 순서대로 통합한다. 장별로 나눠 하위 에이전트에게 맡기지 않는다(매뉴얼 3-3).

## 인자
- 필수: `target_html`
- 선택: `workdir`(기본 `.work/<SLUG>`), `polish_dir`(기본 `<workdir>/polish`, 아래 `PW`), `focus_sections`(중점 섹션 id), `midterm_html`, `note`(추가 지시), `update_voice_sheet`(기본 true)

## 1. 준비
1. `PW/skeleton.html`이 이미 있으면 다시 나누지 않는다. `cmp -s <target_html> PW/before.html` 또는 `cmp -s <target_html> PW/joined.html`이 성공해야 같은 작업의 재개다. 둘 다 다르면 멈추고 새 `polish_dir`를 쓰라고 알린다.
2. 없으면 `PW`를 만들고 `cp <target_html> PW/before.html` → `python3 -I tools/split_sections.py PW/before.html PW`.
3. `PW/progress.json`이 없으면 `{"done": [], "complete": false}`로 만든다.
4. `skeleton.html`의 `<!--id-->` 순서대로 섹션 목록을 만든다. 처음 나눌 때만 섹션마다 `python3 -I tools/guard.py PW <id>`의 PROFILE 부분을 `PW/profile_before.txt`에 모은다.
5. 재개면 `progress.json`의 done 섹션은 끝난 것이다. `PW/voice_notes.md`를 먼저 읽고 끝난 섹션 몇 개를 view.py로 읽어 같은 기준으로 남은 섹션만 한다.

## 2. 통합(섹션 순서대로)
- 준비: `docs/voice_sheet.md` 전체와 `docs/MANUAL.md` 3-3을 읽는다. 중간고사 노트(`midterm_html`, 기본 `../7829hw/2026_fall_midterm/mobileappprogramming_midterm.html`)의 ch6~ch8(없으면 `mobileappprogramming_finalexam.html` ch09)은 디자인·서술 구조·예시 구성만 참고한다. 문체는 voice sheet가 기준이다. `PW/profile_before.txt`로 장별 서술 방식 차이(시작 요소, 문단 길이, 상자 수)를 파악한다.
- 과목별로 다른 점과 이번에 내린 결정을 `PW/voice_notes.md`에 기록하며 진행한다(끊겨도 같은 기준으로 이어 하도록).
- `focus_sections`가 있으면 나머지 섹션도 처음부터 끝까지 읽어 기준으로 삼되, 중점 섹션과 quiz·traps를 주로 고치고 나머지는 눈에 띄게 다른 곳만 고친다. 없으면 모든 섹션을 고친다.

섹션마다:
1. `python3 -I tools/view.py PW/<id>.html`로 읽는다. 큰 HTML을 Read로 통째로 읽지 않는다. Write로 섹션 파일 전체를 덮어쓰지 않고 Edit으로 작게 고친다.
2. 1단계 말투: voice sheet의 블록별 기준과 Rule D. 설명 문장은 한다체. 정리 블록의 완전한 문장, 제목·라벨, 퀴즈 질문과 인용문은 각각의 기준. 섹션 밖 안내 문장도 view.py로 `skeleton.html`을 읽어 확인하고, 고쳤으면 `guard.py PW skeleton`.
3. 2단계 서술 방식: h3 = 하나의 개념, "무엇·왜" 여는 문단, 코드·그림 앞 안내 문장, 나열은 목록·표, 이유는 짧은 문단, `.ex` 비유, 절 끝 `.exam`/`.trap` 각 최대 1개, 절 크기 통일, 실습 형식, `.sum` 길이 통일, 그림 캡션 형식, 퀴즈 형식.
4. 코드, 실행 결과, 그림 본문, 공식, 시험 용어(.k 목록), 사실·숫자·식별자, 직접 인용은 보존한다. 문체만 바꾸라는 요청이면 구조와 정보량을 유지하고 2단계 재구성·보강은 하지 않는다.
5. 섹션을 끝낼 때마다 `python3 -I tools/guard.py PW <id>` → 첫 줄이 반드시 `GUARD: OK`. 아니면 고쳐서 OK로 만든 뒤 넘어간다.
6. OK가 되면 `progress.json`의 done에 id를 추가해 저장한다.

마지막에 장 앞부분(`.sum` + 처음 두 h3)을 장끼리 이어 읽어 한 사람이 쓴 것처럼 읽히는지 확인하고, 다르면 다시 고친다(guard 재실행). 모두 끝나면 `progress.json`의 complete를 true로.
`update_voice_sheet`가 false가 아니고 이 과목에서 새로 정한 규칙이 있으면 `docs/voice_sheet.md` 끝에 `## 부록: <과목> 페이지에서 다른 점` 형식으로 덧붙인다(기존 내용은 고치지 않음).

## 3. 검사·병합
1. 모든 섹션과 `skeleton`에 `python3 -I tools/guard.py PW <id>`를 다시 실행한다. 하나라도 OK가 아니면 그 섹션을 고친다.
2. 모두 `GUARD: OK`이고 현재 대상 페이지가 `PW/before.html` 또는 `PW/joined.html`과 같을 때만 `python3 -I tools/join_sections.py PW <target_html>` → `cp <target_html> PW/joined.html`.
3. `python3 -I tools/autocheck.py <target_html> --out PW/shots --before PW/before.html` → `AUTOCHECK: OK`인지. factdiff 결과는 직접 확인한다.
4. 사용자에게 보고: 통합한 섹션, 주요 결정(voice_notes 요약), 자동 검사 결과, 해결 못 한 문제. 커밋·푸시는 사용자가 요청할 때만.
