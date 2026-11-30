// 워크플로우 제어 흐름 시뮬레이션 테스트(실제 모델 호출 없음).
// usage: node tools/tests/wf_sim.js
// 가짜 agent()/parallel()/pipeline()/workflow()로 .claude/workflows/*.js 를 그대로 실행하고, 단위·그림 파일 상태는 메모리 모델로 흉내 냄.
// 확인: workflow() 1단계 중첩, build가 polish/audit을 부르지 않음, 모델 배분(Opus는 본문만, 검증은 Sonnet 1회, 그림은 Haiku·실패만 Sonnet),
//       그림 독립 검증 에이전트 없음, 본문∥그림 동시 실행·요청 반영은 본문 뒤, 그림 재사용, 재개, 부분 업데이트, 자동 검사 실패 처리,
//       연속 실패(사용량 한도) 시 더 띄우지 않음, polish·audit 단순 구조.
// 정적 시뮬레이션일 뿐 실제 Workflow 런타임 실행을 대신하지 않음.
const fs = require('fs'), path = require('path'), assert = require('assert')
const WF = path.resolve(__dirname, '..', '..', '.claude', 'workflows')
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

function load(name) {
  const src = fs.readFileSync(path.join(WF, name + '.js'), 'utf8')
  const m = src.match(/export const meta = (\{[\s\S]*?\n\})\n/)
  const meta = new Function('return ' + m[1])()
  return { meta, fn: new AsyncFunction('args', 'agent', 'parallel', 'pipeline', 'phase', 'log', 'workflow', 'budget', src.replace(/^export const meta/m, 'const meta')) }
}
// 런타임 의미론 흉내: parallel = 장벽(실패 thunk는 null) / pipeline = 항목별 단계 순차, 항목끼리 동시, 단계 throw → null
const parallel = async (thunks) => Promise.all(thunks.map(t => Promise.resolve().then(t).catch((e) => { console.error('thunk error', e); return null })))
const pipeline = async (items, ...stages) => Promise.all(items.map(async (it, i) => {
  let v = it
  for (let k = 0; k < stages.length; k++) { try { v = await stages[k](k === 0 ? it : v, it, i) } catch (e) { console.error('stage error', e); return null } }
  return v
}))

function runScript(name, args, agent, opts = {}) {
  const { meta, fn } = load(name)
  const calls = opts.calls
  const wf = opts.nested
    ? async () => { throw new Error('workflow() nesting: only one level allowed') }   // 실제 런타임: 자식 안의 workflow()는 throw
    : async (n, a) => {
        const nm = typeof n === 'string' ? n : path.basename(n.scriptPath, '.js')
        calls.workflows.push(nm)
        return runScript(nm, a, agent, { ...opts, nested: true })
      }
  const metaPhases = new Set((meta.phases || []).map(p => p.title))
  const ph = (t) => { if (!metaPhases.has(t)) calls.unknownPhases.push(`${name}:${t}`) }
  const ag = (prompt, o) => { if (o.phase && !metaPhases.has(o.phase)) calls.unknownPhases.push(`${name}:${o.phase}`); return agent(prompt, o) }
  return fn(args, ag, parallel, pipeline, ph, (m) => calls.logs.push(m), wf, { total: null, spent: () => 0, remaining: () => Infinity })
}

