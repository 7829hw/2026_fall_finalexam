// 워크플로우 제어 흐름 시뮬레이션 테스트(실제 모델 호출 없음).
// usage: node tools/tests/wf_sim.js
// 가짜 agent()/parallel()/pipeline()/workflow()로 .claude/workflows/*.js 를 그대로 실행하고, 그림 파일 상태는 메모리 모델로 흉내 냄.
// 확인: 1단계 중첩만 사용, 모델 배정(1차 그림=Haiku, 본문=Opus, 대조=Sonnet, 게이트=Haiku), 승격 규칙, 본문∥그림 동시 실행,
//       같은 그림을 두 에이전트가 동시에 맡지 않음, 검증 안 된 그림이면 게이트 중단, 재개·기존 방식 초안 재사용, 퀴즈 등급 배정·누락 승격.
// 이 테스트는 정적 시뮬레이션일 뿐 실제 Workflow 런타임 실행을 대신하지 않음.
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
// 런타임 의미론 흉내: parallel = 장벽, 실패한 thunk는 null / pipeline = 항목별 단계 순차, 항목끼리 동시, 단계 throw → null
const parallel = async (thunks) => Promise.all(thunks.map(t => Promise.resolve().then(t).catch(() => null)))
const pipeline = async (items, ...stages) => Promise.all(items.map(async (it, i) => {
  let v = it
  for (let k = 0; k < stages.length; k++) { try { v = await stages[k](k === 0 ? it : v, it, i) } catch (e) { console.error('stage error', e); return null } }
  return v
}))

function runScript(name, args, agent, opts = {}) {
  const { meta, fn } = load(name)
  const calls = opts.calls
  const phases = []
  const wf = opts.nested
    ? async () => { throw new Error('workflow() nesting: only one level allowed') }   // 실제 런타임: 자식 안의 workflow()는 throw
    : async (n, a) => {
        const nm = typeof n === 'string' ? n : path.basename(n.scriptPath, '.js')
        calls.workflows.push(nm)
        if (opts.childStub && opts.childStub[nm]) return opts.childStub[nm](a)
        return runScript(nm, a, agent, { ...opts, nested: true })
      }
  const metaPhases = new Set((meta.phases || []).map(p => p.title))
  const ph = (t) => { phases.push(t); if (!metaPhases.has(t)) calls.unknownPhases.push(`${name}:${t}`) }
  const ag = (prompt, o) => { if (o.phase && !metaPhases.has(o.phase)) calls.unknownPhases.push(`${name}:${o.phase}`); return agent(prompt, o) }
  return fn(args, ag, parallel, pipeline, ph, (m) => calls.logs.push(m), wf, { total: null, spent: () => 0, remaining: () => Infinity })
}

