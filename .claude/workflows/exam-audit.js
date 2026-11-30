export const meta = {
  name: 'exam-audit',
  description: '시험 노트 전체 검증: 내용(Sonnet)·퀴즈(유형별 Haiku/Opus)·문체(Haiku)·HTML/렌더(Haiku) 독립 검증, 판단이 어려우면 Opus로 승격. fix:true면 그림 레이아웃은 Haiku, 나머지는 단일 Opus 수정자가 순서대로 고치고 영향 범위 재검증(최대 3회)',
  whenToUse: '기존 노트의 전체 검증(기본은 보고만), 또는 exam-build/exam-update의 Phase 5~6',
  phases: [
    { title: 'Map', detail: '섹션 ↔ 원자료(PDF 쪽) 대응, 40쪽 이하 검증 단위, 퀴즈 묶음 ↔ 검증 단위, HEAD 사본', model: 'haiku' },
    { title: 'Classify', detail: '퀴즈마다 안정 ID(quiz_items.py) + 규칙 1차 등급 → 분류 에이전트가 유형·필요 추론으로 판정(애매하면 Opus)', model: 'haiku' },
    { title: 'Audit', detail: '라운드마다 스냅숏(Haiku) 후 검증자 병렬(읽기 전용): 내용=Sonnet, 퀴즈=Haiku/Opus(등급별), 문체=Haiku, HTML=Haiku — 여러 모델이 섞인 단계라 model 미지정' },
    { title: 'Escalate', detail: 'Haiku 검증자가 판단을 올린 항목과 결과 없는 퀴즈만 Opus 독립 검증', model: 'opus' },
    { title: 'Fix', detail: '그림 레이아웃만의 문제는 Haiku 그림 수정자 → 그다음 단일 Opus 수정자가 판정·수정·검토(순차, 동시 편집 없음) — Haiku·Opus 혼합이라 model 미지정' },
    { title: 'Report', detail: '최종 보고서(마크다운) 작성 → 반환값 report_markdown, 메인 세션이 report_path에 저장', model: 'haiku' },
  ],
}

// args: { target_html, subject, data_dir?, workdir?, sections?:[id], fix?:false, max_rounds?:3, dims?:[...], midterm_html?,
//         style_model?:'haiku', html_model?:'haiku' }
const A = args || {}
if (!A.target_html || !A.subject) throw new Error('exam-audit: args.target_html, args.subject 필요')
const SLUG = A.slug || A.target_html.replace(/^.*\//, '').replace(/_finalexam\.html$|\.html$/, '')
const WD = A.workdir || `.work/${SLUG}`
const AW = A.audit_dir || `${WD}/audit`
const DATA = A.data_dir || `../2026_fall_finalexam_data/${A.subject}`
const FIX = A.fix === true
const MAXR = A.max_rounds || 3
const DIMS = A.dims || ['content', 'quiz', 'style', 'html']
const SCOPE = A.sections && A.sections.length ? A.sections : null
const STYLE_MODEL = A.style_model || 'haiku'
const HTML_MODEL = A.html_model || 'haiku'
const COMMON = `작업 위치: 저장소 루트(CLAUDE.md가 있는 현재 작업 디렉터리). 파이썬 도구는 \`python3 -I tools/...\`.
과목: ${A.subject}   대상 페이지: ${A.target_html}   원자료: ${DATA}   검증 폴더: ${AW}`
const parse = (s) => { try { return JSON.parse(s) } catch (e) { return null } }
const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out }
const M = { calls: { haiku: 0, sonnet: 0, opus: 0 }, by_role: {}, escalations: 0, quiz: {} }
const run = async (prompt, opts, role) => {
  M.calls[opts.model] = (M.calls[opts.model] || 0) + 1
  const k = `${role}:${opts.model}`; M.by_role[k] = (M.by_role[k] || 0) + 1
  return agent(prompt, opts)
}

const AUNIT = { type: 'object', properties: {
  aid: { type: 'string' }, sections: { type: 'array', items: { type: 'string' } }, h3_range: { type: 'string' },
  pdf: { type: 'string' }, pages: { type: 'string' }, page_count: { type: 'integer' },
  practice: { type: 'array', items: { type: 'string' } }, transcripts: { type: 'array', items: { type: 'string' } } },
  required: ['aid', 'sections', 'pdf', 'pages', 'page_count', 'practice', 'transcripts'] }
const MAP = { type: 'object', properties: {
  ok: { type: 'boolean' }, error: { type: 'string' }, sections: { type: 'array', items: { type: 'string' } },
  units: { type: 'array', items: AUNIT }, quiz_layout: { type: 'string' }, unmapped: { type: 'array', items: { type: 'string' } },
  quiz_groups: { type: 'array', items: { type: 'object', properties: { group: { type: 'string' }, aids: { type: 'array', items: { type: 'string' } } }, required: ['group', 'aids'] } } },
  required: ['ok', 'sections', 'units', 'quiz_layout', 'unmapped', 'quiz_groups'] }
const FINDING = { type: 'object', properties: {
  id: { type: 'string' }, dim: { type: 'string' }, severity: { type: 'string', enum: ['error', 'warn'] },
  section: { type: 'string' }, where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, suggestion: { type: 'string' },
  qid: { type: 'string' }, figure_id: { type: 'string' }, figure_layout_only: { type: 'boolean' } },
  required: ['id', 'dim', 'severity', 'section', 'where', 'problem', 'evidence'] }
