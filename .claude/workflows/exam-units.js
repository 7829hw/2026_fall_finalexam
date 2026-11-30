export const meta = {
  name: 'exam-units',
  description: '시험 노트 공통 단계: 조사·분할(Haiku) → 단위별 자료 전처리·그림 명세(Haiku) → 본문·퀴즈 작성(Opus) ∥ 그림 재구성·자체 확인(Haiku, 실패한 그림만 Sonnet) → 단위별 내용·퀴즈·그림 검증과 수정 1회(Sonnet). exam-build/exam-update가 내부에서 호출',
  whenToUse: '직접 실행하기보다 exam-build, exam-update가 부르는 공통 단계. 계획만 보려면 dry_run:true, 그림만 다시 만들려면 stage:"figures"(또는 exam-figures)',
  phases: [
    { title: 'Scout', detail: '시험 범위·자료 조사, PDF 40쪽 이하 단위 분할, 단위별 실습자료·녹취록 대응, plan.json', model: 'haiku' },
    { title: 'Prep', detail: '단위마다 pdf_prep.py로 쪽 글 추출(source.md) → [시각] 쪽만 이미지로 보고 그림 명세(manifest.json)', model: 'haiku' },
    { title: 'Draft', detail: '단위마다 본문·퀴즈·요약·헷갈림. 그림은 <!-- FIGURE: id --> 자리만', model: 'opus' },
    { title: 'Figures', detail: '그림 묶음별 재구성 → stamp(정적 검사+렌더 검사)로 자체 확인·수정. 끝내 실패한 그림만 Sonnet 수리 — 혼합이라 model 미지정' },
    { title: 'Verify', detail: '작성자와 다른 검증자가 단위마다 1회: 누락·개념·수치·코드·퀴즈 정답·그림 의미를 원자료와 대조하고 직접 수정', model: 'sonnet' },
  ],
}

// ---------------- args ----------------
// { subject, title?, scope?, data_dir?, target_html, workdir?, mode:'build'|'update', update_note?, midterm_dir?, midterm_html?,
//   max_pages?:40, replan?, redraft?, rediscover?, dry_run?, allow_uncertain_scope?, stage?:'all'|'figures', fig_uids?:[uid] }
// Workflow API의 workflow() 중첩은 1단계뿐 → 이 스크립트 안에서는 workflow()를 부르지 않고 agent()/parallel()/pipeline()만 씀.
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
const COMMON = `작업 위치: 저장소 루트. 파이썬 도구는 \`python3 -I tools/...\`. 저장소 전체를 탐색하지 말고 아래에 적힌 파일만 읽음.
원자료 폴더: ${DATA}  (없으면 즉시 실패로 보고)   작업 폴더: ${WD}   대상 페이지: ${A.target_html}`
const parse = (s) => { try { return JSON.parse(s) } catch (e) { return null } }

// ---------------- 호출 수와 중단 처리 ----------------
// agent()는 사용자가 건너뛰거나 API 오류(사용량 한도 포함)로 끝나면 null. 연속 2번 null이면 더 띄우지 않고 멈춤
// (같은 인자로 다시 실행하면 파일 기록으로 끝난 일을 건너뛰고 이어 함). 자동 재시도는 하지 않음.
const M = { calls: { haiku: 0, sonnet: 0, opus: 0 }, by_role: {}, failed: [] }
let STOP = null, nullRun = 0
const run = async (prompt, opts, role) => {
  if (STOP) return null
  M.calls[opts.model] = (M.calls[opts.model] || 0) + 1
  const k = `${role}:${opts.model}`; M.by_role[k] = (M.by_role[k] || 0) + 1
  let r = null
  try { r = await agent(prompt, opts) } catch (e) { r = null; if (/limit|quota|budget|rate|usage|429/i.test(String(e))) STOP = `사용량 한도: ${String(e).slice(0, 120)}` }
  if (r == null) {
    M.failed.push(opts.label)
    if (++nullRun >= 2 && !STOP) STOP = '에이전트가 연속으로 결과 없이 끝남(사용량 한도·API 오류 가능성)'
    if (STOP) log(`중단: ${STOP} — 같은 인자로 다시 실행하면 끝난 일은 건너뛰고 이어 함`)
  } else nullRun = 0
  return r
}

// ---------------- schemas ----------------
const UNIT = { type: 'object', properties: {
  uid: { type: 'string' }, chapter_id: { type: 'string' }, title: { type: 'string' }, kind: { type: 'string', enum: ['new', 'replace'] },
  pdf: { type: 'string' }, pages: { type: 'string' }, page_count: { type: 'integer' }, subsections: { type: 'array', items: { type: 'string' } },
  practice: { type: 'array', items: { type: 'string' } }, transcripts: { type: 'array', items: { type: 'string' } },
  existing_section: { type: 'string' }, notes: { type: 'string' } },
  required: ['uid', 'chapter_id', 'title', 'kind', 'pdf', 'pages', 'page_count', 'subsections', 'practice', 'transcripts'] }
