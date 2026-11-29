export const meta = {
  name: 'exam-units',
  description: '시험 노트 공통 단계: 원자료 조사·작업 분할(Haiku) → 단위별 초안(Sonnet) → 원자료 대조 검증(Sonnet). exam-build/exam-update가 내부에서 호출',
  whenToUse: '직접 실행하기보다 exam-build, exam-update가 부르는 공통 단계. 계획만 보고 싶으면 dry_run:true로 직접 실행',
  phases: [
    { title: 'Scout', detail: '시험 범위·자료 조사, PDF 30~40쪽 단위 분할, plan.json 작성', model: 'haiku' },
    { title: 'Draft', detail: '작업 단위마다 독립 작성자가 본문·퀴즈·요약·헷갈림 조각 작성', model: 'sonnet' },
    { title: 'Verify', detail: '작성자와 다른 검증자가 슬라이드를 쪽 단위로 대조하고 근거 확인 후 수정', model: 'sonnet' },
    { title: 'Gate', detail: '파일 상태로 모든 단위 검증 통과 확인', model: 'haiku' },
  ],
}

// ---------------- args ----------------
// { subject, title?, scope?, data_dir?, target_html, workdir?, mode:'build'|'update', update_note?,
//   midterm_dir?, midterm_html?, max_pages?:40, replan?:false, dry_run?:false, allow_uncertain_scope?:false }
const A = args || {}
if (!A.subject || !A.target_html) throw new Error('exam-units: args.subject, args.target_html 필요')
const MODE = A.mode || 'build'
const SLUG = A.slug || A.target_html.replace(/^.*\//, '').replace(/_finalexam\.html$|\.html$/, '')
const WD = A.workdir || `.work/${SLUG}`
const DATA = A.data_dir || `../2026_fall_finalexam_data/${A.subject}`
const MID_DIR = A.midterm_dir || '../7829hw/2026_fall_midterm'
const MIDTERM = { '모바일앱프로그래밍': 'mobileappprogramming_midterm.html', '데이타베이스': 'database_midterm.html', '논리와비판적사고': 'logic_midterm.html', '대규모병렬컴퓨팅': 'mpc_midterm.html' }
const MID = A.midterm_html || `${MID_DIR}/${MIDTERM[A.subject] || 'mobileappprogramming_midterm.html'}`
const MAXP = A.max_pages || 40
const COMMON = `작업 위치: 저장소 루트(CLAUDE.md가 있는 현재 작업 디렉터리). 파이썬 도구는 항상 \`python3 -I tools/...\`로 실행.
원자료 폴더: ${DATA}  (없으면 즉시 실패로 보고. 임의로 만들지 말 것)
중간고사 참고 노트(디자인·서술 구조·예시 구성): ${MID} (없으면 \`GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/7829hw/2026_fall_midterm ${MID_DIR}\`)
작업 폴더: ${WD}   대상 페이지: ${A.target_html}`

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
const DRAFT = { type: 'object', properties: {
  status: { type: 'string', enum: ['done', 'failed'] }, uid: { type: 'string' }, pages_read: { type: 'string' },
  h3: { type: 'integer' }, figures: { type: 'integer' }, quizzes: { type: 'integer' }, traps: { type: 'integer' },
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
  unverified: { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, reason: { type: 'string' } }, required: ['item', 'reason'] } },
  unresolved: { type: 'array', items: { type: 'string' } },
  render: { type: 'string' }, lint: { type: 'string' } },
  required: ['status', 'uid', 'pages_checked', 'issues', 'unverified', 'unresolved'] }
const STATE = { type: 'object', properties: { state_json: { type: 'string' } }, required: ['state_json'] }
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
7. \`python3 -I tools/wf_state.py ${WD}\` 를 실행하고 출력 전체를 그대로 state_json 문자열에 넣음(가공 금지).`

