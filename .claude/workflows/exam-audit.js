export const meta = {
  name: 'exam-audit',
  description: '(선택) 기존 노트 정밀 검토: 검증 단위마다 Sonnet 1명이 내용·퀴즈·그림을 원자료와 한 번에 대조(읽기 전용). fix:true면 수정안을 파일로 내고 스크립트가 순서대로 적용 → 자동 검사. 보고서는 스크립트가 만듦',
  whenToUse: '사용자가 별도의 정밀 검토를 명시적으로 요청할 때만. exam-build/exam-update는 이 워크플로우를 부르지 않음',
  phases: [
    { title: 'Map', detail: '섹션 ↔ 원자료(PDF 쪽) 대응, 검증 단위(40쪽 이하), 페이지 스냅숏 분리, 단위별 pdf_prep.py', model: 'haiku' },
    { title: 'Audit', detail: '검증 단위마다 1명: 누락·개념·수치·코드·퀴즈 정답·그림 의미(문체·HTML은 자동 검사가 맡음)', model: 'sonnet' },
    { title: 'Check', detail: '(fix) apply_edits.py로 수정안 적용 → guard → join / autocheck.py', model: 'haiku' },
  ],
}

// args: { target_html, subject, data_dir?, workdir?, audit_dir?, sections?:[id], fix?:false }
// 라운드 반복·재감사·상위 모델 승격·퀴즈 분류·보고서 작성 에이전트 없음.
const A = args || {}
if (!A.target_html || !A.subject) throw new Error('exam-audit: args.target_html, args.subject 필요')
const SLUG = A.slug || A.target_html.replace(/^.*\//, '').replace(/_finalexam\.html$|\.html$/, '')
const WD = A.workdir || `.work/${SLUG}`
const AW = A.audit_dir || `${WD}/audit`
const DATA = A.data_dir || `../2026_fall_finalexam_data/${A.subject}`
const FIX = A.fix === true
const SCOPE = A.sections && A.sections.length ? A.sections : null
const COMMON = `작업 위치: 저장소 루트. 파이썬 도구는 \`python3 -I tools/...\`. 저장소 전체를 탐색하지 말 것.
과목: ${A.subject}   대상 페이지: ${A.target_html}   원자료: ${DATA}   검토 폴더: ${AW}`
const M = { calls: { haiku: 0, sonnet: 0 } }
const run = (p, o) => { M.calls[o.model] = (M.calls[o.model] || 0) + 1; return agent(p, o) }

const AUNIT = { type: 'object', properties: {
  aid: { type: 'string' }, sections: { type: 'array', items: { type: 'string' } }, h3_range: { type: 'string' }, quiz_group: { type: 'string' },
  pdf: { type: 'string' }, pages: { type: 'string' }, page_count: { type: 'integer' }, practice: { type: 'array', items: { type: 'string' } } },
  required: ['aid', 'sections', 'pdf', 'pages', 'page_count', 'practice'] }
const MAP = { type: 'object', properties: {
  ok: { type: 'boolean' }, error: { type: 'string' }, units: { type: 'array', items: AUNIT }, unmapped: { type: 'array', items: { type: 'string' } } },
  required: ['ok', 'units', 'unmapped'] }
const FINDING = { type: 'object', properties: {
  section: { type: 'string' }, where: { type: 'string' }, severity: { type: 'string', enum: ['error', 'warn'] },
  problem: { type: 'string' }, evidence: { type: 'string' }, edit_proposed: { type: 'boolean' } },
  required: ['section', 'where', 'severity', 'problem', 'evidence'] }
const AUDIT = { type: 'object', properties: {
  aid: { type: 'string' }, findings: { type: 'array', items: FINDING }, unverified: { type: 'array', items: { type: 'string' } },
  quiz_checked: { type: 'integer' }, edits_files: { type: 'array', items: { type: 'string' } } },
  required: ['aid', 'findings', 'unverified'] }
const CHK = { type: 'object', properties: {
  applied: { type: 'string' }, guard: { type: 'string' }, joined: { type: 'boolean' }, autocheck: { type: 'string' } }, required: ['autocheck'] }

// ---------------- Map (Haiku) ----------------
phase('Map')
const map = await run(`${COMMON}

임무: 검증 단위 만들기와 자료 준비. 파일은 ${AW}/ 안에만 씀.
1. ${AW}/units.json 이 있고 ${AW}/page.html 이 대상 페이지와 같으면(\`cmp -s\`) 그 내용을 그대로 반환(재개) — 3·4단계는 건너뜀.
2. \`mkdir -p ${AW}\` → \`cp ${A.target_html} ${AW}/page.html\` → \`rm -rf $PWD/${AW}/view\` → \`python3 -I tools/split_sections.py ${AW}/page.html ${AW}/view\` (검증자가 읽을 스냅숏).
3. 검증 단위: ${WD}/plan.json 이 있으면 그 units로(aid=uid, sections=[chapter_id]). 없으면 내용 섹션마다 h2·h3 번호와 \`python3 -I tools/pdf_outline.py <pdf>\`로 원자료 PDF·쪽 범위를 찾음. 한 단위 40쪽 이하, 큰 섹션은 h3_range로 나눔. aid = a01, a02 …
   practice = 관련 실습 경로. quiz_group = #quiz 섹션에서 이 단위 장의 h3 제목(없으면 빈 문자열). 대응시킬 수 없는 내용 섹션은 unmapped(quiz·traps 같은 모음 섹션은 넣지 않음).
${SCOPE ? `   범위 제한: 섹션 ${SCOPE.join(', ')} 와 겹치는 단위만.` : ''}
4. 단위마다 \`python3 -I tools/pdf_prep.py ${AW}/src/<aid> "<pdf>" <pages> [--practice <경로>…]\` (쪽별 글 추출, 이미지로 볼 쪽 표시).
5. 결과를 ${AW}/units.json 에 저장.`, { label: 'audit:map', phase: 'Map', model: 'haiku', schema: MAP })
if (!map || !map.ok) return { status: 'stopped', stage: 'map', reason: map ? map.error : '결과 없음', metrics: M }
if (map.unmapped.length) log(`원자료와 대응 못 한 섹션(검토 불가로 보고): ${map.unmapped.join(', ')}`)

// ---------------- Audit (Sonnet, 단위마다 1명, 읽기 전용) ----------------
phase('Audit')
const auditPrompt = (u) => `${COMMON}

임무: 검증 단위 ${u.aid}의 통합 정밀 검토(독립 검증자, 이 단위의 유일한 검토). 원자료: ${u.pdf} ${u.pages}쪽 — 글은 ${AW}/src/${u.aid}/source.md, [시각] 쪽과 그림이 있는 쪽만 Read(pages 지정)로 이미지 확인. 실습: ${u.practice.join(', ') || '없음'}
대상(읽기 전용 스냅숏): ${u.sections.map(s => `${AW}/view/${s}.html`).join(', ')}${u.h3_range ? ` (h3 범위 ${u.h3_range})` : ''}${u.quiz_group ? `, 예상 문제는 ${AW}/view/quiz.html 의 "${u.quiz_group}" 묶음` : ''}, ${AW}/view/traps.html 의 이 장 행. \`python3 -I tools/view.py\` 로 읽음.
확인(실질적인 학습 내용만, 문체·HTML 형식은 자동 검사가 따로 봄): 주요 강의 내용 누락, 잘못된 개념, 수치·공식·식별자·계산, 코드·실습 내용, 예상 문제 정답(정답이 하나인지, 계산·코드 결과는 python 등으로 직접 확인), 그림의 의미(구성·연결·화살표·수치를 원자료 그림과 비교).
finding마다 evidence에 근거(p.N, 파일:줄). 확인하지 못한 것은 unverified. 사소한 표현 차이는 올리지 않음.
${FIX ? `수정안: 파일을 직접 고치지 말고(다른 검증자와 같은 파일을 동시에 고치지 않도록) 대상 파일마다 ${AW}/edits/${u.aid}-<섹션 id>.json 에 {"file": "${AW}/view/<섹션 id>.html", "edits": [{"old": "그 파일에 정확히 한 번 나오는 원문", "new": "고친 문장", "why": "근거"}]} 를 씀. 근거를 확인한 것만, 작게. 수정안을 낸 finding은 edit_proposed=true. 쓴 파일 경로를 edits_files에.` : '파일을 고치지 말 것(보고만).'}
결과를 ${AW}/${u.aid}.json 에 반환값과 같은 내용으로 저장.`
const res = await pipeline(map.units, (u) => run(auditPrompt(u), { label: `audit:${u.aid}`, phase: 'Audit', model: 'sonnet', schema: AUDIT }))
const got = res.filter(Boolean)
const missing = map.units.filter((u, i) => !res[i]).map(u => u.aid)
if (missing.length) log(`결과 없는 단위(검토 안 됨): ${missing.join(', ')}`)

// ---------------- Check (Haiku: 스크립트 실행) ----------------
phase('Check')
const editFiles = got.flatMap(x => x.edits_files || [])
const chk = await run(`${COMMON}

도구만 실행하고 결과를 보고. 직접 내용을 고치지 말 것.
${FIX && editFiles.length ? `1. 수정안 파일마다 그 안의 "file"을 대상으로 \`python3 -I tools/apply_edits.py <file> <수정안 파일>\` (파일 순서: ${editFiles.join(' ')}). EDITS 줄과 SKIP 줄을 applied에.
2. 바뀐 섹션마다 \`python3 -I tools/guard.py ${AW}/view <섹션 id>\` (그림·코드·.k·퀴즈 수 차이가 수정안 때문인지 확인). 결과 첫 줄들을 guard에.
3. \`cmp -s ${A.target_html} ${AW}/page.html\` 이 성공(그 사이 페이지가 안 바뀜)하고 태그 짝 오류가 없을 때만 \`python3 -I tools/join_sections.py ${AW}/view ${A.target_html}\`, joined=true.
4.` : '1.'} \`python3 -I tools/autocheck.py ${A.target_html} --out ${AW}/shots${FIX && editFiles.length ? ` --before ${AW}/page.html` : ''}\` 출력 전체(tone 후보 줄 제외)를 autocheck에.`, { label: 'audit:check', phase: 'Check', model: 'haiku', schema: CHK })

