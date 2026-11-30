export const meta = {
  name: 'exam-figures',
  description: '그림만 다시: 기존 작업 폴더의 그림 요청 반영 → 바뀌었거나 실패·미검증인 그림만 Haiku 재구성 → 독립 Haiku 검증(렌더·스크린숏) → 수리, 조건부 Opus 승격·상위 검토 → 그림 게이트',
  whenToUse: '본문은 그대로 두고 그림만 이어서 만들거나 고칠 때(중단 후 재개, 원자료 변경, 그림 요청 추가). 실제 로직은 exam-units의 stage:"figures"에 있고, 이 워크플로우는 그것을 한 번(1단계) 부르는 진입점',
  phases: [
    { title: 'Figures', detail: 'exam-units(stage:"figures") 1단계 호출 — 그림 명세가 없으면 탐색(Haiku), 그림 상태 기계(Haiku 작성·검증·수리, 조건부 Opus)' },
  ],
}

// args: { subject, target_html, workdir?, data_dir?, fig_uids?:[uid], fig_max_attempts?:4, fig_max_iters?:6, rediscover?:false }
// Workflow API는 workflow() 중첩을 1단계만 허용한다. 그래서 그림 로직은 exam-units.js 안에 있고(exam-build/exam-update가 exam-units를
// 부를 때 그 안에서 agent()/pipeline()으로 직접 실행), 이 파일은 사용자가 최상위에서 그림만 돌릴 때만 쓰는 얇은 진입점이다.
// exam-build/exam-update/exam-units에서 이 워크플로우를 부르면 2단계 중첩이 되므로 부르지 말 것.
const A = args || {}
if (!A.subject || !A.target_html) throw new Error('exam-figures: args.subject, args.target_html 필요 (작업 폴더의 plan.json을 씀)')
phase('Figures')
const a = { ...A, stage: 'figures' }
// 디스크의 현재 exam-units를 먼저 씀(이름으로 부르면 세션 시작 때 등록된 옛 버전이 실행될 수 있음)
try { return await workflow({ scriptPath: `${A.repo || '.'}/.claude/workflows/exam-units.js` }, a) } catch (e) {
  if (!/ENOENT|no such file|not found|unreadable|Cannot read|cannot read/i.test(String(e))) throw e
  log(`exam-units 스크립트 경로를 읽지 못해 등록된 이름으로 실행 (${String(e).slice(0, 120)})`)
  return await workflow('exam-units', a)
}
