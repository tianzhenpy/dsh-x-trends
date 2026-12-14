window.__ModuleLoader__.load({
  id: 'dsh-x-trends',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useCallback } = React

    const PANEL_ID = 'x-trends'
    const API = '/api/local/x-trends'
    const PAGE_SIZE = 50

    const CSS = `
.xt-root { display:flex; flex-direction:column; height:100%; min-height:0; font-size:13px; color:var(--dsw-alias-text-1); background:var(--dsw-alias-bg-1); }
.xt-head { display:flex; align-items:center; gap:10px; padding:12px 16px; border-bottom:1px solid var(--dsw-alias-border-1); }
.xt-title { font-size:15px; font-weight:600; }
.xt-meta { color:var(--dsw-alias-text-3); font-size:12px; }
.xt-spacer { flex:1; }
.xt-btn, .xt-search { border:1px solid var(--dsw-alias-border-2); background:var(--dsw-alias-bg-2); color:var(--dsw-alias-text-1); border-radius:6px; padding:6px 9px; font:inherit; }
.xt-btn { cursor:pointer; }
.xt-btn:hover { background:var(--dsw-alias-bg-3); }
.xt-btn[disabled] { opacity:.55; cursor:default; }
.xt-drop { position:relative; }
.xt-drop-btn { display:inline-flex; align-items:center; gap:8px; cursor:pointer; max-width:min(280px,62vw); background:#000; background-color:#000; border:1px solid #3a3a3a; color:#fff; }
.xt-drop-label { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.xt-drop-caret { color:#b8b8b8; font-size:11px; }
.xt-drop-btn:hover { background:#1a1a1a; background-color:#1a1a1a; }
.xt-drop-backdrop { position:fixed; inset:0; z-index:30; background:transparent; }
.xt-drop-menu { position:absolute; top:calc(100% + 4px); left:0; z-index:31; min-width:100%; max-width:min(360px,82vw); max-height:min(320px,50vh); overflow:auto; padding:4px; border:1px solid #3a3a3a; border-radius:8px; background:#000; background-color:#000; color:#fff; box-shadow:0 12px 32px rgba(0,0,0,.75); }
.xt-drop-item { display:block; width:100%; text-align:left; padding:6px 9px; border:0; border-radius:6px; background:transparent; background-color:transparent; color:#fff; font:inherit; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.xt-drop-item:hover { background:#242424; background-color:#242424; }
.xt-drop-item.is-active { background:#2f2f2f; background-color:#2f2f2f; color:#fff; font-weight:600; }
.xt-body { flex:1; min-height:0; overflow:auto; padding:14px 16px 28px; }
.xt-notice { margin-bottom:12px; color:var(--dsw-alias-text-3); font-size:12px; line-height:1.6; }
.xt-ai { border-left:3px solid var(--dsw-alias-brand-1); padding-left:10px; margin:10px 0 14px; }
.xt-headline { font-size:14px; font-weight:600; margin-bottom:8px; line-height:1.5; }
.xt-themes { display:flex; flex-direction:column; gap:6px; }
.xt-theme { display:flex; gap:8px; line-height:1.5; }
.xt-theme b { flex:0 0 auto; }
.xt-watch { margin:8px 0 0; padding-left:18px; color:var(--dsw-alias-text-2); line-height:1.7; }
.xt-controls { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin:0 0 12px; }
.xt-search { flex:1 1 220px; min-width:130px; }
.xt-stats { display:flex; gap:14px; flex-wrap:wrap; margin:0 0 12px; color:var(--dsw-alias-text-2); }
.xt-list { border:1px solid var(--dsw-alias-border-1); border-radius:8px; overflow:hidden; }
.xt-row { display:flex; align-items:flex-start; gap:10px; padding:9px 12px; border-top:1px solid var(--dsw-alias-border-1); }
.xt-row:first-child { border-top:0; }
.xt-row:hover { background:var(--dsw-alias-bg-2); }
.xt-pos { flex:0 0 28px; text-align:right; color:var(--dsw-alias-text-3); font-variant-numeric:tabular-nums; }
.xt-main { flex:1; min-width:0; }
.xt-name { font-weight:600; word-break:break-word; }
.xt-name a { color:inherit; text-decoration:none; }
.xt-name a:hover { text-decoration:underline; }
.xt-zh { color:var(--dsw-alias-text-2); margin-top:2px; }
.xt-aux { display:flex; gap:10px; flex-wrap:wrap; margin-top:5px; color:var(--dsw-alias-text-3); font-size:12px; }
.xt-aux a { color:inherit; }
.xt-vol { flex:0 0 auto; color:var(--dsw-alias-text-3); font-size:12px; font-variant-numeric:tabular-nums; }
.xt-empty { color:var(--dsw-alias-text-3); padding:24px 4px; line-height:1.8; }
.xt-err { color:var(--dsw-alias-danger-1, #d9534f); }
.xt-pages { display:flex; align-items:center; justify-content:center; gap:10px; padding:12px; }
.xt-region-list { margin:5px 0 0; padding-left:18px; color:var(--dsw-alias-text-3); }
@media (max-width:640px) { .xt-head { flex-wrap:wrap; } .xt-head .xt-meta { order:3; width:100%; } }
`

    const formatTime = (iso) => {
      if (!iso) return '尚未运行'
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return '尚未运行'
      return date.toLocaleString('zh-CN', { hour12: false })
    }

    const getRegionKey = (region) => region?.slug ? String(region.slug) : 'worldwide'
    const getXSearchUrl = (name) => `https://x.com/search?q=${encodeURIComponent(String(name ?? ''))}&src=trend_click`
    const getSourceUrl = (item) => item?.sourceUrl || item?.url || ''
    const normalize = (value) => String(value ?? '').toLocaleLowerCase()

    function aggregateTrends(regions, { region = 'all', query = '' } = {}) {
      const source = Array.isArray(regions) ? regions : []
      const map = new Map()
      let rawCount = 0
      for (const entry of source) {
        const items = Array.isArray(entry?.items) ? entry.items : []
        rawCount += items.length
        for (const item of items) {
          if (!item?.name) continue
          const key = String(item.name).trim().toLocaleLowerCase()
          if (!key) continue
          let record = map.get(key)
          if (!record) {
            record = { name: String(item.name), matches: [], regionMap: new Map(), bestPos: Infinity }
            map.set(key, record)
          }
          const pos = Number(item.pos)
          const rank = Number.isFinite(pos) && pos > 0 ? pos : Infinity
          const regionKey = getRegionKey(entry)
          const regionName = entry?.name || (regionKey === 'worldwide' ? 'Worldwide' : regionKey)
          record.matches.push({ item, region: entry, regionKey, regionName, pos: item.pos })
          if (!record.regionMap.has(regionKey)) record.regionMap.set(regionKey, { key: regionKey, name: regionName, pos: rank })
          else record.regionMap.get(regionKey).pos = Math.min(record.regionMap.get(regionKey).pos, rank)
          record.bestPos = Math.min(record.bestPos, rank)
        }
      }
      const needle = normalize(query).trim()
      const items = [...map.values()].map((record) => {
        const regionsForItem = [...record.regionMap.values()].sort((a, b) => a.pos - b.pos || a.name.localeCompare(b.name, 'zh-CN'))
        return { ...record, regions: regionsForItem, coverage: regionsForItem.filter((item) => item.key !== 'worldwide').length }
      }).filter((record) => {
        if (region !== 'all' && !record.regionMap.has(region)) return false
        if (!needle) return true
        return [record.name, ...record.matches.flatMap((match) => [match.item.zh, match.item.note, match.regionName, match.region?.slug])].some((value) => normalize(value).includes(needle))
      }).sort((a, b) => b.coverage - a.coverage || a.bestPos - b.bestPos || a.name.localeCompare(b.name, 'zh-CN'))
      const successRegions = source.filter((entry) => Array.isArray(entry?.items) && entry.items.length > 0).length
      const allRawCount = source.reduce((sum, entry) => sum + (Array.isArray(entry?.items) ? entry.items.length : 0), 0)
      return { items, rawCount, distinctCount: items.length, successRegions, allRawCount, allDistinctCount: map.size }
    }

    function paginate(items, requestedPage, size = PAGE_SIZE) {
      const pageCount = Math.max(1, Math.ceil(items.length / size))
      const page = Math.max(0, Math.min(pageCount - 1, Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 0))
      return { page, pageCount, items: items.slice(page * size, (page + 1) * size) }
    }
    function createTestApi() { return { aggregateTrends, paginate, getXSearchUrl, getSourceUrl, getRegionKey, PAGE_SIZE } }
    if (typeof globalThis !== 'undefined') globalThis.__DSH_X_TRENDS_TEST__ = createTestApi()

    async function getState() {
      const res = await fetch(`${API}/state`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json()
    }
    async function postRun() {
      const res = await fetch(`${API}/run?reason=panel`, { method: 'POST', headers: { 'content-type': 'application/json' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
    }

    function useTrends() {
      const [data, setData] = useState(null)
      const [error, setError] = useState('')
      const [pending, setPending] = useState(false)
      const load = useCallback(async () => {
        try { setData(await getState()); setError('') }
        catch (err) { setError(String(err?.message ?? err)) }
      }, [])
      useEffect(() => { void load(); const timer = setInterval(load, 5000); return () => clearInterval(timer) }, [load])
      const trigger = useCallback(async () => {
        setPending(true)
        try { await postRun(); await load() }
        catch (err) { setError(String(err?.message ?? err)) }
        finally { setTimeout(() => setPending(false), 1200) }
      }, [load])
      return { data, error, pending, trigger, reload: load }
    }

    function Summary({ summary, translateNote }) {
      if (!summary) return null
      return h('section', { className: 'xt-ai' },
        h('div', { className: 'xt-meta' }, 'AI 摘要为模型生成，可能存在遗漏或错误，请结合原始趋势核验。'),
        summary.headline ? h('div', { className: 'xt-headline' }, summary.headline) : null,
        summary.themes?.length ? h('div', { className: 'xt-themes' }, summary.themes.map((theme, index) => h('div', { className: 'xt-theme', key: `${theme.title}-${index}` }, h('b', null, theme.title), h('span', null, theme.detail)))) : null,
        summary.watchlist?.length ? h('ul', { className: 'xt-watch' }, summary.watchlist.map((item, index) => h('li', { key: index }, item))) : null,
        translateNote ? h('div', { className: 'xt-meta xt-err', style: { marginTop: 8 } }, `AI 处理失败：${translateNote}`) : null,
      )
    }

    function RegionDetails({ regions }) {
      const [open, setOpen] = useState(false)
      return h('details', { onToggle: (event) => setOpen(event.currentTarget.open) },
        h('summary', null, `完整地区及排名（${regions.length}）`),
        open ? h('ul', { className: 'xt-region-list' }, regions.map((entry) => h('li', { key: entry.key }, `${entry.name}${entry.key === 'worldwide' ? '（不计入覆盖数）' : ''} · 第 ${Number.isFinite(entry.pos) ? entry.pos : '—'} 名`))) : null,
      )
    }

    function RegionSelect({ value, options, onChange }) {
      const [open, setOpen] = useState(false)
      const current = options.find((item) => item.value === value) || options[0]
      return h('div', { className: 'xt-drop' },
        h('button', {
          type: 'button',
          className: 'xt-btn xt-drop-btn',
          'aria-label': '地区筛选',
          'aria-haspopup': 'listbox',
          'aria-expanded': open ? 'true' : 'false',
          onClick: () => setOpen((previous) => !previous),
        }, h('span', { className: 'xt-drop-label' }, current ? current.label : '全部地区（聚合）'), h('span', { className: 'xt-drop-caret', 'aria-hidden': 'true' }, '▾')),
        open ? [
          h('div', { key: 'backdrop', className: 'xt-drop-backdrop', onClick: () => setOpen(false) }),
          h('div', {
            key: 'menu',
            className: 'xt-drop-menu',
            role: 'listbox',
            'aria-label': '地区筛选',
            onKeyDown: (event) => { if (event.key === 'Escape') setOpen(false) },
          }, options.map((item) => h('button', {
            key: item.value,
            type: 'button',
            role: 'option',
            'aria-selected': item.value === value ? 'true' : 'false',
            className: `xt-drop-item${item.value === value ? ' is-active' : ''}`,
            onClick: () => { onChange(item.value); setOpen(false) },
          }, item.label))),
        ] : null,
      )
    }

    function PanelView() {
      const { data, error, pending, trigger, reload } = useTrends()
      const state = data?.state
      const regions = useMemo(() => Array.isArray(state?.regions) ? state.regions : [], [state])
      const [filter, setFilter] = useState('all')
      const [query, setQuery] = useState('')
      const [requestedPage, setPage] = useState(0)
      const stats = useMemo(() => aggregateTrends(regions, { region: filter, query }), [regions, filter, query])
      useEffect(() => setPage(0), [filter, query])
      const { page, pageCount, items: pageItems } = paginate(stats.items, requestedPage)
      useEffect(() => { if (requestedPage !== page) setPage(page) }, [requestedPage, page])
      const running = Boolean(data?.running)
      const selectOptions = [{ value: 'all', label: '全部地区（聚合）' }, ...regions.map((item) => ({ value: getRegionKey(item), label: getRegionKey(item) === 'worldwide' ? `${item.name || 'Worldwide'}（全球榜）` : item.name || item.slug }))]
      return h('div', { className: 'xt-root' },
        h('div', { className: 'xt-head' },
          h('div', { className: 'xt-title' }, 'X 热榜'),
          h('div', { className: 'xt-meta' }, `${formatTime(state?.updatedAt)} · ${running ? '抓取运行中' : state ? '抓取已结束' : '等待数据'}`),
          h('div', { className: 'xt-spacer' }),
          h('button', { className: 'xt-btn', onClick: reload, title: '重新读取' }, '刷新'),
          h('button', { className: 'xt-btn', onClick: trigger, disabled: running || pending }, running ? '抓取中…' : pending ? '正在触发…' : '立即抓取'),
        ),
        h('div', { className: 'xt-body' },
          h('div', { className: 'xt-notice' }, '聚合视图为本地采集数据的跨地区汇总，不是 X 官方全球排名；热度仅显示单地区值，不跨地区相加。Worldwide 全球榜单不计入国家/地区覆盖数。AI 翻译与注释可能有误，仅供参考。'),
          error ? h('div', { className: 'xt-empty xt-err' }, `读取失败：${error}`) : null,
          !state ? h('div', { className: 'xt-empty', role: 'status' }, !data && !error ? '正在读取趋势数据…' : running ? '正在抓取地区榜单…等待采集结果。' : '尚无趋势数据。可刷新或立即抓取。') : null,
          h(Summary, { summary: state?.summary, translateNote: state?.translateNote }),
          state?.errors?.length ? h('div', { className: 'xt-notice xt-err' }, `${state.errors.length} 个地区抓取失败：${state.errors.map((entry) => entry.name).join('、')}`) : null,
          h('div', { className: 'xt-stats' }, h('span', null, `成功区域 ${stats.successRegions}`), h('span', null, `原始条目 ${stats.allRawCount}`), h('span', null, `去重词条 ${stats.allDistinctCount}`)),
          h('div', { className: 'xt-controls' },
            h(RegionSelect, { value: filter, options: selectOptions, onChange: setFilter }),
            h('input', { className: 'xt-search', type: 'search', value: query, placeholder: '搜索关键词或原文中文地区', onChange: (event) => setQuery(event.target.value), 'aria-label': '搜索关键词和地区' }),
          ),
          !regions.length ? h('div', { className: 'xt-empty' }, running ? '正在抓取地区榜单…' : state ? '当前没有成功区域或趋势条目。' : null) : null,
          regions.length && !stats.items.length ? h('div', { className: 'xt-empty' }, '没有匹配的趋势条目。') : null,
          pageItems.length ? h('div', { className: 'xt-list' }, pageItems.map((record, index) => {
            const candidates = filter === 'all' ? record.matches : record.matches.filter((match) => match.regionKey === filter)
            const top = candidates.slice().sort((a, b) => a.pos - b.pos)[0]
            const item = top?.item ?? {}
            const sourceUrl = getSourceUrl(item)
            return h('div', { className: 'xt-row', key: record.name },
              h('div', { className: 'xt-pos' }, String(page * PAGE_SIZE + index + 1)),
              h('div', { className: 'xt-main' },
                h('div', { className: 'xt-name' }, h('a', { href: item.xUrl || getXSearchUrl(record.name), target: '_blank', rel: 'noreferrer' }, record.name)),
                h('div', { className: 'xt-zh' }, item.zh || '（未翻译）', item.note ? h('span', { className: 'xt-meta' }, ` · ${item.note}`) : null),
                h('div', { className: 'xt-aux' }, h('span', null, `覆盖 ${record.coverage} 个国家/地区 · 最高第 ${Number.isFinite(record.bestPos) ? record.bestPos : '—'} 名`), sourceUrl ? h('a', { href: sourceUrl, target: '_blank', rel: 'noreferrer' }, '查看 getdaytrends 来源') : null),
                h(RegionDetails, { regions: record.regions }),
              ),
              h('div', { className: 'xt-vol', title: `单地区热度：${top?.regionName || '未知地区'}（未相加）` }, item.volume?.replace(/\s*tweets?/i, '') || '—'),
            )
          })) : null,
          pageCount > 1 ? h('div', { className: 'xt-pages' }, h('button', { className: 'xt-btn', disabled: page <= 0, onClick: () => setPage((value) => Math.max(0, value - 1)), 'aria-label': '上一页' }, '上一页'), h('span', { className: 'xt-meta' }, `${page + 1} / ${pageCount} 页 · 每页 ${PAGE_SIZE} 条`), h('button', { className: 'xt-btn', disabled: page + 1 >= pageCount, onClick: () => setPage((value) => Math.min(pageCount - 1, value + 1)), 'aria-label': '下一页' }, '下一页')) : null,
        ),
      )
    }

    function PanelIcon() {
      return h('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: 'M4 19V9' }), h('path', { d: 'M9.5 19V5' }), h('path', { d: 'M15 19v-7' }), h('path', { d: 'M20.5 19V8' }))
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const style = document.createElement('style')
        style.dataset.dshXTrends = '1'
        style.textContent = CSS
        document.head.appendChild(style)
        const disposers = []
        disposers.push(ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, PanelView)))
        disposers.push(ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 41, label: () => 'X 热榜' }, PanelIcon)))
        if (typeof ctx.effect === 'function') ctx.effect(() => () => {
          style.remove()
          for (const dispose of disposers.splice(0)) { try { dispose() } catch {} }
        }, 'dsh-x-trends:client')
      },
    }
  },
})