let plan = await agent(scoutPrompt(null), { label: 'scout', phase: 'Scout', model: 'haiku', schema: PLAN })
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
  plan = await agent(scoutPrompt(bad), { label: 'scout#2', phase: 'Scout', model: 'haiku', schema: PLAN })
  bad = validate(plan)
}
if (bad) return { status: 'stopped', stage: 'scout', reason: bad, plan }
if (!plan.scope_confirmed && !A.allow_uncertain_scope)
  return { status: 'needs_scope', stage: 'scout', reason: '시험 범위를 확정할 근거가 없음 — 사용자 확인 필요', questions: plan.scope_questions || [], evidence: plan.scope_evidence, plan }
const st0 = parse(plan.state_json) || { units: {} }
log(`계획: ${plan.chapters.length}장 / ${plan.units.length}단위 (${plan.units.map(u => `${u.uid}:${u.page_count}쪽`).join(', ')})${plan.resumed ? ' — 기존 plan.json 재사용' : ''}`)
if (A.dry_run) return { status: 'dry_run', plan, state: st0 }

// ---------------- Phase 2–3: draft → verify, per unit (pipeline) ----------------
const unitDir = (u) => `${WD}/units/${u.uid}`
const preview = (u) => `_preview_${SLUG}_${u.uid}.html`
const draftPrompt = (u) => `${COMMON}

임무: 작업 단위 ${u.uid} 초안 작성. 이 단위만 맡음. 다른 단위 폴더와 대상 페이지는 건드리지 말 것.
장: ${u.chapter_id} / ${u.title}   그림 번호 접두: 그림 ${(plan.chapters.find(c => c.id === u.chapter_id) || {}).fig_prefix}-1부터
원자료: ${u.pdf} 의 ${u.pages}쪽 (${u.page_count}쪽) / 절: ${u.subsections.join(' · ')}
실습자료: ${u.practice.join(', ') || '없음'}   녹취록: ${u.transcripts.join(', ') || '없음'}
${u.kind === 'replace' ? `기존 내용: ${WD}/existing/${u.existing_section}.html (python3 -I tools/view.py 로 읽음). 원자료와 맞는 설명·코드·그림은 살리고, 빠지거나 틀린 것을 고쳐 이 단위 범위의 새 조각을 씀.` : ''}
${u.notes ? `메모: ${u.notes}` : ''}

반드시 지킬 것
- 먼저 docs/MANUAL.md(2장 디자인, 3-2 초안, 4장)와 docs/voice_sheet.md 전체를 읽음. 블록별 문체(설명형 한다체)는 voice sheet를 따름. 중간고사 노트 ${MID}의 비슷한 장(h3 2~3개)은 디자인·서술 구조·예시 구성만 참고. 그림용 클래스는 assets/common.css와 mobileappprogramming_finalexam.html의 <style>에 있는 것을 씀.
- PDF는 Read 도구(pages 지정, 한 번에 최대 20쪽)로 이미지까지 직접 봄. 텍스트 추출(pdftotext)만으로 쓰지 말 것. 모든 쪽을 빠짐없이 봄.
- 실습소스는 실제 파일을 열어 코드·파일명·식별자를 확인. 슬라이드와 다르면 둘 다 싣고 어느 쪽인지 밝힘(매뉴얼 4장). 녹취록에서 교수가 강조한 것("시험", "중요", "꼭")은 .exam으로 반영.
- 의미 있는 그림(화면, 도식, 표, 흐름도, 그래프, 재무제표 양식 등)은 모두 HTML/CSS 또는 인라인 SVG로 다시 그림. <img>·외부 URL·base64 금지, 색은 var(--…)만, 폰 목업 300px 이하. 새 CSS가 필요하면 ${unitDir(u)}/style.css에 쓰고 클래스 이름은 ${u.uid}- 로 시작.
- 캡션 <figcaption><b>그림 N-k</b> 설명</figcaption> (문체는 voice sheet의 캡션 기준). h3 = "NN-N 주제"(슬라이드 절 번호 기준, 예: 제7장 제1절 → 07-1). 시험 용어는 <span class="k">(1~4단어).

산출물(이 폴더에만 씀: ${unitDir(u)}/)
- body.html: 첫 h3부터 이 단위 본문 전체(section·h2·.sum 없이). voice_sheet의 서술 방식(h3 여는 문단, 그림·코드 앞 안내 문장, 절 끝 .exam/.trap 각 최대 1개, 실습 형식).
- quiz.html: <details class="q"><summary>질문?</summary><div class="a">정답</div></details> 8~15개(h3 넣지 말 것). voice_sheet 8~9번 형식을 섞어서.
- meta.json: {"sum": "한 줄 요약 2~3 개조식 문장, 120~170자", "traps": [["이거랑", "이거"], …]} (태그 이름은 &lt;로)
- draft.json: 반환값과 같은 내용(status "done")
점검(통과할 때까지 고침)
- python3 -I tools/lint_page.py ${unitDir(u)}/body.html --fragment  그리고 quiz.html도 → LINT: OK
- python3 -I tools/tonelint.py ${unitDir(u)}/body.html (quiz.html도 실행) → 후보는 문맥으로 판단하고 실제 위반만 수정
- python3 -I tools/assemble.py ${WD} ${preview(u)} --only ${u.uid}  → node tools/ui_check.js $PWD/${preview(u)} ${WD}/shots/${u.uid} → UI: OK (390px 넘침·다크 모드·콘솔 오류)
반환: 실제로 읽은 쪽 범위(pages_read), h3·그림·퀴즈·헷갈림 수, 점검 결과 마지막 줄, 원자료로 판단이 안 된 점(open_questions).`