const AUDIT = { type: 'object', properties: {
  dim: { type: 'string' }, scope: { type: 'string' },
  checks_run: { type: 'array', items: { type: 'object', properties: { tool: { type: 'string' }, exit: { type: 'integer' }, result: { type: 'string' } }, required: ['tool', 'result'] } },
  pages_checked: { type: 'integer' }, findings: { type: 'array', items: FINDING },
  unverified: { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, reason: { type: 'string' } }, required: ['item', 'reason'] } },
  confirmed_fixes: { type: 'array', items: { type: 'string' } },
  quiz_checked: { type: 'array', items: { type: 'object', properties: { qid: { type: 'string' }, verdict: { type: 'string', enum: ['ok', 'finding', 'unverified'] }, how: { type: 'string' } }, required: ['qid', 'verdict'] } },
  escalate: { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, section: { type: 'string' }, reason: { type: 'string' } }, required: ['item', 'reason'] } } },
  required: ['dim', 'scope', 'checks_run', 'findings', 'unverified'] }
const FIXR = { type: 'object', properties: {
  fixed: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, section: { type: 'string' }, change: { type: 'string' } }, required: ['id', 'section', 'change'] } },
  rejected: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, reason: { type: 'string' } }, required: ['id', 'reason'] } },
  unresolved: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, reason: { type: 'string' } }, required: ['id', 'reason'] } },
  changed_sections: { type: 'array', items: { type: 'string' } },
  checks: { type: 'object', properties: { guard: { type: 'string' }, lint: { type: 'string' }, factdiff: { type: 'string' }, ui: { type: 'string' } } } },
  required: ['fixed', 'rejected', 'unresolved', 'changed_sections'] }
const SNAP = { type: 'object', properties: { ok: { type: 'boolean' }, sections: { type: 'array', items: { type: 'string' } }, quiz_compact: { type: 'string' } }, required: ['ok', 'sections', 'quiz_compact'] }
const QCLASS = { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: {
  qid: { type: 'string' }, tier: { type: 'string', enum: ['haiku', 'opus', 'unsure'] },
  category: { type: 'string' }, reason: { type: 'string' } }, required: ['qid', 'tier', 'category'] } } }, required: ['items'] }

// ---------------- Map (Haiku) ----------------
phase('Map')
const map = await run(`${COMMON}

임무: 검증 단위 만들기. 파일은 ${AW}/ 안에만 씀.
1. ${AW}/units.json 이 있고 quiz_groups 키가 있으면 그 내용을 그대로 반환(재개). quiz_groups가 없는 예전 units.json이면 8단계만 더 해서 저장.
2. 대상 페이지의 <section id> 목록을 grep으로 뽑아 sections에 (quiz, traps, sheet 같은 모음 섹션 포함).
3. ${WD}/plan.json 이 있으면 그 units(uid, chapter_id, pdf, pages, practice, transcripts)로 검증 단위를 만듦(aid=uid, sections=[chapter_id]).
   없으면 내용 섹션마다 h2·h3 번호(예: 09-1, 15.2)와 \`python3 -I tools/pdf_outline.py <pdf>\` 로 원자료 PDF와 쪽 범위를 찾아 대응시킴. 한 단위는 ${40}쪽 이하. 큰 섹션은 h3 범위(h3_range)로 나눔. aid = a01, a02 …
   실습소스·녹취록도 단위별로 관련 경로를 찾음. 대응시킬 수 없는 내용 섹션은 unmapped에(임의로 짝짓지 말 것). quiz·traps·sheet 같은 모음 섹션은 unmapped에 넣지 않음(퀴즈 검증자가 장별로 봄).
${SCOPE ? `4. 검증 범위를 섹션 ${SCOPE.join(', ')} 로 제한: 이 섹션과 겹치는 단위만 units에 넣음.` : ''}
5. quiz_layout: 예상 문제가 어디 있는지(별도 #quiz 섹션의 장별 h3인지, 각 섹션 끝 "확인 문제" h3인지) 한 줄로.
6. \`git ls-files --error-unmatch ${A.target_html}\` 가 성공하면 \`git show HEAD:${A.target_html} > ${AW}/head.html\` (이미 있으면 두기).
8. 퀴즈 묶음: \`python3 -I tools/quiz_items.py ${A.target_html} --compact\` 의 세 번째 값(group: 퀴즈 바로 앞 h3 또는 섹션 id)마다 그 퀴즈가 다루는 검증 단위 aid 목록을 quiz_groups=[{group, aids}]로(장 번호·제목으로 대응). 대응할 수 없으면 aids=[].
7. 결과를 ${AW}/units.json 에 저장.`, { label: 'audit:map', phase: 'Map', model: 'haiku', schema: MAP }, 'map')
if (!map || !map.ok) return { status: 'stopped', stage: 'map', reason: map ? map.error : 'null', metrics: M }
const COLLECTION = ['quiz', 'traps', 'sheet']
map.unmapped = map.unmapped.filter(s => !COLLECTION.includes(s))
if (map.unmapped.length) log(`원자료와 대응 못 한 섹션(내용 검증 불가로 보고): ${map.unmapped.join(', ')}`)
log(`검증 단위 ${map.units.length}개: ${map.units.map(u => `${u.aid}[${u.sections.join('+')}${u.h3_range ? ' ' + u.h3_range : ''}] ${u.page_count}쪽`).join(', ')}`)
const groupAids = {}; for (const g of map.quiz_groups || []) groupAids[g.group] = g.aids || []

