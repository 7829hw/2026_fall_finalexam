export const meta = {
  name: 'exam-audit',
  description: '시험 노트 전체 검증: 내용·퀴즈(단위별)·문체·HTML/렌더 독립 검증자(Sonnet) 병렬 실행, fix:true면 단일 수정자(Opus)가 확인된 문제만 고치고 영향 범위 재검증(최대 3회)',
  whenToUse: '기존 노트의 전체 검증(기본은 보고만), 또는 exam-build/exam-update의 Phase 5~6',
  phases: [
    { title: 'Map', detail: '섹션 ↔ 원자료(PDF 쪽) 대응, 40쪽 이하 검증 단위, HEAD 사본', model: 'haiku' },
    { title: 'Audit', detail: '라운드마다 스냅숏 후 내용·퀴즈·문체·HTML 검증자 병렬 실행(읽기 전용)', model: 'sonnet' },
    { title: 'Fix', detail: '수정자 하나가 원자료로 판정해 확인된 문제만 수정, guard·factdiff 확인', model: 'opus' },
    { title: 'Report', detail: '최종 보고서(마크다운) 작성 → 반환값 report_markdown, 메인 세션이 report_path에 저장', model: 'haiku' },
  ],
}

// args: { target_html, subject, data_dir?, workdir?, sections?:[id], fix?:false, max_rounds?:3, dims?:[...], midterm_html? }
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
const COMMON = `작업 위치: 저장소 루트(CLAUDE.md가 있는 현재 작업 디렉터리). 파이썬 도구는 \`python3 -I tools/...\`.
과목: ${A.subject}   대상 페이지: ${A.target_html}   원자료: ${DATA}   검증 폴더: ${AW}`
const parse = (s) => { try { return JSON.parse(s) } catch (e) { return null } }

const AUNIT = { type: 'object', properties: {
  aid: { type: 'string' }, sections: { type: 'array', items: { type: 'string' } }, h3_range: { type: 'string' },
  pdf: { type: 'string' }, pages: { type: 'string' }, page_count: { type: 'integer' },
  practice: { type: 'array', items: { type: 'string' } }, transcripts: { type: 'array', items: { type: 'string' } } },
  required: ['aid', 'sections', 'pdf', 'pages', 'page_count', 'practice', 'transcripts'] }
const MAP = { type: 'object', properties: {
  ok: { type: 'boolean' }, error: { type: 'string' }, sections: { type: 'array', items: { type: 'string' } },
  units: { type: 'array', items: AUNIT }, quiz_layout: { type: 'string' }, unmapped: { type: 'array', items: { type: 'string' } } },
  required: ['ok', 'sections', 'units', 'quiz_layout', 'unmapped'] }
const FINDING = { type: 'object', properties: {
  id: { type: 'string' }, dim: { type: 'string' }, severity: { type: 'string', enum: ['error', 'warn'] },
  section: { type: 'string' }, where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, suggestion: { type: 'string' } },
  required: ['id', 'dim', 'severity', 'section', 'where', 'problem', 'evidence'] }
const AUDIT = { type: 'object', properties: {
  dim: { type: 'string' }, scope: { type: 'string' },
  checks_run: { type: 'array', items: { type: 'object', properties: { tool: { type: 'string' }, exit: { type: 'integer' }, result: { type: 'string' } }, required: ['tool', 'result'] } },
  pages_checked: { type: 'integer' }, findings: { type: 'array', items: FINDING },
  unverified: { type: 'array', items: { type: 'object', properties: { item: { type: 'string' }, reason: { type: 'string' } }, required: ['item', 'reason'] } },
  confirmed_fixes: { type: 'array', items: { type: 'string' } } },
  required: ['dim', 'scope', 'checks_run', 'findings', 'unverified'] }