const verifyPrompt = (u, round, prev) => `${COMMON}

임무: 작업 단위 ${u.uid} 초안을 원자료와 대조 검증(${round}차). 당신은 작성자와 다른 독립 검증자임.
원자료: ${u.pdf} 의 ${u.pages}쪽 (${u.page_count}쪽) / 실습자료: ${u.practice.join(', ') || '없음'} / 녹취록: ${u.transcripts.join(', ') || '없음'}
초안: ${unitDir(u)}/body.html, quiz.html, meta.json, style.css(있으면)
${prev ? `이전 검증 결과: ${unitDir(u)}/verify.json — 거기 남은 unresolved/unverified를 특히 확인하되, 전체 대조도 처음부터 다시 함.` : ''}

규칙
- 작성자의 보고(draft.json)와 설명은 읽지도 믿지도 말 것. 원자료를 직접 읽어 판단.
- docs/voice_sheet.md를 먼저 읽고 검증과 수정에 같은 블록별 문체 기준을 적용.
- PDF의 ${u.pages}쪽을 Read 도구(pages 지정, 20쪽씩)로 이미지까지 보며 한 쪽씩 대조. 쪽마다 pages_checked에 {page, covered, where(대응 h3), note}. 표지·목차·장식 쪽은 covered=true, note="장식"처럼 이유를 적음.
- 검증 항목: 강의 내용 누락 / 개념 설명 오류 / 숫자·공식·식별자 / 코드·API 사용 / 그림·도식 누락 / 실습자료와 설명 불일치(실습 파일을 직접 열어 봄) / 예상 문제와 정답 / 강의자료 표기법과 다름 / docs/MANUAL.md·voice_sheet.md 형식.
- 문제를 찾으면 원자료에서 근거(경로+쪽, 또는 파일:줄)를 확인한 뒤 초안 파일을 Edit으로 직접 고침(fixed=true, fix에 무엇을 바꿨는지). 근거가 불확실하면 고치지 말고 unresolved에 적음.
- 원자료가 부족하거나 읽을 수 없어 확인 못 한 항목은 unverified에 넣음(검증 성공으로 치지 않음).
- 고친 뒤 점검: lint_page.py(body.html, quiz.html --fragment) → LINT: OK, assemble.py --only ${u.uid} 로 ${preview(u)} 를 만든 뒤 node tools/ui_check.js $PWD/${preview(u)} ${WD}/shots/${u.uid}-v${round} → UI: OK. 다크 모드 스크린숏(ui_mobile_dark_top.png)을 Read로 봄.
- status: 모든 쪽 covered, unresolved·unverified 비어 있고, 점검 통과 → "pass". 고칠 수 없는 문제가 남으면 "fail", 확인 못 한 항목이 남으면 "incomplete".
- 결과를 ${unitDir(u)}/verify.json 에 저장(반환값과 같은 내용).`