const CHAPTER = { type: 'object', properties: {
  id: { type: 'string' }, num: { type: 'string' }, title: { type: 'string' }, nav: { type: 'string' }, nav_small: { type: 'string' },
  fig_prefix: { type: 'string' }, hero_dd: { type: 'string' }, units: { type: 'array', items: { type: 'string' } } },
  required: ['id', 'num', 'title', 'nav', 'nav_small', 'fig_prefix', 'units'] }
const PLAN = { type: 'object', properties: {
  ok: { type: 'boolean' }, error: { type: 'string' }, resumed: { type: 'boolean' },
  scope_confirmed: { type: 'boolean' }, scope_text: { type: 'string' }, scope_evidence: { type: 'string' }, scope_questions: { type: 'array', items: { type: 'string' } },
  subject: { type: 'string' }, page_title: { type: 'string' }, data_page: { type: 'string' },
  hero: { type: 'object', properties: { d: { type: 'string' }, line: { type: 'string' }, scope: { type: 'string' } }, required: ['d', 'line', 'scope'] },
  chapters: { type: 'array', items: CHAPTER }, units: { type: 'array', items: UNIT },
  update: { type: 'object', properties: { new_chapters: { type: 'array', items: { type: 'string' } }, replace_sections: { type: 'array', items: { type: 'string' } }, insert_before: { type: 'string' } } },
  state_json: { type: 'string' } },
  required: ['ok', 'scope_confirmed', 'scope_text', 'chapters', 'units', 'state_json'] }
const PREP = { type: 'object', properties: {
  ok: { type: 'boolean' }, prep: { type: 'string' }, figures: { type: 'integer' }, validate: { type: 'string' }, state_json: { type: 'string' }, error: { type: 'string' } },
  required: ['ok', 'validate', 'state_json'] }
const DRAFT = { type: 'object', properties: {
  status: { type: 'string', enum: ['done', 'failed'] }, uid: { type: 'string' }, h3: { type: 'integer' }, quizzes: { type: 'integer' },
  figure_requests: { type: 'integer' }, check: { type: 'string' }, open_questions: { type: 'array', items: { type: 'string' } }, error: { type: 'string' } },
  required: ['status', 'uid', 'figure_requests'] }
const FIGRES = { type: 'object', properties: {
  results: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, ok: { type: 'boolean' }, note: { type: 'string' } }, required: ['id', 'ok'] } },
  state_json: { type: 'string' } }, required: ['results'] }
const FIX = { type: 'object', properties: { where: { type: 'string' }, problem: { type: 'string' }, fix: { type: 'string' } }, required: ['where', 'problem'] }
const VERIFY = { type: 'object', properties: {
  status: { type: 'string', enum: ['pass', 'issues'] }, uid: { type: 'string' }, fixed: { type: 'array', items: FIX },
  unresolved: { type: 'array', items: { type: 'string' } }, figures_fixed: { type: 'array', items: { type: 'string' } }, check: { type: 'string' } },
  required: ['status', 'uid', 'fixed', 'unresolved'] }

// ---------------- Scout (Haiku) ----------------
phase('Scout')
const scoutPrompt = (feedback) => `${COMMON}

임무: 시험 정리 노트 ${MODE === 'update' ? '업데이트' : '제작'}를 위한 원자료 조사와 작업 분할(docs/MANUAL.md 1장, 5-5). PDF를 이미지로 보지 말 것(다음 단계가 단위별로 봄).
과목: ${A.subject}  표시 이름: ${A.title || A.subject}  사용자가 준 시험 범위: ${A.scope ? JSON.stringify(A.scope) : '(없음)'}
${MODE === 'update' ? `업데이트 내용: ${A.update_note || '(없음 — 대상 페이지와 원자료를 비교해 빠진 장을 찾을 것)'}` : ''}${feedback ? `\n이전 계획이 거부됨: ${feedback}. plan.json을 새로 만들 것.` : ''}

0. ${A.replan || feedback ? '기존 plan.json은 무시함.' : `${WD}/plan.json이 있으면 그 내용을 그대로 반환(resumed=true)하고 6단계만 실행.`}
1. 범위: ${DATA}/기말고사_일정.md. 사용자 범위가 있으면 따르되 다르면 scope_evidence에 둘 다. 둘 다 없으면 scope_confirmed=false, scope_questions에 질문(임의 확정 금지). 녹취록에서 "시험|범위|안 나와"를 grep해 근거에 덧붙임.
2. 범위 안 PDF마다 \`python3 -I tools/pdf_outline.py <pdf>\`로 쪽수·절 구성 확인.
3. 분할: 한 단위 = PDF ${MAXP}쪽 이하(30~40쪽 권장), 한 장에만 속함, 긴 장은 절 경계에서 나눔. uid = u01, u02 …, pages = "시작-끝", page_count = 정확한 쪽 수.
   practice = 그 단위와 관련된 실습 폴더·파일 경로, transcripts = 관련 녹취록 파일(날짜·내용 grep으로 대응). 관련 없으면 빈 배열.
   chapters: id(ch07 꼴), num("07"), title(강의자료 장 제목), nav("7장"), nav_small(2~5자), fig_prefix("7"), hero_dd(한 줄), units.
   subject="${A.subject}", page_title="${A.title || A.subject}", data_page="${SLUG}", hero{d, line, scope}(설명 문장은 voice_sheet의 한다체).
${MODE === 'update' ? `   업데이트: 대상 페이지의 section id·h2를 grep. 없는 장 = kind "new"(update.new_chapters), 고칠 장 = kind "replace", existing_section, update.replace_sections. update.insert_before(기본 "quiz"). 바꿀 필요 없는 장은 넣지 않음. \`python3 -I tools/split_sections.py ${A.target_html} ${WD}/existing\`(이미 있으면 두기).` : '   모든 단위 kind="new".'}
4. 데이터 폴더나 범위 안 자료가 없으면 ok=false, error.
5. ${WD}/plan.json 에 저장(반환 객체에서 state_json을 뺀 내용).
6. \`python3 -I tools/wf_state.py ${WD} --compact\` 출력(JSON 한 줄)을 그대로 state_json에.`