// ---------------- prompts ----------------
const RO = `읽기 전용: 대상 페이지와 섹션 파일을 절대 고치지 말 것. 당신의 보고 파일 하나만 씀. 큰 페이지 파일을 Read로 통째로 읽지 말고, 스냅숏 섹션 파일(크면 offset/limit로 나눠서)이나 \`python3 -I tools/view.py\` 로 읽음.`
const evidenceRule = `원자료 PDF는 맡은 모든 쪽을 Read 도구로 이미지까지 봄(pdftotext는 보조로만). 코드·표·그림이 이미지로 된 쪽을 텍스트 추출만으로 대조하면 안 됨 — 이미지를 못 본 쪽은 unverified에 쪽 번호와 이유를 적음. finding마다 evidence에 근거(원자료 경로+쪽, 파일:줄, 도구 출력 줄)를 적음. 근거 없이 추측으로 올리지 말 것. 확인하지 못한 것은 findings가 아니라 unverified에. severity: 사실·정답·동작 오류 = error, 형식·말투·사소한 것 = warn. id는 "<dim>-<범위>-<번호>" 꼴로 겹치지 않게.`
const escRule = (what) => `판단이 어려운 항목(${what})은 추측으로 finding/ok 처리하지 말고 escalate에 {item, section, reason}으로 올림 → 상위 모델(Opus)이 독립 검증함.`
const prevNote = (r, ctx) => r === 1 ? '' : `\n재검증 라운드 ${r}: 직전 수정 기록 ${WD}/fix/round${r - 1}.json 을 읽고, 이 범위에서 고쳤다는 항목이 실제로 고쳐졌는지 확인해 confirmed_fixes에 id를 넣음(안 고쳐졌으면 다시 finding). 수정으로 새로 생긴 문제도 찾음. 이전에 근거 부족으로 기각된 항목: ${ctx.rejected || '없음'} — 새 근거가 없으면 다시 올리지 말 것.`
const srcOf = (u, view) => u ? `원자료: ${u.pdf} 의 ${u.pages}쪽 (${u.page_count}쪽) / 실습자료: ${u.practice.join(', ') || '없음'} / 녹취록: ${u.transcripts.join(', ') || '없음'}\n대상 섹션: ${u.sections.join(', ')}${u.h3_range ? ` (h3 범위 ${u.h3_range})` : ''} — 스냅숏 ${view}/<id>.html` : ''
const auditPrompt = (j, r, view, ctx) => {
  const { dim, u, model, qids, items, focus } = j
  const out = `${AW}/round${r}/${j.key}.json`
  const body = {
    content: () => `임무: 내용 정확성·누락 검증 (독립 검증자).
${srcOf(u, view)}
- PDF 해당 쪽을 Read 도구(pages 지정, 20쪽씩)로 이미지까지 보며 한 쪽씩 노트와 대조. pages_checked = 실제 대조한 쪽 수.
- 확인: 강의 내용 누락 / 개념 설명 오류 / 숫자·공식·식별자 / 코드·API 사용(실습 파일을 직접 열어 대조) / 그림·도식 누락 / 강의자료 표기법과 다름 / 실습자료와 설명 불일치.
- 그림의 의미적 정확성(특히 Haiku가 재구성한 그림): 섹션의 figure마다 원자료 그림과 의미·구성 요소·연결 관계·화살표 방향·수치·축/범례·SVG 글자가 같은지 확인. figure에 data-fig="<id>"가 있으면 ${WD}/units/*/figures/manifest.json 의 그 id 항목(pdf·page·locator·must_text)으로 원자료 쪽을 찾음. 그림 문제 finding에는 figure_id를 적고, 배치·잘림·색 같은 시각 문제뿐이면 figure_layout_only=true.
- 페이지 전체에서 원래 내용이 비의도적으로 사라졌는지: ${AW}/head.html 이 있으면 같은 섹션을 비교해 사라진 설명·그림·코드가 의도된 것인지 봄.`,
    quiz: () => `임무: 예상 문제와 정답 검증 (독립 검증자, ${model === 'opus' ? '고난도 문제 담당' : '단순 문제 담당'}).
${srcOf(u, view)}
- 퀴즈 위치: ${map.quiz_layout}. 전체 목록(질문·정답·특징): ${AW}/round${r}/quiz_items.json — 그중 당신이 맡은 문제만 봄(검증 ID): ${qids.join(', ')}
  ${items.map(i => `${i[0]}(${i[2]})`).slice(0, 60).join(' / ')}
- 맡은 문제마다 quiz_checked에 {qid, verdict: ok|finding|unverified, how(확인 방법: 원자료 쪽·실습 파일·실행·계산)}를 하나씩, 빠짐없이 넣음. finding에는 qid를 적음.
- 문제마다: 정답이 원자료로 맞는지(PDF 쪽·실습 파일로 확인), 보기 중 정답이 정확히 하나인지(복수 정답 가능성), 질문이 모호하지 않은지, 원자료 범위 밖 내용인지, voice sheet의 블록별 문체와 Rule D 8~9번을 따르는지.
${model === 'opus' ? '- 계산·통계·회계 분개·재무제표 숫자는 python으로 직접 다시 계산하고, 코드 출력 문제는 코드를 실행(가능하면 kotlinc/python 등)하거나 한 줄씩 따라가 결과를 확인. 논증 문제는 형식(전제·결론·타당성)을 직접 판정. 확인 방법을 how에 적음.' : `- 단순 암기·용어 정의·원자료에 답이 그대로 있는 문제·정답 표기 형식·단순 객관식/빈칸만 맡았음. ${escRule('계산·코드 실행 결과·논증·복수 정답 가능성·모호한 질문·개념 비교가 필요한 문제, 원자료로 답을 확정할 수 없는 문제 — item에 qid')}`}
- 본문의 헷갈리는 것 모음(traps)에서 이 범위 장 행도 원자료로 확인(단순 문제 담당만).`,
    style: () => `임무: 문체 규칙 검증 (독립 검증자). 범위: ${focus ? focus.join(', ') + ' (상위 모델 승격 — 아래 사유의 문제만 독립 판정)' : SCOPE ? SCOPE.join(', ') + ' (앞뒤 섹션도 비교용으로 읽음)' : '페이지 전체'}
${focus ? `승격 사유: ${JSON.stringify(j.reasons)}` : ''}
- docs/voice_sheet.md 전체, docs/MANUAL.md 3-3을 먼저 읽음.
- \`python3 -I tools/tonelint.py ${A.target_html}\` 실행(출력 전체를 checks_run에). 후보를 문맥으로 판단하고 도구가 잡지 못한 문장도 직접 읽어 실제 위반만 finding.
- 섹션 순서대로 \`python3 -I tools/view.py ${view}/<id>.html\` 로 처음부터 끝까지 읽고, skeleton.html의 안내 문장도 확인. \`python3 -I tools/guard.py ${view} <id>\` 의 PROFILE로 장별 시작 요소·문단 길이·상자 수 비교.
- 확인: 설명형 한다체(블록별 어미), Rule D(상자 라벨, 화살표·기호, 영어 첫 표기, 예, 객관식 정답 형식), h3 제목 형식, 라벨·제목 명사형, 여는 문단, 그림·코드 안내 문장, 그림 캡션 형식, .exam/.trap 위치·개수, .sum 길이·모양, 퀴즈 질문·정답 서술 형식, 장별 구조(PROFILE) 차이.
${model === 'haiku' ? `- 규칙으로 판정할 수 있는 것만 finding. ${escRule('문맥에 따라 어미가 맞는지 애매함, 직접 인용·라벨 예외 여부, 장끼리 설명 깊이가 달라 다른 사람이 쓴 것처럼 읽히는지 같은 정성 판단')}` : '- 정성 판단(한 사람이 쓴 것처럼 읽히는지, 장별 설명 깊이)도 근거 문장을 들어 판정.'}`,
    html: () => `임무: HTML 구조·브라우저 렌더링 검증 (독립 검증자${focus ? ', 상위 모델 승격 — 사유의 항목만 판정: ' + JSON.stringify(j.reasons) : ''}). 도구를 실제로 실행하고 종료 코드와 출력 내용을 모두 확인해 checks_run에 기록.
- \`python3 -I tools/lint_page.py ${A.target_html}\`
- \`python3 -I tools/check_figures.py check --page ${A.target_html}\` (미해결 그림 placeholder, 그림 ID 중복, 깨진 SVG 참조)
- \`node tools/render_check.js $PWD/${A.target_html} ${AW}/round${r}/shots\` (폴더 먼저 만듦) → 콘솔 오류 0, 390px scrollWidth 390
- \`node tools/ui_check.js $PWD/${A.target_html} ${AW}/round${r}/ui --figs\` → 빈칸 모드, 정답 펼치기, 목차·앵커, SVG 크기, 390px 넘침 요소, 다크 모드
- ${WD}/polish/skeleton.html 이 있으면 그 폴더의 모든 섹션에 \`python3 -I tools/guard.py ${WD}/polish <id>\` (통합 단계가 코드·그림·공식·.k·퀴즈를 지켰는지)
- factdiff: ${AW}/head.html 이 있으면 \`python3 -I tools/factdiff.py ${AW}/head.html ${A.target_html}\`, ${WD}/polish/before.html 이 있으면 그것과도. 사라진 토큰마다 의도된 것인지(문장부호만 바뀜, 수정 기록 ${WD}/fix/ 에 있음) 아니면 손실인지 판단.
- 자동 도구가 못 보는 것 직접 확인: ${AW}/round${r}/ui/figs/*.png 를 PIL로 3열 모음(여러 장이면 나눠서) 만들어 Read로 봄 → 다크 모드에서 안 보이는 글자·선, SVG 글자 잘림·겹침, 폰 목업 깨짐. ${AW}/round${r}/shots/md_*.png(모바일 다크) 몇 장도 봄. index.html에 이 페이지 카드(a.subj href)가 있는지.
- 그림 하나의 배치·잘림·색 문제는 figure_id(있으면 data-fig 값, 없으면 "섹션#n번째 figure")와 figure_layout_only=true를 적음.
${model === 'haiku' ? `- ${escRule('복잡한 시각적 오류의 원인, factdiff에서 사라진 토큰이 의도된 것인지 내용 손실인지 판단이 어려운 경우')}` : ''}`,
  }[dim]()
  return `${COMMON}\n\n${body}\n${prevNote(r, ctx)}${ctx.scopeNote ? `\n이번 라운드 범위 제한: ${ctx.scopeNote}` : ''}\n\n${RO}\n${evidenceRule}\n결과를 ${out} 에 JSON으로 저장(반환값과 같은 내용).`
}

