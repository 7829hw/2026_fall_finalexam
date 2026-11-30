export const meta = {
  name: 'exam-units',
  description: '시험 노트 공통 단계: 조사·분할(Haiku) → 그림 탐색·명세(Haiku) → 본문·퀴즈 초안(Opus) ∥ 그림 재구성·검증(Haiku, 조건부 Opus 승격) → 원자료 대조 검증(Sonnet) → 게이트(Haiku). exam-build/exam-update가 내부에서 호출',
  whenToUse: '직접 실행하기보다 exam-build, exam-update가 부르는 공통 단계. 계획만 보려면 dry_run:true, 그림만 다시 만들려면 stage:"figures"(또는 exam-figures)',
  phases: [
    { title: 'Scout', detail: '시험 범위·자료 조사, PDF 30~40쪽 단위 분할, plan.json 작성', model: 'haiku' },
    { title: 'Discover', detail: '단위마다 PDF를 이미지까지 보고 학습용 그림을 찾아 figures/manifest.json(그림 명세) 작성', model: 'haiku' },
    { title: 'Draft', detail: '단위마다 본문·퀴즈·요약·헷갈림 조각 작성. 그림은 <!-- FIGURE: id --> 자리만, SVG 직접 작성 금지', model: 'opus' },
    { title: 'Figures', detail: '그림 묶음별 재구성(SVG·HTML/CSS·표·Python) → 독립 검증(렌더·스크린숏) → 수리는 Haiku. 난이도·유형(사전 상위 검토)·반복 실패·의미 오류·판단 불가면 Opus 승격 — 혼합이라 model 미지정' },
    { title: 'Verify', detail: '작성자와 다른 검증자가 슬라이드를 쪽 단위로 대조(본문·퀴즈·그림 의미). 그림 문제는 그림 요청으로 넘김', model: 'sonnet' },
    { title: 'Gate', detail: '파일 상태로 모든 단위 초안·검증 통과와 모든 그림 verified 확인', model: 'haiku' },
  ],
}

// ---------------- args ----------------
// { subject, title?, scope?, data_dir?, target_html, workdir?, mode:'build'|'update', update_note?,
//   midterm_dir?, midterm_html?, max_pages?:40, replan?:false, redraft?:false, dry_run?:false, allow_uncertain_scope?:false,
//   stage?:'all'|'figures', fig_uids?:[uid], fig_max_attempts?:4, fig_max_iters?:6, rediscover?:false }
// Workflow API의 중첩 제한(workflow() 1단계) 때문에 그림 파이프라인은 하위 워크플로우가 아니라 이 스크립트 안의
// agent()/parallel()/pipeline()으로 직접 실행한다. exam-build/exam-update는 이 워크플로우를 한 번만 부른다.
const A = args || {}
if (!A.subject || !A.target_html) throw new Error('exam-units: args.subject, args.target_html 필요')
const MODE = A.mode || 'build'
const STAGE = A.stage || 'all'
const SLUG = A.slug || A.target_html.replace(/^.*\//, '').replace(/_finalexam\.html$|\.html$/, '')
const WD = A.workdir || `.work/${SLUG}`
const DATA = A.data_dir || `../2026_fall_finalexam_data/${A.subject}`
const MID_DIR = A.midterm_dir || '../7829hw/2026_fall_midterm'
const MIDTERM = { '모바일앱프로그래밍': 'mobileappprogramming_midterm.html', '데이타베이스': 'database_midterm.html', '논리와비판적사고': 'logic_midterm.html', '대규모병렬컴퓨팅': 'mpc_midterm.html' }
const MID = A.midterm_html || `${MID_DIR}/${MIDTERM[A.subject] || 'mobileappprogramming_midterm.html'}`
const MAXP = A.max_pages || 40
const FIG_MAX_ATT = A.fig_max_attempts || 4   // 그림 하나의 작성·수리 시도 상한(넘으면 실패로 남김, 성공 처리 안 함)
const FIG_MAX_ITERS = A.fig_max_iters || 6    // 그림 상태 기계 반복 상한(작성 → 검증 → 수리 → 재검증 → 상위 검토 …)
const COMMON = `작업 위치: 저장소 루트(CLAUDE.md가 있는 현재 작업 디렉터리). 파이썬 도구는 항상 \`python3 -I tools/...\`로 실행.
원자료 폴더: ${DATA}  (없으면 즉시 실패로 보고. 임의로 만들지 말 것)
중간고사 참고 노트(디자인·서술 구조·예시 구성): ${MID} (없으면 \`GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/7829hw/2026_fall_midterm ${MID_DIR}\`)
작업 폴더: ${WD}   대상 페이지: ${A.target_html}`

// ---------------- metrics (모델별 호출 수 — 토큰·비용은 스크립트에서 측정할 수 없음) ----------------
const M = { calls: { haiku: 0, sonnet: 0, opus: 0 }, by_role: {}, figures: { built: 0, rebuilt: 0, verified_calls: 0, escalations: 0, reviews: 0, gave_up: [] } }
const run = async (prompt, opts, role) => {
  M.calls[opts.model] = (M.calls[opts.model] || 0) + 1
  const k = `${role}:${opts.model}`; M.by_role[k] = (M.by_role[k] || 0) + 1
  return agent(prompt, opts)
}

// ---------------- schemas ----------------
const UNIT = { type: 'object', properties: {
  uid: { type: 'string' }, chapter_id: { type: 'string' }, title: { type: 'string' },
  kind: { type: 'string', enum: ['new', 'replace'] },
  pdf: { type: 'string' }, pages: { type: 'string' }, page_count: { type: 'integer' },
  subsections: { type: 'array', items: { type: 'string' } },
  practice: { type: 'array', items: { type: 'string' } }, transcripts: { type: 'array', items: { type: 'string' } },
  existing_section: { type: 'string' }, notes: { type: 'string' } },
  required: ['uid', 'chapter_id', 'title', 'kind', 'pdf', 'pages', 'page_count', 'subsections', 'practice', 'transcripts'] }
const CHAPTER = { type: 'object', properties: {
  id: { type: 'string' }, num: { type: 'string' }, title: { type: 'string' }, nav: { type: 'string' }, nav_small: { type: 'string' },
  fig_prefix: { type: 'string' }, hero_dd: { type: 'string' }, units: { type: 'array', items: { type: 'string' } } },
  required: ['id', 'num', 'title', 'nav', 'nav_small', 'fig_prefix', 'units'] }
const PLAN = { type: 'object', properties: {
  ok: { type: 'boolean' }, error: { type: 'string' }, resumed: { type: 'boolean' },
  scope_confirmed: { type: 'boolean' }, scope_text: { type: 'string' }, scope_evidence: { type: 'string' },
  scope_questions: { type: 'array', items: { type: 'string' } },
  subject: { type: 'string' }, page_title: { type: 'string' }, data_page: { type: 'string' },
  hero: { type: 'object', properties: { d: { type: 'string' }, line: { type: 'string' }, scope: { type: 'string' } }, required: ['d', 'line', 'scope'] },
  chapters: { type: 'array', items: CHAPTER }, units: { type: 'array', items: UNIT },
  update: { type: 'object', properties: { new_chapters: { type: 'array', items: { type: 'string' } }, replace_sections: { type: 'array', items: { type: 'string' } }, insert_before: { type: 'string' } } },
  inventory: { type: 'string' }, state_json: { type: 'string' } },
  required: ['ok', 'scope_confirmed', 'scope_text', 'chapters', 'units', 'state_json'] }
const DISC = { type: 'object', properties: {
  ok: { type: 'boolean' }, uid: { type: 'string' }, pages_viewed: { type: 'string' }, figures: { type: 'integer' },
  ids: { type: 'array', items: { type: 'string' } }, skipped_decorative: { type: 'array', items: { type: 'string' } },
  validate: { type: 'string' }, error: { type: 'string' } },
  required: ['ok', 'uid', 'figures', 'validate'] }
const DRAFT = { type: 'object', properties: {
  status: { type: 'string', enum: ['done', 'failed'] }, uid: { type: 'string' }, pages_read: { type: 'string' },
  h3: { type: 'integer' }, figures_placed: { type: 'integer' }, figure_requests: { type: 'integer' }, quizzes: { type: 'integer' }, traps: { type: 'integer' },
  lint: { type: 'string' }, tone: { type: 'string' }, open_questions: { type: 'array', items: { type: 'string' } }, error: { type: 'string' } },
  required: ['status', 'uid'] }
const ISSUE = { type: 'object', properties: {
  category: { type: 'string', enum: ['누락', '개념 오류', '숫자·공식·식별자', '코드·API', '그림·도식', '실습 불일치', '퀴즈·정답', '표기법', '형식'] },
  page: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fixed: { type: 'boolean' }, fix: { type: 'string' } },
  required: ['category', 'page', 'problem', 'evidence', 'fixed'] }
const VERIFY = { type: 'object', properties: {
  status: { type: 'string', enum: ['pass', 'fail', 'incomplete'] }, uid: { type: 'string' },
  pages_checked: { type: 'array', items: { type: 'object', properties: { page: { type: 'integer' }, covered: { type: 'boolean' }, where: { type: 'string' }, note: { type: 'string' } }, required: ['page', 'covered'] } },
  issues: { type: 'array', items: ISSUE },
  figures_checked: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, ok: { type: 'boolean' }, note: { type: 'string' } }, required: ['id', 'ok'] } },
  figure_requests: { type: 'integer' },
  unverified: { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, reason: { type: 'string' } }, required: ['item', 'reason'] } },
  unresolved: { type: 'array', items: { type: 'string' } },
  render: { type: 'string' }, lint: { type: 'string' } },
  required: ['status', 'uid', 'pages_checked', 'issues', 'unverified', 'unresolved'] }