let plan = await run(scoutPrompt(null), { label: 'scout', phase: 'Scout', model: 'haiku', schema: PLAN }, 'scout')
const validate = (p) => {
  if (!p) return '조사 에이전트가 결과를 반환하지 않음'
  if (!p.ok) return p.error || 'ok=false'
  if (!p.units.length) return '작업 단위 없음'
  const ids = new Set(p.units.map(u => u.uid)); const seen = new Set()
  for (const u of p.units) { if (u.page_count > MAXP) return `${u.uid}가 ${u.page_count}쪽 (최대 ${MAXP}쪽)`; if (!u.pdf) return `${u.uid}에 원자료 경로 없음` }
  for (const c of p.chapters) for (const u of c.units) { if (!ids.has(u)) return `장 ${c.id}의 단위 ${u}가 units에 없음`; seen.add(u) }
  if (seen.size !== ids.size) return '장에 속하지 않은 단위가 있음'
  return null
}
let bad = validate(plan)
if (bad && plan && plan.ok !== false) { log(`계획 거부: ${bad} → 한 번 다시 분할`); plan = await run(scoutPrompt(bad), { label: 'scout#2', phase: 'Scout', model: 'haiku', schema: PLAN }, 'scout'); bad = validate(plan) }
if (bad) return { status: 'stopped', stage: 'scout', reason: STOP || bad, plan, metrics: M }
if (!plan.scope_confirmed && !A.allow_uncertain_scope)
  return { status: 'needs_scope', stage: 'scout', reason: '시험 범위를 확정할 근거가 없음 — 사용자 확인 필요', questions: plan.scope_questions || [], evidence: plan.scope_evidence, plan, metrics: M }
const st0 = parse(plan.state_json) || { units: {} }
log(`계획: ${plan.chapters.length}장 / ${plan.units.length}단위 (${plan.units.map(u => `${u.uid}:${u.page_count}쪽`).join(', ')})${plan.resumed ? ' — 기존 plan.json 재사용' : ''}`)
if (A.dry_run) return { status: 'dry_run', plan, state: st0, metrics: M }

const unitDir = (u) => `${WD}/units/${u.uid}`
const figDir = (u) => `${unitDir(u)}/figures`
const cached = (u) => (st0.units && st0.units[u.uid]) || {}
const cachedFig = (u) => cached(u).figures || { manifest: false }
// 예전 방식(본문 안에 그림을 직접 그린) 초안은 다시 쓰지 않으면 그림 단계 없이 그대로 씀(하위 호환)
const isLegacy = (u) => cached(u).draft && !cachedFig(u).manifest && !A.redraft
const FIG_UNITS = new Set(A.fig_uids && A.fig_uids.length ? A.fig_uids : plan.units.map(u => u.uid))
const figStateOf = (s, u) => { const x = s && (s[u.uid] || Object.values(s)[0]); return x || null }
const SRC = (u) => `원자료 전처리: ${unitDir(u)}/source.md (${u.pdf} ${u.pages}쪽의 쪽별 글 "## p.N", [시각] 표시 쪽, 녹취록 강조, 실습 파일 목록)
- 글은 source.md로 읽음. PDF를 Read(pages 지정)로 이미지로 보는 것은 [시각] 표시 쪽, 그림이 있는 쪽, 글이 깨졌거나 표·코드 배치가 의심되는 쪽만. 같은 쪽을 두 번 이미지로 보지 말 것.
- 출처는 PDF 쪽 번호(p.N)로 적음.`

