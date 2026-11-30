export const meta = {
  name: 'exam-build',
  description: '새 과목 시험 정리 노트 제작: 조사·분할·그림 명세(Haiku) → 본문 초안(Opus) ∥ 그림 재구성·검증(Haiku, 조건부 Opus) → 원자료 대조(Sonnet) → 조립(Haiku) → 단일 통합(Opus) → 독립 검증(내용 Sonnet·퀴즈 Haiku/Opus·문체/HTML Haiku)·수정(Opus) 최대 3회',
  whenToUse: '새 과목 노트를 처음 만들 때. args: {subject, scope, data_dir, target_html, ...}. 계획만 보려면 dry_run:true',
  phases: [
    { title: 'Units', detail: 'exam-units(1단계 호출): 조사·분할 → 그림 명세 → 본문(Opus) ∥ 그림(Haiku×N) → 원자료 대조(Sonnet) → 게이트(그림 verified 포함)' },
    { title: 'Assemble', detail: 'tools/assemble.py로 조각·그림 placeholder를 페이지로 조립, lint·그림 검사', model: 'haiku' },
    { title: 'Polish', detail: 'exam-polish: 단일 통합 에이전트가 전체 문체·서술 방식 통일' },
    { title: 'Audit', detail: 'exam-audit(fix:true): 4개 관점 독립 검증(유형별 모델) → 확인된 문제 수정 → 재검증' },
    { title: 'Index', detail: 'index.html 과목 카드 추가', model: 'haiku' },
  ],
}

// args: { subject, title?, scope?, data_dir?, target_html, workdir?, midterm_html?, max_pages?, max_rounds?,
//         add_index_card?:true, update_voice_sheet?:true, dry_run?:false, allow_uncertain_scope?:false,
//         replan?, redraft?, rediscover?, fig_max_attempts?:4, fig_max_iters?:6 }  (그림 인자는 exam-units로 그대로 전달)
const A = args || {}
if (!A.subject || !A.target_html) throw new Error('exam-build: args.subject, args.target_html 필요 (예: {subject:"회계와사회생활", target_html:"accounting_finalexam.html", scope:"5~10장"})')
const SLUG = A.slug || A.target_html.replace(/^.*\//, '').replace(/_finalexam\.html$|\.html$/, '')
const WD = A.workdir || `.work/${SLUG}`
const base = { ...A, slug: SLUG, workdir: WD }
// 하위 워크플로우는 1단계만 중첩 가능(workflow() 안의 workflow()는 오류) → exam-units/polish/audit는 자기 안에서 workflow()를 부르지 않음.
// 하위 워크플로우는 디스크의 현재 스크립트(scriptPath)를 먼저 씀. 이름으로 부르면 세션 시작 때 등록된 옛 버전이 실행될 수 있음
// (실제 실행에서 확인: 세션 중 수정한 exam-units 대신 등록된 옛 exam-units가 돌았음). 경로를 못 읽을 때만 이름으로 부름.
const sub = async (name, a) => {
  try { return await workflow({ scriptPath: `${A.repo || '.'}/.claude/workflows/${name}.js` }, a) } catch (e) {
    if (!/ENOENT|no such file|not found|unreadable|Cannot read|cannot read/i.test(String(e))) throw e
    log(`${name}: 스크립트 경로를 읽지 못해 등록된 이름으로 실행 (${String(e).slice(0, 120)})`)
    return await workflow(name, a)
  }
}

phase('Units')
const U = await sub('exam-units', { ...base, mode: 'build' })
if (!U || U.status !== 'ok') { log(`중단: ${U ? U.status + ' — ' + (U.reason || '') : 'exam-units 결과 없음'}`); return { status: U ? U.status : 'stopped', stage: 'units', units: U } }

phase('Assemble')
const asm = await agent(`작업 위치: 저장소 루트. 파이썬 도구는 \`python3 -I tools/...\`.
1. ${WD}/polish/skeleton.html 이 있으면 통합이 이미 시작된 것이므로 조립하지 말고 skipped=true로 반환(덮어쓰면 통합 결과가 사라짐).
2. 아니면 \`python3 -I tools/assemble.py ${WD} ${A.target_html}\` 실행 → 출력 첫 줄이 "ASSEMBLE: OK"인지.
3. \`python3 -I tools/lint_page.py ${A.target_html}\` 출력 전체, \`python3 -I tools/check_figures.py check --page ${A.target_html}\` 출력 전체(figcheck).
   ASSEMBLE가 "그림 오류"로 실패하면(검증 안 된 그림·잘못된 그림 ID·누락) 손대지 말고 ok=false로 출력 전체를 assemble에 넣어 반환.
4. \`grep -c '<h3>' ${A.target_html}\` 와 \`grep -o '<section id="[^"]*">' ${A.target_html}\`.
파일을 손으로 고치지 말 것.`, { label: 'assemble', phase: 'Assemble', model: 'haiku', schema: { type: 'object', properties: {
  ok: { type: 'boolean' }, skipped: { type: 'boolean' }, assemble: { type: 'string' }, lint: { type: 'string' }, figcheck: { type: 'string' }, sections: { type: 'array', items: { type: 'string' } } },
  required: ['ok', 'assemble', 'lint', 'sections'] } })
if (!asm || (!asm.skipped && (!asm.ok || !/ASSEMBLE: OK/.test(asm.assemble) || (asm.figcheck && !/FIGCHECK: OK/.test(asm.figcheck))))) return { status: 'stopped', stage: 'assemble', assemble: asm, units: U }
if (!asm.skipped && /LINT: \d+ errors/.test(asm.lint)) log(`조립 직후 lint 오류 — 통합·검증 단계에서 처리: ${asm.lint.split('\n').slice(-1)[0]}`)

phase('Polish')
const P = await sub('exam-polish', { ...base, midterm_html: A.midterm_html })
if (!P || P.status !== 'ok') return { status: 'stopped', stage: 'polish', polish: P, units: U }

phase('Audit')
const V = await sub('exam-audit', { ...base, fix: true, max_rounds: A.max_rounds || 3 })

let idx = null
if (A.add_index_card !== false && V && (V.status === 'ok' || V.status === 'unverified_items')) {
  phase('Index')
  const p = U.plan
  idx = await agent(`작업 위치: 저장소 루트. index.html 에 과목 카드를 추가(docs/MANUAL.md 2장). 표시 문구는 docs/voice_sheet.md를 따름. 이미 href="${A.target_html}" 카드가 있으면 아무것도 하지 말 것.
기존 카드(li > a.subj)와 같은 구조로 맨 뒤에 추가: 번호(.n)는 기존 마지막 다음 두 자리, 제목 "${p.page_title || A.subject}", 소개 "${p.hero.d}", 칩(ul li) = ${JSON.stringify([p.hero.scope, ...p.chapters.map(c => c.nav_small)].slice(0, 5))}.
Edit으로 그 부분만 추가하고, 끝나면 \`python3 -I tools/lint_page.py index.html --fragment\`와 \`python3 -I tools/tonelint.py index.html\` 결과를 반환.`, { label: 'index-card', phase: 'Index', model: 'haiku' })
}
return { status: V ? V.status : 'stopped', target: A.target_html, workdir: WD, report_path: V ? V.report_path : null, report_markdown: V ? V.report_markdown : null,
  units: U.units, polish: { sections: P.sections, check: P.check }, audit: V, index: idx,
  metrics: { units: U.metrics, audit: V ? V.metrics : null, note: '모델별 호출 수만 셈. 토큰·비용은 워크플로우 스크립트에서 측정 불가(/workflows 또는 사용량 화면에서 확인)' } }