const STATE = { type: 'object', properties: { state_json: { type: 'string' }, merge: { type: 'string' }, figcheck: { type: 'array', items: { type: 'string' } } }, required: ['state_json'] }
const FIGRES = { type: 'object', properties: {
  results: { type: 'array', items: { type: 'object', properties: {
    id: { type: 'string' }, status: { type: 'string' }, stamp: { type: 'string' }, note: { type: 'string' } }, required: ['id', 'status'] } } },
  required: ['results'] }
const parse = (s) => { try { return JSON.parse(s) } catch (e) { return null } }

// ---------------- Phase 1: scout (Haiku) ----------------
phase('Scout')
const scoutPrompt = (feedback) => `${COMMON}

임무: 시험 정리 노트 ${MODE === 'update' ? '업데이트' : '제작'}를 위한 원자료 조사와 작업 분할 (docs/MANUAL.md 1장, 3-1, 5장의 작업 폴더 규칙).
과목: ${A.subject}  표시 이름: ${A.title || A.subject}
사용자가 준 시험 범위: ${A.scope ? JSON.stringify(A.scope) : '(없음)'}
${MODE === 'update' ? `업데이트 내용: ${A.update_note || '(없음 — 대상 페이지와 원자료를 비교해 빠진 장을 찾을 것)'}` : ''}
${feedback ? `\n이전 계획이 거부됨. 이유: ${feedback}\n이번에는 plan.json을 새로 만들 것.` : ''}

순서
0. ${A.replan || feedback ? '기존 plan.json은 무시하고 새로 만듦.' : `${WD}/plan.json이 이미 있으면 그 내용을 그대로 반환(resumed=true)하고 1~5단계는 건너뜀(재개). 단 7단계는 실행.`}
1. 시험 범위: ${DATA}/기말고사_일정.md 를 읽음. 사용자 범위가 있으면 그것을 따르되 일정 파일과 다르면 scope_evidence에 둘 다 적음. 일정 파일도 사용자 범위도 없으면 scope_confirmed=false, scope_questions에 확인할 질문을 쓰고 범위를 임의로 확정하지 말 것. 녹취록에서 범위 언급("시험", "범위", "안 나와")을 grep으로 찾아 근거에 덧붙임.
2. 자료 목록: 강의자료(PDF 등), 실습자료, 녹취록, 기타(ipynb·소스 등) 경로를 모두 나열해 inventory에 적음.
3. 범위 안 PDF마다 \`python3 -I tools/pdf_outline.py <pdf>\`로 쪽수와 절 구성을 확인. [그림/스캔?] 쪽은 notes에 적음.
4. 작업 단위 분할: 한 단위 = PDF ${MAXP}쪽 이하(30~40쪽 권장). 짧은 장은 한 단위, 긴 장은 절 경계에서 나눔. 한 단위는 한 장에만 속함.
   uid = u01, u02 … (순서대로), pages = "시작-끝"(PDF 쪽 번호), page_count = 쪽 수(정확히). 실습소스·녹취록 중 그 단위와 관련된 경로를 practice/transcripts에 넣음(녹취록은 날짜·내용 grep으로 대응).
   chapters: 장마다 id(ch07처럼 영문 소문자+숫자), num("07"), title(강의자료 장 제목), nav("7장"), nav_small(2~5자 요약), fig_prefix("7"), hero_dd(한 줄 소개), units(uid 목록).
   subject="${A.subject}", page_title="${A.title || A.subject}", data_page=영문 슬러그("${SLUG}"), hero{d: 범위를 한 줄로 요약한 문구, line: 시험 형식·자료 한 줄, scope: 범위 표기}. hero에 설명 문장을 쓰면 docs/voice_sheet.md의 한다체 기준을 따름.
${MODE === 'update' ? `   업데이트 모드: 대상 페이지 ${A.target_html}의 section id와 h2를 grep으로 확인. 페이지에 없는 장 = 새 장(kind="new", update.new_chapters에 id). 이미 있는 장을 고쳐야 하면 kind="replace", existing_section=그 section id, update.replace_sections에 추가. update.insert_before = 새 장이 들어갈 자리 뒤 section id(기본 "quiz"). 고칠 필요가 없는 장은 units에 넣지 않음. 대상 페이지를 \`python3 -I tools/split_sections.py ${A.target_html} ${WD}/existing\`로 나눠 둠(이미 있으면 그대로 둠).` : '   모든 단위 kind="new".'}
5. 위 내용을 ${WD}/plan.json 에 JSON으로 저장(반환할 객체에서 state_json, inventory를 뺀 것과 같은 내용). 폴더가 없으면 만듦.
6. 데이터 폴더가 없거나 범위 안 자료가 없으면 ok=false, error에 이유.
7. \`python3 -I tools/wf_state.py ${WD} --compact\` 를 실행하고 출력(JSON 한 줄)을 그대로 state_json 문자열에 넣음(가공·반복 금지).`

let plan = await run(scoutPrompt(null), { label: 'scout', phase: 'Scout', model: 'haiku', schema: PLAN }, 'scout')
const validate = (p) => {
  if (!p) return '조사 에이전트가 결과를 반환하지 않음'
  if (!p.ok) return p.error || 'ok=false'
  if (!p.units.length) return '작업 단위 없음'
  const ids = new Set(p.units.map(u => u.uid)); const seen = new Set()
  for (const u of p.units) {
    if (u.page_count > MAXP) return `${u.uid}가 ${u.page_count}쪽 (최대 ${MAXP}쪽)`
    if (!u.pdf) return `${u.uid}에 원자료 경로 없음`
  }
  for (const c of p.chapters) for (const u of c.units) { if (!ids.has(u)) return `장 ${c.id}의 단위 ${u}가 units에 없음`; seen.add(u) }
  if (seen.size !== ids.size) return '장에 속하지 않은 단위가 있음'
  return null
}
let bad = validate(plan)
if (bad && plan && plan.ok !== false) {
  log(`계획 거부: ${bad} → 다시 분할`)
  plan = await run(scoutPrompt(bad), { label: 'scout#2', phase: 'Scout', model: 'haiku', schema: PLAN }, 'scout')
  bad = validate(plan)
}
if (bad) return { status: 'stopped', stage: 'scout', reason: bad, plan, metrics: M }
if (!plan.scope_confirmed && !A.allow_uncertain_scope)
  return { status: 'needs_scope', stage: 'scout', reason: '시험 범위를 확정할 근거가 없음 — 사용자 확인 필요', questions: plan.scope_questions || [], evidence: plan.scope_evidence, plan, metrics: M }