// ---------------- 그림 공통 규칙 ----------------
const FIG_RULES = `그림 조각 규칙(docs/MANUAL.md 2장 그림, 5-6)
- 그림 하나 = <그림폴더>/<fid>.html 하나: <figure class="fig" data-fig="<fid>"> … <figcaption><b>{{fig:<fid>}}</b> 설명</figcaption></figure>. 번호(그림 N-k)는 조립 도구가 매김.
- 캡션은 voice sheet의 캡션(개조식) 기준. 그림 안 글자는 원자료 표기 그대로.
- method: svg = 의미 있는 벡터 요소로 그린 인라인 SVG(viewBox 필수, max-width) / html-mockup = HTML/CSS 화면 목업(폰 목업 300px 이하) / html-table = <div class="tbl"><table> / python-svg·python-graph = <그림폴더>/src/<fid>.py가 manifest의 data로 SVG를 출력(시드 고정)해 <fid>.html을 만듦 / reuse = \`python3 -I tools/check_figures.py extract ${'<단위폴더>'} <fid>\` 후 원자료와 다르면 고침.
- 금지: <img>, <image>, 외부 URL, base64, <foreignObject>, 스크립트. 색은 var(--ink) var(--muted) var(--line) var(--surface) var(--green) var(--warn) var(--exam) var(--blue) 같은 CSS 변수만(색 블록 위 #fff 글자만 예외).
- 조각 안 id와 그림 전용 CSS(<fid>.css) 클래스는 "<fid>-"로 시작. SVG 안에 공통 CSS 클래스(.bar, .ln 등) 금지.
- manifest의 must_text·must_numbers·elements·relations·arrows·axes·legend·data를 모두 담음(단순화해도 의미·정보 보존). 390px에서 넘침·잘림·겹침 금지.
- 자체 확인: \`python3 -I tools/check_figures.py stamp <단위폴더> <fid> --model <모델> --note "<한 줄>"\` 이 정적 검사와 렌더 검사(390px 밝게·어둡게, 1280px)를 직접 실행하고 기록함.
  STAMP: FAIL이면 ERROR 줄을 고치고 다시 stamp. STAMP: OK여도 출력된 스크린숏(m-light·m-dark)을 Read로 한 번 보고 원자료 그림과 의미·배치가 같은지 확인(다르면 고치고 다시 stamp).
  한 그림에 stamp를 4번 넘게 하지 말 것 — 그래도 실패하면 ok=false로 남김(다음 단계가 처리). 별도 검증 기록 파일은 쓰지 않음.`

const prepPrompt = (u, why) => `${COMMON}

임무: 작업 단위 ${u.uid} 원자료 전처리와 그림 명세 작성. 그림·본문은 쓰지 않음. ${why ? `(${why})` : ''}
원자료: ${u.pdf} 의 ${u.pages}쪽 / 장: ${u.chapter_id} ${u.title}
1. \`python3 -I tools/pdf_prep.py ${unitDir(u)} "${u.pdf}" ${u.pages}${u.transcripts.length ? ` --transcripts ${u.transcripts.map(x => `"${x}"`).join(' ')}` : ''}${u.practice.length ? ` --practice ${u.practice.map(x => `"${x}"`).join(' ')}` : ''}\` → 마지막 줄 PREP: OK를 prep에.
2. ${unitDir(u)}/source.md를 읽고, [시각] 표시 쪽만 Read(pages 지정, 한 번에 20쪽 이하)로 이미지까지 봄. 글만 있는 쪽은 이미지로 보지 않음.
3. 학습에 필요한 시각 자료(순서도, 아키텍처, 클래스 다이어그램, 디렉터리 트리, 생명주기, 상태 전이, 앱 화면, UI 구성, 수학 도식, 통계 그래프, 표·재무제표 양식, 실행 결과 화면)마다 manifest 항목을 씀. 장식·로고·표지는 제외.
   ${figDir(u)}/manifest.json = {"uid":"${u.uid}","chapter_id":"${u.chapter_id}","pdf":"${u.pdf}","figures":[…]}. 항목: id="${u.chapter_id}-${u.uid}-figNN"(01부터 쪽 순서), page(정수), locator, type(flowchart|architecture|class-diagram|directory-tree|lifecycle|state-diagram|mobile-screen|ui-component|math|stat-graph|table|financial-statement|code-output|other), title, purpose, must_text, must_numbers, elements, relations([{from,to,label}]), arrows, axes, legend, data(원자료 수치 그대로), method(svg|html-mockup|html-table|python-svg|python-graph|reuse — 화면은 html-mockup, 표는 html-table, 데이터 그래프는 python-graph, 도식은 svg), difficulty(low|mid|high).
   기존 manifest가 있으면 원자료에 그대로 있는 그림은 같은 id·명세를 유지하고 바뀐 쪽만 고침(사라진 그림은 placement="omitted", omit_reason).
${u.kind === 'replace' ? `   기존 섹션 ${WD}/existing/${u.existing_section}.html 에 같은 그림이 있으면 method="reuse", reuse_from="${WD}/existing/${u.existing_section}.html#<그 섹션 안 n번째 figure>".` : ''}
4. \`python3 -I tools/check_figures.py validate ${unitDir(u)} --refresh\` → MANIFEST: OK가 될 때까지 고침. 그 줄을 validate에.
5. \`python3 -I tools/check_figures.py state ${unitDir(u)} --compact\` 출력(JSON 한 줄)을 그대로 state_json에.`

