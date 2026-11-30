export const meta = {
  name: 'exam-polish',
  description: '기존 시험 노트의 말투·서술 방식을 단일 통합 에이전트(Opus)가 처음부터 끝까지 통일. split → view/Edit → 단위마다 GUARD: OK → join',
  whenToUse: '노트 전체의 문체·서술 방식을 voice_sheet 기준으로 맞출 때. exam-build/exam-update가 Phase 4로도 호출',
  phases: [
    { title: 'Prepare', detail: 'split_sections로 섹션 파일 분리, 원본 사본·프로필 저장(재개 시 그대로 사용)', model: 'haiku' },
    { title: 'Integrate', detail: '통합 에이전트 하나가 전체 섹션을 순서대로 말투 → 서술 방식 두 단계로 통일', model: 'opus' },
    { title: 'Check', detail: '모든 섹션 guard 재실행(Haiku), OK일 때만 join, tonelint·factdiff·lint. guard 실패 섹션은 Opus가 복구 — 혼합이라 model 미지정' },
  ],
}

// args: { target_html, subject?, workdir?, polish_dir?, focus_sections?:[id], midterm_html?, update_voice_sheet?:true, note? }
const A = args || {}
if (!A.target_html) throw new Error('exam-polish: args.target_html 필요')
const SLUG = A.slug || A.target_html.replace(/^.*\//, '').replace(/_finalexam\.html$|\.html$/, '')
const WD = A.workdir || `.work/${SLUG}`
const PW = A.polish_dir || `${WD}/polish`
const MID_DIR = A.midterm_dir || '../7829hw/2026_fall_midterm'
const MID = A.midterm_html || `${MID_DIR}/mobileappprogramming_midterm.html`
const FOCUS = A.focus_sections && A.focus_sections.length ? A.focus_sections : null
const COMMON = `작업 위치: 저장소 루트(CLAUDE.md가 있는 현재 작업 디렉터리). 파이썬 도구는 \`python3 -I tools/...\`.
대상 페이지: ${A.target_html}   통합 작업 폴더: ${PW}`
const parse = (s) => { try { return JSON.parse(s) } catch (e) { return null } }

const PREP = { type: 'object', properties: {
  ok: { type: 'boolean' }, error: { type: 'string' }, resumed: { type: 'boolean' },
  units: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, bytes: { type: 'integer' }, h3: { type: 'integer' } }, required: ['id', 'bytes'] } },
  progress_json: { type: 'string' } }, required: ['ok', 'units', 'progress_json'] }
const INTEG = { type: 'object', properties: {
  complete: { type: 'boolean' }, done: { type: 'array', items: { type: 'string' } }, remaining: { type: 'array', items: { type: 'string' } },
  guard: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, result: { type: 'string' } }, required: ['id', 'result'] } },
  voice_notes: { type: 'string' }, decisions: { type: 'array', items: { type: 'string' } }, problems: { type: 'array', items: { type: 'string' } } },
  required: ['complete', 'done', 'remaining', 'guard'] }
const CHECK = { type: 'object', properties: {
  all_guard_ok: { type: 'boolean' }, joined: { type: 'boolean' },
  guard: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, first_line: { type: 'string' }, errors: { type: 'string' } }, required: ['id', 'first_line'] } },
  tonelint: { type: 'string' }, factdiff: { type: 'string' }, lint: { type: 'string' } },
  required: ['all_guard_ok', 'joined', 'guard', 'tonelint', 'factdiff', 'lint'] }

// ---------------- Prepare (Haiku) ----------------
phase('Prepare')
const prep = await agent(`${COMMON}

1. ${PW}/skeleton.html 이 이미 있으면 다시 나누지 말 것. \`cmp -s ${A.target_html} ${PW}/before.html\` 또는 \`cmp -s ${A.target_html} ${PW}/joined.html\`가 성공해야 같은 작업의 재개(resumed=true)로 처리. 둘 다 다르면 ok=false, error에 새 polish_dir를 사용하라고 적고 중단.
   없으면: ${PW}를 만들고 \`cp ${A.target_html} ${PW}/before.html\`로 원본을 보존한 뒤 \`python3 -I tools/split_sections.py ${PW}/before.html ${PW}\`.
2. ${PW}/progress.json 이 없으면 {"done": [], "complete": false} 로 만듦. 내용을 progress_json에 그대로 넣음.
3. skeleton.html의 <!--id--> 순서대로 섹션 id 목록(units: id, 파일 바이트 수, h3 개수)을 반환.
4. 섹션마다 \`python3 -I tools/guard.py ${PW} <id>\` 의 PROFILE 부분을 ${PW}/profile_before.txt 에 모아 저장(처음 나눌 때만).
실패하면 ok=false, error.`, { label: 'polish:prepare', phase: 'Prepare', model: 'haiku', schema: PREP })
if (!prep || !prep.ok || !prep.units.length) return { status: 'stopped', stage: 'prepare', reason: prep ? prep.error : 'null' }
const order = prep.units.map(u => u.id)
const progress = parse(prep.progress_json) || { done: [] }
log(`섹션 ${order.length}개: ${order.join(', ')}${prep.resumed ? ` — 재개(완료 ${progress.done.length}개)` : ''}`)