const FIXR = { type: 'object', properties: {
  fixed: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, section: { type: 'string' }, change: { type: 'string' } }, required: ['id', 'section', 'change'] } },
  rejected: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, reason: { type: 'string' } }, required: ['id', 'reason'] } },
  unresolved: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, reason: { type: 'string' } }, required: ['id', 'reason'] } },
  changed_sections: { type: 'array', items: { type: 'string' } },
  checks: { type: 'object', properties: { guard: { type: 'string' }, lint: { type: 'string' }, factdiff: { type: 'string' }, ui: { type: 'string' } } } },
  required: ['fixed', 'rejected', 'unresolved', 'changed_sections'] }
const SNAP = { type: 'object', properties: { ok: { type: 'boolean' }, sections: { type: 'array', items: { type: 'string' } } }, required: ['ok', 'sections'] }

// ---------------- Map (Haiku) ----------------
phase('Map')
const map = await agent(`${COMMON}

임무: 검증 단위 만들기. 파일은 ${AW}/ 안에만 씀.
1. ${AW}/units.json 이 있으면 그 내용을 그대로 반환(재개).
2. 대상 페이지의 <section id> 목록을 grep으로 뽑아 sections에 (quiz, traps, sheet 같은 모음 섹션 포함).
3. ${WD}/plan.json 이 있으면 그 units(uid, chapter_id, pdf, pages, practice, transcripts)로 검증 단위를 만듦(aid=uid, sections=[chapter_id]).
   없으면 내용 섹션마다 h2·h3 번호(예: 09-1, 15.2)와 \`python3 -I tools/pdf_outline.py <pdf>\` 로 원자료 PDF와 쪽 범위를 찾아 대응시킴. 한 단위는 ${40}쪽 이하. 큰 섹션은 h3 범위(h3_range)로 나눔. aid = a01, a02 …
   실습소스·녹취록도 단위별로 관련 경로를 찾음. 대응시킬 수 없는 내용 섹션은 unmapped에(임의로 짝짓지 말 것). quiz·traps·sheet 같은 모음 섹션은 unmapped에 넣지 않음(퀴즈 검증자가 장별로 봄).
${SCOPE ? `4. 검증 범위를 섹션 ${SCOPE.join(', ')} 로 제한: 이 섹션과 겹치는 단위만 units에 넣음.` : ''}
5. quiz_layout: 예상 문제가 어디 있는지(별도 #quiz 섹션의 장별 h3인지, 각 섹션 끝 "확인 문제" h3인지) 한 줄로.
6. \`git ls-files --error-unmatch ${A.target_html}\` 가 성공하면 \`git show HEAD:${A.target_html} > ${AW}/head.html\` (이미 있으면 두기).
7. 결과를 ${AW}/units.json 에 저장.`, { label: 'audit:map', phase: 'Map', model: 'haiku', schema: MAP })
if (!map || !map.ok) return { status: 'stopped', stage: 'map', reason: map ? map.error : 'null' }
const COLLECTION = ['quiz', 'traps', 'sheet']
map.unmapped = map.unmapped.filter(s => !COLLECTION.includes(s))
if (map.unmapped.length) log(`원자료와 대응 못 한 섹션(내용 검증 불가로 보고): ${map.unmapped.join(', ')}`)
log(`검증 단위 ${map.units.length}개: ${map.units.map(u => `${u.aid}[${u.sections.join('+')}${u.h3_range ? ' ' + u.h3_range : ''}] ${u.page_count}쪽`).join(', ')}`)