const buildPrompt = (u, ids) => `${COMMON}

임무: 작업 단위 ${u.uid}의 그림 재구성 — 맡은 그림: ${ids.join(', ')} (이 그림 파일만 씀. 본문·manifest·다른 그림은 건드리지 말 것)
명세: ${figDir(u)}/manifest.json   그림폴더: ${figDir(u)}   단위폴더: ${unitDir(u)}
조각이 이미 있는 그림(stale·failed)은 \`python3 -I tools/check_figures.py state ${unitDir(u)} --json\` 의 errors·feedback을 먼저 보고 그 문제를 고침.
${FIG_RULES}
그림마다: manifest 항목 → 원자료 ${u.pdf}의 그 쪽을 Read(pages 지정)로 이미지까지 봄(같은 쪽 그림은 한 번에) → 기존 노트의 그림 스타일(${A.target_html}이 있으면 그 figure, 없으면 mobileappprogramming_finalexam.html)에 맞춰 조각 작성 → stamp로 자체 확인·수정.
반환: 그림마다 {id, ok(마지막 STAMP: OK면 true), note(한 줄)}.`

const finishPrompt = (u, model) => `${COMMON}

임무: 작업 단위 ${u.uid}의 그림 마무리. 단위폴더: ${unitDir(u)}   그림폴더: ${figDir(u)}
1. ${figDir(u)}/requests/ 에 .json이 있으면 \`python3 -I tools/check_figures.py merge-requests ${unitDir(u)}\` (본문 작성자의 새 그림·생략·명세 수정 요청 반영).
2. \`python3 -I tools/check_figures.py state ${unitDir(u)} --json\` 로 상태가 todo·stale·failed인 그림을 찾음(errors·feedback 확인). 그 그림만 아래 규칙으로 작성·수리.
${model === 'sonnet' ? '   Haiku 작성자가 자체 확인을 통과하지 못한 어려운 그림임. 원자료 쪽을 직접 보고 구조를 단순하고 정확하게 다시 잡음.' : ''}
${FIG_RULES}
3. 끝나면 \`python3 -I tools/check_figures.py state ${unitDir(u)} --compact\` 출력(JSON 한 줄)을 그대로 state_json에. results = 이번에 손댄 그림마다 {id, ok, note}.`

// 그림 단계: 묶음별 Haiku 작성(본문과 동시) → 마무리(본문이 끝난 뒤, 필요할 때만 1회) → 그래도 실패한 그림만 Sonnet 1회. 별도 검증 에이전트 없음.
const buildBatches = async (u, batches) => {
  if (!batches || !batches.length) return []
  log(`${u.uid}: 그림 ${batches.flat().length}개를 ${batches.length}묶음으로 작성(Haiku)`)
  const r = await parallel(batches.map((ids, k) => () => run(buildPrompt(u, ids), { label: `fig:build:${u.uid}:${k + 1}`, phase: 'Figures', model: 'haiku', schema: FIGRES }, 'fig-build')))
  return r.flatMap((x, k) => x ? x.results : batches[k].map(id => ({ id, ok: false, note: '결과 없음' }))).filter(x => !x.ok).map(x => x.id)
}
const PLACE = (e) => /배치되지 않음/.test(e)   // 본문 자리 배치 문제는 검증자(Sonnet)가 본문에서 고침
const blocking = (errs) => (errs || []).filter(e => !PLACE(e))
const notReady = (s) => Object.entries(s.figures || {}).filter(([, v]) => !['verified', 'omitted'].includes(v[0])).map(([k]) => k)
// pending = 본문 작성자의 요청·배치 오류처럼 Haiku가 반영할 일이 있음. 없고 실패한 그림만 남았으면 바로 Sonnet.
const finishFigures = async (u, failed, pending) => {
  if (!pending && !failed.length) return { uid: u.uid, ready: true, not_ready: [] }
  let model = pending ? 'haiku' : 'sonnet', s = null
  for (;;) {
    if (model === 'sonnet') log(`${u.uid}: 자체 확인을 통과하지 못한 그림 ${failed.join(', ')} → Sonnet 수리 1회`)
    const r = await run(finishPrompt(u, model), { label: `fig:finish:${u.uid}:${model}`, phase: 'Figures', model, schema: FIGRES }, 'fig-finish')
    s = figStateOf(parse(r && r.state_json), u)
    if (!s) return { uid: u.uid, ready: false, not_ready: failed, errors: [STOP || '그림 상태를 읽지 못함'] }
    failed = notReady(s)
    if (!failed.length || model === 'sonnet') break
    model = 'sonnet'
  }
  return { uid: u.uid, ready: !failed.length && !blocking(s.errors).length && !s.pending_requests, not_ready: failed, errors: blocking(s.errors) }
}

