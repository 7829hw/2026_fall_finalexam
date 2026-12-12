# 그림 조각 규칙 (docs/MANUAL.md 2장 그림, 5-6)

`<단위폴더>` = `<WD>/units/<uid>`, `<그림폴더>` = `<단위폴더>/figures`.

## 조각 형식
- 그림 하나 = `<그림폴더>/<fid>.html` 하나:
  `<figure class="fig" data-fig="<fid>"> … <figcaption><b>{{fig:<fid>}}</b> 설명</figcaption></figure>`
  번호(그림 N-k)는 `assemble.py`가 매긴다.
- 캡션은 voice sheet의 캡션(개조식) 기준. 그림 안 글자는 원자료 표기 그대로.
- 조각 안 `id`와 그림 전용 CSS(`<fid>.css`) 클래스는 `<fid>-`로 시작한다. SVG 안에 공통 CSS 클래스(`.bar`, `.ln` 등)를 쓰지 않는다.

## method별 작성
- `svg`: 의미 있는 벡터 요소로 그린 인라인 SVG(viewBox 필수, max-width)
- `html-mockup`: HTML/CSS 화면 목업(폰 목업 300px 이하)
- `html-table`: `<div class="tbl"><table>`
- `python-svg`·`python-graph`: `<그림폴더>/src/<fid>.py`가 manifest의 `data`로 SVG를 출력(시드 고정)해 `<fid>.html`을 만든다
- `reuse`: `python3 -I tools/check_figures.py extract <단위폴더> <fid>` 후 원자료와 다르면 고친다

## 금지·필수
- 금지: `<img>`, `<image>`, 외부 URL, base64, `<foreignObject>`, 스크립트
- 색은 `var(--ink)` `var(--muted)` `var(--line)` `var(--surface)` `var(--green)` `var(--warn)` `var(--exam)` `var(--blue)` 같은 CSS 변수만(색 블록 위 `#fff` 글자만 예외)
- manifest의 `must_text`·`must_numbers`·`elements`·`relations`·`arrows`·`axes`·`legend`·`data`를 모두 담는다(단순화해도 의미·정보 보존)
- 390px에서 넘침·잘림·겹침 금지

## 자체 확인(stamp)
- `python3 -I tools/check_figures.py stamp <단위폴더> <fid> --note "<한 줄>"`이 정적 검사와 렌더 검사(390px 밝게·어둡게, 1280px)를 직접 실행하고 `<fid>.build.json`에 기록한다. 상태는 보고가 아니라 이 기록이 정한다.
- `STAMP: FAIL`이면 ERROR 줄을 고치고 다시 stamp한다.
- `STAMP: OK`여도 출력된 스크린숏(m-light·m-dark)을 Read로 한 번 보고 원자료 그림과 의미·배치가 같은지 확인한다(다르면 고치고 다시 stamp).
- 필수 글자·수치 누락 후보는 WARN으로 나온다. 확인해 빠졌으면 채운다.
- 한 그림에 stamp를 4번 넘게 하지 않는다. 그래도 실패하면 failed로 남기고 보고한다. 별도 검증 기록 파일은 쓰지 않는다.