// ---------------- prompts ----------------
const RO = `읽기 전용: 대상 페이지와 섹션 파일을 절대 고치지 말 것. 당신의 보고 파일 하나만 씀. 큰 페이지 파일을 Read로 통째로 읽지 말고, 스냅숏 섹션 파일(크면 offset/limit로 나눠서)이나 \`python3 -I tools/view.py\` 로 읽음.`
const evidenceRule = `원자료 PDF는 맡은 모든 쪽을 Read 도구로 이미지까지 봄(pdftotext는 보조로만). 코드·표·그림이 이미지로 된 쪽을 텍스트 추출만으로 대조하면 안 됨 — 이미지를 못 본 쪽은 unverified에 쪽 번호와 이유를 적음. finding마다 evidence에 근거(원자료 경로+쪽, 파일:줄, 도구 출력 줄)를 적음. 근거 없이 추측으로 올리지 말 것. 확인하지 못한 것은 findings가 아니라 unverified에. severity: 사실·정답·동작 오류 = error, 형식·말투·사소한 것 = warn. id는 "<dim>-<범위>-<번호>" 꼴로 겹치지 않게.`
const prevNote = (r, ctx) => r === 1 ? '' : `\n재검증 라운드 ${r}: 직전 수정 기록 ${WD}/fix/round${r - 1}.json 을 읽고, 이 범위에서 고쳤다는 항목이 실제로 고쳐졌는지 확인해 confirmed_fixes에 id를 넣음(안 고쳐졌으면 다시 finding). 수정으로 새로 생긴 문제도 찾음. 이전에 근거 부족으로 기각된 항목: ${ctx.rejected || '없음'} — 새 근거가 없으면 다시 올리지 말 것.`
const auditPrompt = (dim, u, r, view, ctx) => {
  const out = `${AW}/round${r}/${dim}${u ? '-' + u.aid : ''}.json`
  const src = u ? `원자료: ${u.pdf} 의 ${u.pages}쪽 (${u.page_count}쪽) / 실습자료: ${u.practice.join(', ') || '없음'} / 녹취록: ${u.transcripts.join(', ') || '없음'}\n대상 섹션: ${u.sections.join(', ')}${u.h3_range ? ` (h3 범위 ${u.h3_range})` : ''} — 스냅숏 ${view}/<id>.html` : ''
  const body = {
    content: `임무: 내용 정확성·누락 검증 (독립 검증자).
${src}
- PDF 해당 쪽을 Read 도구(pages 지정, 20쪽씩)로 이미지까지 보며 한 쪽씩 노트와 대조. pages_checked = 실제 대조한 쪽 수.
- 확인: 강의 내용 누락 / 개념 설명 오류 / 숫자·공식·식별자 / 코드·API 사용(실습 파일을 직접 열어 대조) / 그림·도식 누락 또는 그림 내용 오류(SVG 텍스트·화살표까지) / 실습자료와 설명 불일치 / 강의자료 표기법과 다름.
- 페이지 전체에서 원래 내용이 비의도적으로 사라졌는지: ${AW}/head.html 이 있으면 같은 섹션을 비교해 사라진 설명·그림·코드가 의도된 것인지 봄.`,
    quiz: `임무: 예상 문제와 정답 검증 (독립 검증자).
${src}
- 퀴즈 위치: ${map.quiz_layout}. 이 범위의 장에 속한 details.q 를 모두 찾음(스냅숏 quiz.html 또는 각 섹션 안).
- 문제마다: 정답이 원자료로 맞는지(PDF 쪽·실습 파일로 확인, 출력 문제는 코드를 직접 따라가거나 실행 가능하면 실행), 보기 중 정답이 정확히 하나인지, 질문이 모호하지 않은지, 원자료 범위 밖 내용인지, voice sheet의 블록별 문체와 Rule D 8~9번을 따르는지 확인.
- 본문의 헷갈리는 것 모음(traps)에서 이 범위 장 행도 원자료로 확인.`,
    style: `임무: 문체·서술 방식 일관성 검증 (독립 검증자). 범위: ${SCOPE ? SCOPE.join(', ') + ' (앞뒤 섹션도 비교용으로 읽음)' : '페이지 전체'}
- docs/voice_sheet.md 전체, docs/MANUAL.md 3-3을 먼저 읽음.
- \`python3 -I tools/tonelint.py ${A.target_html}\` 실행(출력 전체를 checks_run에). 후보를 문맥으로 판단하고 도구가 잡지 못한 문장도 직접 읽어 실제 위반만 finding.
- 섹션 순서대로 \`python3 -I tools/view.py ${view}/<id>.html\` 로 처음부터 끝까지 읽고, skeleton.html의 안내 문장도 확인. \`python3 -I tools/guard.py ${view} <id>\` 의 PROFILE로 장별 시작 요소·문단 길이·상자 수 비교.
- 확인: voice sheet의 블록별 어미(설명형 한다체), Rule D(상자 라벨, 화살표·기호, 영어 첫 표기, 예, 객관식 정답 형식), h3 형식·크기, 여는 문단, 그림·코드 안내 문장, .exam/.trap 위치·개수, .sum 길이·모양, 그림 캡션 형식, 퀴즈 질문 형식, 장마다 설명 깊이·예시 빈도 차이. 장 앞부분(.sum + 처음 두 h3)을 장끼리 이어 읽어 다른 사람이 쓴 것처럼 읽히는 곳을 찾음.`,
    html: `임무: HTML 구조·브라우저 렌더링 검증 (독립 검증자). 도구를 실제로 실행하고 종료 코드와 출력 내용을 모두 확인해 checks_run에 기록.
- \`python3 -I tools/lint_page.py ${A.target_html}\`
- \`node tools/render_check.js $PWD/${A.target_html} ${AW}/round${r}/shots\` (폴더 먼저 만듦) → 콘솔 오류 0, 390px scrollWidth 390
- \`node tools/ui_check.js $PWD/${A.target_html} ${AW}/round${r}/ui --figs\` → 빈칸 모드, 정답 펼치기, 목차·앵커, SVG 크기, 390px 넘침 요소, 다크 모드
- ${WD}/polish/skeleton.html 이 있으면 그 폴더의 모든 섹션에 \`python3 -I tools/guard.py ${WD}/polish <id>\` (통합 단계가 코드·그림·공식·.k·퀴즈를 지켰는지)
- factdiff: ${AW}/head.html 이 있으면 \`python3 -I tools/factdiff.py ${AW}/head.html ${A.target_html}\`, ${WD}/polish/before.html 이 있으면 그것과도. 사라진 토큰마다 의도된 것인지(문장부호만 바뀜, 수정 기록 ${WD}/fix/ 에 있음) 아니면 손실인지 판단.
- 자동 도구가 못 보는 것 직접 확인: ${AW}/round${r}/ui/figs/*.png 를 PIL로 3열 모음(여러 장이면 나눠서) 만들어 Read로 봄 → 다크 모드에서 안 보이는 글자·선, SVG 글자 잘림·겹침, 폰 목업 깨짐. ${AW}/round${r}/shots/md_*.png(모바일 다크) 몇 장도 봄. index.html에 이 페이지 카드(a.subj href)가 있는지.`,
  }[dim]
  return `${COMMON}\n\n${body}\n${prevNote(r, ctx)}${ctx.scopeNote ? `\n이번 라운드 범위 제한: ${ctx.scopeNote}` : ''}\n\n${RO}\n${evidenceRule}\n결과를 ${out} 에 JSON으로 저장(반환값과 같은 내용).`
}

