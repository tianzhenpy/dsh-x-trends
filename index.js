/**
 * dsh-x-trends (Host) — 每天抓取 getdaytrends 的 X 全球热榜，翻译成中文并用 AI 总结，
 * 写出 Markdown，并通过 HTTP 路由给 Web 面板提供数据。
 */
import { appendFile, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

export const name = 'dsh-x-trends'
export const inject = ['webServer']

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

/** 数据源区域；worldwide 用空 slug，不计入国家覆盖数。 */
export const REGIONS = [
  { slug: '', name: '全球' },
  { slug: 'united-states', name: '美国' },
  { slug: 'japan', name: '日本' },
  { slug: 'united-kingdom', name: '英国' },
  { slug: 'korea', name: '韩国' },
  { slug: 'india', name: '印度' },
  { slug: 'indonesia', name: '印度尼西亚' },
  { slug: 'brazil', name: '巴西' },
  { slug: 'mexico', name: '墨西哥' },
  { slug: 'canada', name: '加拿大' },
  { slug: 'australia', name: '澳大利亚' },
  { slug: 'france', name: '法国' },
  { slug: 'germany', name: '德国' },
  { slug: 'spain', name: '西班牙' },
  { slug: 'italy', name: '意大利' },
  { slug: 'netherlands', name: '荷兰' },
  { slug: 'belgium', name: '比利时' },
  { slug: 'sweden', name: '瑞典' },
  { slug: 'norway', name: '挪威' },
  { slug: 'denmark', name: '丹麦' },
  { slug: 'finland', name: '芬兰' },
  { slug: 'poland', name: '波兰' },
  { slug: 'portugal', name: '葡萄牙' },
  { slug: 'ireland', name: '爱尔兰' },
  { slug: 'austria', name: '奥地利' },
  { slug: 'switzerland', name: '瑞士' },
  { slug: 'greece', name: '希腊' },
  { slug: 'turkey', name: '土耳其' },
  { slug: 'russia', name: '俄罗斯' },
  { slug: 'ukraine', name: '乌克兰' },
  { slug: 'israel', name: '以色列' },
  { slug: 'saudi-arabia', name: '沙特阿拉伯' },
  { slug: 'united-arab-emirates', name: '阿联酋' },
  { slug: 'qatar', name: '卡塔尔' },
  { slug: 'kuwait', name: '科威特' },
  { slug: 'bahrain', name: '巴林' },
  { slug: 'oman', name: '阿曼' },
  { slug: 'jordan', name: '约旦' },
  { slug: 'lebanon', name: '黎巴嫩' },
  { slug: 'egypt', name: '埃及' },
  { slug: 'algeria', name: '阿尔及利亚' },
  { slug: 'pakistan', name: '巴基斯坦' },
  { slug: 'bangladesh', name: '孟加拉国' },
  { slug: 'thailand', name: '泰国' },
  { slug: 'vietnam', name: '越南' },
  { slug: 'philippines', name: '菲律宾' },
  { slug: 'malaysia', name: '马来西亚' },
  { slug: 'singapore', name: '新加坡' },
  { slug: 'new-zealand', name: '新西兰' },
  { slug: 'south-africa', name: '南非' },
  { slug: 'nigeria', name: '尼日利亚' },
  { slug: 'kenya', name: '肯尼亚' },
  { slug: 'ghana', name: '加纳' },
  { slug: 'argentina', name: '阿根廷' },
  { slug: 'chile', name: '智利' },
  { slug: 'colombia', name: '哥伦比亚' },
  { slug: 'peru', name: '秘鲁' },
  { slug: 'venezuela', name: '委内瑞拉' },
  { slug: 'ecuador', name: '厄瓜多尔' },
  { slug: 'guatemala', name: '危地马拉' },
  { slug: 'panama', name: '巴拿马' },
  { slug: 'dominican-republic', name: '多米尼加' },
  { slug: 'puerto-rico', name: '波多黎各' },
  { slug: 'belarus', name: '白俄罗斯' },
  { slug: 'latvia', name: '拉脱维亚' },
]

const DEFAULTS = {
  count: 0,
  concurrency: 4,
  timeoutMs: 45000,
  retries: 2,
  regions: 'all',
  translate: true,
  summarize: true,
  schedule: { enabled: true, time: '08:30', timezone: 'Asia/Shanghai' },
  model: { provider: '', model: '' },
  output: { dir: '' },
  // 每次成功抓取后延迟几秒清除旧数据（只保留最新一轮），面板无感。
  cleanup: { enabled: true, delayMs: 6000, logs: true, logKeepLines: 200 },
}

function storeDir() {
  const home = process.env.DSH_HOME || path.join(homedir(), '.dsh')
  return path.join(home, 'x-trends')
}

function debugLog(line) {
  const file = path.join(storeDir(), 'debug.log')
  const text = `[${new Date().toISOString()}] ${line}\n`
  void mkdir(storeDir(), { recursive: true })
    .then(() => appendFile(file, text, 'utf8'))
    .catch(() => {})
}

/**
 * 清除旧数据：删除目录里除 keepPath 外的所有 x-trends-*.md 存档，
 * 并按需把 debug.log 截断到最近 logKeepLines 行。best-effort，单文件失败不影响其它。
 * 只删旧存档，绝不碰 state.json 与当前 keepPath，保证面板无感。
 */
export async function purgeOldData(dir, keepPath, opts = {}) {
  const { logs = true, logKeepLines = 200 } = opts
  const removed = []
  let logTrimmed = false
  const keep = keepPath ? path.resolve(keepPath) : ''
  let entries = []
  try {
    entries = await readdir(dir)
  } catch {
    return { removed, logTrimmed }
  }
  for (const name of entries) {
    if (!/^x-trends-.+\.md$/i.test(name)) continue
    const full = path.join(dir, name)
    if (keep && path.resolve(full) === keep) continue
    try {
      await unlink(full)
      removed.push(name)
    } catch {
      /* 忽略单个文件删除失败 */
    }
  }
  if (logs) {
    const logFile = path.join(dir, 'debug.log')
    try {
      const text = await readFile(logFile, 'utf8')
      const lines = text.split('\n')
      if (lines.length > logKeepLines) {
        await writeFile(logFile, lines.slice(-logKeepLines).join('\n'), 'utf8')
        logTrimmed = true
      }
    } catch {
      /* 没有日志或读取失败则跳过 */
    }
  }
  return { removed, logTrimmed }
}

function withTimeout(promise, ms, label) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} 超时（${Math.round(ms / 1000)}s）`)), ms)
    timer.unref?.()
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

const DATE_FMT = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function decodeHtml(s) {
  return s
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .trim()
}

export function parseTrends(html, slug) {
  const tables = [...html.matchAll(/<table[^>]*class="[^"]*ranking trends[^"]*"[^>]*>([\s\S]*?)<\/table>/g)].map(
    (m) => m[1],
  )
  const body = tables.join('\n')
  const rows = [...body.matchAll(/<tr\b[\s\S]*?<\/tr>/g)].map((m) => m[0])
  const out = []
  for (const row of rows) {
    const pos = decodeHtml((row.match(/class="pos"[^>]*>([\s\S]*?)<\/th>/) || [])[1] || '')
    if (!pos) continue
    const anchor = row.match(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/)
    if (!anchor) continue
    const href = anchor[1]
    if (!/\/trend\//.test(href)) continue
    const label = decodeHtml(anchor[2])
    if (!label) continue
    const desc = decodeHtml((row.match(/<span class="small text-muted">([\s\S]*?)<\/span>/) || [])[1] || '')
    const volumeMatch = desc.match(/([\d.,]+)\s*([KMB])?\s*(tweets|条|posts)?/i)
    out.push({
      pos: Number(pos) || out.length + 1,
      name: label,
      volume: desc,
      growth: (volumeMatch && volumeMatch[2] ? volumeMatch[2].toUpperCase() : '') || '',
      xUrl: `https://x.com/search?q=${encodeURIComponent(label)}&src=trend_click`,
      sourceUrl: new URL(href, `https://getdaytrends.com/${slug ? `${slug}/` : ''}`).toString(),
      url: new URL(href, `https://getdaytrends.com/${slug ? `${slug}/` : ''}`).toString(),
    })
  }
  const seen = new Set()
  return out.filter((item) => (seen.has(item.name) ? false : (seen.add(item.name), true)))
}