// ---------------- 그림·단위 상태 모델 ----------------
function World(cfg) {
  const W = { units: {}, calls: { agents: [], workflows: [], logs: [], unknownPhases: [] }, inflight: new Map(), overlaps: [], timeline: [] }
  for (const u of cfg.units) W.units[u.uid] = { draft: !!u.draft, verify: u.verify || null, manifest: !!u.manifest, figs: {}, requests: [], verifyRounds: 0, cfg: u }
  for (const u of cfg.units) for (const f of (u.figs || [])) W.units[u.uid].figs[f.id] = { status: f.status || 'todo', attempts: f.attempts || 0, tier: f.tier || 'haiku', difficulty: f.difficulty || 'low',
    issues: [], feedback_semantic: false, placed: true, placement: 'placed', script: f.script || {}, models: [], verifies: 0, reviews: 0 }
  W.fstate = (uid) => {
    const U = W.units[uid]; const figures = {}
    for (const [id, f] of Object.entries(U.figs)) {
      const kinds = f.issues.map(i => i.kind)
      const SEM = ['semantic', 'data', 'relation', 'arrow', 'axis'], LAY = ['layout', 'overflow', 'clip', 'overlap', 'contrast', 'syntax', 'style', 'caption']
      const MIN = LAY.concat(['missing', 'text'])
      figures[id] = { minor_only: kinds.length > 0 && kinds.every(k => MIN.includes(k)), status: f.status, tier: f.feedback_semantic ? 'opus' : f.tier, tier_reason: [], difficulty: f.difficulty, attempts: f.attempts, issue_kinds: kinds,
        semantic_issue: kinds.some(k => SEM.includes(k)), layout_only: kinds.length > 0 && kinds.every(k => LAY.includes(k)), feedback_semantic: f.feedback_semantic,
        issues: f.issues, placement: f.placement, placed: f.placed }
    }
    const ready = U.manifest ? Object.values(U.figs).every(f => ['verified', 'omitted'].includes(f.status)) && !U.requests.length : true
    return { uid, manifest: U.manifest, legacy: !U.manifest, figures, errors: [], pending_requests: U.requests.length, counts: {}, batches: [], source_changed: [], ready }
  }
  W.wfstate = () => {
    const units = {}
    for (const [uid, U] of Object.entries(W.units)) {
      const s = W.fstate(uid)
      units[uid] = { draft: U.draft, verify: U.verify, figures: { manifest: U.manifest, legacy: !U.manifest, ready: s.ready, errors: [], counts: {}, need_work: Object.entries(U.figs).filter(([, f]) => !['verified', 'omitted'].includes(f.status)).map(([k]) => k), source_changed: [], tiers: { opus: [] } } }
    }
    return JSON.stringify({ plan: true, units, figures_ready: Object.values(units).every(u => u.figures.ready) })
  }
  return W
}
const idsIn = (p) => { const m = p.match(/맡은 그림: ([A-Za-z0-9_, -]+)/); return m ? m[1].split(',').map(s => s.trim()).filter(Boolean) : [] }
const uidIn = (label) => (label.match(/:(u\d+)/) || [])[1]

