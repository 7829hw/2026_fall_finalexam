export const meta = {
  name: 'exam-figures',
  description: '그림만 다시: 바뀌었거나 실패·미확인인 그림만 Haiku 재구성·자체 확인(stamp = 정적 검사+렌더 검사) → 끝내 실패한 그림만 Sonnet 수리 1회. 확인된 그림은 재사용',
  whenToUse: '본문은 그대로 두고 그림만 이어서 만들거나 고칠 때(중단 후 재개, 원자료 변경, 그림 요청 추가). 실제 로직은 exam-units의 stage:"figures"이고 이 워크플로우는 그것을 한 번(1단계) 부르는 진입점',
  phases: [
    { title: 'Figures', detail: 'exam-units(stage:"figures") 1단계 호출 — manifest가 없으면 전처리·명세(Haiku), 그림 작성(Haiku), 실패만 Sonnet' },
  ],
}

// args: { subject, target_html, workdir?, data_dir?, fig_uids?:[uid], rediscover?:false }
// workflow() 중첩은 1단계만 → exam-build/exam-update/exam-units에서 이 워크플로우를 부르지 말 것(그림 로직은 exam-units 안에 있음).
const A = args || {}
if (!A.subject || !A.target_html) throw new Error('exam-figures: args.subject, args.target_html 필요 (작업 폴더의 plan.json을 씀)')
phase('Figures')
const a = { ...A, stage: 'figures' }
try { return await workflow({ scriptPath: `${A.repo || '.'}/.claude/workflows/exam-units.js` }, a) } catch (e) {
  if (!/ENOENT|no such file|not found|unreadable|Cannot read|cannot read/i.test(String(e))) throw e
  log('exam-units 스크립트 경로를 읽지 못해 등록된 이름으로 실행')
  return await workflow('exam-units', a)
}