// ---------------- rounds ----------------
const rounds = []; let fixes = []; let rejectedAll = []; let finalPending = []; const gaps = []
let scope = { content: map.units, quiz: map.units, style: true, html: true }, scopeNote = null
for (let r = 1; ; r++) {
  phase('Audit')
  const snap = await agent(`${COMMON}\n\n\`mkdir -p ${AW}/round${r}\` 후 \`python3 -I tools/split_sections.py ${A.target_html} ${AW}/round${r}/view\` 를 실행(검증자들이 읽을 스냅숏). 이미 있으면 다시 만들지 말 것. sections = 출력된 섹션 id 목록.`, { label: `audit:snapshot#${r}`, phase: 'Audit', model: 'haiku', schema: SNAP })
  if (!snap || !snap.ok) return { status: 'stopped', stage: `snapshot#${r}`, rounds }
  const view = `${AW}/round${r}/view`
  const ctx = { rejected: rejectedAll.length ? JSON.stringify(rejectedAll) : null, scopeNote }
  const jobs = []
  for (const dim of DIMS) {
    if (dim === 'content' || dim === 'quiz') for (const u of scope[dim]) jobs.push({ dim, u })
    else if (scope[dim]) jobs.push({ dim, u: null })
  }
  log(`라운드 ${r}: 검증자 ${jobs.length}명 (${jobs.map(j => j.dim + (j.u ? ':' + j.u.aid : '')).join(', ')})`)
  const run = (j, retry) => agent(auditPrompt(j.dim, j.u, r, view, ctx) + (retry ? '\n(재시도: 이전 시도가 결과 없이 끝남)' : ''),
    { label: `${j.dim}${j.u ? ':' + j.u.aid : ''}#${r}${retry ? 'r' : ''}`, phase: 'Audit', model: 'sonnet', schema: AUDIT })
  const res = await parallel(jobs.map(j => async () => (await run(j, false)) || (await run(j, true))))
  res.forEach((x, i) => { if (!x) gaps.push(`라운드 ${r} ${jobs[i].dim}${jobs[i].u ? ':' + jobs[i].u.aid : ''} 검증자가 두 번 다 결과 없음 — 검증되지 않음`) })
  const ok = res.filter(Boolean)
  const findings = ok.flatMap(x => x.findings)
  const unverified = ok.flatMap(x => x.unverified.map(v => ({ ...v, dim: x.dim, scope: x.scope })))
  rounds.push({ round: r, auditors: jobs.length, returned: ok.length, errors: findings.filter(f => f.severity === 'error').length,
    warns: findings.filter(f => f.severity === 'warn').length, unverified, confirmed_fixes: [...new Set(ok.flatMap(x => x.confirmed_fixes || []))],
    checks: ok.filter(x => x.dim === 'html').flatMap(x => x.checks_run) })
  log(`라운드 ${r}: error ${rounds[r - 1].errors}, warn ${rounds[r - 1].warns}, 확인 못 함 ${unverified.length}`)
  if (!FIX || !findings.length) { finalPending = findings; break }
  if (fixes.length >= MAXR) { finalPending = findings; log(`수정 ${MAXR}회 도달 — 남은 문제는 보고서에 남김`); break }

  phase('Fix')
  const fx = await agent(`${COMMON}

당신은 이번 라운드의 유일한 수정자임(하위 에이전트 금지). 검증 결과를 종합해 실제로 확인된 문제만 고침.
검증 보고 파일: ${AW}/round${r}/*.json
검증 결과(요약): ${JSON.stringify(findings)}

절차
1. 같은 문제를 가리키는 finding은 묶음. 서로 충돌하는 finding은 원자료(PDF 쪽을 Read로 직접 봄, 실습 파일)를 기준으로 판단. 문체 finding은 docs/voice_sheet.md 기준.
2. 근거를 직접 확인한 것만 고침. 근거가 틀렸거나 부족하면 rejected(이유), 원자료로도 판단이 안 되거나 고치면 다른 규칙이 깨지면 unresolved(이유).
3. 고치는 법(docs/MANUAL.md 3-3): \`cp ${A.target_html} ${WD}/fix/round${r}.before.html\` → \`python3 -I tools/split_sections.py ${A.target_html} ${WD}/fix/round${r}\` → \`python3 -I tools/view.py\` 로 읽고 Edit으로 작게 고침. 섹션 밖 안내 문장은 skeleton.html에서 수정하고 guard 대상에도 넣음(Write로 덮어쓰기 금지, 큰 파일 통째로 읽기 금지).
4. 고친 섹션마다 \`python3 -I tools/guard.py ${WD}/fix/round${r} <id>\`. 태그 짝 오류는 0이어야 함. 코드·그림·공식·.k·퀴즈 개수 차이는 finding 때문에 일부러 바꾼 것만 허용하고 checks.guard에 "섹션: 차이 → finding id"로 적음. 의도하지 않은 차이는 되돌림.
5. \`python3 -I tools/join_sections.py ${WD}/fix/round${r} ${A.target_html}\` → \`python3 -I tools/lint_page.py ${A.target_html}\` → \`python3 -I tools/factdiff.py ${WD}/fix/round${r}.before.html ${A.target_html}\` (사라진 토큰이 모두 의도된 것인지 확인) → html finding을 고쳤으면 \`node tools/ui_check.js $PWD/${A.target_html} ${WD}/fix/round${r}-ui\`.
6. 결과를 ${WD}/fix/round${r}.json 에 저장(반환값과 같은 내용). changed_sections = 실제로 바뀐 섹션 id.`, { label: `fixer#${r}`, phase: 'Fix', model: 'opus', schema: FIXR })
  if (!fx) { finalPending = findings; gaps.push(`라운드 ${r} 수정자가 결과 없이 끝남 — 이 라운드 문제는 미해결`); break }
  fixes.push({ round: r, ...fx })
  rejectedAll = rejectedAll.concat(fx.rejected)
  log(`수정 ${r}회: 고침 ${fx.fixed.length}, 기각 ${fx.rejected.length}, 미해결 ${fx.unresolved.length}, 바뀐 섹션 ${fx.changed_sections.join(', ') || '없음'}`)
  if (!fx.changed_sections.length) { finalPending = findings.filter(f => !fx.rejected.some(x => x.id === f.id)); break }
  // re-verify only what the fixes touched (html always)
  const changed = new Set(fx.changed_sections)
  const fixedF = findings.filter(f => fx.fixed.some(x => x.id === f.id))
  const touches = (u, f) => u.sections.includes(f.section) || f.id.includes(u.aid)
  scope = {
    content: map.units.filter(u => u.sections.some(sec => changed.has(sec)) || fixedF.some(f => f.dim === 'content' && touches(u, f))),
    quiz: map.units.filter(u => fixedF.some(f => f.dim === 'quiz' && touches(u, f)) || (u.sections.some(sec => changed.has(sec)) && fixedF.some(f => f.dim === 'quiz'))),
    style: true, html: true }
  scopeNote = `바뀐 섹션 ${[...changed].join(', ')} 와 그 수정 항목 중심으로 재검증`
}