function unitAgent(W, plan) {
  return async (prompt, o) => {
    const L = o.label; W.calls.agents.push({ label: L, model: o.model, phase: o.phase, t: W.timeline.length })
    const start = W.timeline.length; W.timeline.push(['start', L])
    const ids = /^fig:(build|repair|verify|review)/.test(L) ? idsIn(prompt) : []
    const uid = uidIn(L)
    for (const id of ids) { if (W.inflight.has(id)) W.overlaps.push(`${id}: ${W.inflight.get(id)} & ${L}`); W.inflight.set(id, L) }
    await sleep(L.startsWith('draft') ? 30 : 5)
    let out
    try {
      if (L.startsWith('scout')) out = { ok: true, scope_confirmed: true, scope_text: 's', hero: plan.hero, page_title: plan.page_title, update: plan.update, chapters: plan.chapters, units: plan.units, state_json: W.wfstate(), resumed: false }
      else if (L.startsWith('discover')) { W.units[uid].manifest = true; out = { ok: true, uid, figures: Object.keys(W.units[uid].figs).length, validate: 'MANIFEST: OK (n figures)' } }
      else if (L.startsWith('fig:state')) {
        const U = W.units[uid]
        if (/merge-requests/.test(prompt) && !/요청 병합 안 함/.test(prompt)) {
          for (const r of U.requests) {
            if (r.kind === 'new') U.figs[r.id] = { status: 'todo', attempts: 0, tier: 'haiku', difficulty: 'low', issues: [], feedback_semantic: false, placed: true, placement: 'placed', script: {}, models: [], verifies: 0, reviews: 0 }
            if (r.kind === 'fix') { const f = U.figs[r.id]; f.feedback_semantic = f.feedback_semantic || !!r.semantic; f.status = 'stale' }
          }
          U.requests = []
        }
        const f = W.fstate(uid), s = {}
        s[uid] = { manifest: f.manifest, ready: f.ready, errors: f.errors, pending_requests: f.pending_requests,
          figures: Object.fromEntries(Object.entries(f.figures).map(([k, v]) => [k, [v.status, v.tier, v.difficulty, v.attempts, (v.layout_only ? 'L' : '') + (v.minor_only ? 'M' : '') + (v.semantic_issue ? 'S' : '') + (v.feedback_semantic ? 'F' : '')]])) }
        out = { state_json: JSON.stringify(s) }
      } else if (/^fig:(build|repair)/.test(L)) {
        for (const id of ids) { const f = W.units[uid].figs[id]; f.attempts++; f.models.push(`${L.split(':')[1]}:${o.model}`); f.status = 'built'; f.issues = [] }
        out = { results: ids.map(id => ({ id, status: 'built' })) }
      } else if (L.startsWith('fig:verify')) {
        for (const id of ids) {
          const f = W.units[uid].figs[id]; f.verifies++; f.models.push(`verify:${o.model}`)
          const plan_ = (f.script.verify || [])[f.verifies - 1] || 'pass'
          if (plan_ === 'pass') { f.status = (f.tier === 'opus' || f.feedback_semantic) ? 'needs_review' : 'verified'; f.issues = [] }
          else if (plan_ === 'unsure') { f.status = o.model === 'opus' ? 'verified' : 'unsure' }
          else { f.status = 'failed'; f.issues = [{ kind: plan_, detail: 'x' }] }
        }
        out = { results: ids.map(id => ({ id, status: W.units[uid].figs[id].status })) }
      } else if (L.startsWith('fig:review')) {
        for (const id of ids) {
          const f = W.units[uid].figs[id]; f.reviews++; f.models.push(`review:${o.model}`)
          const r = (f.script.review || [])[f.reviews - 1] || 'pass'
          if (r === 'pass') { f.status = 'verified'; f.issues = [] } else { f.status = 'review_failed'; f.issues = [{ kind: 'data', detail: 'x' }] }
        }
        out = { results: ids.map(id => ({ id, status: 'x' })) }
      } else if (L.startsWith('draft')) {
        const U = W.units[uid]; U.draft = true
        for (const r of (U.cfg.draftRequests || [])) U.requests.push(r)
        out = { status: 'done', uid }
      } else if (L.startsWith('verify:')) {
        const U = W.units[uid]; U.verifyRounds++
        const reqs = (U.cfg.verifyRequests || [])[U.verifyRounds - 1] || []
        reqs.forEach(r => U.requests.push(r))
        U.verify = 'pass'
        out = { status: 'pass', uid, pages_checked: [], issues: [], unverified: [], unresolved: [], figure_requests: reqs.length }
      } else if (L.startsWith('gate')) out = { state_json: W.wfstate(), figcheck: Object.keys(W.units).map(u => `${u}: FIGCHECK: OK`) }
      else if (L === 'assemble') out = { ok: true, assemble: 'ASSEMBLE: OK', lint: 'LINT: OK', figcheck: 'FIGCHECK: OK', sections: [] }
      else if (L === 'polish:prepare') out = { ok: true, units: [{ id: 'ch12', bytes: 1 }], progress_json: '{"done":[]}' }
      else if (L.startsWith('integrator')) out = { complete: true, done: ['ch12'], remaining: [], guard: [] }
      else if (L.startsWith('polish:check')) out = { all_guard_ok: true, joined: true, guard: [], tonelint: 'TONE: 0건', factdiff: '사라진 토큰 0개', lint: 'LINT: OK' }
      else if (L === 'index-card') out = 'ok'
      else if (W.auditAgent) out = await W.auditAgent(prompt, o)
      else throw new Error('unexpected agent ' + L)
    } finally { for (const id of ids) W.inflight.delete(id); W.timeline.push(['end', L, start]) }
    return out
  }
}
const overlap = (W, a, b) => { // a·b 라벨 접두의 에이전트가 시간상 겹쳤는지
  const iv = (p) => W.timeline.filter(e => e[0] === 'end' && e[1].startsWith(p)).map(e => [e[2], W.timeline.indexOf(e)])
  return iv(a).some(([s1, e1]) => iv(b).some(([s2, e2]) => s1 < e2 && s2 < e1))
}