// ---------------- 단위·그림 상태 모델 ----------------
const DONE = ['verified', 'omitted']
function World(cfg) {
  const W = { units: {}, calls: { agents: [], workflows: [], logs: [], unknownPhases: [] }, inflight: new Map(), overlaps: [], timeline: [], cfg }
  for (const u of cfg.units) W.units[u.uid] = { prep: !!u.prep, draft: !!u.draft, verify: u.verify || null, manifest: !!u.manifest, figs: {}, requests: [], verifies: 0, cfg: u }
  for (const u of cfg.units) for (const f of (u.figs || [])) W.units[u.uid].figs[f.id] = { status: f.status || 'todo', attempts: f.attempts || 0, script: f.script || [], models: [] }
  const batches = (U) => { const ids = Object.entries(U.figs).filter(([, f]) => ['todo', 'stale', 'failed'].includes(f.status)).map(([k]) => k); const out = []; for (let i = 0; i < ids.length; i += 3) out.push(ids.slice(i, i + 3)); return out }
  W.cf = (uid) => { const U = W.units[uid]
    return { manifest: U.manifest, ready: U.manifest ? Object.values(U.figs).every(f => DONE.includes(f.status)) && !U.requests.length : true, errors: [], pending_requests: U.requests.length, batches: batches(U),
      figures: Object.fromEntries(Object.entries(U.figs).map(([k, f]) => [k, [f.status, 'low', f.attempts]])) } }
  W.wfstate = () => JSON.stringify({ plan: true, units: Object.fromEntries(Object.entries(W.units).map(([uid, U]) => { const c = W.cf(uid)
    return [uid, { prep: U.prep, draft: U.draft, verify: U.verify, figures: { manifest: c.manifest, ready: c.ready, errors: [], pending_requests: c.pending_requests,
      need_work: Object.entries(U.figs).filter(([, f]) => !DONE.includes(f.status)).map(([k]) => k), batches: c.batches, source_changed: [] } }] })) })
  W.build = (uid, id, model) => { const f = W.units[uid].figs[id]; f.attempts++; f.models.push(`${model}`)
    const r = model === 'sonnet' ? (f.script.includes('sonnet-fail') ? 'fail' : 'ok') : (f.script[f.attempts - 1] || 'ok')
    f.status = r === 'ok' ? 'verified' : 'failed'; return f.status === 'verified' }
  return W
}
const idsIn = (p) => { const m = p.match(/맡은 그림: ([A-Za-z0-9_, -]+)/); return m ? m[1].split(',').map(s => s.trim()).filter(Boolean) : [] }
const uidIn = (label) => (label.match(/:(u\d+)/) || [])[1]

function unitAgent(W, plan, extra = {}) {
  return async (prompt, o) => {
    const L = o.label; W.calls.agents.push({ label: L, model: o.model, phase: o.phase })
    const start = W.timeline.length; W.timeline.push(['start', L])
    if (extra.nullFor && extra.nullFor(L)) { W.timeline.push(['end', L, start]); return null }
    const ids = /^fig:build/.test(L) ? idsIn(prompt) : []
    const uid = uidIn(L)
    for (const id of ids) { if (W.inflight.has(id)) W.overlaps.push(`${id}: ${W.inflight.get(id)} & ${L}`); W.inflight.set(id, L) }
    await sleep(L.startsWith('draft') ? 30 : 5)
    let out
    try {
      if (L.startsWith('scout')) out = { ok: true, scope_confirmed: true, scope_text: 's', hero: plan.hero, page_title: plan.page_title, update: plan.update, chapters: plan.chapters, units: plan.units, state_json: W.wfstate(), resumed: false }
      else if (L.startsWith('prep')) { const U = W.units[uid]; U.prep = true; U.manifest = true; out = { ok: true, prep: 'PREP: OK', validate: 'MANIFEST: OK', state_json: JSON.stringify({ [uid]: W.cf(uid) }) } }
      else if (L.startsWith('fig:build')) {
        const U = W.units[uid]
        if (U.draftRunning === false && U.requestsWritten && U.requests.length) W.overlaps.push('build after draft without finish?')
        out = { results: ids.map(id => ({ id, ok: W.build(uid, id, o.model) })) }
      } else if (L.startsWith('fig:finish')) {
        const U = W.units[uid]
        if (U.draftRunning) W.overlaps.push(`${L}: 본문 작성 중에 요청 병합`)
        for (const r of U.requests) { if (r.kind === 'new') U.figs[r.id] = { status: 'todo', attempts: 0, script: [], models: [] }; if (r.kind === 'fix') U.figs[r.id].status = 'stale' }
        U.requests = []
        for (const [id, f] of Object.entries(U.figs)) if (!DONE.includes(f.status)) W.build(uid, id, o.model)
        out = { results: [], state_json: JSON.stringify({ [uid]: W.cf(uid) }) }
      } else if (L.startsWith('draft')) {
        const U = W.units[uid]; U.draftRunning = true
        await sleep(20)
        U.draft = true; U.verify = null
        for (const r of (U.cfg.draftRequests || [])) U.requests.push(r)
        U.draftRunning = false
        out = { status: 'done', uid, figure_requests: (U.cfg.draftRequests || []).length }
      } else if (L.startsWith('verify:')) {
        const U = W.units[uid]; U.verifies++; U.verify = U.cfg.verifyStatus || 'pass'
        const figsOk = Object.values(U.figs).every(f => DONE.includes(f.status))   // unit_check --figures는 미확인 그림이 있으면 실패
        out = { status: U.verify, uid, fixed: [{ where: '12-1', problem: 'p', fix: 'f' }], unresolved: U.verify === 'issues' ? ['p.3 불확실'] : [], check: figsOk ? 'UNITCHECK: OK' : 'UNITCHECK: 1 errors' }
      } else if (L === 'finish' || L === 'splice') {
        W.finishCalls = (W.finishCalls || 0) + 1
        const ready = Object.values(W.units).every(U => U.draft && ['pass', 'issues'].includes(U.verify) && Object.values(U.figs).every(f => DONE.includes(f.status)))
        out = ready ? { ok: !W.cfg.autocheckFail, assemble: 'ASSEMBLE: OK', autocheck: W.cfg.autocheckFail ? 'lint: LINT: 1 errors\nAUTOCHECK: 1 errors (lint)' : 'AUTOCHECK: OK', fixed: W.cfg.autocheckFail ? [] : [], report: 'REPORT: x' }
          : { ok: false, assemble: 'ASSEMBLE: 내용 검증이 끝나지 않은 단위', autocheck: '' }
      } else if (W.other) out = await W.other(prompt, o)
      else throw new Error('unexpected agent ' + L)
    } finally { for (const id of ids) W.inflight.delete(id); W.timeline.push(['end', L, start]) }
    return out
  }
}
const overlap = (W, a, b) => {
  const iv = (p) => W.timeline.filter(e => e[0] === 'end' && e[1].startsWith(p)).map(e => [e[2], W.timeline.indexOf(e)])
  return iv(a).some(([s1, e1]) => iv(b).some(([s2, e2]) => s1 < e2 && s2 < e1))
}