const st0 = parse(plan.state_json) || { units: {} }
log(`계획: ${plan.chapters.length}장 / ${plan.units.length}단위 (${plan.units.map(u => `${u.uid}:${u.page_count}쪽`).join(', ')})${plan.resumed ? ' — 기존 plan.json 재사용' : ''}`)
if (A.dry_run) return { status: 'dry_run', plan, state: st0, metrics: M }

const unitDir = (u) => `${WD}/units/${u.uid}`
const figDir = (u) => `${unitDir(u)}/figures`
const preview = (u) => `_preview_${SLUG}_${u.uid}.html`
const chapterOf = (u) => plan.chapters.find(c => c.id === u.chapter_id) || {}
const cached = (u) => (st0.units && st0.units[u.uid]) || {}
const cachedFig = (u) => cached(u).figures || { manifest: false, legacy: true }
// 기존 방식(본문 안에 그림을 직접 그린) 초안이 이미 있고 다시 쓰지 않으면 그림 단계 없이 그대로 사용(하위 호환)
const isLegacy = (u) => cached(u).draft && !cachedFig(u).manifest && !A.redraft
const FIG_UNITS = new Set(A.fig_uids && A.fig_uids.length ? A.fig_uids : plan.units.map(u => u.uid))

// ---------------- 그림 공통 규칙 ----------------
const FIG_RULES = `그림 조각 규칙(docs/MANUAL.md 2장 그림, 5-6)
- 파일: 그림 하나 = <그림폴더>/<fid>.html 하나. 내용은 <figure class="fig" data-fig="<fid>"> … <figcaption><b>{{fig:<fid>}}</b> 설명</figcaption></figure> 하나뿐. 번호(그림 N-k)는 조립 도구가 매기므로 쓰지 말 것.
- 캡션 문체는 docs/voice_sheet.md의 캡션(개조식) 기준. 그림 안 글자는 원자료 표기 그대로.
- 재구성 방식(manifest의 method): svg = 의미 있는 벡터 요소(rect·line·path·text·marker)로 직접 그린 인라인 SVG(viewBox 필수, width 고정 대신 max-width) / html-mockup = HTML/CSS 화면 목업(템플릿의 .phone·.figrow·.box·.flow 등 활용, 폰 목업 300px 이하) / html-table = <div class="tbl"><table> 표 / python-svg·python-graph = <그림폴더>/src/<fid>.py 가 manifest의 data(원자료 수치)를 읽어 SVG 조각을 출력(난수는 시드 고정, 계산은 스크립트에서), 실행해 <fid>.html 을 만듦 / reuse = \`python3 -I tools/check_figures.py extract <단위폴더> <fid>\` 로 기존 그림을 옮긴 뒤 원자료와 다르면 고침.
- 금지: <img>, <image>, 외부 URL, base64/data: URI, 래스터를 SVG에 넣기, <foreignObject>, 스크립트. 색은 var(--ink), var(--muted), var(--line), var(--surface), var(--green), var(--warn), var(--exam), var(--blue) 같은 CSS 변수만(색 블록 위의 흰 글자 #fff만 예외) — 다크 모드에서도 보여야 함.
- 충돌 방지: 조각 안 모든 id는 "<fid>-"로 시작(marker·gradient 포함, url(#…)/href="#…" 참조도 같게). 새 CSS가 필요하면 <그림폴더>/<fid>.css 에 쓰고 클래스 이름은 "<fid>-"로 시작. SVG 안에 공통 CSS 클래스(.bar, .ln 등) 쓰지 말 것. 템플릿 <style>의 클래스(.phone 등)를 쓸 때는 대상 페이지 ${A.target_html} 의 <style>에도 있는지 grep으로 확인하고, 없으면 접두 클래스로 <fid>.css에 정의.
- 보존: manifest의 must_text·must_numbers·elements·relations·arrows(방향)·axes·legend·data를 모두 담음. 단순화해도 의미·정보를 빼거나 바꾸지 말 것. 원자료와 다르게 해야 하면(오타 등) 캡션에 밝힘.
- 390px 모바일: 페이지 가로 넘침 금지, 글자 잘림·겹침 금지. 넓은 그래프는 viewBox로 축소되게.
- 점검 명령: \`python3 -I tools/check_figures.py check <단위폴더> <fid...>\` → FIGCHECK: OK, \`node tools/fig_render.js <단위폴더> <스크린숏폴더> <fid...>\` → FIGRENDER: OK (스크린숏 <fid>-m-light.png, <fid>-m-dark.png, <fid>-d-light.png를 Read로 직접 봄).`

// ---------------- 그림 탐색·명세 (Haiku) ----------------
const discoverPrompt = (u, why) => `${COMMON}

임무: 작업 단위 ${u.uid}의 그림 탐색과 명세(manifest) 작성. 그림을 그리지는 않음. ${why ? `(${why})` : ''}
원자료: ${u.pdf} 의 ${u.pages}쪽 (${u.page_count}쪽) / 장: ${u.chapter_id} ${u.title}
${u.kind === 'replace' ? `기존 섹션: ${WD}/existing/${u.existing_section}.html — 이미 페이지에 있는 그림(figure)이 원자료 그림과 같은 내용이면 method="reuse", reuse_from="${WD}/existing/${u.existing_section}.html#<그 섹션 안 n번째 figure, 1부터>"로 적어 검증된 그림을 재사용(재검증은 따로 받음).` : ''}
기존 manifest: ${figDir(u)}/manifest.json — 있으면 먼저 읽고, 원자료에 그대로 있는 그림은 같은 id와 명세를 유지(재사용 판단 근거). 바뀐 쪽의 그림만 명세를 고치고, 사라진 그림은 placement="omitted", omit_reason을 적음.

절차
1. PDF의 ${u.pages}쪽을 Read 도구(pages 지정, 한 번에 최대 20쪽)로 이미지까지 모두 봄. 텍스트 추출만으로 판단하지 말 것.
2. 학습에 필요한 시각 자료를 모두 찾음: 순서도, 시스템 아키텍처, 클래스 다이어그램, 디렉터리 트리, 생명주기, 상태 전이도, 모바일 앱 화면, UI 구성 요소, 수학적 도식, 통계 그래프, 표·재무제표 양식, 코드 실행 결과 화면, 기타. 장식용 그림·로고·표지 그림은 제외하고 skipped_decorative에 "쪽: 이유"로 적음.
3. 그림마다 manifest 항목을 씀(JSON):
   id = "${u.chapter_id}-${u.uid}-figNN"(01부터, 쪽 순서), pdf = "${u.pdf}", page(정수), locator(그 쪽 안 위치·식별: "오른쪽 위 생명주기 도식", "두 번째 화면" 등),
   type(flowchart|architecture|class-diagram|directory-tree|lifecycle|state-diagram|mobile-screen|ui-component|math|stat-graph|table|financial-statement|code-output|other),
   title(그림 제목, 명사형), purpose(학습 목적 한 줄), must_text(반드시 보존할 글자 배열, 원자료 표기 그대로), must_numbers(반드시 보존할 수치 배열),
   elements(구성 요소), relations([{from, to, label}] 연결 관계), arrows(화살표 방향 설명), axes({x, y, 단위·범위}), legend(범례), data(그래프·표의 원자료 수치 — 그대로 옮김),
   method(svg|html-mockup|html-table|python-svg|python-graph|reuse — 화면·UI는 html-mockup, 표·재무제표는 html-table, 데이터 그래프는 python-graph, 도식은 svg가 기본),
   difficulty(low: 상자·화살표 몇 개 / mid: 구성 요소 많음·여러 화면 / high: 복잡한 관계·수식·계산된 데이터·정밀 그래프),
   exam_critical(그림 자체가 시험 정답의 근거가 되는 경우만 true: 본문에 따로 적히지 않는 수치·계산 결과·순서·화살표 방향·관계를 그림에서 읽어야 답할 수 있는 경우. 단순 화면·UI 예시·코드 결과 화면은 false. 보통 전체 그림의 20% 이하. difficulty가 mid·high일 때만 상위 검토 대상이 됨), computed(원자료 수치로 다시 계산해야 하면 true), placement="placed", requested_by="discovery".
4. ${figDir(u)}/manifest.json 에 {"uid":"${u.uid}","chapter_id":"${u.chapter_id}","pdf":"${u.pdf}","figures":[…]} 로 저장(폴더가 없으면 만듦). 그림이 하나도 없으면 figures=[]로 저장.
5. \`python3 -I tools/check_figures.py validate ${unitDir(u)} --refresh\` → 마지막 줄 "MANIFEST: OK"가 될 때까지 고침. 그 줄을 validate에 넣음.
다른 파일(본문, 그림 조각)은 만들지 말 것. 반환: 본 쪽 범위, 그림 수, id 목록.`

