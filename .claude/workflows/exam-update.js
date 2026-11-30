export const meta = {
  name: 'exam-update',
  description: '기존 시험 노트 업데이트: 바뀐/새 장만 전처리·그림 명세(Haiku) → 본문(Opus) ∥ 그림(Haiku, 확인된 기존 그림 재사용) → 바뀐 단위만 검증 1회(Sonnet) → 기존 페이지에 끼우기·자동 검사(Haiku가 스크립트 실행)',
  whenToUse: '범위 추가(새 장), 새 자료 반영, 특정 장 재작성처럼 큰 수정. 오타·문장 몇 개 같은 작은 수정에는 쓰지 않음(직접 고침)',
  phases: [
    { title: 'Units', detail: 'exam-units(mode:update, 1단계 호출): 바뀐 장만 전처리·본문 ∥ 그림 → 검증 1회' },
    { title: 'Splice', detail: '백업 → assemble.py --splice → autocheck.py(factdiff 포함) → 실패한 항목만 조각에서 고쳐 다시 끼우기 → 보고서', model: 'haiku' },
  ],
}

// args: { subject, target_html, update_note, scope?, data_dir?, workdir?, tag?, midterm_html?, dry_run?, replan?, redraft?, rediscover? }
// 바뀌지 않은 장은 다시 읽거나 검증하지 않음. 전체 문체 통합·전체 감사는 하지 않음.
const A = args || {}
if (!A.subject || !A.target_html || !A.update_note) throw new Error('exam-update: args.subject, args.target_html, args.update_note 필요 (예: {subject:"모바일앱프로그래밍", target_html:"mobileappprogramming_finalexam.html", update_note:"13장 추가"})')
const SLUG = A.slug || A.target_html.replace(/^.*\//, '').replace(/_finalexam\.html$|\.html$/, '')
const WD = A.workdir || `.work/${SLUG}-${A.tag || 'update'}`
const sub = async (name, a) => {
  try { return await workflow({ scriptPath: `${A.repo || '.'}/.claude/workflows/${name}.js` }, a) } catch (e) {
    if (!/ENOENT|no such file|not found|unreadable|Cannot read|cannot read/i.test(String(e))) throw e
    log(`${name}: 스크립트 경로를 읽지 못해 등록된 이름으로 실행`)
    return await workflow(name, a)
  }
}

phase('Units')
const U = await sub('exam-units', { ...A, slug: SLUG, workdir: WD, mode: 'update' })
if (!U || U.status !== 'ok') return { status: U ? U.status : 'stopped', stage: 'units', reason: U ? U.reason : 'exam-units 결과 없음', units: U }
const up = U.plan.update || {}
const touched = [...(up.new_chapters || []), ...(up.replace_sections || [])]
if (!touched.length) return { status: 'stopped', stage: 'units', reason: 'plan.update에 바꿀 장이 없음', units: U }

phase('Splice')
const SP = { type: 'object', properties: {
  ok: { type: 'boolean' }, assemble: { type: 'string' }, autocheck: { type: 'string' }, fixed: { type: 'array', items: { type: 'string' } }, report: { type: 'string' } },
  required: ['ok', 'assemble', 'autocheck'] }
const sp = await agent(`작업 위치: 저장소 루트. 파이썬 도구는 \`python3 -I tools/...\`. 저장소 전체를 탐색하지 말 것.
1. ${WD}/before_update.html 이 없으면 \`cp ${A.target_html} ${WD}/before_update.html\` (백업, 이미 있으면 그대로 둠 — 다시 끼울 때는 항상 이 백업에서 시작).
2. \`cp ${WD}/before_update.html ${A.target_html}\` → \`python3 -I tools/assemble.py ${WD} ${A.target_html} --splice\` → 첫 줄이 "ASSEMBLE: OK"가 아니면 \`cp ${WD}/before_update.html ${A.target_html}\` 로 되돌리고 ok=false, 출력 전체를 assemble에 넣어 반환.
3. \`python3 -I tools/autocheck.py ${A.target_html} --out ${WD}/shots/page --before ${WD}/before_update.html\` → 마지막 줄이 AUTOCHECK: OK인지. factdiff의 사라진 토큰이 바뀐 장(${touched.join(', ')}) 밖에서 나왔으면 오류로 봄.
4. 오류가 있으면 그 오류만 고침: 원인이 있는 단위 조각(${WD}/units/<uid>/…, 그림이면 figures/<fid>.html 후 \`python3 -I tools/check_figures.py stamp ${WD}/units/<uid> <fid> --model haiku\`)을 Edit으로 작게 고치고 2~3을 다시 실행. 최대 2회. 바뀐 장 밖은 고치지 말 것. 고친 것을 fixed에.
5. \`python3 -I tools/wf_state.py ${WD} --report ${WD}/report.md\` 출력 줄을 report에.
반환: ok(AUTOCHECK: OK면 true), assemble 첫 줄, autocheck 마지막 실행의 출력 전체(tone 후보 줄 제외), fixed, report.`, { label: 'splice', phase: 'Splice', model: 'haiku', schema: SP })

const unresolved = U.units.flatMap(u => (u.unresolved || []).map(x => `${u.uid}: ${x}`))
const status = !sp || !/ASSEMBLE: OK/.test(sp.assemble) ? 'stopped' : !sp.ok ? 'autocheck_failed' : unresolved.length ? 'issues' : 'ok'
return { status, stage: status === 'stopped' ? 'splice' : undefined, target: A.target_html, workdir: WD, changed: touched, report_path: `${WD}/report.md`,
  unresolved, splice: sp, units: U.units,
  metrics: { units: U.metrics, finish_calls: 1, note: '호출 수만 셈. 토큰·비용은 python3 -I tools/wf_cost.py <transcript 폴더>' } }