const PLAN = { hero: { d: '범위', line: 'l', scope: '12장' }, page_title: 't', chapters: [{ id: 'ch12', num: '12', title: 't', nav: '12장', nav_small: 's', fig_prefix: '12', units: ['u01', 'u02'] }],
  units: ['u01', 'u02'].map(uid => ({ uid, chapter_id: 'ch12', title: 't', kind: 'new', pdf: 'a.pdf', pages: '1-30', page_count: 30, subsections: [], practice: [], transcripts: [] })) }
const BASE = { subject: '테스트', target_html: 'test_finalexam.html', workdir: '.work/test' }
const tests = []
const test = (n, f) => tests.push([n, f])
const labels = (W) => W.calls.agents.map(a => a.label)
const models = (W, p) => [...new Set(W.calls.agents.filter(a => a.label.startsWith(p)).map(a => a.model))]

// ---------- 1. 정상 제작 ----------
test('build: units 1단계만, polish·audit 없음, 모델 배분, 그림 검증 에이전트 없음', async () => {
  const W = World({ units: [
    { uid: 'u01', figs: [{ id: 'A' }, { id: 'B', script: ['fail'] }, { id: 'C' }, { id: 'D' }], draftRequests: [{ kind: 'new', id: 'N' }] },
    { uid: 'u02', figs: [{ id: 'G' }] }] })
  const res = await runScript('exam-build', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 400))
  assert.deepStrictEqual(W.calls.workflows, ['exam-units'], 'exam-build는 exam-units만 부름(polish·audit 없음)')
  assert.deepStrictEqual(W.calls.unknownPhases, [], 'phase 이름이 meta와 일치')
  assert.deepStrictEqual(models(W, 'scout'), ['haiku']); assert.deepStrictEqual(models(W, 'prep'), ['haiku'])
  assert.deepStrictEqual(models(W, 'draft'), ['opus']); assert.deepStrictEqual(models(W, 'verify:'), ['sonnet'])
  assert.deepStrictEqual(models(W, 'fig:build'), ['haiku']); assert.deepStrictEqual(models(W, 'finish'), ['haiku'])
  const opus = W.calls.agents.filter(a => a.model === 'opus').map(a => a.label)
  assert.ok(opus.every(l => l.startsWith('draft:')), 'Opus는 본문 작성에만: ' + opus)
  assert.ok(!labels(W).some(l => /fig:(verify|review|state)|gate|polish|integrator|audit|quiz/.test(l)), '그림 독립 검증·상태·게이트·통합·감사 에이전트 없음: ' + labels(W))
  for (const u of ['u01', 'u02']) assert.strictEqual(W.units[u].verifies, 1, `${u} 원자료 검증 1회`)
  const U1 = W.units.u01.figs
  assert.ok(U1.N && U1.N.status === 'verified', '본문 작성자 요청 그림 N 반영')
  assert.ok(U1.B.models.includes('haiku') && U1.B.status === 'verified', 'B: Haiku 실패 → 마무리에서 수리')
  assert.ok(overlap(W, 'draft:u01', 'fig:build:u01'), '본문(Opus)과 그림(Haiku)이 동시에 실행')
  assert.deepStrictEqual(W.overlaps, [], '같은 그림 동시 편집·본문 작성 중 요청 병합 없음')
  assert.strictEqual(W.finishCalls, 1, '조립·자동 검사·인덱스는 에이전트 1번')
  // 대략적인 호출 수: 단위 2개 → scout 1 + prep 2 + draft 2 + build 묶음 + finish ≤ 2 + verify 2 + finish 1
  assert.ok(W.calls.agents.length <= 14, '에이전트 수 ' + W.calls.agents.length)
})