const PLAN = { hero: { d: '범위', line: 'l', scope: '12장' }, page_title: 't', chapters: [{ id: 'ch12', num: '12', title: 't', nav: '12장', nav_small: 's', fig_prefix: '12', units: ['u01', 'u02'] }],
  units: ['u01', 'u02'].map(uid => ({ uid, chapter_id: 'ch12', title: 't', kind: 'new', pdf: 'a.pdf', pages: '1-30', page_count: 30, subsections: [], practice: [], transcripts: [] })) }
const BASE = { subject: '테스트', target_html: 'test_finalexam.html', workdir: '.work/test' }
const tests = []
const test = (n, f) => tests.push([n, f])

// ---------- 1. 전체 흐름: build → units(1단계) → polish → audit, 그림 승격 규칙 ----------
test('build 전체 흐름·모델 배정·승격·동시성', async () => {
  const W = World({ units: [
    { uid: 'u01', figs: [
      { id: 'A', difficulty: 'low' },
      { id: 'B', difficulty: 'high', tier: 'opus', script: { review: ['fail', 'pass'] } },        // 사전 상위 검토, 1차 검토 실패 → Opus 수리
      { id: 'C', difficulty: 'low', script: { verify: ['overflow', 'pass'] } },                  // 레이아웃 실패 → Haiku 수리
      { id: 'D', difficulty: 'mid', script: { verify: ['semantic', 'pass'] } },                  // 의미 오류 → Opus 수리
      { id: 'E', difficulty: 'low', script: { verify: ['unsure', 'pass'] } },                    // 판단 불가 → Opus 검증
      { id: 'H', difficulty: 'low', script: { verify: ['missing', 'pass'] } }],                  // 구성 요소 누락 → 첫 수리는 Haiku                   // 판단 불가 → Opus 검증
      draftRequests: [{ kind: 'new', id: 'F' }],
      verifyRequests: [[{ kind: 'fix', id: 'A', semantic: true }]] },                           // 원자료 검증자 의미 지적 → Opus 재작성 + 상위 검토
    { uid: 'u02', figs: [{ id: 'G' }] }] })
  W.auditAgent = auditStub()
  const res = await runScript('exam-build', { ...BASE, add_index_card: true }, unitAgent(W, PLAN), { calls: W.calls })
  assert.deepStrictEqual(W.calls.workflows, ['exam-units', 'exam-polish', 'exam-audit'], 'exam-build는 하위 워크플로우를 1단계로만 부름')
  assert.ok(!W.calls.workflows.includes('exam-figures'), 'exam-figures 중첩 호출 없음')
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 400))
  assert.deepStrictEqual(W.calls.unknownPhases, [], 'phase 이름이 meta와 일치')
  const by = (p) => W.calls.agents.filter(a => a.label.startsWith(p))
  const models = (p) => [...new Set(by(p).map(a => a.model))]
  assert.deepStrictEqual(models('scout'), ['haiku']); assert.deepStrictEqual(models('discover'), ['haiku'])
  assert.deepStrictEqual(models('draft'), ['opus']); assert.deepStrictEqual(models('verify:'), ['sonnet'])
  assert.deepStrictEqual(models('gate'), ['haiku']); assert.deepStrictEqual(models('fig:state'), ['haiku'])
  assert.deepStrictEqual(models('assemble'), ['haiku']); assert.deepStrictEqual(models('index-card'), ['haiku'])
  assert.deepStrictEqual(models('integrator'), ['opus'])
  const F = W.units.u01.figs
  for (const [id, f] of Object.entries({ ...F, ...W.units.u02.figs })) assert.strictEqual(f.models[0], 'build:haiku', `${id} 1차 작성은 Haiku (${f.models})`)
  assert.ok(F.B.models.includes('review:opus') && F.B.models.includes('repair:opus'), 'B: 사전 Opus 검토 → 실패 시 Opus 수리 ' + F.B.models)
  assert.ok(F.C.models.includes('repair:haiku') && !F.C.models.some(m => m.endsWith(':opus')), 'C: 레이아웃 실패는 Haiku 수리 ' + F.C.models)
  assert.ok(F.D.models.includes('repair:opus'), 'D: 의미 오류는 Opus 수리 ' + F.D.models)
  assert.ok(F.E.models.includes('verify:opus'), 'E: 판단 불가는 Opus 검증 ' + F.E.models)
  assert.ok(F.H.models.includes('repair:haiku') && !F.H.models.some(m => m.endsWith(':opus')), 'H: 누락 첫 수리는 Haiku ' + F.H.models)
  assert.ok(F.A.models.includes('build:opus') && F.A.models.includes('review:opus'), 'A: 원자료 검증자 의미 지적 → Opus 재작성·상위 검토 ' + F.A.models)
  assert.ok(F.F && F.F.status === 'verified' && F.F.models[0] === 'build:haiku', '본문 작성자 요청 그림 F 생성·검증')
  for (const f of Object.values(F)) {  // 모든 작성·수리 뒤에는 다른 에이전트의 검증이 따름
    const builds = f.models.filter(m => /^(build|repair)/.test(m)).length, ver = f.models.filter(m => m.startsWith('verify')).length
    assert.ok(ver >= builds, '작성마다 독립 검증 ' + f.models)
  }
  assert.ok(overlap(W, 'draft:u01', 'fig:build:u01'), '본문 초안(Opus)과 그림 작성(Haiku)이 동시에 실행됨')
  assert.deepStrictEqual(W.overlaps, [], '같은 그림을 두 에이전트가 동시에 맡지 않음')
  assert.ok(res.metrics.units.calls.haiku > res.metrics.units.calls.opus, '호출 수 지표')
})

