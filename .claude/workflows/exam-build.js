export const meta = {
  name: 'exam-build',
  description: '새 과목 시험 정리 노트 제작: 조사·분할(Haiku) → 자료 전처리·그림 명세(Haiku) → 본문·퀴즈(Opus) ∥ 그림 재구성·자체 확인(Haiku) → 단위별 내용 검증·수정 1회(Sonnet) → 조립·자동 검사·인덱스(Haiku가 스크립트 실행)',
  whenToUse: '새 과목 노트를 처음 만들 때. args: {subject, scope, data_dir, target_html, ...}. 계획만 보려면 dry_run:true',
  phases: [
    { title: 'Units', detail: 'exam-units(1단계 호출): 조사·분할 → 전처리·그림 명세 → 본문(Opus) ∥ 그림(Haiku) → 단위별 검증(Sonnet 1회)' },
    { title: 'Finish', detail: 'assemble.py 조립 → autocheck.py 자동 검사 → 실패한 항목만 조각에서 고쳐 다시 조립·검사 → index 카드 → 보고서(wf_state.py)', model: 'haiku' },
  ],
}

// args: { subject, title?, scope?, data_dir?, target_html, workdir?, midterm_html?, max_pages?, add_index_card?:true,
//         dry_run?, allow_uncertain_scope?, replan?, redraft?, rediscover? }
// 문체 통합(exam-polish)과 정밀 검토(exam-audit)는 부르지 않음 — 사용자가 따로 요청할 때만 최상위에서 실행.
const A = args || {}
if (!A.subject || !A.target_html) throw new Error('exam-build: args.subject, args.target_html 필요 (예: {subject:"회계와사회생활", target_html:"accounting_finalexam.html", scope:"5~10장"})')
const SLUG = A.slug || A.target_html.replace(/^.*\//, '').replace(/_finalexam\.html$|\.html$/, '')
const WD = A.workdir || `.work/${SLUG}`
// workflow() 중첩은 1단계만. 하위 워크플로우는 디스크의 현재 스크립트를 먼저 씀(이름으로 부르면 세션 시작 때 등록된 옛 버전이 돌 수 있음).
const sub = async (name, a) => {
  try { return await workflow({ scriptPath: `${A.repo || '.'}/.claude/workflows/${name}.js` }, a) } catch (e) {
    if (!/ENOENT|no such file|not found|unreadable|Cannot read|cannot read/i.test(String(e))) throw e
    log(`${name}: 스크립트 경로를 읽지 못해 등록된 이름으로 실행`)
    return await workflow(name, a)
  }
}

phase('Units')
const U = await sub('exam-units', { ...A, slug: SLUG, workdir: WD, mode: 'build' })
if (!U || U.status !== 'ok') return { status: U ? U.status : 'stopped', stage: 'units', reason: U ? U.reason : 'exam-units 결과 없음', units: U }

phase('Finish')
const p = U.plan
const FIN = { type: 'object', properties: {
  ok: { type: 'boolean' }, assemble: { type: 'string' }, autocheck: { type: 'string' }, fixed: { type: 'array', items: { type: 'string' } },
  index: { type: 'string' }, report: { type: 'string' } }, required: ['ok', 'assemble', 'autocheck'] }
const fin = await agent(`작업 위치: 저장소 루트. 파이썬 도구는 \`python3 -I tools/...\`. 저장소 전체를 탐색하지 말 것.
1. \`python3 -I tools/assemble.py ${WD} ${A.target_html}\` → 첫 줄이 "ASSEMBLE: OK"가 아니면(미검증 단위·그림 등) 아무것도 고치지 말고 ok=false, 출력 전체를 assemble에 넣어 반환.
2. \`python3 -I tools/autocheck.py ${A.target_html} --out ${WD}/shots/page\` → 마지막 줄이 AUTOCHECK: OK인지.
3. 오류가 있으면 그 오류만 고침: 원인이 있는 단위 조각(${WD}/units/<uid>/body.html·quiz.html·meta.json, 그림이면 figures/<fid>.html 후 \`python3 -I tools/check_figures.py stamp ${WD}/units/<uid> <fid> --model haiku\`)을 Edit으로 작게 고치고 1~2를 다시 실행. 최대 2회. 내용을 다시 검토하거나 오류와 관계없는 곳은 고치지 말 것. 고친 것을 fixed에.
${A.add_index_card === false ? '' : `4. index.html에 href="${A.target_html}" 카드가 없으면 기존 카드(li > a.subj)와 같은 구조로 맨 뒤에 추가: 번호(.n)는 마지막 다음 두 자리, 제목 "${p.page_title || A.subject}", 소개 "${p.hero.d}", 칩 ${JSON.stringify([p.hero.scope, ...p.chapters.map(c => c.nav_small)].slice(0, 5))}. \`python3 -I tools/lint_page.py index.html --fragment\` 마지막 줄을 index에.`}
5. \`python3 -I tools/wf_state.py ${WD} --report ${WD}/report.md\` 출력 줄을 report에.
반환: ok(AUTOCHECK: OK면 true), assemble 첫 줄, autocheck 마지막 실행의 출력 전체(tone 후보 줄 제외), fixed, index, report.`, { label: 'finish', phase: 'Finish', model: 'haiku', schema: FIN })

const unresolved = U.units.flatMap(u => (u.unresolved || []).map(x => `${u.uid}: ${x}`))
const status = !fin || !/ASSEMBLE: OK/.test(fin.assemble) ? 'stopped' : !fin.ok ? 'autocheck_failed' : unresolved.length ? 'issues' : 'ok'
return { status, stage: status === 'stopped' ? 'finish' : undefined, target: A.target_html, workdir: WD, report_path: `${WD}/report.md`,
  unresolved, finish: fin, units: U.units,
  metrics: { units: U.metrics, finish_calls: 1, note: '호출 수만 셈. 토큰·비용은 python3 -I tools/wf_cost.py <transcript 폴더>' } }