// ---------- 2. 실패한 그림만 Sonnet, Opus 승격 없음 ----------
test('Haiku가 끝내 실패한 그림만 Sonnet 1회, 그래도 실패하면 멈춤(조립 안 함)', async () => {
  const W = World({ units: [{ uid: 'u01', figs: [{ id: 'X', script: ['fail', 'fail', 'fail'] }, { id: 'Y' }] }, { uid: 'u02', figs: [] }] })
  const res = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 300))
  const X = W.units.u01.figs.X
  assert.deepStrictEqual(X.models, ['haiku', 'sonnet'], 'X: Haiku 작성 실패 → 요청 없으면 바로 Sonnet 수리 ' + X.models)
  assert.deepStrictEqual(W.units.u01.figs.Y.models, ['haiku'], '통과한 그림은 다시 손대지 않음')
  assert.ok(!W.calls.agents.some(a => a.model === 'opus' && !a.label.startsWith('draft')), 'Opus 승격 없음')
  const W2 = World({ units: [{ uid: 'u01', figs: [{ id: 'X', script: ['fail', 'fail', 'fail', 'sonnet-fail'] }] }, { uid: 'u02', figs: [] }] })
  W2.units.u01.figs.X.script = ['fail', 'fail', 'sonnet-fail']
  const r2 = await runScript('exam-build', { ...BASE }, unitAgent(W2, PLAN), { calls: W2.calls })
  assert.strictEqual(r2.status, 'stopped', JSON.stringify(r2).slice(0, 300))
  assert.ok(!W2.calls.agents.some(a => a.label === 'finish'), '그림 미완료면 조립하지 않음')
  assert.strictEqual(W2.calls.agents.filter(a => a.model === 'sonnet' && a.label.startsWith('fig:')).length, 1, 'Sonnet 그림 수리는 1회만')
})

// ---------- 3. 재개·그림 재사용 ----------
test('재개: 끝난 전처리·초안·검증·그림은 재사용, 실패한 그림만 다시', async () => {
  const W = World({ units: [
    { uid: 'u01', prep: true, draft: true, verify: 'pass', manifest: true, figs: [{ id: 'A', status: 'verified', attempts: 1 }] },
    { uid: 'u02', prep: true, draft: true, verify: 'issues', manifest: true, figs: [{ id: 'G', status: 'failed', attempts: 1 }] }] })
  const res = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 300))
  const L = labels(W)
  assert.ok(!L.some(l => /^(prep|draft|verify:)/.test(l)), '전처리·초안·검증 재사용: ' + L)
  assert.ok(!L.some(l => l.startsWith('fig:build:u01')), '확인된 그림 재사용')
  assert.ok(L.some(l => l.startsWith('fig:build:u02')), '실패한 그림만 다시 ' + L)
})

test('예전 작업 폴더(manifest 없는 초안) 호환', async () => {
  const W = World({ units: [{ uid: 'u01', draft: true, verify: 'pass' }, { uid: 'u02', draft: true, verify: 'pass' }] })
  const res = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'ok')
  assert.deepStrictEqual(labels(W), ['scout'])
})

test('중단 후 재개: 검증이 결과 없이 끝난 단위만 다시 검증', async () => {
  const W = World({ units: [{ uid: 'u01', figs: [{ id: 'A' }] }, { uid: 'u02', figs: [] }] })
  const r1 = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN, { nullFor: (l) => l === 'verify:u02' }), { calls: W.calls })
  assert.strictEqual(r1.status, 'stopped'); assert.ok(/u02/.test(r1.reason), r1.reason)
  W.calls.agents = []
  const r2 = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(r2.status, 'ok', JSON.stringify(r2).slice(0, 300))
  assert.deepStrictEqual(labels(W).filter(l => l !== 'scout'), ['verify:u02'], '미완료 작업만: ' + labels(W))
})