// ---------------- 본문 (Opus) ----------------
const draftPrompt = (u) => `${COMMON}

임무: 작업 단위 ${u.uid} 본문·퀴즈 작성. 이 단위 폴더만 씀. 장: ${u.chapter_id} / ${u.title} / 절: ${u.subsections.join(' · ')}
${SRC(u)}
실습자료: ${u.practice.join(', ') || '없음'}   녹취록: ${u.transcripts.join(', ') || '없음'} (강조 부분은 source.md에 있음)
${u.kind === 'replace' ? `기존 내용: ${WD}/existing/${u.existing_section}.html (python3 -I tools/view.py 로 읽음). 원자료와 맞는 설명·코드는 살리고 빠지거나 틀린 것을 고침.` : ''}${u.notes ? `\n메모: ${u.notes}` : ''}

먼저 읽을 것: docs/voice_sheet.md 전체(블록별 문체 — 설명형 한다체), docs/MANUAL.md 2장(디자인)·4장(주의점)·5-6의 "본문의 자리 표시". 디자인·서술 구조는 ${MID}의 비슷한 장(h3 2~3개)이나 ${A.target_html}(있으면)을 참고. 이 단계에서 문체·서술 방식을 voice sheet에 맞춰 끝냄(나중에 전체 문체 통합을 하지 않음).
내용: 강의자료의 모든 쪽을 빠짐없이 반영(요약해서 빼지 말 것), 개념 설명, 예제, 실습 분석(실습 파일을 열어 코드·파일명·식별자 확인, 슬라이드와 다르면 둘 다 싣고 밝힘), 시험 포인트(.exam, 교수 강조 반영), 헷갈리는 개념(.trap), 그림을 설명하는 문장.
그림: 직접 그리지 않음(다른 에이전트가 동시에 그림). ${figDir(u)}/manifest.json의 그림마다 알맞은 자리에 안내 문장 <p>와 그 줄만 단독으로 <!-- FIGURE: <id> --> 를 넣고, 본문·퀴즈에서 가리킬 때는 {{fig:<id>}}. <svg>·<figure>·폰 목업·그림 CSS를 본문에 쓰지 말 것(코드 <pre>와 일반 표 <div class="tbl">는 씀).
  학습에 필요 없는 그림·빠진 그림·명세 오류는 끝날 때 한 번 ${figDir(u)}/requests/draft.json 에: {"requests": [{"kind":"new","spec":{manifest 항목, id는 "${u.chapter_id}-${u.uid}-fig51"부터}}, {"kind":"omit","id":"…","reason":"…"}, {"kind":"fix","id":"…","problem":"…","evidence":"p.N","patch":{…}}]} (new도 본문에 자리 표시). figure_requests = 요청 수.
형식: h3 = "NN-N 주제"(슬라이드 절 번호 기준). 시험 용어 <span class="k">(1~4단어). 새 CSS가 꼭 필요하면 ${unitDir(u)}/style.css(클래스는 ${u.uid}- 로 시작).
시작할 때 \`rm -f ${unitDir(u)}/draft.json ${unitDir(u)}/verify.json\`.
산출물(${unitDir(u)}/): body.html(첫 h3부터, section·h2·.sum 없이) / quiz.html(<details class="q"><summary>질문?</summary><div class="a">정답</div></details> 8~15개, h3 없이, voice_sheet 8~9번 형식. 계산·코드 결과 문제는 python 등으로 직접 계산·실행해 정답 확인) / meta.json({"sum": "개조식 2~3문장 120~170자", "traps": [["이거랑","이거"], …]}, 태그 이름은 &lt;) / draft.json(반환값과 같은 내용, status "done").
점검: \`python3 -I tools/unit_check.py ${WD} ${u.uid} --ui\` → UNITCHECK: OK가 될 때까지 고침(tone 후보는 문맥으로 판단, 그림 작성 중 FIG PENDING은 정상). 마지막 줄을 check에.`