// ---------------- Report (Haiku) ----------------
phase('Report')
const lastFix = fixes.length ? fixes[fixes.length - 1] : null
const unresolved = [...(lastFix ? lastFix.unresolved : []), ...finalPending.map(f => ({ id: f.id, reason: `${f.severity}: ${f.problem}` }))]
const lastRound = rounds[rounds.length - 1]
const summary = { target: A.target_html, fix_mode: FIX, rounds, fixes, unresolved, unverified: lastRound ? lastRound.unverified : [], coverage_gaps: gaps, unmapped_sections: map.unmapped }
// 하위 에이전트는 보고서 .md 파일을 직접 쓸 수 없음(하네스 정책) → 마크다운을 반환하고, 호출한 메인 세션이 report_path에 저장
const REP = { type: 'object', properties: { markdown: { type: 'string' } }, required: ['markdown'] }
const rep = await agent(`${COMMON}\n\n아래 JSON으로 한국어 마크다운 검증 보고서를 만들어 markdown 필드로 반환(파일은 쓰지 말 것). 내용: 라운드별 검증자 수·결과, 수정 내역, 기각 이유, 남은 문제, 확인 못 한 항목, 실행한 도구와 결과 줄. 숨기거나 줄이지 말고 남은 문제와 확인 못 한 항목을 맨 위에 둠.\n\n${JSON.stringify(summary)}`, { label: 'audit:report', phase: 'Report', model: 'haiku', schema: REP })
if (!rep) gaps.push('보고서 작성 에이전트가 결과 없이 끝남 — 이 반환값의 JSON이 유일한 보고')
// issues = 남은 문제·검증 못 한 범위가 있음 / unverified_items = 문제는 없지만 원자료로 확인하지 못한 항목이 있음(성공으로 치지 않고 보고서 맨 위에 둠)
const status = unresolved.length || gaps.length || map.unmapped.length ? 'issues' : (lastRound && lastRound.unverified.length ? 'unverified_items' : 'ok')
return { status, report_path: `${AW}/report.md`, report_markdown: rep ? rep.markdown : null, ...summary }
