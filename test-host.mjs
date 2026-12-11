import { apply } from './index.js'

const routes = new Map()
const ctx = {
  logger: { info: (...a) => console.log('[info]', ...a), warn: (...a) => console.warn('[warn]', ...a) },
  webServer: {
    register(route) {
      routes.set(route.path, route)
      return () => routes.delete(route.path)
    },
  },
  effect(fn) {
    return fn()
  },
  get(name) {
    if (name !== 'llm') return undefined
    return {
      listProviders: () => ['fake'],
      listModels: async () => [{ id: 'fake-model' }],
      stream: ({ messages }) => {
        const prompt = messages[0].content[0].text
        let reply
        if (prompt.includes('"headline"')) {
          reply = JSON.stringify({
            headline: '假模型：全球热议颁奖礼与年末促销',
            themes: [{ title: '颁奖礼', detail: '游戏与音乐奖项集中刷屏' }],
            watchlist: ['假期消费', '年度盘点'],
          })
        } else {
          const lines = prompt.split('\n').filter((l) => /^\d+\. /.test(l))
          reply =
            '```json\n' +
            JSON.stringify(lines.map((line) => ({ en: line.replace(/^\d+\. /, ''), zh: `中文:${line.replace(/^\d+\. /, '')}`, note: '测试说明' }))) +
            '\n```'
        }
        const chunks = [
          ...Array.from({ length: Math.ceil(reply.length / 40) }, (_, i) => ({ type: 'text-delta', text: reply.slice(i * 40, i * 40 + 40) })),
          { type: 'finish', reason: { kind: 'stop' } },
        ]
        return (async function* () {
          for (const chunk of chunks) yield chunk
        })()
      },
    }
  },
}

apply(ctx, { regions: ['', 'united-states', 'japan'], count: 5, schedule: { enabled: false } })

const stateHandler = routes.get('/api/local/x-trends/state').handler
const runHandler = routes.get('/api/local/x-trends/run').handler

const fakeRes = () => {
  const out = { status: 0, body: '' }
  return {
    writeHead(status) {
      out.status = status
    },
    end(payload) {
      out.body = payload
    },
    get result() {
      return out
    },
  }
}

const res1 = fakeRes()
await runHandler({ method: 'POST', url: '/api/local/x-trends/run?reason=test' }, res1)
console.log('run ->', res1.result.status, res1.result.body)

for (let i = 0; i < 60; i += 1) {
  await new Promise((r) => setTimeout(r, 1000))
  const res2 = fakeRes()
  stateHandler({ method: 'GET', url: '/api/local/x-trends/state' }, res2)
  const payload = JSON.parse(res2.result.body)
  if (!payload.running && payload.state) {
    const s = payload.state
    console.log('done in', s.durationMs, 'ms; regions', s.regions.length, 'errors', s.errors.length)
    console.log('model', s.model, 'translateNote', s.translateNote)
    console.log('region0', s.regions[0]?.name, s.regions[0]?.items.slice(0, 3))
    console.log('summary', JSON.stringify(s.summary))
    console.log('markdown', s.markdownPath)
    break
  }
  if (i === 59) console.log('timeout waiting')
}