// ---------------- quiz classification (rule tier + Haiku classifier; 애매하면 Opus) ----------------
const qClass = {}   // qid → { tier, why } (라운드를 넘어 유지: 같은 qid = 같은 내용)
const classify = async (r, items) => {
  const todo = items.filter(i => !qClass[i[0]])
  for (const i of todo) if (i[3] === 'opus') qClass[i[0]] = { tier: 'opus', why: `규칙: ${i[4].join(',')}` }
  const ask = todo.filter(i => i[3] !== 'opus')
  if (!ask.length) return
  phase('Classify')
  const res = await parallel(chunk(ask, 40).map((part, k) => () => run(`${COMMON}

임무: 예상 문제 검증 배정을 위한 분류(문제를 풀지 말 것). 전체 목록: ${AW}/round${r}/quiz_items.json (qid, question, answer, features)
맡은 문제 qid: ${part.map(i => i[0]).join(', ')}
문제마다 실제 문제의 유형과 풀 때 필요한 추론으로만 판정(원래 정답이 맞아 보이는지, 자신이 풀 수 있을 것 같은지는 기준이 아님):
- tier "haiku": 단순 암기, 용어 정의, 원자료에 답이 그대로 있는 사실, 정답 표기 형식만 보면 되는 문제, 단순 객관식(맞는 것 하나), 단순 빈칸(코드 빈칸이라도 원자료 코드에 그대로 있는 식별자)
- tier "opus": 수학·통계 계산, 회계 분개·재무제표 계산, 논증의 타당성, 프로그래밍 실행 결과 추론, 복합 개념 비교, 복수 정답 가능성, 모호한 질문, 고난도 응용, 그림·표를 해석해야 하는 문제
- tier "unsure": 둘 중 어느 쪽인지 확신할 수 없음(→ opus로 배정됨)
category에 유형 이름(예: 용어 정의, 단순 빈칸, 코드 출력, 계산, 논증, 개념 비교 …), reason에 한 줄 근거. 맡은 문제를 빠짐없이 반환.`, { label: `quiz:classify#${r}:${k + 1}`, phase: 'Classify', model: 'haiku', schema: QCLASS }, 'quiz-classify')))
  const got = {}; for (const x of res.filter(Boolean)) for (const it of x.items) got[it.qid] = it
  for (const i of ask) {
    const c = got[i[0]]
    // 최종 등급: rule haiku/unsure + 분류 haiku → haiku. 그 외(분류 opus·unsure·누락, rule unsure인데 분류 누락)는 opus
    if (c && c.tier === 'haiku') qClass[i[0]] = { tier: 'haiku', why: `규칙 ${i[3]} + 분류 ${c.category}` }
    else qClass[i[0]] = { tier: 'opus', why: c ? `분류 ${c.tier}: ${c.category}` : '분류 결과 없음 → 상위 모델' }
  }
}