// ---------------- Integrate (Opus, ONE agent; continuation only if it stops) ----------------
phase('Integrate')
const integPrompt = (cont) => `${COMMON}

당신은 이 페이지의 유일한 통합 에이전트임. 장별로 나눠 다른 에이전트에게 맡기지 말고, 하위 에이전트도 띄우지 말 것.
${cont ? `이어서 하기: 앞선 통합 에이전트가 중간에 멈춤. ${PW}/progress.json의 done에 있는 섹션은 끝난 것. ${PW}/voice_notes.md(앞 에이전트의 결정 기록)를 먼저 읽고 같은 기준으로 남은 섹션만 이어서 함. 끝난 섹션 몇 개를 view.py로 읽어 말투를 맞춤.` : ''}
섹션 순서: ${order.join(' → ')}
${FOCUS ? `중점 섹션: ${FOCUS.join(', ')} (새로 들어오거나 바뀐 곳). 나머지 섹션도 처음부터 끝까지 읽어 기준으로 삼되, 중점 섹션과 quiz·traps를 주로 고치고 나머지는 눈에 띄게 다른 곳만 고침.` : '모든 섹션을 처음부터 끝까지 고침.'}
${A.note ? `추가 지시: ${A.note}` : ''}

준비
- docs/voice_sheet.md 전체와 docs/MANUAL.md 3-3을 읽음. 중간고사 노트 ${MID}의 ch6~ch8(없으면 mobileappprogramming_finalexam.html ch09)은 디자인·서술 구조·예시 구성만 참고. 문체는 voice sheet가 기준.
- ${PW}/profile_before.txt 로 장별 서술 방식 차이(시작 요소, 문단 길이, 상자 수)를 파악.
- 과목별로 다른 점과 이번에 내린 결정을 ${PW}/voice_notes.md 에 기록하며 진행(이어 하는 에이전트가 같은 기준을 쓰도록).

진행 (섹션마다, 위 순서대로)
1. \`python3 -I tools/view.py ${PW}/<id>.html\` 로 읽음. 큰 HTML 파일을 Read로 통째로 읽지 말 것. Write로 섹션 파일 전체를 덮어쓰지 말고 Edit으로 작게 고침.
2. 1단계 말투: voice sheet의 블록별 기준과 Rule D 적용. 설명 문장은 한다체. 정리 블록의 완전한 문장, 제목·라벨, 퀴즈 질문과 인용문은 각각의 기준을 따름. 섹션 밖 안내 문장도 view.py로 skeleton.html을 읽어 확인하고, 고쳤으면 guard.py로 skeleton 검사.
3. 2단계 서술 방식: h3 = 하나의 개념, "무엇·왜" 여는 문단, 코드·그림 앞 안내 문장, 나열은 목록·표, 이유는 짧은 문단, .ex 비유, 절 끝 .exam/.trap 각 최대 1개, 절 크기 통일, 실습 형식, .sum 길이 통일, 그림 캡션 형식, 퀴즈 형식.
4. 코드, 실행 결과, 그림 본문, 공식, 시험 용어(.k 목록), 사실·숫자·식별자, 직접 인용은 보존. 문체만 바꾸라는 작업에서는 구조와 정보량을 유지하고 2단계 서술 방식 재구성·보강은 하지 않음.
5. 섹션을 끝낼 때마다 \`python3 -I tools/guard.py ${PW} <id>\` → 첫 줄이 반드시 "GUARD: OK". 아니면 고쳐서 OK로 만든 뒤 넘어감.
6. OK가 되면 ${PW}/progress.json 의 done에 id를 추가해 저장(끊겨도 끝낸 섹션은 남음).
7. 마지막에 장 앞부분(.sum + 처음 두 h3)을 장끼리 이어 읽어 한 사람이 쓴 것처럼 읽히는지 확인하고, 다르면 다시 고침(guard 재실행).
8. 모든 섹션이 끝나면 progress.json의 complete를 true로. join은 하지 말 것(검사 단계에서 함).
${A.update_voice_sheet === false ? '' : '9. 이 과목에서 새로 정한 규칙이 있으면 docs/voice_sheet.md 끝에 "## 부록: <과목> 페이지에서 다른 점" 형식으로 덧붙임(기존 내용은 고치지 말 것).'}
반환: complete, done(끝낸 섹션), remaining, 섹션별 guard 첫 줄, voice_notes 요약, 주요 결정, 해결 못 한 문제.`