// ---------- 2. 반복 실패 → 시도 상한 → 게이트 중단(성공 처리 안 함) ----------
test('그림이 끝내 실패하면 게이트에서 중단', async () => {
  const W = World({ units: [{ uid: 'u01', figs: [{ id: 'X', script: { verify: Array(20).fill('overflow') } }] }, { uid: 'u02', figs: [] }] })
  const res = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'stopped'); assert.strictEqual(res.stage, 'figures')
  const X = W.units.u01.figs.X
  assert.ok(X.attempts <= 4, '시도 상한 ' + X.attempts)
  const rep = X.models.filter(m => m.startsWith('repair'))
  assert.ok(rep.includes('repair:haiku') && rep.includes('repair:opus'), '레이아웃 반복 실패 → Opus 승격 ' + X.models)
})

// ---------- 3. 재개: 끝난 단위·검증된 그림은 다시 만들지 않음 ----------
test('재개 시 완료된 초안·그림 재사용', async () => {
  const W = World({ units: [
    { uid: 'u01', draft: true, verify: 'pass', manifest: true, figs: [{ id: 'A', status: 'verified', attempts: 1 }] },
    { uid: 'u02', draft: true, verify: 'pass', manifest: true, figs: [{ id: 'G', status: 'failed', attempts: 1, script: { verify: ['pass'] } }] }] })
  W.units.u02.figs.G.issues = [{ kind: 'layout' }]
  const res = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 300))
  const L = W.calls.agents.map(a => a.label)
  assert.ok(!L.some(l => l.startsWith('draft')), '초안 재작성 없음'); assert.ok(!L.some(l => l.startsWith('discover')), '명세 재작성 없음')
  assert.ok(!L.some(l => l.startsWith('fig:build:u01') || l.startsWith('fig:verify:u01')), '검증된 그림 재사용')
  assert.ok(L.some(l => l.startsWith('fig:repair:u02:G')), '실패한 그림만 다시')
})

// ---------- 4. 기존 방식 초안(manifest 없음)은 그림 단계 없이 사용 ----------
test('기존 방식 작업 폴더 호환', async () => {
  const W = World({ units: [{ uid: 'u01', draft: true, verify: 'pass', manifest: false }, { uid: 'u02', draft: true, verify: 'pass', manifest: false }] })
  const res = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'ok')
  assert.ok(!W.calls.agents.some(a => /^(discover|fig:|draft)/.test(a.label)), '그림·초안 에이전트 없음')
})