// ---------------- 그림 상태 기계 (Haiku 작성·검증·수리, 조건부 Opus) ----------------
// 상태는 항상 파일에서 다시 계산(check_figures.py state) — 에이전트 보고를 믿지 않음.
const figState = async (u, merge, tag) => {
  const p = (`${COMMON}\n\n도구만 실행하고 결과를 그대로 반환. 파일을 손으로 고치지 말 것.
${merge ? `1. ${figDir(u)}/requests/ 에 .json 파일이 있으면 \`python3 -I tools/check_figures.py merge-requests ${unitDir(u)}\` 실행, 출력 전체를 merge에.` : '1. (요청 병합 안 함)'}
2. \`python3 -I tools/check_figures.py state ${unitDir(u)} --write --compact\` 실행, 출력(JSON 한 줄) 전체를 한 글자도 바꾸거나 줄이거나 되풀이하지 말고 그대로 state_json에.`)
  let r = await run(p, { label: `fig:state:${u.uid}${tag ? ':' + tag : ''}`, phase: 'Figures', model: 'haiku', schema: STATE }, 'fig-state')
  if (r && r.merge && /ERROR/.test(r.merge)) log(`${u.uid}: 그림 요청 중 반영 안 된 것 — ${r.merge.split('\n').filter(l => /ERROR/.test(l)).join(' / ').slice(0, 400)}`)
  let s = r && parse(r.state_json)
  if (!s) {  // 옮겨 적다 깨진 경우 한 번 다시(병합은 이미 했으므로 상태만)
    log(`${u.uid}: 그림 상태 JSON을 읽지 못함 → 다시 읽기`)
    r = await run(`${COMMON}\n\n\`python3 -I tools/check_figures.py state ${unitDir(u)} --compact\` 실행, 출력 JSON 한 줄을 그대로 state_json에(가공·반복 금지). 다른 일은 하지 말 것.`, { label: `fig:state:${u.uid}${tag ? ':' + tag : ''}#retry`, phase: 'Figures', model: 'haiku', schema: STATE }, 'fig-state')
    s = r && parse(r.state_json)
  }
  const x = s ? (s[u.uid] || Object.values(s)[0]) : null
  if (!x) return null
  const figures = {}
  for (const [k, v] of Object.entries(x.figures || {})) figures[k] = { status: v[0], tier: v[1], difficulty: v[2], attempts: v[3],
    layout_only: v[4].includes('L'), minor_only: v[4].includes('M'), semantic_issue: v[4].includes('S'), feedback_semantic: v[4].includes('F') }
  const counts = {}; for (const v of Object.values(figures)) counts[v.status] = (counts[v.status] || 0) + 1
  return { ...x, figures, counts }
}
const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out }

const buildPrompt = (u, ids, model, repair, st) => `${COMMON}

임무: 작업 단위 ${u.uid}의 그림 ${repair ? '수리' : '재구성'} — 맡은 그림: ${ids.join(', ')}  (이 그림 파일들만 씀. 다른 그림·본문·manifest는 건드리지 말 것)
그림 명세: ${figDir(u)}/manifest.json (맡은 id 항목을 읽음)   그림폴더: ${figDir(u)}   단위폴더: ${unitDir(u)}
${repair ? `수리할 그림의 문제는 각 그림의 <fid>.verify.json / <fid>.review.json 의 issues에 있음(먼저 읽음).${ids.some(id => st.figures[id].feedback_semantic) ? ' 원자료 검증자가 의미 오류를 지적한 그림은 manifest의 feedback도 확인.' : ''} 지적된 문제만 고치되 원자료와 다시 대조해 고친 결과가 맞는지 확인.` : ''}
${model === 'opus' ? '당신은 상위 모델로 승격된 작성자임: 앞선 시도가 반복 실패했거나 의미·데이터 오류가 있음. 원자료 쪽을 직접 보고 의미 관계·데이터·계산을 처음부터 다시 확인할 것(필요하면 python으로 계산).' : ''}

${FIG_RULES}

절차(그림마다)
1. manifest 명세와 원자료 ${u.pdf}의 해당 쪽(page)을 Read 도구(pages 지정)로 이미지까지 봄. locator로 그 쪽 안의 그림을 특정.
2. method에 맞게 <fid>.html(필요하면 <fid>.css, src/<fid>.py)을 씀. 기존 노트의 그림 스타일(mobileappprogramming_finalexam.html·datascience_finalexam.html·accounting_finalexam.html의 figure)을 참고해 디자인을 맞춤.
3. \`python3 -I tools/check_figures.py check ${unitDir(u)} ${ids.join(' ')}\` → FIGCHECK: OK 까지 고침(WARN의 "필수 항목 누락 후보"는 실제로 빠졌는지 확인해 채움).
4. \`node tools/fig_render.js ${unitDir(u)} ${WD}/shots/fig/${u.uid} ${ids.join(' ')}\` → FIGRENDER: OK 까지 고치고, 그림마다 m-light·m-dark·d-light 스크린숏을 Read로 봄(글자 잘림·겹침·다크 모드 가독성·원자료와 같은 배치).
5. 그림마다 끝나면 \`python3 -I tools/check_figures.py stamp ${unitDir(u)} <fid> build --model ${model} --note "<한 줄 메모>"\` (조각을 고칠 때마다 다시 stamp). 검증 기록(.verify.json·.review.json)은 쓰지 말 것.
반환: 그림마다 {id, status: "built"|"failed", stamp: stamp 출력 줄, note}.`

const verifyFigPrompt = (u, ids, model) => `${COMMON}

임무: 작업 단위 ${u.uid}의 그림 독립 검증 — 맡은 그림: ${ids.join(', ')}. 당신은 작성자와 다른 검증자임. 그림 조각(.html/.css/src)은 절대 고치지 말 것. 검증 기록 파일만 씀.
${model === 'opus' ? '앞선 Haiku 검증자가 원자료와의 일치 여부를 판단하지 못한(unsure) 그림임. 의미 관계·수치·계산을 원자료로 직접 판정(필요하면 python 계산).' : ''}
명세: ${figDir(u)}/manifest.json   그림폴더: ${figDir(u)}
${FIG_RULES}

그림마다
1. 원자료 ${u.pdf}의 해당 쪽을 Read(pages 지정)로 이미지까지 보고 locator의 그림을 특정. 조각 <fid>.html(과 .css)을 읽음. 작성 기록(.build.json)의 메모는 믿지 말 것.
2. \`python3 -I tools/check_figures.py check ${unitDir(u)} ${ids.join(' ')}\` 와 \`node tools/fig_render.js ${unitDir(u)} ${WD}/shots/fig/${u.uid}/v ${ids.join(' ')}\` 실행. 스크린숏 <fid>-m-light.png·<fid>-m-dark.png·<fid>-d-light.png 를 Read로 직접 봄.
3. 확인 항목(checks에 항목별 true/false, 하나라도 false면 status는 fail): semantic(원자료 그림과 의미 일치), text(필수 텍스트 보존), numbers(필수 수치), components(구성 요소 누락 없음), relations(연결 관계), arrows(화살표 방향), axes_data(그래프 축·범례·데이터), markup(SVG 문법·HTML 구조 — FIGCHECK), clip_overlap(글자 잘림·겹침), mobile_overflow(390px), light, dark(다크 모드 가독성), design(기존 노트 디자인과 일관, CSS 변수 색), voice(캡션·그림 안 설명 문체: 개조식/한다체, FIGCHECK의 "문체 후보" WARN 확인). must_checked = [{item, found}] (must_text·must_numbers 하나하나).
4. status: 모두 맞으면 "pass", 하나라도 틀리면 "fail", 원자료와의 의미 일치 여부를 스스로 판단할 수 없으면 "unsure"(추측으로 pass 금지). issues = [{kind, detail}], kind는 layout|overflow|clip|overlap|contrast|syntax|style|caption(시각·형식) 또는 semantic|data|relation|arrow|axis|missing(의미·정보).
5. <그림폴더>/<fid>.verify.json 에 {"status", "checks", "issues", "must_checked", "screenshots": [...], "summary"} 를 쓰고 \`python3 -I tools/check_figures.py stamp ${unitDir(u)} <fid> verify --model ${model}\` 실행(STAMP: OK 확인 — 실패하면 작성 기록과 조각이 어긋난 것이므로 status를 그대로 두고 note에 적음).
반환: 그림마다 {id, status: pass|fail|unsure, stamp, note(주요 문제 한 줄)}.`

