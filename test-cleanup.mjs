import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { apply, purgeOldData } from './index.js'

const dir = await mkdtemp(path.join(tmpdir(), 'x-trends-cleanup-'))
const current = path.join(dir, 'x-trends-2026-12-11.md')
const old1 = path.join(dir, 'x-trends-2026-12-09.md')
const old2 = path.join(dir, 'x-trends-2026-12-10.md')
const stateFile = path.join(dir, 'state.json')
const logFile = path.join(dir, 'debug.log')

await writeFile(current, '# today\n', 'utf8')
await writeFile(old1, '# old1\n', 'utf8')
await writeFile(old2, '# old2\n', 'utf8')
await writeFile(stateFile, JSON.stringify({ date: '2026-12-11' }), 'utf8')
await writeFile(logFile, Array.from({ length: 300 }, (_, i) => `line ${i}`).join('\n'), 'utf8')
// 一个不该被动的无关文件
await writeFile(path.join(dir, 'notes.txt'), 'keep me', 'utf8')

// 1) 默认清理：删旧存档、保留当前与 state.json、日志截断到 200 行
const r1 = await purgeOldData(dir, current, { logs: true, logKeepLines: 200 })
assert.deepEqual(r1.removed.sort(), ['x-trends-2026-12-09.md', 'x-trends-2026-12-10.md'])
assert.equal(r1.logTrimmed, true)
const left = (await readdir(dir)).sort()
assert.deepEqual(left, ['debug.log', 'notes.txt', 'state.json', 'x-trends-2026-12-11.md'])
assert.equal((await readFile(logFile, 'utf8')).split('\n').length, 200)
assert.equal(await readFile(current, 'utf8'), '# today\n')
assert.equal(await readFile(stateFile, 'utf8'), JSON.stringify({ date: '2026-12-11' }))

// 2) keepPath 用相对/规范化路径也能正确保留当前
await writeFile(old1, '# old1 again\n', 'utf8')
const r2 = await purgeOldData(dir, path.relative(process.cwd(), current), { logs: false })
assert.deepEqual(r2.removed, ['x-trends-2026-12-09.md'])
assert.equal(r2.logTrimmed, false)
assert.ok((await readdir(dir)).includes('x-trends-2026-12-11.md'))

// 3) logs:false 不动日志
const before = await readFile(logFile, 'utf8')
await purgeOldData(dir, current, { logs: false })
assert.equal(await readFile(logFile, 'utf8'), before)

// 4) 没有 keepPath 时删除全部存档（仍保留 state.json / 无关文件）
await writeFile(old1, '# old1 again\n', 'utf8')
await writeFile(old2, '# old2 again\n', 'utf8')
const r4 = await purgeOldData(dir, '', { logs: false })
assert.deepEqual(r4.removed.sort(), ['x-trends-2026-12-09.md', 'x-trends-2026-12-10.md', 'x-trends-2026-12-11.md'])
assert.ok((await readdir(dir)).includes('state.json'))
assert.ok((await readdir(dir)).includes('notes.txt'))

// 5) 目录不存在时优雅返回
const r5 = await purgeOldData(path.join(dir, 'nope'), '', {})
assert.deepEqual(r5, { removed: [], logTrimmed: false })

await rm(dir, { recursive: true, force: true })
console.log('test-cleanup: purge old archives, keep current/state, trim log, relative keepPath, logs toggle, missing dir passed')

// ── 集成：真实 run() 路径 + 延迟清理（fetch 打桩，离线） ──────────────────────
let fixture = ''
try {
  fixture = await readFile(new URL('./fixture-us.html', import.meta.url), 'utf8')
} catch {
  console.log('test-cleanup-run: skipped (fixture-us.html absent)')
}
if (fixture) {
  const home = await mkdtemp(path.join(tmpdir(), 'x-trends-home-'))
  const prevHome = process.env.DSH_HOME
  const prevFetch = globalThis.fetch
  process.env.DSH_HOME = home
  globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => fixture })
  const store = path.join(home, 'x-trends')
  await mkdir(store, { recursive: true })
  const oldMd = path.join(store, 'x-trends-2020-01-01.md')
  await writeFile(oldMd, '# ancient\n', 'utf8')

  const routes = new Map()
  const ctx = {
    logger: { info() {}, warn() {} },
    webServer: { register(r) { routes.set(r.path, r); return () => routes.delete(r.path) } },
    effect(fn) { return fn() },
    get() { return undefined },
  }
  const fakeRes = () => {
    const out = { status: 0, body: '' }
    return { writeHead(s) { out.status = s }, end(p) { out.body = p }, get result() { return out } }
  }
  apply(ctx, {
    regions: ['united-states'], count: 3, translate: false, summarize: false,
    schedule: { enabled: false }, cleanup: { enabled: true, delayMs: 400, logs: false }, output: { dir: '' },
  })
  const runHandler = routes.get('/api/local/x-trends/run').handler
  const stateHandler = routes.get('/api/local/x-trends/state').handler
  await runHandler({ method: 'POST', url: '/api/local/x-trends/run?reason=test' }, fakeRes())

  let payload = null
  for (let i = 0; i < 50; i += 1) {
    await new Promise((r) => setTimeout(r, 100))
    const res = fakeRes()
    stateHandler({ method: 'GET', url: '/api/local/x-trends/state' }, res)
    payload = JSON.parse(res.result.body)
    if (!payload.running && payload.state) break
  }
  assert.ok(payload?.state, 'run should finish')
  const keep = payload.state.markdownPath
  // 新数据刚显示完，旧数据应仍在（延迟清理尚未触发）
  assert.ok((await readdir(store)).includes('x-trends-2020-01-01.md'), 'old data must survive until delay elapses')
  await new Promise((r) => setTimeout(r, 700))
  const after = await readdir(store)
  assert.ok(!after.includes('x-trends-2020-01-01.md'), 'old archive should be purged after delay')
  assert.ok(after.includes(path.basename(keep)), 'current archive must remain')
  assert.ok(after.includes('state.json'), 'state.json must remain')

  globalThis.fetch = prevFetch
  if (prevHome === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = prevHome
  await rm(home, { recursive: true, force: true })
  console.log('test-cleanup-run: delayed purge after new data displayed, current/state kept passed')
}