// ---------------- rounds ----------------
const rounds = []; let fixes = []; let rejectedAll = []; let finalPending = []; const gaps = []
let scope = { content: map.units, quiz: map.units, style: true, html: true }, scopeNote = null
for (let r = 1; ; r++) {
  phase('Audit')
  const snap = await run(`${COMMON}\n\n1. \`mkdir -p ${AW}/round${r}\`. ${AW}/round${r}/page.html 이 있고 \`cmp -s ${A.target_html} ${AW}/round${r}/page.html\` 이 성공하면 스냅숏 재사용(재개). 아니면 \`rm -rf $PWD/${AW}/round${r}/view\` 후 \`cp ${A.target_html} ${AW}/round${r}/page.html\` 와 \`python3 -I tools/split_sections.py ${A.target_html} ${AW}/round${r}/view\` 실행(검증자들이 읽을 스냅숏). sections = 섹션 id 목록.
2. \`python3 -I tools/quiz_items.py ${AW}/round${r}/view --compact --out ${AW}/round${r}/quiz_items.json\` 의 표준 출력(JSON 한 줄)을 그대로 quiz_compact에(가공 금지).`, { label: `audit:snapshot#${r}`, phase: 'Audit', model: 'haiku', schema: SNAP }, 'snapshot')
  if (!snap || !snap.ok) return { status: 'stopped', stage: `snapshot#${r}`, rounds, metrics: M }
  const view = `${AW}/round${r}/view`
  const qitems = parse(snap.quiz_compact) || []
  if (DIMS.includes('quiz') && !qitems.length) gaps.push(`라운드 ${r}: 퀴즈 목록을 읽지 못함(quiz_items.py) — 퀴즈 검증 안 됨`)
  if (DIMS.includes('quiz') && qitems.length) await classify(r, qitems)
  const ctx = { rejected: rejectedAll.length ? JSON.stringify(rejectedAll) : null, scopeNote }
  // ---- 검증자 배정 ----
  const jobs = []
  if (DIMS.includes('content')) for (const u of scope.content) jobs.push({ dim: 'content', u, model: 'sonnet', key: `content-${u.aid}` })
  if (DIMS.includes('quiz') && qitems.length) {
    const quizUnits = new Set(scope.quiz.map(u => u.aid))
    const orphan = []
    const uniq = (xs) => [...new Set(xs)]
    for (const gname of uniq(qitems.map(i => i[2]))) {
      const its = qitems.filter(i => i[2] === gname)
      let us = map.units.filter(u => (groupAids[gname] || []).includes(u.aid))
      if (!us.length) us = map.units.filter(u => its.some(i => u.sections.includes(i[1])))   // 섹션 안 퀴즈
      if (!us.length) { orphan.push(...its); continue }
      if (!us.some(u => quizUnits.has(u.aid))) continue
      // 한 장이 여러 검증 단위로 나뉘면 그 단위들의 원자료를 모두 줌
      const uu = us.length === 1 ? us[0] : { aid: us.map(u => u.aid).join('+'), sections: uniq(us.flatMap(u => u.sections)),
        pdf: us.map(u => `${u.pdf} ${u.pages}쪽`).join(' + '), pages: '(앞에 적은 각 PDF 쪽)', page_count: us.reduce((a, u) => a + u.page_count, 0),
        practice: uniq(us.flatMap(u => u.practice)), transcripts: uniq(us.flatMap(u => u.transcripts)) }
      for (const tier of ['haiku', 'opus']) {
        const part = its.filter(i => (qClass[i[0]] || { tier: 'opus' }).tier === tier)
        chunk(part, tier === 'haiku' ? 25 : 12).forEach((c, k) => jobs.push({ dim: 'quiz', u: uu, model: tier, qids: c.map(i => i[0]), items: c, key: `quiz-${uu.aid}-${tier}${k + 1}` }))
      }
    }
    // 장과 대응 못 한 퀴즈 묶음: 범위 제한이 없을 때 Opus가 전체 원자료에서 근거를 찾아 검증(누락 방지)
    if (orphan.length && (SCOPE || r > 1)) gaps.push(`라운드 ${r}: 원자료 단위와 대응 못 한 퀴즈 ${orphan.length}개(${uniq(orphan.map(i => i[2])).join(', ')})는 이 범위 검증에서 제외됨`)
    if (orphan.length && !SCOPE && r === 1) {
      gaps.push(`원자료 단위와 대응 못 한 퀴즈 묶음 ${uniq(orphan.map(i => i[2])).join(', ')} — Opus가 전체 원자료에서 근거를 찾아 검증`)
      chunk(orphan, 12).forEach((c, k) => jobs.push({ dim: 'quiz', u: { aid: 'orphan', sections: [], pdf: DATA + ' 아래 강의자료 전체', pages: '해당 장', page_count: 0, practice: [], transcripts: [] }, model: 'opus', qids: c.map(i => i[0]), items: c, key: `quiz-orphan-opus${k + 1}` }))
    }
    M.quiz[`round${r}`] = { items: qitems.length, haiku: jobs.filter(j => j.dim === 'quiz' && j.model === 'haiku').reduce((a, j) => a + j.qids.length, 0), opus: jobs.filter(j => j.dim === 'quiz' && j.model === 'opus').reduce((a, j) => a + j.qids.length, 0) }
  }
  if (DIMS.includes('style') && scope.style) jobs.push({ dim: 'style', u: null, model: STYLE_MODEL, key: 'style' })
  if (DIMS.includes('html') && scope.html) jobs.push({ dim: 'html', u: null, model: HTML_MODEL, key: 'html' })
  log(`라운드 ${r}: 검증자 ${jobs.length}명 (${jobs.map(j => `${j.key}:${j.model}`).join(', ')})`)
  const runJob = (j, retry) => run(auditPrompt(j, r, view, ctx) + (retry ? '\n(재시도: 이전 시도가 결과 없이 끝남)' : ''),
    { label: `${j.key}#${r}${retry ? 'r' : ''}`, phase: j.phase || 'Audit', model: j.model, schema: AUDIT }, `audit-${j.dim}`)
  // 검증자마다 끝나는 대로 승격 처리(pipeline): 결과 없음 → 같은 모델 재시도 / 퀴즈 누락·escalate → Opus 독립 검증
  const res = await pipeline(jobs,
    async (j) => (await runJob(j, false)) || (await runJob(j, true)),
    async (x, j) => {
      const extra = []
      if (!x) { gaps.push(`라운드 ${r} ${j.key} 검증자가 두 번 다 결과 없음 — 검증되지 않음`); }
      if (j.dim === 'quiz') {
        const checked = new Set(((x && x.quiz_checked) || []).map(c => c.qid))
        const esc = new Set(((x && x.escalate) || []).map(e => e.item).filter(q => j.qids.includes(q)))
        const miss = j.qids.filter(q => !checked.has(q) || esc.has(q))
        if (miss.length && j.model === 'haiku') extra.push({ ...j, model: 'opus', qids: miss, items: j.items.filter(i => miss.includes(i[0])), key: `${j.key}-esc`, phase: 'Escalate' })
        else if (miss.length) { const jj = { ...j, qids: miss, items: j.items.filter(i => miss.includes(i[0])), key: `${j.key}-miss`, phase: 'Escalate' }; extra.push(jj) }
      } else if (x && (x.escalate || []).length && j.model !== 'opus' && (j.dim === 'style' || j.dim === 'html')) {
        extra.push({ ...j, model: 'opus', focus: [...new Set(x.escalate.map(e => e.section || e.item))], reasons: x.escalate, key: `${j.key}-esc`, phase: 'Escalate' })
      }
      const more = []
      for (const e of extra) {
        M.escalations += 1
        log(`승격: ${j.key} → ${e.key} (${e.model}${e.qids ? `, 퀴즈 ${e.qids.length}개` : ''})`)
        const y = await runJob(e, false)
        if (!y) { gaps.push(`라운드 ${r} ${e.key} 상위 검증 결과 없음 — 검증되지 않음`); continue }
        if (e.dim === 'quiz') {
          const done = new Set((y.quiz_checked || []).map(c => c.qid))
          const left = e.qids.filter(q => !done.has(q))
          if (left.length) gaps.push(`라운드 ${r} 퀴즈 ${left.join(', ')} 검증 결과 없음 — 검증되지 않음`)
        }
        more.push(y)
      }
      return [x, ...more].filter(Boolean)
    })
  const ok = res.filter(Boolean).flat()
  // 퀴즈 전체 커버리지: 모든 qid가 정확히 한 번 이상 검증되었는지
  if (DIMS.includes('quiz') && qitems.length) {
    const want = new Set(jobs.filter(j => j.dim === 'quiz').flatMap(j => j.qids))
    const seen = new Set(ok.filter(x => x.dim === 'quiz').flatMap(x => (x.quiz_checked || []).map(c => c.qid)))
    const lost = [...want].filter(q => !seen.has(q))
    if (lost.length) gaps.push(`라운드 ${r} 검증 결과가 없는 퀴즈 ${lost.length}개: ${lost.slice(0, 20).join(', ')}`)
    M.quiz[`round${r}`] = { ...(M.quiz[`round${r}`] || {}), checked: seen.size, missing: lost.length }
  }
  const findings = ok.flatMap(x => x.findings)
  const unverified = ok.flatMap(x => x.unverified.map(v => ({ ...v, dim: x.dim, scope: x.scope })))
  rounds.push({ round: r, auditors: jobs.length, returned: ok.length, errors: findings.filter(f => f.severity === 'error').length,
    warns: findings.filter(f => f.severity === 'warn').length, unverified, confirmed_fixes: [...new Set(ok.flatMap(x => x.confirmed_fixes || []))],
    models: jobs.reduce((a, j) => { a[j.model] = (a[j.model] || 0) + 1; return a }, {}),
    checks: ok.filter(x => x.dim === 'html').flatMap(x => x.checks_run) })
  log(`라운드 ${r}: error ${rounds[r - 1].errors}, warn ${rounds[r - 1].warns}, 확인 못 함 ${unverified.length}`)
  if (!FIX || !findings.length) { finalPending = findings; break }
  if (fixes.length >= MAXR) { finalPending = findings; log(`수정 ${MAXR}회 도달 — 남은 문제는 보고서에 남김`); break }

  phase('Fix')
  // 1) 그림 레이아웃만의 문제(의미 변경 없음)는 Haiku 그림 수정자가 먼저, 2) 단일 Opus 수정자가 나머지 판정·수정 + Haiku 수정 검토 후 병합. 순차 실행이라 같은 파일 동시 편집 없음.
  const figLayout = findings.filter(f => f.figure_layout_only && f.figure_id && !/semantic|의미|수치|데이터/.test(f.problem))
  let figfix = null
  if (figLayout.length) {
    figfix = await run(`${COMMON}

당신은 그림 레이아웃 수정자(Haiku)임. 아래 finding은 그림의 배치·잘림·겹침·넘침·색(CSS 변수) 같은 시각 문제로 분류된 것. 의미(글자 내용·수치·연결 관계·화살표 방향)는 절대 바꾸지 말 것 — 의미를 바꿔야 고칠 수 있으면 손대지 말고 unresolved에 적음(Opus 수정자가 처리).
finding: ${JSON.stringify(figLayout)}
절차: \`mkdir -p ${WD}/fix\` → \`cp ${A.target_html} ${WD}/fix/round${r}.before.html\` → \`python3 -I tools/split_sections.py ${A.target_html} ${WD}/fix/round${r}\` → 해당 섹션 파일에서 그 figure(data-fig 또는 n번째 figure)만 Edit으로 고침. 대상 페이지에는 아직 join하지 말 것(Opus 수정자가 검토 후 병합).
고친 섹션마다 \`python3 -I tools/guard.py ${WD}/fix/round${r} <id>\` (그림 본문 변경은 이 finding 때문이므로 허용, 다른 차이는 되돌림) → 확인용으로 \`python3 -I tools/join_sections.py ${WD}/fix/round${r} _preview_${SLUG}_figfix.html\` (저장소 루트, assets 경로 때문) → \`node tools/ui_check.js $PWD/_preview_${SLUG}_figfix.html ${WD}/fix/round${r}-figui --figs\` → 고친 그림의 스크린숏(figs/*.png)을 Read로 봄.
결과(fixed/rejected/unresolved/changed_sections)를 ${WD}/fix/round${r}.figfix.json 에 저장.`, { label: `figfixer#${r}`, phase: 'Fix', model: 'haiku', schema: FIXR }, 'fig-fixer')
    log(`그림 레이아웃 수정(Haiku): 고침 ${figfix ? figfix.fixed.length : 0}, 미해결 ${figfix ? figfix.unresolved.length : '?'}`)
    if (!figfix) figfix = { fixed: [], rejected: [], unresolved: figLayout.map(f => ({ id: f.id, reason: 'Haiku 그림 수정자가 결과 없이 끝남 — 일부만 고쳤을 수 있음' })), changed_sections: [], partial: true }
  }
  const fx = await run(`${COMMON}

당신은 이번 라운드의 최종 수정자임(하위 에이전트 금지). 검증 결과를 종합해 실제로 확인된 문제만 고침.
검증 보고 파일: ${AW}/round${r}/*.json
검증 결과(요약): ${JSON.stringify(findings)}
${figfix ? `그림 레이아웃 수정자(Haiku)가 먼저 ${WD}/fix/round${r}/ 의 섹션 파일을 고쳤음(아직 병합 전${figfix.partial ? ', 결과 없이 끝나 일부만 고쳤거나 split도 안 했을 수 있음 — 폴더가 없으거나 skeleton.html이 없으면 아래 3의 split부터 하고, 있으면 orig/와 비교해 모든 변경을 검토' : ''}): ${JSON.stringify(figfix)} — 그 변경을 검토(의미가 바뀌었거나 잘못 고쳤으면 ${WD}/fix/round${r}/orig/ 와 비교해 되돌리거나 다시 고침)하고, 이 폴더를 그대로 이어서 씀(다시 split하지 말 것). 그 finding도 fixed/rejected/unresolved 중 하나로 최종 판정해 포함.` : ''}

절차
1. 같은 문제를 가리키는 finding은 묶음. 서로 충돌하는 finding은 원자료(PDF 쪽을 Read로 직접 봄, 실습 파일)를 기준으로 판단. 문체 finding은 docs/voice_sheet.md 기준. 퀴즈 계산·코드 출력은 직접 계산·실행해 판정.
2. 근거를 직접 확인한 것만 고침. 근거가 틀렸거나 부족하면 rejected(이유), 원자료로도 판단이 안 되거나 고치면 다른 규칙이 깨지면 unresolved(이유).
3. 고치는 법(docs/MANUAL.md 3-3): ${figfix ? `(이미 준비된 ${WD}/fix/round${r} 사용)` : `\`mkdir -p ${WD}/fix\` → \`cp ${A.target_html} ${WD}/fix/round${r}.before.html\` → \`python3 -I tools/split_sections.py ${A.target_html} ${WD}/fix/round${r}\``} → \`python3 -I tools/view.py\` 로 읽고 Edit으로 작게 고침. 섹션 밖 안내 문장은 skeleton.html에서 수정하고 guard 대상에도 넣음(Write로 덮어쓰기 금지, 큰 파일 통째로 읽기 금지). 그림을 고칠 때는 docs/MANUAL.md 2장 그림 규칙(CSS 변수 색, id 접두, 390px)을 지킴.
4. 고친 섹션마다 \`python3 -I tools/guard.py ${WD}/fix/round${r} <id>\`. 태그 짝 오류는 0이어야 함. 코드·그림·공식·.k·퀴즈 개수 차이는 finding 때문에 일부러 바꾼 것만 허용하고 checks.guard에 "섹션: 차이 → finding id"로 적음. 의도하지 않은 차이는 되돌림.
5. \`python3 -I tools/join_sections.py ${WD}/fix/round${r} ${A.target_html}\` → \`python3 -I tools/lint_page.py ${A.target_html}\` → \`python3 -I tools/check_figures.py check --page ${A.target_html}\` → \`python3 -I tools/factdiff.py ${WD}/fix/round${r}.before.html ${A.target_html}\` (사라진 토큰이 모두 의도된 것인지 확인) → html·그림 finding을 고쳤으면 \`node tools/ui_check.js $PWD/${A.target_html} ${WD}/fix/round${r}-ui\`.
6. 결과를 ${WD}/fix/round${r}.json 에 저장(반환값과 같은 내용). changed_sections = 실제로 바뀐 섹션 id(그림 수정자가 바꾼 것 포함).`, { label: `fixer#${r}`, phase: 'Fix', model: 'opus', schema: FIXR }, 'fixer')
  if (!fx) { finalPending = findings; gaps.push(`라운드 ${r} 수정자가 결과 없이 끝남 — 이 라운드 문제는 미해결`); break }
  fixes.push({ round: r, figfix, ...fx })
  rejectedAll = rejectedAll.concat(fx.rejected)
  log(`수정 ${r}회: 고침 ${fx.fixed.length}, 기각 ${fx.rejected.length}, 미해결 ${fx.unresolved.length}, 바뀐 섹션 ${fx.changed_sections.join(', ') || '없음'}`)
  if (!fx.changed_sections.length) { finalPending = findings.filter(f => !fx.rejected.some(x => x.id === f.id)); break }
  // re-verify only what the fixes touched (html·style always)
  const changed = new Set(fx.changed_sections)
  const fixedF = findings.filter(f => fx.fixed.some(x => x.id === f.id))
  const touches = (u, f) => u.sections.includes(f.section) || f.id.includes(u.aid)
  scope = {
    content: map.units.filter(u => u.sections.some(sec => changed.has(sec)) || fixedF.some(f => f.dim === 'content' && touches(u, f))),
    quiz: map.units.filter(u => fixedF.some(f => f.dim === 'quiz' && touches(u, f)) || (u.sections.some(sec => changed.has(sec)) && fixedF.some(f => f.dim === 'quiz')) || (changed.has('quiz') && fixedF.some(f => f.dim === 'quiz' && f.qid && qitems.some(i => i[0] === f.qid && (groupAids[i[2]] || []).includes(u.aid))))),
    style: true, html: true }
  scopeNote = `바뀐 섹션 ${[...changed].join(', ')} 와 그 수정 항목 중심으로 재검증`
}