export async function fetchRegion(region, opts) {
  const url = `https://getdaytrends.com/${region.slug ? `${region.slug}/` : ''}`
  let lastError
  for (let attempt = 0; attempt <= opts.retries; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9', accept: 'text/html,*/*' },
        signal: AbortSignal.timeout(opts.timeoutMs),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const html = await res.text()
      const items = parseTrends(html, region.slug)
      if (items.length === 0) throw new Error('页面中没有解析到趋势条目')
      const count = Number(opts.count)
      return { ...region, items: Number.isFinite(count) && count > 0 ? items.slice(0, count) : items }
    } catch (error) {
      lastError = error
      if (attempt < opts.retries) await new Promise((r) => setTimeout(r, 800 * (attempt + 1)))
    }
  }
  throw lastError
}

async function mapLimit(list, limit, fn) {
  const results = new Array(list.length)
  let index = 0
  const workers = Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (index < list.length) {
      const current = index
      index += 1
      results[current] = await fn(list[current], current)
    }
  })
  await Promise.all(workers)
  return results
}

async function resolveTargets(ctx, config) {
  const targets = []
  const preferred = config.model || {}
  if (preferred.provider && preferred.model) targets.push({ provider: preferred.provider, model: preferred.model })
  try {
    const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
    if (selection?.provider && selection?.model) targets.push({ provider: selection.provider, model: selection.model })
  } catch {
    /* 可选服务 */
  }
  const llm = ctx.get('llm')
  if (llm) {
    const providers = (typeof llm.listProviders === 'function' ? llm.listProviders() : []) || []
    for (const entry of providers) {
      const id = typeof entry === 'string' ? entry : entry?.id ?? entry?.provider
      if (!id) continue
      try {
        const models = await llm.listModels(id)
        const first = Array.isArray(models) ? models.find((m) => typeof m?.id === 'string' && m.id) : undefined
        if (first) targets.push({ provider: id, model: first.id })
      } catch {
        /* 跳过不可用 provider */
      }
    }
  }
  const seen = new Set()
  return targets.filter((target) => {
    const key = `${target.provider}/${target.model}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

async function callModel(ctx, target, prompt, signal) {
  const llm = ctx.get('llm')
  let text = ''
  let failure
  const stream = llm.stream({
    provider: target.provider,
    model: target.model,
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
    signal,
  })
  for await (const chunk of stream) {
    if (chunk.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
    else if (chunk.type === 'finish') {
      const kind = chunk.reason?.kind
      if (kind === 'error' || kind === 'aborted') failure = chunk.reason?.failure ?? { code: kind }
    }
  }
  if (failure) {
    const error = new Error(`模型调用失败：${failure.code ?? 'unknown'} ${failure.message ?? ''}`.trim())
    error.code = failure.code
    throw error
  }
  return text.trim()
}

/** 按候选列表依次尝试，记住第一个能用的模型。 */
async function callModelAny(ctx, settings, prompt, signal, pick) {
  const candidates = pick()
  let lastError
  for (const target of candidates) {
    const startedAt = Date.now()
    debugLog(`try ${target.provider}/${target.model}`)
    try {
      const text = await withTimeout(callModel(ctx, target, prompt, signal), 150000, `${target.provider}/${target.model}`)
      debugLog(`ok ${target.provider}/${target.model} ${Date.now() - startedAt}ms chars=${text.length}`)
      settings.__activeTarget = target
      return { text, target }
    } catch (error) {
      lastError = error
      debugLog(`fail ${target.provider}/${target.model} ${Date.now() - startedAt}ms ${error?.code ?? ''} ${String(error?.message ?? error).slice(0, 160)}`)
      if (!['AUTH', 'MISSING_CREDENTIAL', 'NO_ADAPTER', '402', '401'].some((code) => String(error?.code ?? '').includes(code))) {
        if (!/AUTH|credential|key/i.test(String(error?.message ?? ''))) throw error
      }
    }
  }
  throw lastError ?? new Error('没有可用模型')
}

function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const raw = fenced ? fenced[1] : text
  const start = raw.indexOf('[')
  const startObj = raw.indexOf('{')
  const from = start === -1 ? startObj : startObj === -1 ? start : Math.min(start, startObj)
  const end = Math.max(raw.lastIndexOf(']'), raw.lastIndexOf('}'))
  if (from === -1 || end <= from) throw new Error('模型没有返回 JSON')
  return JSON.parse(raw.slice(from, end + 1))
}

async function translateBatches(callPrompt, items, signal) {
  const uniq = []
  const seen = new Set()
  for (const item of items) {
    const key = item.name.trim()
    if (seen.has(key)) continue
    seen.add(key)
    uniq.push(item)
  }
  const batchSize = 30
  const runBatch = async (batch) => {
    const lines = batch.map((item, i) => `${i}. ${item.name}`).join('\n')
    const prompt = [
      '你是熟悉社交媒体热点的中文编辑。把下面这些 X（推特）热搜词条翻译成简体中文。',
      '要求：',
      '1. 只输出一个 JSON 数组，长度与输入一致，不要输出别的文字。',
      '2. 每个元素形如 {"en":"原文","zh":"中文译名","note":"不超过20字的中文背景说明"}。',
      '3. 人名、品牌、作品名用通行中文译名；找不到通译时直译或音译，不要留空。',
      '4. 无新闻证据，不要推断上榜原因。note 仅说明词义或实体类型；不确定写"背景待核实"。',
      '',
      lines,
    ].join('\n')
    const text = await callPrompt(prompt, signal)
    const parsed = extractJson(text)
    if (!Array.isArray(parsed)) throw new Error('翻译结果不是数组')
    return parsed
  }
  const batches = []
  for (let i = 0; i < uniq.length; i += batchSize) batches.push(uniq.slice(i, i + batchSize))
  const results = await mapLimit(batches, 4, async (batch) => {
    try {
      return await runBatch(batch)
    } catch (error) {
      if (batch.length <= 6) return []
      const half = Math.ceil(batch.length / 2)
      const parts = await Promise.all(
        [batch.slice(0, half), batch.slice(half)].map(async (part) => {
          try {
            return await runBatch(part)
          } catch {
            return []
          }
        }),
      )
      return parts.flat()
    }
  })
  const merged = results.flat()
  const byEn = new Map()
  for (const row of merged) if (row && typeof row.en === 'string') byEn.set(row.en.trim(), row)
  return items.map((item) => {
    const hit = byEn.get(item.name.trim())
    return { ...item, zh: (hit?.zh || '').trim(), note: (hit?.note || '').trim() }
  })
}

async function summarize(callPrompt, regions, signal) {
  const lines = []
  for (const region of regions) {
    const top = region.items.slice(0, 4).map((item) => item.zh || item.name)
    if (top.length) lines.push(`- ${region.name}：${top.join('、')}`)
  }
  const prompt = [
    '你是中文热点编辑，下面是各区域的 X（推特）热榜摘录。请输出严格的 JSON 对象：',
    '{"headline":"一句话概括今天全球社交媒体在聊什么","themes":[{"title":"主题（6字以内）","detail":"一句话说明"}],"watchlist":["值得持续关注的点"]}',
    '要求：3-5 个主题；watchlist 3-5 条；不要输出 JSON 以外的文字。',
    '',
    lines.join('\n'),
  ].join('\n')
  const text = await callPrompt(prompt, signal)
  const raw = extractJson(text)
  return {
    headline: String(raw?.headline ?? '').trim(),
    themes: Array.isArray(raw?.themes)
      ? raw.themes
          .map((t) => ({ title: String(t?.title ?? '').trim(), detail: String(t?.detail ?? '').trim() }))
          .filter((t) => t.title)
      : [],
    watchlist: Array.isArray(raw?.watchlist) ? raw.watchlist.map((w) => String(w).trim()).filter(Boolean) : [],
  }
}

export function renderMarkdown(state) {
  const lines = [`# X 热榜 · ${state.date}`, '', state.summary?.headline ? `> ${state.summary.headline}` : '', '']
  if (state.summary?.themes?.length) {
    lines.push('## 今日主题', '')
    for (const theme of state.summary.themes) lines.push(`- **${theme.title}**：${theme.detail}`)
    lines.push('')
  }
  if (state.summary?.watchlist?.length) {
    lines.push('## 值得关注', '')
    for (const item of state.summary.watchlist) lines.push(`- ${item}`)
    lines.push('')
  }
  lines.push('## 分区域榜单', '')
  for (const region of state.regions) {
    if (!region.items.length) continue
    lines.push(`### ${region.name}${region.zhName && region.zhName !== region.name ? `（${region.name}）` : ''}`, '')
    lines.push('| # | 热词 | 中文 | 热度 | 说明 |', '| --- | --- | --- | --- | --- |')
    for (const item of region.items) {
      const link = `[${item.name.replace(/\|/g, '\\|')}](${item.xUrl || `https://x.com/search?q=${encodeURIComponent(item.name)}&src=trend_click`}) · [来源](${item.sourceUrl || item.url})`
      lines.push(
        `| ${item.pos} | ${link} | ${(item.zh || '—').replace(/\|/g, '\\|')} | ${(item.volume || '—').replace(/\|/g, '\\|')} | ${(item.note || '').replace(/\|/g, '\\|')} |`,
      )
    }
    lines.push('')
  }
  if (state.errors?.length) {
    lines.push('## 抓取失败的区域', '')
    for (const error of state.errors) lines.push(`- ${error.name}（${error.slug || 'worldwide'}）：${error.message}`)
    lines.push('')
  }
  lines.push(`> 生成时间：${new Date(state.updatedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })} · 模型：${state.model?.provider || '—'}/${state.model?.model || '—'}`)
  return lines.join('\n')
}

export function apply(ctx, config = {}) {
  const settings = {
    ...DEFAULTS,
    ...config,
    model: { ...DEFAULTS.model, ...(config.model || {}) },
    schedule: { ...DEFAULTS.schedule, ...(config.schedule || {}) },
    output: { ...DEFAULTS.output, ...(config.output || {}) },
    cleanup: { ...DEFAULTS.cleanup, ...(config.cleanup || {}) },
  }

  /** @type {null | Record<string, unknown>} */
  let state = null
  let running = false
  let lastError = ''
  let lastRunAt = 0
  let lastTimerKey = ''
  let cleanupTimer = null

  const dir = storeDir()
  const stateFile = path.join(dir, 'state.json')
  const logger = ctx.logger

  async function loadState() {
    try {
      state = JSON.parse(await readFile(stateFile, 'utf8'))
    } catch {
      state = null
    }
  }

  async function save(stateValue) {
    await mkdir(dir, { recursive: true })
    await writeFile(stateFile, JSON.stringify(stateValue, null, 2), 'utf8')
  }

  function regionList() {
    const wanted = settings.regions
    if (wanted === 'all' || !Array.isArray(wanted)) return REGIONS
    const set = new Set(wanted)
    return REGIONS.filter((region) => set.has(region.slug) || (region.slug === '' && set.has('worldwide')))
  }

  async function run(reason = 'manual') {
    if (running) return { started: false, running: true }
    running = true
    if (cleanupTimer) { clearTimeout(cleanupTimer); cleanupTimer = null }
    lastRunAt = Date.now()
    const startedAt = Date.now()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 30 * 60 * 1000)
    try {
      const regions = regionList()
      debugLog(`run start regions=${regions.length} reason=${reason}`)
      logger?.info?.(`[x-trends] 开始抓取 ${regions.length} 个区域（${reason}）`)
      const settled = await mapLimit(regions, settings.concurrency, async (region) => {
        try {
          return { ok: true, region: await fetchRegion(region, settings) }
        } catch (error) {
          return { ok: false, slug: region.slug, name: region.name, message: String(error?.message ?? error) }
        }
      })
      const good = settled.filter((entry) => entry.ok).map((entry) => entry.region)
      const errors = settled.filter((entry) => !entry.ok)
      debugLog(`fetch done ok=${good.length} fail=${errors.length}`)
      const cached = new Map((state?.regions || []).flatMap(r => r.items || []).filter(i => i.zh).map(i => [i.name, i]))
      for (const region of good) for (const item of region.items) {
        const hit = cached.get(item.name)
        if (hit) { item.zh = hit.zh; item.note = hit.note }
      }
      state = { date: DATE_FMT.format(new Date()), updatedAt: new Date().toISOString(), reason, regions: good,
        summary: null, translateNote: '', errors, running: true, phase: 'enriching' }
      await save(state)


      let model = settings.__activeTarget ?? { provider: settings.model.provider, model: settings.model.model }
      let summary = null
      let translateNote = ''
      if ((settings.translate || settings.summarize) && good.length) {
        try {
          if (!settings.__candidates) {
            settings.__candidates = await withTimeout(resolveTargets(ctx, settings), 20000, '解析模型 provider')
            debugLog(`candidates=${JSON.stringify(settings.__candidates)}`)
          }
          const pick = () => (settings.__activeTarget ? [settings.__activeTarget] : settings.__candidates)
          if (!settings.__candidates.length) throw new Error('没有可用的模型 provider，请在设置里指定 model.provider / model.model')
          const callPrompt = async (prompt, signal) => (await callModelAny(ctx, settings, prompt, signal, pick)).text
          const allItems = good.flatMap((region) => region.items).filter(item => !item.zh)
          debugLog('model phase start')
          if (settings.translate) {
            const translated = await translateBatches(callPrompt, allItems, controller.signal)
            debugLog('translate done')
            const byName = new Map(translated.map(item => [item.name, item]))
            for (const region of good) {
              region.items = region.items.map(item => byName.get(item.name) || item)
            }
            const missing = good.flatMap(region => region.items).filter(item => !item.zh).length
            if (missing) translateNote = `${missing} 条区域记录尚未翻译，原始榜单已保留`
          }
          model = settings.__activeTarget ?? model
          if (settings.summarize) {
            summary = await summarize(callPrompt, good, controller.signal)
            debugLog('summary done')
          }
        } catch (error) {
          translateNote = String(error?.message ?? error)
          debugLog(`model phase failed: ${translateNote}`)
          logger?.warn?.(`[x-trends] 模型处理失败：${translateNote}`)
        }
        model = settings.__activeTarget ?? model
      }

      const date = DATE_FMT.format(new Date())
      state = {
        date,
        updatedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
        reason,
        model,
        summary,
        translateNote,
        regions: good,
        errors: errors.map((entry) => ({ slug: entry.slug, name: entry.name, message: entry.message })),
        running: false,
      }
      const markdown = renderMarkdown(state)
      const markdownPath = path.join(dir, `x-trends-${date}.md`)
      await mkdir(dir, { recursive: true })
      await writeFile(markdownPath, markdown, 'utf8')
      if (settings.output?.dir) {
        try {
          await mkdir(settings.output.dir, { recursive: true })
          await writeFile(path.join(settings.output.dir, `x-trends-${date}.md`), markdown, 'utf8')
        } catch (error) {
          logger?.warn?.(`[x-trends] 写入 output.dir 失败：${String(error?.message ?? error)}`)
        }
      }
      state = { ...state, markdownPath }
      await save(state)
      // 新数据已落盘并可供面板显示；延迟几秒后再清除旧存档，做到无感。
      if (settings.cleanup?.enabled !== false && good.length) {
        const delay = Math.max(0, Number(settings.cleanup?.delayMs ?? 6000) || 0)
        const keep = markdownPath
        const outDir = settings.output?.dir
        const outKeep = outDir ? path.join(outDir, path.basename(markdownPath)) : ''
        const logs = settings.cleanup?.logs !== false
        const logKeepLines = Number(settings.cleanup?.logKeepLines ?? 200) || 200
        if (cleanupTimer) clearTimeout(cleanupTimer)
        cleanupTimer = setTimeout(() => {
          cleanupTimer = null
          void purgeOldData(dir, keep, { logs, logKeepLines })
            .then((r) => {
              if (r.removed.length || r.logTrimmed) debugLog(`cleanup removed=${r.removed.length} logTrimmed=${r.logTrimmed}`)
            })
            .catch(() => {})
          if (outDir) void purgeOldData(outDir, outKeep, { logs: false }).catch(() => {})
        }, delay)
        cleanupTimer.unref?.()
      }
      lastError = ''
      debugLog(`run end ok=${good.length} model=${JSON.stringify(model)} note=${translateNote.slice(0, 120)}`)
      logger?.info?.(`[x-trends] 完成：${good.length}/${regions.length} 个区域，${Math.round((Date.now() - startedAt) / 1000)}s`)
      return { started: true, ok: true, regions: good.length, errors: errors.length }
    } catch (error) {
      lastError = String(error?.message ?? error)
      debugLog(`run failed: ${lastError}`)
      logger?.warn?.(`[x-trends] 抓取失败：${lastError}`)
      throw error
    } finally {
      clearTimeout(timer)
      running = false
    }
  }

  const json = (res, status, body) => {
    const payload = JSON.stringify(body)
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(payload)
  }

  ctx.effect(() => {
    void loadState()
    const disposeState = ctx.webServer.register({
      kind: 'exact',
      path: '/api/local/x-trends/state',
      handler: (req, res) => {
        if (req.method !== 'GET') return json(res, 405, { ok: false, message: 'method not allowed' })
        json(res, 200, {
          ok: true,
          running,
          lastError,
          lastRunAt,
          schedule: settings.schedule,
          count: settings.count,
          regions: REGIONS,
          state,
        })
      },
    })
    const disposeRun = ctx.webServer.register({
      kind: 'exact',
      path: '/api/local/x-trends/run',
      handler: async (req, res) => {
        if (req.method !== 'POST') return json(res, 405, { ok: false, message: 'method not allowed' })
        if (running) return json(res, 202, { ok: true, started: false, running: true })
        const url = new URL(req.url ?? '/', 'http://x')
        const reason = url.searchParams.get('reason') || 'panel'
        json(res, 202, { ok: true, started: true, running: true })
        void run(reason).catch(() => {})
      },
    })

    const { enabled, time, timezone } = settings.schedule
    let timer
    if (enabled && typeof time === 'string' && /^\d{1,2}:\d{2}$/.test(time)) {
      timer = setInterval(() => {
        const now = new Date().toLocaleTimeString('en-GB', {
          timeZone: timezone || 'Asia/Shanghai',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
        const key = `${now}@${DATE_FMT.format(new Date())}`
        if (now === time.padStart(5, '0') && key !== lastTimerKey) {
          lastTimerKey = key
          void run('schedule').catch(() => {})
        }
      }, 30_000)
      timer.unref?.()
    }

    return () => {
      disposeState()
      disposeRun()
      if (timer) clearInterval(timer)
      if (cleanupTimer) clearTimeout(cleanupTimer)
    }
  }, 'dsh-x-trends:routes')

  logger?.info?.(`[x-trends] 已加载：${regionList().length} 个区域，每日 ${settings.schedule.time || '--:--'} 自动抓取`)
}