test('연속 실패(사용량 한도 등)면 더 띄우지 않고 멈춤, 자동 재시도 없음', async () => {
  const W = World({ units: [{ uid: 'u01', figs: [{ id: 'A' }] }, { uid: 'u02', figs: [{ id: 'B' }] }] })
  const res = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN, { nullFor: (l) => /^(prep|draft)/.test(l) }), { calls: W.calls })
  assert.strictEqual(res.status, 'stopped')
  assert.ok(/연속/.test(res.reason), res.reason)
  assert.ok(!labels(W).some(l => /#retry|verify:/.test(l)), '재시도·후속 단계 없음: ' + labels(W))
})

// ---------- 4. dry_run, stage:figures, 중첩 ----------
test('dry_run은 조사만', async () => {
  const W = World({ units: [{ uid: 'u01' }, { uid: 'u02' }] })
  const res = await runScript('exam-units', { ...BASE, dry_run: true }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'dry_run'); assert.deepStrictEqual(labels(W), ['scout'])
})
test('exam-figures → exam-units(stage:figures) 1단계, 본문·검증 없음, 확인된 그림 재사용', async () => {
  const W = World({ units: [{ uid: 'u01', prep: true, draft: true, verify: 'pass', manifest: true, figs: [{ id: 'A', status: 'stale', attempts: 1 }, { id: 'K', status: 'verified' }] },
    { uid: 'u02', prep: true, draft: true, verify: 'pass', manifest: true, figs: [] }] })
  const res = await runScript('exam-figures', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.deepStrictEqual(W.calls.workflows, ['exam-units'])
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 300))
  assert.ok(!labels(W).some(l => /^(draft|verify:|prep)/.test(l)), labels(W))
  assert.strictEqual(W.units.u01.figs.A.status, 'verified'); assert.deepStrictEqual(W.units.u01.figs.K.models, [])
})
test('exam-units는 중첩 실행에서도 동작(안에서 workflow() 호출 없음)', async () => {
  const W = World({ units: [{ uid: 'u01', figs: [{ id: 'A' }] }, { uid: 'u02', figs: [] }] })
  const res = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls, nested: true })
  assert.strictEqual(res.status, 'ok')
})
test('stage:figures 대상 없음 → ok 아님', async () => {
  const W = World({ units: [{ uid: 'u01', manifest: true }, { uid: 'u02', manifest: true }] })
  const res = await runScript('exam-units', { ...BASE, stage: 'figures', fig_uids: ['u99'] }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'stopped')
})

// ---------- 5. 자동 검사 실패 ----------
test('자동 검사 실패: finish 에이전트 1번 안에서 처리, 전체 재검증 없음', async () => {
  const W = World({ units: [{ uid: 'u01', figs: [{ id: 'A' }] }, { uid: 'u02', figs: [] }], autocheckFail: true })
  const res = await runScript('exam-build', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'autocheck_failed', res.status)
  assert.strictEqual(W.finishCalls, 1)
  assert.strictEqual(W.units.u01.verifies, 1, '자동 검사 실패로 내용 검증을 다시 하지 않음')
})
test('검증이 남긴 문제는 issues로 보고(조립은 진행)', async () => {
  const W = World({ units: [{ uid: 'u01', figs: [], verifyStatus: 'issues' }, { uid: 'u02', figs: [] }] })
  const res = await runScript('exam-build', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'issues'); assert.ok(res.unresolved.length === 1)
})

// ---------- 6. 부분 업데이트 ----------
test('exam-update: 바뀐 장만, polish·audit 없음, splice 1번', async () => {
  const P2 = { ...PLAN, update: { new_chapters: ['ch12'] }, chapters: [{ ...PLAN.chapters[0], units: ['u01'] }], units: [PLAN.units[0]] }
  const W = World({ units: [{ uid: 'u01', figs: [{ id: 'A' }] }] })
  const res = await runScript('exam-update', { ...BASE, update_note: '12장 추가' }, unitAgent(W, P2), { calls: W.calls })
  assert.deepStrictEqual(W.calls.workflows, ['exam-units'])
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 300))
  assert.deepStrictEqual(res.changed, ['ch12'])
  assert.ok(!labels(W).some(l => /polish|integrator|audit/.test(l)))
  assert.deepStrictEqual(W.calls.unknownPhases, [])
})

