export const meta = {
  name: 'exam-update',
  description: '기존 시험 노트 업데이트: 바뀐/새 범위만 조사·초안·검증 → 기존 페이지에 끼우기 → 단일 통합(중점 섹션) → 영향 범위 독립 검증·수정',
  whenToUse: '범위 추가(새 장), 새 자료 반영, 특정 장 재작성처럼 큰 수정. 오타 같은 작은 수정에는 쓰지 않음',
  phases: [
    { title: 'Units', detail: 'exam-units(mode:update): 페이지와 원자료 비교 → 새 장/교체 장만 단위로 초안·검증' },
    { title: 'Splice', detail: 'tools/assemble.py --splice 로 기존 페이지에 반영(백업 후)', model: 'haiku' },
    { title: 'Polish', detail: 'exam-polish(focus_sections): 단일 통합 에이전트가 전체를 읽고 바뀐 곳을 중심으로 통일' },
    { title: 'Audit', detail: 'exam-audit(sections, fix:true): 바뀐 섹션 + 페이지 전체 HTML 검증' },
  ],
}

// args: { subject, target_html, update_note, scope?, data_dir?, workdir?, tag?, midterm_html?, max_rounds?, dry_run? }
const A = args || {}
if (!A.subject || !A.target_html || !A.update_note) throw new Error('exam-update: args.subject, args.target_html, args.update_note 필요 (예: {subject:"모바일앱프로그래밍", target_html:"mobileappprogramming_finalexam.html", update_note:"13장 추가"})')
const SLUG = A.slug || A.target_html.replace(/^.*\//, '').replace(/_finalexam\.html$|\.html$/, '')
const TAG = A.tag || 'update'
const WD = A.workdir || `.work/${SLUG}-${TAG}`
const base = { ...A, slug: SLUG, workdir: WD }
// 저장된 워크플로우는 세션 시작 때 등록됨 → 이번 세션에 새로 만든 파일이면 이름으로 못 찾으므로 경로로 실행
const sub = async (name, a) => {
  try { return await workflow(name, a) } catch (e) {
    if (!/no workflow with that name/.test(String(e))) throw e
    return await workflow({ scriptPath: `${A.repo || '.'}/.claude/workflows/${name}.js` }, a)
  }
}

phase('Units')
const U = await sub('exam-units', { ...base, mode: 'update' })
if (!U || U.status !== 'ok') { log(`중단: ${U ? U.status + ' — ' + (U.reason || '') : 'exam-units 결과 없음'}`); return { status: U ? U.status : 'stopped', stage: 'units', units: U } }
const up = U.plan.update || {}
const touched = [...(up.new_chapters || []), ...(up.replace_sections || [])]
if (!touched.length) return { status: 'stopped', stage: 'units', reason: 'plan.update에 바꿀 장이 없음', units: U }

phase('Splice')
const sp = await agent(`작업 위치: 저장소 루트. 파이썬 도구는 \`python3 -I tools/...\`.
1. ${WD}/spliced.flag 가 있으면 이미 반영된 것 → skipped=true로 반환.
2. \`cp ${A.target_html} ${WD}/before_update.html\` (백업) → \`python3 -I tools/assemble.py ${WD} ${A.target_html} --splice\` → 첫 줄 "ASSEMBLE: OK" 확인 → \`touch ${WD}/spliced.flag\`.
3. \`python3 -I tools/lint_page.py ${A.target_html}\` 출력 전체, \`python3 -I tools/factdiff.py ${WD}/before_update.html ${A.target_html}\` 출력 전체.
실패하면 \`cp ${WD}/before_update.html ${A.target_html}\` 로 되돌리고 ok=false. 파일을 손으로 고치지 말 것.`, { label: 'splice', phase: 'Splice', model: 'haiku', schema: { type: 'object', properties: {
  ok: { type: 'boolean' }, skipped: { type: 'boolean' }, assemble: { type: 'string' }, lint: { type: 'string' }, factdiff: { type: 'string' } },
  required: ['ok', 'assemble', 'lint', 'factdiff'] } })
if (!sp || (!sp.skipped && !sp.ok)) return { status: 'stopped', stage: 'splice', splice: sp, units: U }

phase('Polish')
const P = await sub('exam-polish', { ...base, focus_sections: [...touched, 'quiz', 'traps'] })
if (!P || P.status !== 'ok') return { status: 'stopped', stage: 'polish', polish: P, units: U }

phase('Audit')
const V = await sub('exam-audit', { ...base, sections: touched, fix: true, max_rounds: A.max_rounds || 3 })
return { status: V ? V.status : 'stopped', target: A.target_html, workdir: WD, changed: touched, report_path: V ? V.report_path : null, report_markdown: V ? V.report_markdown : null,
  units: U.units, splice: sp, polish: { check: P.check }, audit: V }