// ---------------- Report (스크립트) ----------------
const F = got.flatMap(x => x.findings.map(f => ({ ...f, aid: x.aid })))
const open_ = F.filter(f => !(FIX && f.edit_proposed))
const unv = got.flatMap(x => x.unverified.map(v => `${x.aid}: ${v}`))
const line = (f) => `- [${f.severity}] ${f.aid} ${f.section} ${f.where}: ${f.problem} (근거: ${f.evidence})`
const md = [`# 정밀 검토 보고: ${A.target_html}`, '',
  `- 검증 단위 ${map.units.length}개, 결과 ${got.length}개, 모드: ${FIX ? '수정' : '보고만'}`,
  `- 모델 호출: ${JSON.stringify(M.calls)}`, `- 자동 검사: ${chk ? (chk.autocheck.split('\n').filter(l => /AUTOCHECK/.test(l))[0] || '?') : '결과 없음'}`,
  ...(FIX && chk && chk.applied ? [`- 수정안 적용: ${chk.applied.split('\n').filter(l => /EDITS|SKIP/.test(l)).join(' / ')}`] : []), '',
  '## 남은 문제', '', ...(open_.length ? open_.map(line) : ['- 없음']), '',
  '## 확인하지 못한 항목', '', ...(unv.length || missing.length || map.unmapped.length ? [...unv.map(x => `- ${x}`), ...missing.map(x => `- ${x}: 검증자 결과 없음`), ...map.unmapped.map(x => `- ${x}: 원자료와 대응 못 함`)] : ['- 없음']), '',
  ...(FIX ? ['## 수정안을 낸 문제', '', ...(F.filter(f => f.edit_proposed).map(line).length ? F.filter(f => f.edit_proposed).map(line) : ['- 없음']), ''] : [])].join('\n')
const status = open_.some(f => f.severity === 'error') || missing.length || map.unmapped.length || !chk || !/AUTOCHECK: OK/.test(chk.autocheck) ? 'issues' : unv.length ? 'unverified_items' : 'ok'
return { status, report_path: `${AW}/report.md`, report_markdown: md, findings: F, unverified: unv, check: chk, metrics: M }