// ---------------- Report (Haiku) ----------------
phase('Report')
const lastFix = fixes.length ? fixes[fixes.length - 1] : null
const unresolved = [...(lastFix ? lastFix.unresolved : []), ...finalPending.map(f => ({ id: f.id, reason: `${f.severity}: ${f.problem}` }))]
const lastRound = rounds[rounds.length - 1]
const summary = { target: A.target_html, fix_mode: FIX, rounds, fixes, unresolved, unverified: lastRound ? lastRound.unverified : [], coverage_gaps: gaps, unmapped_sections: map.unmapped,
  quiz_tiers: Object.fromEntries(Object.entries(qClass).map(([k, v]) => [k, v.tier])), metrics: M }
// 하위 에이전트는 보고서 .md 파일을 직접 쓸 수 없음(하네스 정책) → 마크다운을 반환하고, 호출한 메인 세션이 report_path에 저장
const REP = { type: 'object', properties: { markdown: { type: 'string' } }, required: ['markdown'] }
const rep = await run(`${COMMON}\n\n아래 JSON으로 한국어 마크다운 검증 보고서를 만들어 markdown 필드로 반환(파일은 쓰지 말 것). 내용: 라운드별 검증자 수·모델·결과, 퀴즈 등급 배정(Haiku/Opus 수)과 승격, 수정 내역(그림 레이아웃 수정 포함), 기각 이유, 남은 문제, 확인 못 한 항목, 실행한 도구와 결과 줄, 모델별 호출 수(토큰·비용은 워크플로우 안에서 측정 불가라고 명시). 숨기거나 줄이지 말고 남은 문제와 확인 못 한 항목을 맨 위에 둠.\n\n${JSON.stringify(summary)}`, { label: 'audit:report', phase: 'Report', model: 'haiku', schema: REP }, 'report')
if (!rep) gaps.push('보고서 작성 에이전트가 결과 없이 끝남 — 이 반환값의 JSON이 유일한 보고')
// issues = 남은 문제·검증 못 한 범위가 있음 / unverified_items = 문제는 없지만 원자료로 확인하지 못한 항목이 있음(성공으로 치지 않고 보고서 맨 위에 둠)
const status = unresolved.length || gaps.length || map.unmapped.length ? 'issues' : (lastRound && lastRound.unverified.length ? 'unverified_items' : 'ok')
return { status, report_path: `${AW}/report.md`, report_markdown: rep ? rep.markdown : null, ...summary }