const reviewPrompt = (u, ids, st) => `${COMMON}

임무: 작업 단위 ${u.uid}의 고난도 그림 상위 검토(Opus) — 맡은 그림: ${ids.join(', ')}. Haiku 독립 검증은 통과했지만, 난이도·유형(수학·통계·재무·계산된 데이터)·시험 정답 영향 때문에 사전에 상위 검토 대상으로 정해진 그림임. 그림 조각은 고치지 말 것.
명세: ${figDir(u)}/manifest.json (상위 검토 이유는 \`python3 -I tools/check_figures.py state ${unitDir(u)} --json\` 의 tier_reason)
그림마다: 원자료 ${u.pdf}의 해당 쪽을 Read로 이미지까지 봄 → <fid>.html·.css·src/<fid>.py를 읽음 → 의미 관계, 수식, 축·범례·데이터, 계산 결과(python으로 다시 계산), 화살표 방향, 원자료 대비 누락을 판정. 렌더 스크린숏(${WD}/shots/fig/${u.uid}/v/<fid>-m-light.png 등)도 봄(없으면 \`node tools/fig_render.js ${unitDir(u)} ${WD}/shots/fig/${u.uid}/r ${ids.join(' ')}\`).
<그림폴더>/<fid>.review.json 에 {"status": "pass"|"fail"|"unsure", "notes", "issues": [{kind, detail}]} 를 쓰고 \`python3 -I tools/check_figures.py stamp ${unitDir(u)} <fid> review --model opus\`.
반환: 그림마다 {id, status, stamp, note}.`

// 그림 하나의 다음 행동(정책): 1차 작성은 항상 Haiku. 반복 실패·의미/데이터 오류·판단 불가·상위 검토 실패는 Opus.
const LAYOUT_ONLY = (s) => s.layout_only && !s.semantic_issue
// 시도 상한: 현재 명세·원자료 기준 시도 수(attempts)에서 이번 실행 시작 때의 시도 수(base)를 뺀 값으로 셈 → 재개·exam-figures 재실행 때 다시 시도 가능
const route = (s, base) => {
  if (s.attempts - (base || 0) >= FIG_MAX_ATT && !['built', 'needs_review', 'unsure', 'verified', 'omitted'].includes(s.status)) return { act: 'give_up' }
  switch (s.status) {
    case 'todo': return { act: 'build', model: 'haiku' }
    case 'stale': return { act: 'build', model: (s.attempts >= 2 || (s.attempts >= 1 && s.feedback_semantic)) ? 'opus' : 'haiku' }
    case 'built': return { act: 'verify', model: 'haiku' }
    case 'failed': return { act: 'repair', model: ((LAYOUT_ONLY(s) && s.attempts < 3) || (s.minor_only && !s.semantic_issue && s.attempts < 2)) ? 'haiku' : 'opus' }
    case 'unsure': return { act: 'verify', model: 'opus' }
    case 'needs_review': return { act: 'review', model: 'opus' }
    case 'review_failed': return { act: 'repair', model: 'opus' }
    default: return { act: 'none' }
  }
}
const W8 = { low: 1, mid: 2, high: 4 }
const weightBatches = (ids, st) => {  // 같은 단위 안에서 난이도 가중치로 묶음(단순 그림은 여러 개, 복잡한 그림은 작게)
  const out = []; let cur = [], w = 0
  for (const id of ids) { const x = W8[st.figures[id].difficulty] || 2; if (cur.length && (w + x > 6 || cur.length >= 6)) { out.push(cur); cur = []; w = 0 } cur.push(id); w += x }
  if (cur.length) out.push(cur)
  return out
}

const RUN_BASE = {}
const runFigures = async (u, merge, tag) => {
  let st = await figState(u, merge, `${tag}0`)
  if (!st) return { uid: u.uid, ready: false, error: '그림 상태를 읽지 못함' }
  if (!st.manifest) return { uid: u.uid, ready: st.ready, legacy: true, errors: st.errors }
  const base = RUN_BASE[u.uid] = RUN_BASE[u.uid] || {}   // 이번 실행에서 처음 본 시도 수(같은 실행 안의 여러 runFigures 호출이 공유)
  for (const [id, s] of Object.entries(st.figures)) if (!(id in base)) base[id] = s.attempts
  for (let it = 1; it <= FIG_MAX_ITERS && !st.ready; it++) {
    const plan_ = {}
    const giveUp = []
    for (const [id, s] of Object.entries(st.figures)) {
      const r = route(s, base[id])
      if (r.act === 'give_up') { giveUp.push(id); continue }
      if (r.act === 'none') continue
      const k = `${r.act}:${r.model}`; (plan_[k] = plan_[k] || []).push(id)
    }
    if (giveUp.length) { log(`${u.uid}: 그림 ${giveUp.join(', ')} 시도 ${FIG_MAX_ATT}회 초과 — 실패로 남김(성공 처리 안 함)`); M.figures.gave_up.push(...giveUp.filter(x => !M.figures.gave_up.includes(x))) }
    const keys = Object.keys(plan_)
    if (!keys.length) break
    log(`${u.uid} 그림 ${tag}#${it}: ${keys.map(k => `${k}=${plan_[k].length}`).join(', ')}`)
    // 서로 다른 그림 id 묶음 → 같은 파일을 동시에 고치는 에이전트 없음. 작성/수리 묶음은 끝나는 대로 바로 독립 검증(pipeline).
    const jobs = []
    for (const k of keys) {
      const [act, model] = k.split(':')
      // Opus: 상위 검토(review)는 읽기·판정만 하므로 5개씩, 작성·수리·검증은 3개씩 묶어 원자료를 한 번만 읽게 함
      const batches = model === 'opus' ? chunk(plan_[k], act === 'review' ? 5 : 3) : weightBatches(plan_[k], st)
      for (const ids of batches) jobs.push({ act, model, ids })
    }
    await pipeline(jobs,
      async (j, _o, i) => {
        if (j.act === 'build' || j.act === 'repair') {
          if (j.model === 'opus') M.figures.escalations += j.ids.length
          for (const id of j.ids) { if (j.act === 'build' && st.figures[id].attempts === 0) M.figures.built++; else M.figures.rebuilt++ }
          await run(buildPrompt(u, j.ids, j.model, j.act === 'repair', st), { label: `fig:${j.act}:${u.uid}:${j.ids[0]}${j.ids.length > 1 ? '+' + (j.ids.length - 1) : ''}:${j.model}`, phase: 'Figures', model: j.model, schema: FIGRES }, `fig-${j.act}`)
          return { ...j, then: 'verify' }
        }
        if (j.act === 'verify') {
          M.figures.verified_calls += 1; if (j.model === 'opus') M.figures.escalations += j.ids.length
          await run(verifyFigPrompt(u, j.ids, j.model), { label: `fig:verify:${u.uid}:${j.ids[0]}${j.ids.length > 1 ? '+' + (j.ids.length - 1) : ''}:${j.model}`, phase: 'Figures', model: j.model, schema: FIGRES }, 'fig-verify')
          return { ...j, then: null }
        }
        if (j.act === 'review') {
          M.figures.reviews += j.ids.length
          await run(reviewPrompt(u, j.ids, st), { label: `fig:review:${u.uid}:${j.ids[0]}${j.ids.length > 1 ? '+' + (j.ids.length - 1) : ''}`, phase: 'Figures', model: 'opus', schema: FIGRES }, 'fig-review')
          return { ...j, then: null }
        }
        return { ...j, then: null }
      },
      async (j) => {
        // 작성·수리 직후 독립 Haiku 검증(작성자와 다른 에이전트). Opus 작성분도 Haiku가 렌더·형식을 확인하고, tier=opus면 다음 반복에서 Opus 상위 검토.
        if (!j || j.then !== 'verify') return j
        M.figures.verified_calls += 1
        await run(verifyFigPrompt(u, j.ids, 'haiku'), { label: `fig:verify:${u.uid}:${j.ids[0]}${j.ids.length > 1 ? '+' + (j.ids.length - 1) : ''}:haiku`, phase: 'Figures', model: 'haiku', schema: FIGRES }, 'fig-verify')
        return j
      })
    const prev = JSON.stringify(Object.entries(st.figures).map(([k, v]) => [k, v.status, v.attempts]))
    st = await figState(u, false, `${tag}${it}`)
    if (!st) return { uid: u.uid, ready: false, error: '그림 상태를 읽지 못함' }
    if (JSON.stringify(Object.entries(st.figures).map(([k, v]) => [k, v.status, v.attempts])) === prev) { log(`${u.uid}: 그림 상태 변화 없음 — 반복 중단`); break }
  }
  const notReady = Object.entries(st.figures).filter(([, s]) => !['verified', 'omitted'].includes(s.status)).map(([k, s]) => `${k}:${s.status}`)
  return { uid: u.uid, ready: st.ready, counts: st.counts, not_ready: notReady, errors: st.errors, pending_requests: st.pending_requests }
}