// ---------- 7. 선택 워크플로우: polish·audit ----------
test('exam-polish(선택): 통합 Opus 1명 + Haiku 검사, 재시도 루프 없음', async () => {
  const W = World({ units: [] }); const seen = []
  W.other = async (p, o) => { seen.push(`${o.label}:${o.model}`)
    if (o.label === 'polish:prepare') return { ok: true, units: [{ id: 'ch12', bytes: 1 }], progress_json: '{"done":[]}' }
    if (o.label.startsWith('integrator')) return { complete: true, done: ['ch12'], remaining: [], guard: [] }
    if (o.label === 'polish:check') return { all_guard_ok: true, joined: true, guard: [], autocheck: 'AUTOCHECK: OK' } }
  const res = await runScript('exam-polish', { target_html: 'x.html' }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'ok'); assert.deepStrictEqual(seen, ['polish:prepare:haiku', 'integrator:opus', 'polish:check:haiku'])
  assert.deepStrictEqual(W.calls.unknownPhases, [])
})
test('exam-audit(선택): 단위마다 Sonnet 1명, Opus·분류·라운드·보고서 에이전트 없음', async () => {
  const W = World({ units: [] }); const seen = []
  W.other = async (p, o) => { seen.push(`${o.label}:${o.model}`)
    if (o.label === 'audit:map') return { ok: true, units: [{ aid: 'a01', sections: ['ch12'], pdf: 'a.pdf', pages: '1-30', page_count: 30, practice: [] }, { aid: 'a02', sections: ['ch13'], pdf: 'b.pdf', pages: '1-20', page_count: 20, practice: [] }], unmapped: [] }
    if (o.label.startsWith('audit:a')) return { aid: o.label.slice(6), findings: o.label.endsWith('a01') ? [{ section: 'ch12', where: '12-1', severity: 'error', problem: '정답 틀림', evidence: 'p.3', edit_proposed: true }] : [], unverified: [], edits_files: o.label.endsWith('a01') ? ['.work/x/audit/edits/a01-quiz.json'] : [] }
    if (o.label === 'audit:check') return { applied: 'EDITS: 1 applied, 0 skipped', joined: true, autocheck: 'AUTOCHECK: OK' } }
  const res = await runScript('exam-audit', { target_html: 'x.html', subject: 's', fix: true }, unitAgent(W, PLAN), { calls: W.calls })
  assert.deepStrictEqual(seen.sort(), ['audit:a01:sonnet', 'audit:a02:sonnet', 'audit:check:haiku', 'audit:map:haiku'])
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 300))
  assert.ok(/수정안을 낸 문제/.test(res.report_markdown) && /정답 틀림/.test(res.report_markdown), '보고서는 스크립트가 만듦')
  const ro = await runScript('exam-audit', { target_html: 'x.html', subject: 's' }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(ro.status, 'issues'); assert.ok(/남은 문제[\s\S]*정답 틀림/.test(ro.report_markdown))
  assert.deepStrictEqual(W.calls.unknownPhases, [])
})

;(async () => {
  let fail = 0
  for (const [n, f] of tests) {
    try { await f(); console.log('ok  ', n) } catch (e) { fail++; console.log('FAIL', n, '\n   ', e.message) }
  }
  // 정적 확인: 하위 워크플로우 안에는 workflow( 호출이 없어야 하고, build/update는 polish·audit·figures를 부르지 않음
  const strip = (n) => fs.readFileSync(path.join(WF, n + '.js'), 'utf8').replace(/\/\/.*$/gm, '').replace(/description: '[^']*'|whenToUse: '[^']*'|detail: '[^']*'/g, '')
  for (const n of ['exam-units', 'exam-polish', 'exam-audit']) {
    if (/\bworkflow\s*\(/.test(strip(n))) { fail++; console.log('FAIL', n, '안에 workflow( 호출이 있음') } else console.log('ok   static: no workflow() in', n)
  }
  for (const n of ['exam-build', 'exam-update']) {
    if (/exam-(polish|audit|figures)/.test(strip(n))) { fail++; console.log('FAIL', n, '가 polish/audit/figures를 참조') } else console.log('ok   static: no polish/audit/figures in', n)
  }
  const units = strip('exam-units').replace(/export const meta = \{[\s\S]*?\n\}\n/, '')
  if (/model: 'opus'/.test(units.replace(/label: `draft:\$\{u\.uid\}`, phase: 'Draft', model: 'opus'/, ''))) { fail++; console.log('FAIL exam-units: 본문 외 Opus 호출') } else console.log('ok   static: exam-units Opus = 본문만')
  console.log(fail ? `WFSIM: ${fail} failures` : `WFSIM: OK (${tests.length + 6} checks)`)
  process.exit(fail ? 1 : 0)
})()