let integ = null
const doneSet = new Set(progress.done || [])
if (progress.complete && order.every(id => doneSet.has(id))) log('통합 완료 기록 있음 — 통합 단계 건너뜀')
else {
  integ = await agent(integPrompt(doneSet.size > 0), { label: 'integrator', phase: 'Integrate', model: 'opus', schema: INTEG })
  for (let k = 1; k <= 2 && (!integ || !integ.complete); k++) {
    log(`통합 에이전트가 끝내지 못함(${integ ? `남은 섹션 ${integ.remaining.join(', ')}` : '응답 없음'}) → 이어 하기 ${k}회째(순차, 동시 편집 없음)`)
    integ = await agent(integPrompt(true), { label: `integrator:continue#${k}`, phase: 'Integrate', model: 'opus', schema: INTEG })
  }
  if (!integ || !integ.complete) return { status: 'stopped', stage: 'integrate', reason: '통합이 끝나지 않음', integ }
}

// ---------------- Check (Haiku runs tools; repair by Opus if a guard fails) ----------------
phase('Check')
const checkPrompt = `${COMMON}

도구만 실행하고 결과를 그대로 보고. 파일 내용을 고치지 말 것.
1. ${[...order, 'skeleton'].map(id => `\`python3 -I tools/guard.py ${PW} ${id}\``).join(', ')} 를 모두 실행. 단위마다 출력 첫 줄(first_line)과, OK가 아니면 오류 줄 전체(errors).
2. 모두 "GUARD: OK"일 때만 \`python3 -I tools/join_sections.py ${PW} ${PW}/candidate.html\`. 하나라도 아니면 join하지 말 것.
3. candidate.html을 만들었으면 \`python3 -I tools/tonelint.py ${PW}/candidate.html\` 출력 전체(tonelint, 문체 후보는 문맥으로 판정), \`python3 -I tools/factdiff.py ${PW}/before.html ${PW}/candidate.html\` 출력 전체(factdiff), \`python3 -I tools/lint_page.py ${PW}/candidate.html\` 출력 전체(lint).
4. lint가 "LINT: OK"이고 현재 대상 페이지가 before.html 또는 기존 joined.html과 여전히 같을 때만 candidate.html을 대상 페이지와 ${PW}/joined.html에 복사하고 joined=true. 아니면 대상 페이지를 건드리지 않고 joined=false.`
let chk = await agent(checkPrompt, { label: 'polish:check', phase: 'Check', model: 'haiku', schema: CHECK })
if (chk && !chk.all_guard_ok) {
  const badIds = chk.guard.filter(g => !/GUARD: OK/.test(g.first_line)).map(g => g.id)
  log(`guard 실패 섹션: ${badIds.join(', ')} → 통합 에이전트 기준으로 복구(순차)`)
  await agent(`${COMMON}\n\n통합 결과 중 guard가 실패한 섹션: ${badIds.join(', ')}\n오류: ${JSON.stringify(chk.guard.filter(g => badIds.includes(g.id)))}\n${PW}/voice_notes.md를 읽고, 해당 섹션을 view.py로 보며 Edit으로 고쳐 \`python3 -I tools/guard.py ${PW} <id>\` 가 GUARD: OK가 되게 함. 빠진 코드·그림·공식·.k·퀴즈는 ${PW}/orig/<id>.html에서 되살림. 다른 섹션은 건드리지 말 것.`, { label: 'integrator:repair', phase: 'Check', model: 'opus' })
  chk = await agent(checkPrompt, { label: 'polish:check#2', phase: 'Check', model: 'haiku', schema: CHECK })
}
if (!chk || !chk.all_guard_ok || !chk.joined || !/^LINT: OK\b/m.test(chk.lint))
  return { status: 'stopped', stage: 'check', reason: 'guard·lint 미통과 또는 병합 결과를 반영하지 못함', check: chk, integ }
const lost = (chk.factdiff.match(/사라진 토큰 (\d+)개/) || [])[1]
log(`통합 완료: 모든 섹션 GUARD: OK, join 완료 / ${(chk.tonelint.match(/TONE: \d+건/) || ['TONE ?'])[0]} / factdiff 사라진 토큰 ${lost || '?'}개 / ${(chk.lint.match(/LINT: .*/) || ['LINT ?'])[0]}`)
return { status: 'ok', workdir: WD, polish_dir: PW, sections: order, integ, check: chk }