// ---------------- 본문 초안 (Opus) ----------------
const draftPrompt = (u) => `${COMMON}

임무: 작업 단위 ${u.uid} 본문·퀴즈 초안 작성. 이 단위만 맡음. 다른 단위 폴더와 대상 페이지는 건드리지 말 것.
장: ${u.chapter_id} / ${u.title}
원자료: ${u.pdf} 의 ${u.pages}쪽 (${u.page_count}쪽) / 절: ${u.subsections.join(' · ')}
실습자료: ${u.practice.join(', ') || '없음'}   녹취록: ${u.transcripts.join(', ') || '없음'}
${u.kind === 'replace' ? `기존 내용: ${WD}/existing/${u.existing_section}.html (python3 -I tools/view.py 로 읽음). 원자료와 맞는 설명·코드는 살리고, 빠지거나 틀린 것을 고쳐 이 단위 범위의 새 조각을 씀. 기존 그림은 manifest에 reuse로 잡혀 있으면 placeholder로 배치.` : ''}
${u.notes ? `메모: ${u.notes}` : ''}

당신의 일: 강의자료 분석, 개념 설명, 교육적 서술 구조, 실습자료 분석, 시험 포인트, 예상 문제, 헷갈리는 개념 비교, 그림을 설명하는 문장, 그림 삽입 위치 결정.
그림은 직접 그리지 않음(다른 에이전트가 같은 시간에 manifest를 보고 그림을 만들고 있음).
- 그림 명세: ${figDir(u)}/manifest.json (그림 id·쪽·제목·목적·필수 텍스트). 그림을 넣을 자리에 그 줄만 단독으로 씀: <!-- FIGURE: <id> -->
  그 앞에는 voice sheet대로 안내 문장 <p>를 쓰고, 본문·퀴즈에서 그림을 가리킬 때는 번호 대신 {{fig:<id>}} 를 씀(예: "{{fig:${u.chapter_id}-${u.uid}-fig03}}처럼 …"). 조립 도구가 "그림 N-k"로 바꿈.
- <svg>, <figure>, 폰 목업 HTML, 그림용 CSS를 본문에 직접 쓰지 말 것. 코드 블록(<pre>)과 일반 표(<div class="tbl">)는 본문 요소이므로 써도 됨(원자료의 표 그림·재무제표 양식은 manifest에 있으면 placeholder로).
- manifest의 모든 그림은 placeholder로 배치하거나, 학습에 필요 없다고 판단하면 omit 요청. 빠진 그림을 발견하면 새 그림 요청.
  요청은 끝날 때 한 번만 ${figDir(u)}/requests/draft.json 에 씀: {"requests": [
    {"kind": "new", "spec": {manifest 항목과 같은 필드, id는 "${u.chapter_id}-${u.uid}-fig51"부터}},
    {"kind": "omit", "id": "...", "reason": "..."},
    {"kind": "fix", "id": "...", "problem": "명세가 원자료와 다른 점", "evidence": "쪽", "semantic": true|false, "patch": {"must_text": [...]}} ]}
  새 그림 요청의 placeholder도 본문에 넣음(그림이 완성·검증되기 전에는 게이트를 통과하지 못함).

반드시 지킬 것
- 먼저 docs/MANUAL.md(2장 디자인, 3-2 초안, 4장, 5-6 그림)와 docs/voice_sheet.md 전체를 읽음. 블록별 문체(설명형 한다체)는 voice sheet를 따름. 중간고사 노트 ${MID}의 비슷한 장(h3 2~3개)은 디자인·서술 구조·예시 구성만 참고.
- PDF는 Read 도구(pages 지정, 한 번에 최대 20쪽)로 이미지까지 직접 봄. 텍스트 추출(pdftotext)만으로 쓰지 말 것. 모든 쪽을 빠짐없이 봄.
- 실습소스는 실제 파일을 열어 코드·파일명·식별자를 확인. 슬라이드와 다르면 둘 다 싣고 어느 쪽인지 밝힘(매뉴얼 4장). 녹취록에서 교수가 강조한 것("시험", "중요", "꼭")은 .exam으로 반영.
- h3 = "NN-N 주제"(슬라이드 절 번호 기준, 예: 제7장 제1절 → 07-1). 시험 용어는 <span class="k">(1~4단어). 새 CSS가 꼭 필요하면 ${unitDir(u)}/style.css (클래스 이름은 ${u.uid}- 로 시작).

시작할 때 \`rm -f ${unitDir(u)}/draft.json ${unitDir(u)}/verify.json\` (이전 초안의 보고가 새 초안의 통과로 읽히지 않게).
산출물(이 폴더에만 씀: ${unitDir(u)}/ — figures/ 안에는 requests/draft.json 만)
- body.html: 첫 h3부터 이 단위 본문 전체(section·h2·.sum 없이). voice_sheet의 서술 방식(h3 여는 문단, 그림·코드 앞 안내 문장, 절 끝 .exam/.trap 각 최대 1개, 실습 형식).
- quiz.html: <details class="q"><summary>질문?</summary><div class="a">정답</div></details> 8~15개(h3 넣지 말 것). voice_sheet 8~9번 형식을 섞어서. 계산·코드 실행 결과 문제는 python 등으로 직접 계산·실행해 정답을 확인.
- meta.json: {"sum": "한 줄 요약 2~3 개조식 문장, 120~170자", "traps": [["이거랑", "이거"], …]} (태그 이름은 &lt;로)
- draft.json: 반환값과 같은 내용(status "done")
점검(통과할 때까지 고침)
- python3 -I tools/lint_page.py ${unitDir(u)}/body.html --fragment  그리고 quiz.html도 → LINT: OK
- python3 -I tools/tonelint.py ${unitDir(u)}/body.html (quiz.html도 실행) → 후보는 문맥으로 판단하고 실제 위반만 수정
- python3 -I tools/assemble.py ${WD} ${preview(u)} --only ${u.uid} → ASSEMBLE: OK (그림이 아직 작성 중이면 자리 표시로 들어감 — FIG PENDING은 정상) → node tools/ui_check.js $PWD/${preview(u)} ${WD}/shots/${u.uid} → UI: OK
반환: 실제로 읽은 쪽 범위(pages_read), h3·배치한 그림·그림 요청·퀴즈·헷갈림 수, 점검 결과 마지막 줄, 원자료로 판단이 안 된 점(open_questions).`