// ---------- 5. dry_run, stage:figures(exam-figures 진입점) ----------
test('dry_run은 조사만', async () => {
  const W = World({ units: [{ uid: 'u01' }, { uid: 'u02' }] })
  const res = await runScript('exam-units', { ...BASE, dry_run: true }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'dry_run'); assert.deepStrictEqual(W.calls.agents.map(a => a.label), ['scout'])
})
test('exam-figures → exam-units(stage:figures) 1단계, 본문 단계 없음', async () => {
  const W = World({ units: [{ uid: 'u01', draft: true, verify: 'pass', manifest: true, figs: [{ id: 'A', status: 'stale', attempts: 1 }] }, { uid: 'u02', draft: true, verify: 'pass', manifest: true, figs: [] }] })
  const res = await runScript('exam-figures', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.deepStrictEqual(W.calls.workflows, ['exam-units'])
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 300))
  assert.ok(!W.calls.agents.some(a => /^(draft|verify:|gate)/.test(a.label)))
  assert.strictEqual(W.units.u01.figs.A.status, 'verified')
})
test('exam-units 안에서는 workflow()를 부르지 않음(중첩 시 오류 없이 동작)', async () => {
  const W = World({ units: [{ uid: 'u01', figs: [{ id: 'A' }] }, { uid: 'u02', figs: [] }] })
  const res = await runScript('exam-units', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls, nested: true })
  assert.strictEqual(res.status, 'ok')
})

// ---------- 리뷰 회귀: 배치 안 된 새 그림, 빈 대상, FIGCHECK 줄 누락 ----------
test('초안 재사용 + 배치 안 된 그림 → Opus 자리 배치 후 원자료 대조 다시', async () => {
  const W = World({ units: [
    { uid: 'u01', draft: true, verify: 'pass', manifest: true, figs: [{ id: 'A', status: 'verified', attempts: 1 }, { id: 'N', status: 'todo' }] },
    { uid: 'u02', draft: true, verify: 'pass', manifest: true, figs: [] }] })
  W.units.u01.figs.N.placed = false
  const base = unitAgent(W, PLAN)
  const ag = async (p, o) => {
    if (o.label.startsWith('draft:place')) { W.units.u01.figs.N.placed = true; W.calls.agents.push({ label: o.label, model: o.model }); return 'ok' }
    const r = await base(p, o)
    if (o.label.startsWith('fig:state')) { const s = JSON.parse(r.state_json); const x = s[uidIn(o.label)]
      x.errors = Object.entries(W.units[uidIn(o.label)].figs).filter(([, f]) => !f.placed).map(([k]) => `manifest 그림 ${k}가 본문에 배치되지 않음`); r.state_json = JSON.stringify(s) }
    return r
  }
  const res = await runScript('exam-units', { ...BASE }, ag, { calls: W.calls })
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 300))
  const L = W.calls.agents.map(a => `${a.label}:${a.model}`)
  assert.ok(L.includes('draft:place:u01:opus'), '자리 배치는 Opus ' + L.join(','))
  assert.ok(L.some(l => l.startsWith('verify:u01')), '본문이 바뀐 단위는 원자료 대조를 다시 받음')
  assert.ok(!L.some(l => l.startsWith('verify:u02')), '안 바뀐 단위는 재사용')
})
test('stage:figures 대상 없음 → ok 아님', async () => {
  const W = World({ units: [{ uid: 'u01', manifest: true, figs: [] }, { uid: 'u02', manifest: true, figs: [] }] })
  const res = await runScript('exam-units', { ...BASE, stage: 'figures', fig_uids: ['u99'] }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'stopped')
})
test('게이트: manifest 단위의 FIGCHECK 줄이 없으면 중단', async () => {
  const W = World({ units: [{ uid: 'u01', figs: [{ id: 'A' }] }, { uid: 'u02', figs: [] }] })
  const base = unitAgent(W, PLAN)
  const res = await runScript('exam-units', { ...BASE }, async (p, o) => { const r = await base(p, o); if (o.label === 'gate') r.figcheck = ['u02: FIGCHECK: OK']; return r }, { calls: W.calls })
  assert.strictEqual(res.status, 'stopped'); assert.strictEqual(res.stage, 'figures')
})