// ---------------- 단위별 내용 검증·수정 (Sonnet, 1회) ----------------
const verifyPrompt = (u) => `${COMMON}

임무: 작업 단위 ${u.uid}를 원자료와 대조해 한 번에 검증하고 직접 고침. 당신은 작성자와 다른 검증자이며 이 단위의 유일한 검증 단계임(다른 검증·재검증 없음).
${SRC(u)}
실습자료: ${u.practice.join(', ') || '없음'}
대상: ${unitDir(u)}/body.html, quiz.html, meta.json, figures/<id>.html (그림 명세 ${figDir(u)}/manifest.json). draft.json은 읽지 말 것.
docs/voice_sheet.md를 먼저 훑어 고칠 때 같은 문체를 씀.

확인(실질적인 학습 내용의 정확성만, 사소한 표현 차이는 문제로 치지 않음)
- 주요 강의 내용 누락(source.md의 쪽을 차례로 보며 본문에 대응되는지), 잘못된 개념·설명, 수치·공식·식별자·계산, 코드·실습 내용(실습 파일을 열어 대조)
- 예상 문제와 정답: 정답이 원자료로 맞는지, 정답이 하나인지, 계산·코드 결과는 python 등으로 직접 확인
- 그림의 의미: 각 그림 조각을 원자료 그 쪽 이미지와 비교(구성 요소·연결·화살표 방향·수치·축). 문제가 있으면 조각을 직접 고치고 \`python3 -I tools/check_figures.py stamp ${unitDir(u)} <id> --model sonnet --note "<무엇을>"\` 가 STAMP: OK가 되게 함(figures_fixed에 id).
- 본문에 배치되지 않은 그림이 unit_check에 나오면 알맞은 자리에 안내 문장과 <!-- FIGURE: <id> --> 를 넣거나, 필요 없으면 ${figDir(u)}/requests/verify.json 에 {"requests":[{"kind":"omit","id":"…","reason":"…"}]} 후 merge-requests.
고치는 법: 근거(p.N 또는 파일:줄)를 확인한 것만 Edit으로 작게 고침. 근거가 불확실하면 고치지 말고 unresolved에 한 줄로.
점검: \`python3 -I tools/unit_check.py ${WD} ${u.uid} --figures --ui\` → UNITCHECK: OK가 될 때까지 그 오류만 고침. 마지막 줄을 check에.
결과: status = unresolved가 비었으면 "pass", 남았으면 "issues". fixed = [{where(h3·퀴즈·그림 id), problem, fix}]. ${unitDir(u)}/verify.json 에 반환값과 같은 내용을 저장.`

// ---------------- stage: figures only (exam-figures 진입점) ----------------
if (STAGE === 'figures') {
  phase('Figures')
  const targets = plan.units.filter(u => FIG_UNITS.has(u.uid))
  if (!targets.length) return { status: 'stopped', stage: 'figures', reason: `대상 단위 없음(fig_uids ${JSON.stringify(A.fig_uids || [])})`, metrics: M }
  const res = await pipeline(targets, async (u) => {
    const cf = cachedFig(u)
    if (!cf.manifest && isLegacy(u)) return { uid: u.uid, ready: true, legacy: true }
    let st = cf.manifest ? { manifest: true, batches: cf.batches || [], figures: {}, ready: cf.ready } : null
    if (!cf.manifest || (cf.source_changed || []).length || A.rediscover) {
      const p = await run(prepPrompt(u, cf.manifest ? `원자료가 바뀐 그림: ${(cf.source_changed || []).join(', ') || '(rediscover 요청)'}` : 'manifest 없음'), { label: `prep:${u.uid}`, phase: 'Prep', model: 'haiku', schema: PREP }, 'prep')
      st = figStateOf(parse(p && p.state_json), u)
      if (!p || !p.ok || !/MANIFEST: OK/.test(p.validate || '') || !st) return { uid: u.uid, ready: false, error: `그림 명세 실패: ${p ? p.validate || p.error : STOP || 'null'}` }
    }
    const failed = await buildBatches(u, st.batches)
    return finishFigures(u, failed, (cf.pending_requests || 0) > 0 || blocking(st.errors || cf.errors).length > 0)
  })
  const ok = res.every(r => r && r.ready)
  return { status: ok ? 'ok' : 'stopped', stage: 'figures', workdir: WD, figures: res, metrics: M,
    reason: ok ? undefined : STOP || `그림 미완료: ${res.map((r, i) => r || { uid: targets[i].uid, error: '단계 오류' }).filter(r => !r.ready).map(r => `${r.uid}(${(r.not_ready || []).join(', ') || r.error || (r.errors || []).join('; ')})`).join(' / ')}` }
}