// ---------------- 원자료 대조 검증 (Sonnet) ----------------
const verifyPrompt = (u, round, prev) => `${COMMON}

임무: 작업 단위 ${u.uid} 초안을 원자료와 대조 검증(${round}차). 당신은 작성자와 다른 독립 검증자임.
원자료: ${u.pdf} 의 ${u.pages}쪽 (${u.page_count}쪽) / 실습자료: ${u.practice.join(', ') || '없음'} / 녹취록: ${u.transcripts.join(', ') || '없음'}
초안: ${unitDir(u)}/body.html, quiz.html, meta.json, style.css(있으면) / 그림: ${figDir(u)}/manifest.json 과 <id>.html (Haiku가 재구성, 독립 검증 기록 <id>.verify.json)
${prev ? `이전 검증 결과: ${unitDir(u)}/verify.json — 거기 남은 unresolved/unverified를 특히 확인하되, 전체 대조도 처음부터 다시 함.` : ''}

규칙
- 작성자의 보고(draft.json)와 설명은 읽지도 믿지도 말 것. 원자료를 직접 읽어 판단.
- docs/voice_sheet.md를 먼저 읽고 검증과 수정에 같은 블록별 문체 기준을 적용.
- PDF의 ${u.pages}쪽을 Read 도구(pages 지정, 20쪽씩)로 이미지까지 보며 한 쪽씩 대조. 쪽마다 pages_checked에 {page, covered, where(대응 h3), note}. 표지·목차·장식 쪽은 covered=true, note="장식"처럼 이유를 적음.
- 검증 항목: 강의 내용 누락 / 개념 설명 오류 / 숫자·공식·식별자 / 코드·API 사용 / 그림·도식 누락 / 그림의 의미 정확성(Haiku가 재구성한 그림이 원자료 그림과 의미·관계·화살표·수치가 같은지) / 실습자료와 설명 불일치(실습 파일을 직접 열어 봄) / 예상 문제와 정답 / 강의자료 표기법과 다름 / docs/MANUAL.md·voice_sheet.md 형식.
- 본문·퀴즈·meta 문제: 원자료에서 근거(경로+쪽, 또는 파일:줄)를 확인한 뒤 Edit으로 직접 고침(fixed=true, fix에 무엇을 바꿨는지). 근거가 불확실하면 고치지 말고 unresolved에 적음.
- 그림 문제: 그림 조각(${figDir(u)}/*.html·.css)과 manifest는 고치지 말 것(그림 파이프라인이 수리·재검증함). ${figDir(u)}/requests/verify-r${round}.json 에 한 번에 씀:
  {"requests": [{"kind": "fix", "id": "<그림 id>", "problem": "...", "evidence": "<pdf 쪽>", "semantic": <의미·관계·수치 오류면 true, 배치·모양만이면 false>, "patch": {필요하면 명세 보정}},
                {"kind": "new", "spec": {manifest 항목, id는 "${u.chapter_id}-${u.uid}-fig8${round}1"부터}}]}
  빠진 그림을 new로 요청했으면 본문의 알맞은 자리에 <!-- FIGURE: <새 id> --> 와 안내 문장도 넣음. figures_checked에 그림마다 {id, ok, note}, figure_requests = 요청 수.
- 원자료가 부족하거나 읽을 수 없어 확인 못 한 항목은 unverified에 넣음(검증 성공으로 치지 않음).
- 고친 뒤 점검: lint_page.py(body.html, quiz.html --fragment) → LINT: OK, assemble.py --only ${u.uid} 로 ${preview(u)} 를 만든 뒤 node tools/ui_check.js $PWD/${preview(u)} ${WD}/shots/${u.uid}-v${round} → UI: OK. 다크 모드 스크린숏(ui_mobile_dark_top.png)을 Read로 봄.
- status: 모든 쪽 covered, unresolved·unverified 비어 있고, 점검 통과 → "pass"(그림 문제를 요청으로 넘긴 것은 그림 게이트가 따로 막으므로 pass 가능). 고칠 수 없는 문제가 남으면 "fail", 확인 못 한 항목이 남으면 "incomplete".
- 결과를 ${unitDir(u)}/verify.json 에 저장(반환값과 같은 내용).`

// ---------------- stage: figures only (exam-figures 진입점, 또는 재개 시 그림만) ----------------
if (STAGE === 'figures') {
  phase('Figures')
  const targets = plan.units.filter(u => FIG_UNITS.has(u.uid))
  const res = await pipeline(targets, async (u) => {
    if (!cachedFig(u).manifest) {
      if (isLegacy(u)) return { uid: u.uid, ready: true, legacy: true }
      const d = await run(discoverPrompt(u, 'manifest 없음'), { label: `discover:${u.uid}`, phase: 'Discover', model: 'haiku', schema: DISC }, 'discover')
      if (!d || !d.ok || !/MANIFEST: OK/.test(d.validate)) return { uid: u.uid, ready: false, error: `그림 명세 실패: ${d ? d.validate || d.error : 'null'}` }
    } else if ((cachedFig(u).source_changed || []).length || A.rediscover) {
      await run(discoverPrompt(u, `원자료가 바뀐 그림: ${(cachedFig(u).source_changed || []).join(', ') || '(rediscover 요청)'}`), { label: `discover:${u.uid}#update`, phase: 'Discover', model: 'haiku', schema: DISC }, 'discover')
    }
    return runFigures(u, true, 'f')
  })
  const ok = targets.length > 0 && res.length === targets.length && res.every(r => r && r.ready)
  if (!targets.length) log(`그림 단계 대상 단위 없음(fig_uids ${JSON.stringify(A.fig_uids || [])} 확인)`)
  return { status: ok ? 'ok' : 'stopped', stage: 'figures', workdir: WD, figures: res, metrics: M,
    reason: ok ? undefined : !targets.length ? '대상 단위 없음' : `그림 미완료: ${res.map((r, i) => r || { uid: targets[i].uid, ready: false, error: '단계 오류' }).filter(r => !r.ready).map(r => `${r.uid}(${(r.not_ready || []).join(', ') || r.error || (r.errors || []).join('; ')})`).join(' / ')}` }
}