const cached = (u) => st0.units && st0.units[u.uid] ? st0.units[u.uid] : {}
const results = await pipeline(plan.units,
  async (u) => {
    if (cached(u).draft && !A.redraft) { log(`${u.uid}: 초안 있음 — 건너뜀`); return { status: 'done', uid: u.uid, skipped: true } }
    let d = await agent(draftPrompt(u), { label: `draft:${u.uid}`, phase: 'Draft', model: 'sonnet', schema: DRAFT })
    if (!d || d.status !== 'done') {
      log(`${u.uid}: 초안 실패(${d ? d.error : 'null'}) → 1회 재시도`)
      d = await agent(draftPrompt(u) + `\n\n(재시도: 이전 시도 실패 — ${d ? d.error : '응답 없음'}. ${unitDir(u)}에 남은 파일이 있으면 이어서 완성.)`, { label: `draft:${u.uid}#retry`, phase: 'Draft', model: 'sonnet', schema: DRAFT })
    }
    return d && d.status === 'done' ? d : { status: 'failed', uid: u.uid, error: d ? d.error : 'null' }
  },
  async (d, u) => {
    if (d.status !== 'done') return { uid: u.uid, draft: d, verify: null }
    if (cached(u).verify === 'pass' && d.skipped) { log(`${u.uid}: 검증 통과 기록 있음 — 건너뜀`); return { uid: u.uid, draft: d, verify: { status: 'pass', skipped: true } } }
    let v = null
    for (let round = 1; round <= 2; round++) {
      v = await agent(verifyPrompt(u, round, round > 1), { label: `verify:${u.uid}#${round}`, phase: 'Verify', model: 'sonnet', schema: VERIFY })
      if (v && v.status === 'pass') break
      log(`${u.uid}: ${round}차 검증 ${v ? v.status : 'null'}${v ? ` (unresolved ${v.unresolved.length}, unverified ${v.unverified.length}, 수정 ${v.issues.filter(i => i.fixed).length})` : ''}`)
    }
    return { uid: u.uid, draft: d, verify: v }
  })

// ---------------- Gate: file state, not agent claims ----------------
phase('Gate')
const g = await agent(`${COMMON}\n\n\`python3 -I tools/wf_state.py ${WD}\` 를 실행하고 출력 전체를 그대로 state_json에 넣어 반환. 다른 일은 하지 말 것.`, { label: 'gate', phase: 'Gate', model: 'haiku', schema: STATE })
const st = (g && parse(g.state_json)) || { units: {} }
const failed = plan.units.filter(u => !(st.units[u.uid] && st.units[u.uid].draft && st.units[u.uid].verify === 'pass'))
const summary = plan.units.map(u => {
  const r = results.find(x => x && x.uid === u.uid) || {}
  const v = r.verify || {}
  return { uid: u.uid, chapter: u.chapter_id, pages: `${u.pdf}#${u.pages}`, draft: st.units[u.uid] ? st.units[u.uid].draft : false,
    verify: st.units[u.uid] ? st.units[u.uid].verify : null, fixed: (v.issues || []).filter(i => i.fixed).length,
    unresolved: v.unresolved || [], unverified: v.unverified || [] }
})
if (failed.length) {
  log(`게이트 실패: ${failed.map(u => u.uid).join(', ')} — 다음 단계로 가지 않음`)
  return { status: 'stopped', stage: 'verify', reason: `검증 미통과 단위: ${failed.map(u => u.uid).join(', ')}`, plan, units: summary }
}
log(`게이트 통과: ${plan.units.length}개 단위 모두 초안·검증 완료`)
return { status: 'ok', workdir: WD, slug: SLUG, plan, units: summary }