// ---------- 6. exam-audit: 퀴즈 등급 배정, 누락·escalate 승격, 문체·HTML 기본 Haiku ----------
function auditStub(opt = {}) {
  const Q = [['q-quiz-001-a', 'quiz', '12장 · t', 'haiku', []], ['q-quiz-002-b', 'quiz', '12장 · t', 'opus', ['calc']],
    ['q-quiz-003-c', 'quiz', '12장 · t', 'unsure', ['negative-choice']], ['q-quiz-004-d', 'quiz', '12장 · t', 'haiku', ['choice']],
    ['q-quiz-005-e', 'quiz', '12장 · t', 'unsure', []]]
  const S = { jobs: [] }
  const f = async (prompt, o) => {
    const L = o.label
    if (L === 'audit:map') return { ok: true, sections: ['ch12', 'quiz'], units: [{ aid: 'u01', sections: ['ch12'], pdf: 'a.pdf', pages: '1-30', page_count: 30, practice: [], transcripts: [] }], quiz_layout: '#quiz', unmapped: [], quiz_groups: [{ group: '12장 · t', aids: ['u01'] }] }
    if (L.startsWith('audit:snapshot')) return { ok: true, sections: ['ch12', 'quiz'], quiz_compact: JSON.stringify(Q) }
    if (L.startsWith('quiz:classify')) return { items: [{ qid: 'q-quiz-001-a', tier: 'haiku', category: '용어' }, { qid: 'q-quiz-003-c', tier: 'haiku', category: '단순' }, { qid: 'q-quiz-004-d', tier: 'opus', category: '개념 비교' }] }
    if (L === 'audit:report') return { markdown: '# r' }
    const qids = (prompt.match(/검증 ID\): ([^\n]+)/) || [])[1]
    S.jobs.push({ label: L, model: o.model, qids: qids ? qids.split(', ') : [] })
    const base = { dim: L.split('-')[0].split('#')[0], scope: 's', checks_run: [], findings: [], unverified: [] }
    if (L.startsWith('quiz-')) {
      const ids = qids.split(', ')
      if (o.model === 'haiku' && !L.includes('-esc')) return { ...base, quiz_checked: ids.filter(q => q !== 'q-quiz-003-c').map(q => ({ qid: q, verdict: 'ok' })), escalate: [{ item: 'q-quiz-003-c', reason: '복수 정답 가능' }] }
      return { ...base, quiz_checked: ids.map(q => ({ qid: q, verdict: 'ok' })) }
    }
    if (L.startsWith('style') && o.model === 'haiku') return { ...base, escalate: opt.noStyleEsc ? [] : [{ item: '장별 깊이', section: 'ch12', reason: '정성 판단' }] }
    return base
  }
  f.S = S
  return f
}
test('exam-audit 모델 배정·퀴즈 승격·커버리지', async () => {
  const W = World({ units: [] }); const A = auditStub(); W.auditAgent = A
  const res = await runScript('exam-audit', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  const J = A.S.jobs
  const m = (p) => J.filter(j => j.label.startsWith(p)).map(j => `${j.label.split('#')[0]}:${j.model}`)
  assert.deepStrictEqual(m('content'), ['content-u01:sonnet'])
  assert.ok(m('style').includes('style:haiku') && m('style').includes('style-esc:opus'), 'Style 기본 Haiku, 정성 판단 승격 Opus ' + m('style'))
  assert.deepStrictEqual(m('html'), ['html:haiku'])
  const qh = J.find(j => j.label.startsWith('quiz-u01-haiku')), qo = J.find(j => j.label.startsWith('quiz-u01-opus'))
  assert.deepStrictEqual(qh.qids.sort(), ['q-quiz-001-a', 'q-quiz-003-c'], '단순 문제만 Haiku')
  assert.deepStrictEqual(qo.qids.sort(), ['q-quiz-002-b', 'q-quiz-004-d', 'q-quiz-005-e'], '계산·분류 상향·분류 누락은 Opus')
  const esc = J.find(j => j.label.startsWith('quiz-u01-haiku1-esc'))
  assert.ok(esc && esc.model === 'opus' && esc.qids.join() === 'q-quiz-003-c', 'Haiku가 올린 문제는 Opus 독립 검증')
  assert.deepStrictEqual(res.coverage_gaps, [], '모든 퀴즈 검증 완료 ' + JSON.stringify(res.coverage_gaps))
  assert.strictEqual(res.status, 'ok')
  assert.deepStrictEqual(W.calls.unknownPhases, [])
})
test('exam-audit: 결과 없는 퀴즈는 성공 처리하지 않음', async () => {
  const W = World({ units: [] }); const A = auditStub({ noStyleEsc: true })
  W.auditAgent = async (p, o) => (o.label.startsWith('quiz-') && o.model === 'opus') ? { dim: 'quiz', scope: 's', checks_run: [], findings: [], unverified: [], quiz_checked: [] } : A(p, o)
  const res = await runScript('exam-audit', { ...BASE }, unitAgent(W, PLAN), { calls: W.calls })
  assert.strictEqual(res.status, 'issues'); assert.ok(res.coverage_gaps.some(g => /검증 결과/.test(g)), JSON.stringify(res.coverage_gaps))
})

// ---------- 7. exam-update도 같은 1단계 구조 ----------
test('exam-update 1단계 구조', async () => {
  const W = World({ units: [{ uid: 'u01', figs: [{ id: 'A' }] }, { uid: 'u02', figs: [] }] }); W.auditAgent = auditStub({ noStyleEsc: true })
  const P2 = { ...PLAN, update: { new_chapters: ['ch12'] } }
  const agent = unitAgent(W, P2)
  const wrapped = async (p, o) => o.label === 'splice' ? { ok: true, assemble: 'ASSEMBLE: OK (splice)', lint: 'LINT: OK', figcheck: 'FIGCHECK: OK', factdiff: '사라진 토큰 0개' } : agent(p, o)
  const orig = W.wfstate
  const res = await runScript('exam-update', { ...BASE, update_note: '12장 추가' }, async (p, o) => {
    if (o.label === 'scout') { const r = await wrapped(p, o); r.update = { new_chapters: ['ch12'] }; return r }
    return wrapped(p, o)
  }, { calls: W.calls })
  assert.deepStrictEqual(W.calls.workflows, ['exam-units', 'exam-polish', 'exam-audit'])
  assert.strictEqual(res.status, 'ok', JSON.stringify(res).slice(0, 300))
  assert.ok(W.calls.agents.some(a => a.label.startsWith('fig:build:u01') && a.model === 'haiku'))
})

;(async () => {
  let fail = 0
  for (const [n, f] of tests) {
    try { await f(); console.log('ok  ', n) } catch (e) { fail++; console.log('FAIL', n, '\n   ', e.message) }
  }
  // 정적 확인: exam-units/polish/audit 스크립트에는 workflow( 호출이 없어야 함(1단계 중첩 제한)
  for (const n of ['exam-units', 'exam-polish', 'exam-audit']) {
    const s = fs.readFileSync(path.join(WF, n + '.js'), 'utf8').replace(/\/\/.*$/gm, '')
    if (/\bworkflow\s*\(/.test(s)) { fail++; console.log('FAIL', n, '안에 workflow( 호출이 있음') } else console.log('ok   static: no workflow() in', n)
  }
  console.log(fail ? `WFSIM: ${fail} failures` : `WFSIM: OK (${tests.length + 3} checks)`)
  process.exit(fail ? 1 : 0)
})()