// ---------------- Phase 2–4: per unit pipeline ----------------
// 단위마다: 그림 탐색 → [본문 초안(Opus) ∥ 그림 재구성·검증(Haiku)] → 요청 반영 그림 → 원자료 대조 검증(Sonnet) → (그림 요청 있으면) 그림 → 다음 단위와 무관하게 진행
const results = await pipeline(plan.units,
  // stage 1: discovery
  async (u) => {
    if (isLegacy(u)) { log(`${u.uid}: 기존 방식 초안(그림 manifest 없음) — 그림 단계 없이 재사용`); return { legacy: true } }
    const cf = cachedFig(u)
    const changed = (cf.source_changed || []).length
    if (cf.manifest && !changed && !A.rediscover) return { discovered: 'reuse' }
    const d = await run(discoverPrompt(u, changed ? `원자료가 바뀐 그림: ${cf.source_changed.join(', ')}` : ''), { label: `discover:${u.uid}`, phase: 'Discover', model: 'haiku', schema: DISC }, 'discover')
    if (!d || !d.ok || !/MANIFEST: OK/.test(d.validate || '')) {
      const d2 = await run(discoverPrompt(u, `재시도: ${d ? d.validate || d.error : '응답 없음'}`), { label: `discover:${u.uid}#retry`, phase: 'Discover', model: 'haiku', schema: DISC }, 'discover')
      if (!d2 || !d2.ok || !/MANIFEST: OK/.test(d2.validate || '')) return { error: `그림 명세 실패: ${d2 ? d2.validate || d2.error : 'null'}` }
      return { discovered: d2.figures }
    }
    return { discovered: d.figures }
  },
  // stage 2: draft (Opus) ∥ figures (Haiku × N)
  async (disc, u) => {
    if (disc.error) return { uid: u.uid, draft: { status: 'failed', uid: u.uid, error: disc.error }, fig: null, legacy: false }
    const draftJob = async () => {
      if (cached(u).draft && !A.redraft) { log(`${u.uid}: 초안 있음 — 건너뜀`); return { status: 'done', uid: u.uid, skipped: true } }
      let d = await run(draftPrompt(u), { label: `draft:${u.uid}`, phase: 'Draft', model: 'opus', schema: DRAFT }, 'draft')
      if (!d || d.status !== 'done') {
        log(`${u.uid}: 초안 실패(${d ? d.error : 'null'}) → 1회 재시도`)
        d = await run(draftPrompt(u) + `\n\n(재시도: 이전 시도 실패 — ${d ? d.error : '응답 없음'}. ${unitDir(u)}에 남은 파일이 있으면 이어서 완성.)`, { label: `draft:${u.uid}#retry`, phase: 'Draft', model: 'opus', schema: DRAFT }, 'draft')
      }
      return d && d.status === 'done' ? d : { status: 'failed', uid: u.uid, error: d ? d.error : 'null' }
    }
    // 그림 쪽은 본문 작성 중에는 요청을 병합하지 않음(작성자가 requests/draft.json을 쓰는 중일 수 있음)
    const figJob = async () => (disc.legacy || !FIG_UNITS.has(u.uid)) ? { uid: u.uid, ready: true, legacy: !!disc.legacy } : runFigures(u, false, 'a')
    const [d, f] = await parallel([draftJob, figJob])
    return { uid: u.uid, draft: d || { status: 'failed', uid: u.uid, error: 'null' }, fig: f, legacy: !!disc.legacy }
  },
  // stage 3: 본문 작성자의 그림 요청 반영(추가·생략·명세 수정) → 남은 그림 완료.
  // 초안을 재사용했는데(재개·rediscover·원자료 변경) 본문에 배치되지 않은 새 그림이 있으면 Opus가 자리만 넣고, 그 단위는 원자료 대조를 다시 받음
  async (r, u) => {
    if (!r || r.draft.status !== 'done' || r.legacy || !FIG_UNITS.has(u.uid)) return r
    let f = await runFigures(u, true, 'b')
    const unplaced = (f.errors || []).filter(e => /배치되지 않음/.test(e))
    if (unplaced.length) {
      log(`${u.uid}: 본문에 배치되지 않은 그림 ${unplaced.length}개 → Opus 본문 작성자가 자리 배치`)
      await run(`${COMMON}\n\n임무: 작업 단위 ${u.uid} 본문에 그림 자리만 배치(본문 작성자 역할, Opus). 그림 명세 ${figDir(u)}/manifest.json 의 그림 중 ${unitDir(u)}/body.html 에 <!-- FIGURE: <id> --> 가 없는 것: ${unplaced.join(' / ')}\n원자료 ${u.pdf}의 해당 쪽을 Read로 보고, 알맞은 자리에 voice sheet대로 안내 문장 <p>와 <!-- FIGURE: <id> --> 를 Edit으로 넣음. 학습에 필요 없으면 ${figDir(u)}/requests/draft-place.json 에 {"requests":[{"kind":"omit","id":"...","reason":"..."}]}. 다른 내용은 고치지 말 것. 끝나면 \`rm -f ${unitDir(u)}/verify.json\` (본문이 바뀌었으므로 원자료 대조를 다시 받음) 후 lint_page.py --fragment 로 LINT: OK 확인.`,
        { label: `draft:place:${u.uid}`, phase: 'Draft', model: 'opus' }, 'draft-place')
      f = await runFigures(u, true, 'p')
      return { ...r, fig: f, replaced: true }
    }
    return { ...r, fig: f }
  },
  // stage 4: 원자료 대조 검증(Sonnet). 그림 요청이 나오면 그림 파이프라인이 처리
  async (r, u) => {
    if (!r || r.draft.status !== 'done') return { uid: u.uid, draft: r ? r.draft : null, verify: null, fig: r ? r.fig : null }
    if (cached(u).verify === 'pass' && r.draft.skipped && !r.replaced) { log(`${u.uid}: 검증 통과 기록 있음 — 건너뜀`); return { ...r, verify: { status: 'pass', skipped: true } } }
    let v = null, fig = r.fig
    for (let round = 1; round <= 2; round++) {
      v = await run(verifyPrompt(u, round, round > 1), { label: `verify:${u.uid}#${round}`, phase: 'Verify', model: 'sonnet', schema: VERIFY }, 'verify')
      if (v && v.figure_requests && !r.legacy) {
        log(`${u.uid}: 검증자 그림 요청 ${v.figure_requests}건 → 그림 수리·재검증`)
        fig = await runFigures(u, true, `v${round}`)
      }
      if (v && v.status === 'pass') break
      log(`${u.uid}: ${round}차 검증 ${v ? v.status : 'null'}${v ? ` (unresolved ${v.unresolved.length}, unverified ${v.unverified.length}, 수정 ${v.issues.filter(i => i.fixed).length})` : ''}`)
    }
    return { ...r, verify: v, fig }
  })

// ---------------- Gate: file state, not agent claims ----------------
phase('Gate')
const gatePrompt = (`${COMMON}\n\n도구만 실행하고 결과를 그대로 반환. 파일을 고치지 말 것.
1. \`python3 -I tools/wf_state.py ${WD} --compact\` 출력(JSON 한 줄)을 한 글자도 바꾸지 말고 그대로 state_json에.
2. 아래 단위 폴더마다 figures/manifest.json 이 있으면 \`python3 -I tools/check_figures.py check <단위폴더>\` 를 실행하고 "<uid>: <마지막 줄>"을 figcheck 배열에: ${plan.units.map(u => unitDir(u)).join(' ')}`)
let g = await run(gatePrompt, { label: 'gate', phase: 'Gate', model: 'haiku', schema: STATE }, 'gate')
if (!(g && parse(g.state_json))) { log('게이트: 상태 JSON을 읽지 못함 → 다시 실행'); g = await run(gatePrompt, { label: 'gate#retry', phase: 'Gate', model: 'haiku', schema: STATE }, 'gate') }
const st = (g && parse(g.state_json)) || { units: {} }   // 그래도 못 읽으면 모든 단위 미통과로 처리(성공 처리 안 함)
const figcheck = (g && g.figcheck) || []
const unitOk = (u) => { const s = st.units[u.uid]; return s && s.draft && s.verify === 'pass' }
const figOk = (u) => { const s = st.units[u.uid]; if (!s || !s.figures || !s.figures.ready) return false
  if (!s.figures.manifest) return true
  const line = figcheck.find(l => l.startsWith(u.uid + ':'))
  return !!line && /FIGCHECK: OK/.test(line) }   // manifest가 있는 단위는 FIGCHECK: OK 줄이 반드시 있어야 함
const failed = plan.units.filter(u => !unitOk(u))
const figFailed = plan.units.filter(u => unitOk(u) && !figOk(u))
const summary = plan.units.map(u => {
  const r = results.find(x => x && x.uid === u.uid) || {}
  const v = r.verify || {}
  const sf = (st.units[u.uid] || {}).figures || {}
  return { uid: u.uid, chapter: u.chapter_id, pages: `${u.pdf}#${u.pages}`, draft: st.units[u.uid] ? st.units[u.uid].draft : false,
    verify: st.units[u.uid] ? st.units[u.uid].verify : null, fixed: (v.issues || []).filter(i => i.fixed).length,
    unresolved: v.unresolved || [], unverified: v.unverified || [],
    figures: { legacy: !!sf.legacy, counts: sf.counts || {}, ready: !!sf.ready, need_work: sf.need_work || [], errors: sf.errors || [], opus_tier: (sf.tiers || {}).opus || [] } }
})
if (failed.length || figFailed.length) {
  const why = [failed.length ? `검증 미통과 단위: ${failed.map(u => u.uid).join(', ')}` : '', figFailed.length ? `그림 미완료 단위: ${figFailed.map(u => `${u.uid}(${((st.units[u.uid] || {}).figures || {}).need_work || []})`).join(', ')}` : ''].filter(Boolean).join(' / ')
  log(`게이트 실패: ${why} — 다음 단계로 가지 않음`)
  return { status: 'stopped', stage: failed.length ? 'verify' : 'figures', reason: why, plan, units: summary, figcheck, metrics: M }
}
log(`게이트 통과: ${plan.units.length}개 단위 모두 초안·검증 완료, 그림 모두 verified`)
return { status: 'ok', workdir: WD, slug: SLUG, plan, units: summary, figcheck, metrics: M }