// ---------------- 단위별 파이프라인 ----------------
// 단위마다: 전처리·명세 → [본문(Opus) ∥ 그림(Haiku)] → 그림 마무리(필요할 때만) → 내용 검증·수정(Sonnet 1회). 단위끼리는 기다리지 않음.
const results = await pipeline(plan.units,
  async (u) => {
    if (isLegacy(u)) { log(`${u.uid}: 예전 방식 초안 — 그림 단계 없이 재사용`); return { legacy: true } }
    const c = cached(u), cf = cachedFig(u)
    if (c.prep && cf.manifest && !(cf.source_changed || []).length && !A.rediscover)
      return { st: { manifest: true, batches: cf.batches || [], figures: {}, ready: cf.ready, errors: cf.errors, pending_requests: cf.pending_requests } }
    const p = await run(prepPrompt(u, (cf.source_changed || []).length ? `원자료가 바뀐 그림: ${cf.source_changed.join(', ')}` : ''), { label: `prep:${u.uid}`, phase: 'Prep', model: 'haiku', schema: PREP }, 'prep')
    const st = figStateOf(parse(p && p.state_json), u)
    if (!p || !p.ok || !/MANIFEST: OK/.test(p.validate || '') || !st) return { error: `전처리·그림 명세 실패: ${p ? p.validate || p.error : STOP || 'null'}` }
    return { st }
  },
  async (pre, u) => {
    if (pre.error) return { uid: u.uid, draft: { status: 'failed', error: pre.error } }
    const draftJob = async () => {
      if (cached(u).draft && !A.redraft) return { status: 'done', uid: u.uid, skipped: true, figure_requests: 0 }
      const d = await run(draftPrompt(u), { label: `draft:${u.uid}`, phase: 'Draft', model: 'opus', schema: DRAFT }, 'draft')
      return d && d.status === 'done' ? d : { status: 'failed', uid: u.uid, error: d ? d.error : STOP || '결과 없음' }
    }
    if (pre.legacy || !FIG_UNITS.has(u.uid)) return { uid: u.uid, draft: await draftJob(), fig: { ready: true, legacy: !!pre.legacy } }
    const [d0, failed] = await parallel([draftJob, () => buildBatches(u, pre.st.batches)])
    const d = d0 || { status: 'failed', error: STOP || '결과 없음' }
    if (d.status !== 'done') return { uid: u.uid, draft: d, fig: null }
    // 본문 작성자의 그림 요청 반영과 실패한 그림 수리는 본문이 끝난 뒤에만(동시 편집 없음)
    const pending = (!d.skipped && d.figure_requests > 0) || (pre.st.pending_requests || 0) > 0 || blocking(pre.st.errors).length > 0
    const unplaced = (pre.st.errors || []).some(PLACE)   // 재사용한 초안에 새 그림이 생김 → 검증자가 자리 배치(검증 다시 받음)
    const fig = await finishFigures(u, failed || [], pending)
    return { uid: u.uid, draft: d, fig, unplaced }
  },
  async (r, u) => {
    if (!r || !r.draft || r.draft.status !== 'done') return { ...r, uid: u.uid, verify: null }
    const c = cached(u)
    if (['pass', 'issues'].includes(c.verify) && r.draft.skipped && !r.unplaced) return { ...r, verify: { status: c.verify, skipped: true, fixed: [], unresolved: [] } }
    const v = await run(verifyPrompt(u), { label: `verify:${u.uid}`, phase: 'Verify', model: 'sonnet', schema: VERIFY }, 'verify')
    // 검증자의 unit_check --figures가 OK면 그림 배치·자체 확인까지 모두 끝난 것(검증자가 고친 그림 포함)
    if (v && /UNITCHECK: OK/.test(v.check || '') && r.fig) r.fig = { ...r.fig, ready: true, not_ready: [], errors: [] }
    if (v) log(`${u.uid}: 검증 ${v.status} — 고침 ${v.fixed.length}, 남은 문제 ${v.unresolved.length}${(v.figures_fixed || []).length ? `, 그림 수정 ${v.figures_fixed.length}` : ''}`)
    return { ...r, verify: v }
  })

const summary = plan.units.map((u, i) => {
  const r = results[i] || {}
  const v = r.verify || {}
  return { uid: u.uid, chapter: u.chapter_id, pages: `${u.pdf}#${u.pages}`, draft: r.draft ? r.draft.status : 'failed',
    verify: v.status || null, fixed: (v.fixed || []).length, unresolved: v.unresolved || [],
    figures: r.fig ? { ready: !!r.fig.ready, legacy: !!r.fig.legacy, not_ready: r.fig.not_ready || [], errors: r.fig.errors || [] } : { ready: false } }
})
const notDone = summary.filter(s => s.draft !== 'done' || !['pass', 'issues'].includes(s.verify))
const figNot = summary.filter(s => !s.figures.ready)
if (notDone.length || figNot.length) {
  const why = [notDone.length ? `초안·검증 미완료: ${notDone.map(s => s.uid).join(', ')}` : '', figNot.length ? `그림 미완료: ${figNot.map(s => `${s.uid}(${(s.figures.not_ready || []).join(', ') || (s.figures.errors || []).join('; ')})`).join(', ')}` : ''].filter(Boolean).join(' / ')
  log(`멈춤: ${why}`)
  return { status: 'stopped', stage: notDone.length ? 'units' : 'figures', reason: STOP ? `${STOP} / ${why}` : why, plan, units: summary, metrics: M }
}
log(`단위 ${plan.units.length}개 모두 작성·검증 완료${summary.some(s => s.unresolved.length) ? ` (남은 문제 ${summary.reduce((a, s) => a + s.unresolved.length, 0)}건은 보고서에)` : ''}`)
return { status: 'ok', workdir: WD, slug: SLUG, plan, units: summary, metrics: M }
